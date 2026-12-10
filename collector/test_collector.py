"""Unit tests for multi-channel collector sources, parsers, clustering, and scoring."""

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
from supplies import detect_hoarding_signal, parse_naver_shop_lowest  # noqa: E402
from scoring import (  # noqa: E402
    build_tension_payload,
    classify_theater,
    compute_outbreak_composite,
    compute_threat_alerts,
    extract_trending_topics,
    filter_and_score_articles,
    is_noise,
    normalize_against_baseline,
    score_market_stress,
)
from sources import (  # noqa: E402
    ArticleSignal,
    MarketQuote,
    filter_usgs_seismic_features,
    get_mock_bundle,
    get_mock_seismic_events,
    parse_diplomatic_advisories_xml,
    parse_hn_algolia_cyber,
    parse_rss_xml,
    parse_telegram_preview_html,
    parse_trends_rss_xml,
)


class CollectorTests(unittest.TestCase):
    def test_noise_filter_blocks_games_movies_tech_and_history(self) -> None:
        self.assertTrue(is_noise("Call of Duty WW3 trailer breaks streaming records on Netflix"))
        self.assertTrue(is_noise("World War II 1945 documentary series released"))
        self.assertTrue(is_noise("What is neuralese, the AI language Microsoft is warning about?"))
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
        self.assertEqual(
            classify_theater("US Navy test-fired missile at Naval Air Weapons Station China Lake"),
            "global",
        )

    def test_korean_nuclear_keywords_do_not_match_impeachment(self) -> None:
        from scoring import score_article_escalation

        self.assertEqual(score_article_escalation("조희대 대법원장 탄핵소추안 발의 배경"), 0.0)
        self.assertGreater(score_article_escalation("북한 핵실험 및 미사일 발사 징후"), 5.0)

    def test_rss_youtube_trends_and_telegram_parsers(self) -> None:
        rss_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel><item>
          <title>Tanker advisory issued near Hormuz</title>
          <link>https://example.org/1</link>
          <pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate>
          <description>&lt;p&gt;Maritime warning active.&amp;nbsp;&lt;/p&gt;</description>
        </item></channel></rss>"""
        items = parse_rss_xml(rss_xml, "TestRSS")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0].summary, "Maritime warning active.")

        yt_atom = """<?xml version="1.0" encoding="UTF-8"?>
        <feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
          <entry>
            <title>Live: Missile defense intercepts over Kyiv</title>
            <link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/>
            <published>2026-12-09T09:00:00+00:00</published>
            <media:group><media:description>Overnight air defense update.</media:description></media:group>
          </entry>
        </feed>"""
        yt_items = parse_rss_xml(yt_atom, "YouTube · Test", source_type="youtube")
        self.assertEqual(len(yt_items), 1)
        self.assertEqual(yt_items[0].source_type, "youtube")
        self.assertEqual(yt_items[0].url, "https://www.youtube.com/watch?v=abc123")

        trends_xml = """<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0" xmlns:ht="https://trends.google.com/trending/rss">
          <channel><item>
            <title>Iran missile blockade</title>
            <ht:approx_traffic>20,000+</ht:approx_traffic>
            <pubDate>Wed, 9 Dec 2026 03:50:00 -0800</pubDate>
            <ht:news_item>
              <ht:news_item_title>Hormuz alert rises</ht:news_item_title>
              <ht:news_item_url>https://example.org/trend</ht:news_item_url>
            </ht:news_item>
          </item></channel>
        </rss>"""
        tr_items = parse_trends_rss_xml(trends_xml, geo="US")
        self.assertEqual(len(tr_items), 1)
        self.assertEqual(tr_items[0].traffic_hint, 20000)
        self.assertEqual(tr_items[0].source_type, "trends")

        tg_html = """
        <div class="tgme_widget_message_wrap" data-post="osintdefender/999">
          <div class="tgme_widget_message_text">Naval warship deployment reported near Strait of Hormuz overnight.</div>
          <time datetime="2026-12-09T08:30:00+00:00"></time>
        </div>
        """
        tg_items = parse_telegram_preview_html(tg_html, "osintdefender")
        self.assertEqual(len(tg_items), 1)
        self.assertEqual(tg_items[0].source_type, "telegram")
        self.assertEqual(tg_items[0].url, "https://t.me/osintdefender/999")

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
        signals, _, _, _ = filter_and_score_articles(same_event_articles)
        self.assertEqual(len(signals), 1)
        self.assertEqual(signals[0]["corroboration"], 3)
        self.assertIn("Corroborated by 3 outlets", signals[0]["summary"])
        self.assertEqual(len(signals[0]["related_sources"]), 2)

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

    def test_mock_cli_writes_valid_schema_and_populates_all_four_channels(self) -> None:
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
            channels = {c["code"]: c for c in data["channels"]}
            self.assertIn(channels["CH-04"]["status"], ("ACTIVE", "SPIKE"))
            self.assertIn(channels["CH-03"]["status"], ("ACTIVE", "SPIKE"))
            sig_channels = {s["channel"] for s in data["signals"]}
            self.assertIn("CH-04", sig_channels)
            self.assertIn("CH-03", sig_channels)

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
        self.assertIn("attention_raw", next_baseline["entries"][-1])

    def test_outbreak_scale_calibration_and_superpower_headroom(self) -> None:
        existing = json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8"))
        baseline = json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8"))
        articles, quotes = get_mock_bundle()

        payload, _ = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=baseline,
        )
        overall = payload["overall"]
        self.assertGreaterEqual(overall["score"], 28.0)
        self.assertLessEqual(overall["score"], 62.0)
        self.assertIn("layers", overall)
        self.assertEqual(overall["layers"]["superpower"], 0.0)
        self.assertAlmostEqual(overall["points_to_ww3"], round(100.0 - overall["score"], 1), delta=0.1)

        capped_score, capped_layers = compute_outbreak_composite(98.0, 98.0, 98.0, 98.0, 0.0)
        self.assertLessEqual(capped_score, 62.0)
        self.assertEqual(capped_layers["superpower"], 0.0)

        from datetime import datetime, timezone

        now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        outbreak_articles = list(articles) + [
            ArticleSignal(
                title="Moscow issues formal declaration of war and general mobilization",
                url="https://example.org/decl-1",
                source_name="Reuters Wire",
                published_at=now_iso,
                source_type="rss",
                summary="Parliament approves declaration of war amid direct clash and general mobilization.",
            ),
            ArticleSignal(
                title="Russia issues formal declaration of war as mobilization begins",
                url="https://example.org/decl-2",
                source_name="BBC World",
                published_at=now_iso,
                source_type="rss",
                summary="Confirmation of declaration of war and general mobilization order.",
            ),
            ArticleSignal(
                title="NATO invokes Article 5 after direct clash and tactical nuclear detonation",
                url="https://example.org/art5-1",
                source_name="AP World",
                published_at=now_iso,
                source_type="rss",
                summary="Allies activate Article 5 following a tactical nuclear strike and ICBM launch.",
            ),
            ArticleSignal(
                title="NATO Article 5 triggered over direct clash and nuclear strike",
                url="https://example.org/art5-2",
                source_name="Guardian World",
                published_at=now_iso,
                source_type="rss",
                summary="Emergency Article 5 consultations after tactical nuclear strike.",
            ),
        ]
        spike_quotes = [
            MarketQuote(symbol="BZ=F", label="Brent", price=125.0, prev_close=100.0, pct_change=25.0),
            MarketQuote(symbol="CL=F", label="WTI", price=122.0, prev_close=98.0, pct_change=24.5),
            MarketQuote(symbol="GC=F", label="Gold", price=3200.0, prev_close=2900.0, pct_change=10.3),
            MarketQuote(symbol="^VIX", label="VIX", price=55.0, prev_close=24.0, pct_change=129.0),
        ]
        outbreak_payload, _ = build_tension_payload(
            existing_data=existing,
            articles=outbreak_articles,
            quotes=spike_quotes,
            source_errors=[],
            mode="live",
            baseline_data=baseline,
        )
        self.assertGreaterEqual(outbreak_payload["overall"]["layers"]["superpower"], 20.0)
        self.assertGreaterEqual(outbreak_payload["overall"]["score"], 80.0)

    def test_supplies_hoarding_signal_and_naver_price_filter(self) -> None:
        supplies_data = json.loads((COLLECTOR_DIR.parent / "data" / "supplies.json").read_text(encoding="utf-8"))
        self.assertEqual(len(supplies_data["stages"]), 5)
        self.assertEqual(len(supplies_data["items"]), 12)
        self.assertEqual(len(supplies_data["stage5_actions"]), 4)

        calm = detect_hoarding_signal(
            [
                ArticleSignal(
                    title="Diplomatic envoys meet in Geneva over maritime shipping rules",
                    url="https://example.org/c1",
                    source_name="Reuters",
                    published_at="2026-12-10T00:00:00Z",
                    source_type="rss",
                    summary="Routine diplomatic summit talks.",
                )
            ]
        )
        self.assertEqual(calm["status"], "CALM")
        self.assertEqual(calm["hit_count"], 0)

        surge = detect_hoarding_signal(
            [
                ArticleSignal(
                    title="Supermarkets limit sales as emergency rations demand spikes",
                    url="https://example.org/h1",
                    source_name="BBC",
                    published_at="2026-12-10T01:00:00Z",
                    source_type="rss",
                    summary="Shoppers seek long-life emergency food kits.",
                ),
                ArticleSignal(
                    title="비상식량·전투식량 온라인 검색량 급증",
                    url="https://example.org/h2",
                    source_name="KR Trends",
                    published_at="2026-12-10T01:10:00Z",
                    source_type="trends",
                    summary="방독면 및 식수 저장용품 관심 확대.",
                ),
                ArticleSignal(
                    title="Pharmacies report potassium iodide and gas mask queries",
                    url="https://example.org/h3",
                    source_name="DW",
                    published_at="2026-12-10T01:20:00Z",
                    source_type="rss",
                    summary="Citizens check fallout shelter readiness.",
                ),
            ]
        )
        self.assertEqual(surge["status"], "SURGE")
        self.assertEqual(surge["hit_count"], 3)

        filtered = parse_naver_shop_lowest(
            {
                "items": [
                    {"title": "방독면 스트랩 부속품", "lprice": "1500", "mallName": "BaitMall", "link": "https://ex.kr/1"},
                    {"title": "방독면 전면형 정화통 포함", "lprice": "39800", "mallName": "SafeStore", "link": "https://ex.kr/2"},
                    {"title": "방독면 프리미엄 세트", "lprice": "62000", "mallName": "GearShop", "link": "https://ex.kr/3"},
                ]
            },
            ref_krw=54000,
        )
        self.assertIsNotNone(filtered)
        self.assertEqual(filtered["live_krw"], 39800)
        self.assertEqual(filtered["live_mall_ko"], "SafeStore")

    def test_expanded_war_futures_btc_food_fx_and_military_catalog(self) -> None:
        existing = json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8"))
        baseline = json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8"))
        articles, quotes = get_mock_bundle()
        self.assertEqual(len(quotes), 13)

        payload, _ = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=baseline,
        )
        tape = payload["market_tape"]
        self.assertEqual(len(tape), 13)
        symbols = {t["symbol"] for t in tape}
        for req in ("BZ=F", "ZW=F", "ZC=F", "DBA", "PAXG-USD", "DX-Y.NYB", "KRW=X", "BTC-USD", "NG=F", "^VIX"):
            self.assertIn(req, symbols)
        self.assertTrue(all(t.get("category") and t.get("war_signal") for t in tape))

        calm_btc = [
            MarketQuote(symbol="BTC-USD", label="Bitcoin", price=48000.0, prev_close=47200.0, pct_change=1.69, category="crypto"),
        ]
        shock_basket = [
            MarketQuote(symbol="BZ=F", label="Brent", price=98.0, prev_close=90.0, pct_change=8.89, category="energy"),
            MarketQuote(symbol="ZW=F", label="Wheat", price=640.0, prev_close=595.0, pct_change=7.56, category="food"),
            MarketQuote(symbol="DX-Y.NYB", label="DXY", price=107.0, prev_close=105.5, pct_change=1.42, category="currency"),
            MarketQuote(symbol="BTC-USD", label="Bitcoin", price=43000.0, prev_close=47000.0, pct_change=-8.51, category="crypto"),
        ]
        s_calm, _, _, _ = score_market_stress(calm_btc)
        s_shock, _, shock_sigs, _ = score_market_stress(shock_basket)
        self.assertGreater(s_shock, s_calm)
        self.assertIn("mkt-BTC-USD", {s["id"] for s in shock_sigs})

        # Category-mean invariance: adding another redundant wheat/energy ticker with equal shock
        # should keep category-averaged market_raw comparable instead of linearly summing bloat.
        one_food = [
            MarketQuote(symbol="DBA", label="Agri ETF", price=27.0, prev_close=26.5, pct_change=1.89, category="food"),
        ]
        three_foods = [
            MarketQuote(symbol="DBA", label="Agri ETF", price=27.0, prev_close=26.5, pct_change=1.89, category="food"),
            MarketQuote(symbol="ZW=F", label="Wheat", price=618.0, prev_close=600.0, pct_change=3.0, category="food"),
            MarketQuote(symbol="ZC=F", label="Corn", price=463.5, prev_close=450.0, pct_change=3.0, category="food"),
        ]
        _, raw_one, _, _ = score_market_stress(one_food)
        _, raw_three, _, _ = score_market_stress(three_foods)
        self.assertLessEqual(abs(raw_three - raw_one), 0.3)

    def test_step_c_top_drivers_sparklines_and_usgs_seismic_filter(self) -> None:
        existing = json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8"))
        baseline = json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8"))
        articles, quotes = get_mock_bundle()

        usgs_sample = {
            "features": [
                {
                    "id": "punggye-shallow",
                    "properties": {
                        "mag": 4.1,
                        "place": "Kilju, North Korea",
                        "time": 1765350000000,
                        "url": "https://earthquake.usgs.gov/punggye",
                        "type": "explosion",
                    },
                    "geometry": {"coordinates": [129.10, 41.30, 1.0]},
                },
                {
                    "id": "far-minor",
                    "properties": {
                        "mag": 3.0,
                        "place": "Kansas, USA",
                        "time": 1765350000000,
                        "type": "earthquake",
                    },
                    "geometry": {"coordinates": [-98.0, 38.0, 5.0]},
                },
            ]
        }
        filtered_eq = filter_usgs_seismic_features(usgs_sample)
        self.assertEqual(len(filtered_eq), 1)
        self.assertEqual(filtered_eq[0]["category"], "nuclear_watch")
        self.assertEqual(filtered_eq[0]["theater"], "KR-DMZ")

        payload, _ = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=baseline,
            seismic_events=filtered_eq + get_mock_seismic_events(),
        )
        drivers = payload["overall"]["top_drivers"]
        self.assertEqual(len(drivers), 3)
        self.assertTrue(all(d.get("reason_tag") and d.get("reason_tag_ko") for d in drivers))
        self.assertTrue(any(s["id"] == "usgs-punggye-shallow" for s in payload["signals"]))
        self.assertTrue(all(len(m.get("sparkline", [])) >= 7 for m in payload["market_tape"]))
        self.assertTrue(all(len(th.get("history", [])) >= 7 for th in payload["theaters"]))

    def test_phase2_diplomatic_filter_hn_cyber_and_trending_topics(self) -> None:
        from datetime import datetime, timezone

        pub_str = datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")
        iso_now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        diplo_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel>
          <item>
            <title>Antigua and Barbuda - Level 1: Exercise Normal Precautions</title>
            <link>https://travel.state.gov/antigua</link>
            <pubDate>{pub_str}</pubDate>
            <description>Normal precautions in the Caribbean.</description>
          </item>
          <item>
            <title>Haiti - Level 4: Do Not Travel</title>
            <link>https://travel.state.gov/haiti</link>
            <pubDate>{pub_str}</pubDate>
            <description>Crime and civil unrest warning.</description>
          </item>
          <item>
            <title>Lebanon - Level 4: Do Not Travel</title>
            <link>https://travel.state.gov/lebanon</link>
            <pubDate>{pub_str}</pubDate>
            <description>Ordered departure for embassy staff due to missile strikes near Beirut.</description>
          </item>
        </channel></rss>"""
        diplo = parse_diplomatic_advisories_xml(diplo_xml)
        self.assertEqual(len(diplo), 1)
        self.assertIn("Lebanon", diplo[0].title)

        hn_payload = {
            "hits": [
                {"title": "Minor Linux patch", "url": "https://ex.org/1", "points": 8, "created_at": iso_now},
                {
                    "title": "Baltic subsea cable outage disrupts grid telemetry",
                    "url": "https://ex.org/2",
                    "points": 92,
                    "created_at": iso_now,
                },
            ]
        }
        hn = parse_hn_algolia_cyber(hn_payload)
        self.assertEqual(len(hn), 1)
        self.assertIn("Baltic subsea", hn[0].title)

        articles, quotes = get_mock_bundle()
        payload, _ = build_tension_payload(
            existing_data=json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8")),
            articles=articles + diplo + hn,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8")),
        )
        topics = payload.get("trending_topics") or []
        self.assertGreaterEqual(len(topics), 4)
        self.assertTrue(all(t.get("tag") and t.get("tag_ko") and t.get("surge_pct") for t in topics))
        extracted = extract_trending_topics(payload["signals"])
        self.assertEqual([t["id"] for t in extracted], [t["id"] for t in topics])

        mil = json.loads((COLLECTOR_DIR.parent / "data" / "military_power.json").read_text(encoding="utf-8"))
        self.assertEqual(len(mil["countries"]), 18)
        self.assertEqual(len(mil["flashpoint_zones"]), 5)
        self.assertGreaterEqual(len(mil["preset_matchups"]), 6)

    def test_phase3_threat_to_prep_alert_mapping(self) -> None:
        sup = json.loads((COLLECTOR_DIR.parent / "data" / "supplies.json").read_text(encoding="utf-8"))
        valid_item_ids = {it["id"] for it in sup["items"]}
        valid_action_ids = {act["id"] for act in sup["stage5_actions"]}

        market_tape = [
            {"symbol": "ZW=F", "label": "Wheat Futures (CBOT)", "label_ko": "소맥(밀) 선물", "pct_change": 5.4},
            {"symbol": "NG=F", "label": "Natural Gas Futures", "label_ko": "천연가스 선물", "pct_change": 4.8},
            {"symbol": "KRW=X", "label": "USD/KRW Exchange Rate", "label_ko": "원/달러 환율", "pct_change": 1.2},
            {"symbol": "PAXG-USD", "label": "Weekend War Gold (PAXG 24/7)", "label_ko": "주말 24/7 전쟁 금 (PAXG)", "pct_change": 2.3},
        ]
        trending_topics = [
            {"id": "nuclear_deterrence", "tag": "#NuclearAlert", "tag_ko": "#핵·전략무기", "heat": "hot", "mentions": 4, "surge_pct": 480},
            {"id": "hormuz", "tag": "#Hormuz", "tag_ko": "#호르무즈·원유", "heat": "hot", "mentions": 3, "surge_pct": 210},
        ]
        theaters = [{"id": "KR-DMZ", "score": 57.0, "delta_24h": 1.6}]
        signals = [
            {"id": "cy-1", "theater": "CYBER-GRID", "impact": "HIGH", "title": "Subsea cable power cut"}
        ]
        alerts = compute_threat_alerts(
            market_tape=market_tape,
            trending_topics=trending_topics,
            seismic_events=[],
            theaters=theaters,
            signals=signals,
            layers={"superpower": 0.0},
        )
        alert_ids = {a["id"] for a in alerts}
        self.assertTrue({"nuclear", "energy", "food", "korea", "cyber"}.issubset(alert_ids))
        for alert in alerts:
            self.assertIn(alert["severity"], ("high", "elevated"))
            self.assertTrue(alert["item_ids"])
            self.assertTrue(set(alert["item_ids"]).issubset(valid_item_ids))
            self.assertTrue(set(alert["action_ids"]).issubset(valid_action_ids))

        articles, quotes = get_mock_bundle()
        payload, _ = build_tension_payload(
            existing_data=json.loads((COLLECTOR_DIR.parent / "data" / "tension.json").read_text(encoding="utf-8")),
            articles=articles,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=json.loads((COLLECTOR_DIR.parent / "data" / "baseline.json").read_text(encoding="utf-8")),
        )
        self.assertIn("threat_alerts", payload)
        self.assertIsInstance(payload["threat_alerts"], list)


if __name__ == "__main__":
    unittest.main()
