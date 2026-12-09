"""Unit tests for collector sources, noise filter, scoring, and CLI."""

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

    def test_dedup_and_scoring_bounds(self) -> None:
        articles, quotes = get_mock_bundle()
        # Add near-duplicate
        dup = ArticleSignal(
            title=articles[0].title + "!!",
            url="https://example.org/dup",
            source_name="Dup",
            published_at=articles[0].published_at,
            source_type="rss",
        )
        signals, _, news_score, osint_score = filter_and_score_articles(articles + [dup])
        titles = [s["title"] for s in signals]
        self.assertFalse(any("Call of Duty" in t for t in titles))
        self.assertEqual(len([t for t in titles if "Hormuz" in t]), 1)
        self.assertTrue(0.0 <= news_score <= 100.0)
        self.assertTrue(0.0 <= osint_score <= 100.0)

        mkt_score, mkt_signals, status = score_market_stress(quotes)
        self.assertTrue(0.0 <= mkt_score <= 100.0)
        self.assertEqual(status, "SPIKE")
        self.assertGreaterEqual(len(mkt_signals), 1)

    def test_mock_cli_writes_valid_schema_and_preserves_static_benchmarks(self) -> None:
        src_tension = COLLECTOR_DIR.parent / "data" / "tension.json"
        with tempfile.TemporaryDirectory() as tmpdir:
            out_file = Path(tmpdir) / "tension.json"
            shutil.copy2(src_tension, out_file)

            rc = run_collection(output_path=out_file, mock=True, dry_run=False)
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
        articles, _ = get_mock_bundle()
        payload = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=[],
            source_errors=["Market[^VIX]: timeout"],
            mode="live",
        )
        self.assertEqual(payload["mode"], "partial")
        ch_market = next(c for c in payload["channels"] if c["id"] == "market_stress")
        self.assertEqual(ch_market["status"], "DEGRADED")


if __name__ == "__main__":
    unittest.main()
