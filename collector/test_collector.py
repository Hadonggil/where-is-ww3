"""Unit tests for collector sources, clustering, baseline normalization, and CLI."""

from __future__ import annotations

import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

COLLECTOR_DIR = Path(__file__).resolve().parent
if str(COLLECTOR_DIR) not in sys.path:
    sys.path.insert(0, str(COLLECTOR_DIR))

from collect import run_collection  # noqa: E402
from scoring import (  # noqa: E402
    build_tension_payload,
    classify_theater,
    filter_and_score_articles,
    is_noise,
    normalize_against_baseline,
    score_market_stress,
)
from sources import ArticleSignal, MarketQuote, get_mock_bundle, parse_rss_xml  # noqa: E402


class CollectorTests(unittest.TestCase):
    def test_noise_filter_blocks_games_movies_and_history(self) -> None:
        self.assertTrue(is_noise("Call of Duty WW3 trailer breaks streaming records on Netflix"))
        self.assertTrue(is_noise("World War II 1945 documentary series released"))
        self.assertFalse(is_noise("Naval forces announce Strait of Hormuz blockade drill"))

    def test_theater_word_boundary_prevents_false_matches(self) -> None:
        self.assertEqual(
            classify_theater("North Koreans told to use app to donate for warships, reports say"),
            "korean_peninsula",
        )
        self.assertEqual(
            classify_theater("UN condemns drone strike on humanitarian guesthouse in Sudan"),
            "global",
        )

    def test_rss_and_atom_parsing(self) -> None:
        rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel><item>
          <title>Tanker advisory issued near Hormuz</title>
          <link>https://example.org/1</link>
          <pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate>
          <description>&lt;p&gt;Maritime warning active.&amp;nbsp;&lt;/p&gt;</description>
        </item></channel></rss>"""
        items = parse_rss_xml(rss_xml, "TestRSS")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0].title, "Tanker advisory issued near Hormuz")
        self.assertEqual(items[0].published_at, "2026-12-09T10:00:00Z")
        self.assertEqual(items[0].summary, "Maritime warning active.")

    def test_event_clustering_merges_multi_outlet_same_incident(self) -> None:
        now_iso = "2026-12-09T10:00:00Z"
        same_event_articles = [
            ArticleSignal(
                title="Damage seen at Saudi Arabia's Kingdom Tower after Houthi attack",
                url="https://example.org/aj",
                source_name="Al Jazeera",
                published_at=now_iso,
                source_type="rss",
                summary="Riyadh's landmark Kingdom Tower was damaged in a missile attack by Houthis.",
            ),
            ArticleSignal(
                title="Houthi projectile hits Riyadh skyscraper injuring 13, Saudi officials say",
                url="https://example.org/bbc",
                source_name="BBC World",
                published_at=now_iso,
                source_type="rss",
                summary="Houthis warned they would strike the Kingdom Tower in Riyadh.",
            ),
            ArticleSignal(
                title="Iran-backed Houthi rebels strike skyscraper in Saudi capital",
                url="https://example.org/npr",
                source_name="NPR World",
                published_at=now_iso,
                source_type="rss",
                summary="An aerial missile strike hit the prominent skyscraper in Riyadh.",
            ),
        ]
        signals, _, _, _, _, _ = filter_and_score_articles(same_event_articles)
        self.assertEqual(len(signals), 1)
        self.assertEqual(signals[0]["corroboration"], 3)
        self.assertIn("복수 매체 3곳 보도", signals[0]["summary"])

    def test_rolling_baseline_normalization_and_market_comovement(self) -> None:
        baseline_score = normalize_against_baseline(
            raw_value=24.0,
            history_values=[22.0, 23.0, 24.0, 25.0, 26.0],
            default_median=24.0,
            min_scale=6.0,
        )
        self.assertAlmostEqual(baseline_score, 54.0, delta=1.0)

        vix_only = [
            MarketQuote(symbol="CL=F", label="WTI", price=70.0, prev_close=70.0, pct_change=0.0),
            MarketQuote(symbol="GC=F", label="Gold", price=2600.0, prev_close=2600.0, pct_change=0.0),
            MarketQuote(symbol="^VIX", label="VIX", price=23.0, prev_close=19.0, pct_change=21.05),
        ]
        comove = [
            MarketQuote(symbol="CL=F", label="WTI", price=74.0, prev_close=70.0, pct_change=5.71),
            MarketQuote(symbol="GC=F", label="Gold", price=2665.0, prev_close=2600.0, pct_change=2.50),
            MarketQuote(symbol="^VIX", label="VIX", price=23.0, prev_close=19.0, pct_change=21.05),
        ]
        s_vix_only, _, _, status_only = score_market_stress(vix_only)
        s_comove, _, _, status_comove = score_market_stress(comove)
        self.assertGreater(s_comove, s_vix_only)
        self.assertNotEqual(status_only, "SPIKE")
        self.assertEqual(status_comove, "SPIKE")

    def test_mock_cli_writes_valid_schema_and_preserves_static_benchmarks(self) -> None:
        src_tension = COLLECTOR_DIR.parent / "data" / "tension.json"
        src_baseline = COLLECTOR_DIR.parent / "data" / "baseline.json"
        with tempfile.TemporaryDirectory() as tmpdir:
            out_file = Path(tmpdir) / "tension.json"
            base_file = Path(tmpdir) / "baseline.json"
            shutil.copy2(src_tension, out_file)
            shutil.copy2(src_baseline, base_file)

            rc = run_collection(output_path=out_file, baseline_path=base_file, mock=True, dry_run=False)
            self.assertEqual(rc, 0)

            data = json.loads(out_file.read_text(encoding="utf-8"))
            self.assertEqual(data["mode"], "mock")
            self.assertEqual(data["schema_version"], "1.0")
            self.assertGreaterEqual(len(data["historical_markers"]), 5)
            self.assertGreaterEqual(len(data["what_if_scenarios"]), 5)
            self.assertEqual(len(data["theaters"]), 5)
            self.assertEqual(len(data["channels"]), 4)
            self.assertGreaterEqual(len(data["signals"]), 1)

    def test_partial_error_marks_mode_partial(self) -> None:
        existing = json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8"))
        baseline = json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8"))
        articles, _ = get_mock_bundle()
        payload, next_baseline = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=[],
            source_errors=["Market[^VIX]: timeout"],
            mode="live",
            baseline_data=baseline,
        )
        self.assertEqual(payload["mode"], "partial")
        ch_market = next(c for c in payload["channels"] if c["id"] == "market_stress")
        self.assertEqual(ch_market["status"], "DEGRADED")
        self.assertGreaterEqual(len(next_baseline["entries"]), len(baseline["entries"]))


if __name__ == "__main__":
    unittest.main()
