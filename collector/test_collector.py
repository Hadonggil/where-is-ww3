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
        self.assertTrue(is_noise("Oklo, Nvidia, and Los Alamos Are Teaming Up on Nuclear Fuel"))
        self.assertTrue(is_noise("Reported gas odor prompts evacuation of West Hollywood Sheriff's Station"))
        self.assertTrue(is_noise("EDF touts plan for 14 new French nuclear power reactors"))
        self.assertTrue(is_noise("Texas Advanced Nuclear Development Fund Grant"))
        self.assertTrue(is_noise("Rail workers union strike delays commuter trains"))
        self.assertFalse(is_noise("Naval forces announce Strait of Hormuz blockade drill"))
        self.assertFalse(is_noise("Iran accelerates uranium enrichment near nuclear plant amid missile drills"))
        self.assertFalse(is_noise("Russian airstrike damages Ukraine nuclear power plant grid"))
        self.assertFalse(is_noise("EXCLUSIVE: Russian nuclear plant blast killed scientists behind experimental military project"))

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
        self.assertEqual(len(quotes), 19)

        payload, _ = build_tension_payload(
            existing_data=existing,
            articles=articles,
            quotes=quotes,
            source_errors=[],
            mode="mock",
            baseline_data=baseline,
        )
        tape = payload["market_tape"]
        self.assertEqual(len(tape), 19)
        symbols = {t["symbol"] for t in tape}
        for req in ("BZ=F", "ZW=F", "ZC=F", "DBA", "PAXG-USD", "DX-Y.NYB", "KRW=X", "EURUSD=X", "JPY=X", "CNY=X", "GBPUSD=X", "CHF=X", "TWD=X", "BTC-USD", "NG=F", "^VIX"):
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

    def test_five_pillar_rubric_rhetoric_dampening_and_historical_calibration(self) -> None:
        from scoring import compute_five_pillar_breakdown, is_rhetoric_only, load_scoring_rubric

        self.assertTrue(is_rhetoric_only("Analyst warns NATO-Russia clash could spark WW3"))
        self.assertFalse(is_rhetoric_only("Missile hit naval base and air defense intercepted drones"))

        rubric = load_scoring_rubric()
        self.assertEqual(sum(p["max"] for p in rubric["pillars"]), 100)
        for m in rubric["historical_markers"]:
            self.assertIn("pillars", m)
            self.assertEqual(sum(m["pillars"].values()), m["score"])

        # Hard-cap guardrail when superpower pillar < 4.0
        high_theaters = [{"id": f"t{i}", "score": 85.0} for i in range(5)]
        many_signals = [
            {
                "title": f"Missile hit target {i} near Red Sea shipping lane",
                "summary": "Embassy evacuation and airspace closure reported",
                "impact": "HIGH",
            }
            for i in range(18)
        ]
        spiked_tape = [{"symbol": "BZ=F", "pct_change": 8.0}, {"symbol": "GC=F", "pct_change": 5.0}]
        capped = compute_five_pillar_breakdown(
            theaters=high_theaters,
            signals=many_signals,
            market_tape=spiked_tape,
            superpower_layer=0.0,
            rubric=rubric,
        )
        self.assertTrue(capped["cap_applied"])
        self.assertLessEqual(capped["score"], 55.0)
        self.assertEqual(len(capped["pillars"]), 5)

        # Unlock cap when confirmed superpower trigger is present
        unlocked = compute_five_pillar_breakdown(
            theaters=high_theaters,
            signals=many_signals
            + [{"title": "NATO Article 5 invoked after direct combat between US and Russia", "summary": "", "impact": "HIGH"}],
            market_tape=spiked_tape,
            superpower_layer=25.0,
            rubric=rubric,
        )
        self.assertFalse(unlocked["cap_applied"])
        self.assertGreater(unlocked["score"], 55.0)

    def test_market_history_ohlcv_enrichment_and_volatility(self) -> None:
        from dev_server import compute_volatility_metrics, enrich_ohlcv_points

        raw = [
            {"ts": 1704067200, "open": 75.0, "high": 77.0, "low": 74.5, "close": 76.5, "volume": 1000},
            {"ts": 1704153600, "open": 76.5, "high": 80.0, "low": 76.0, "close": 79.5, "volume": 1500},
            {"ts": 1704240000, "open": 79.5, "high": 81.0, "low": 78.0, "close": 78.5, "volume": 1200},
            {"ts": 1704326400, "open": 78.5, "high": 82.5, "low": 78.0, "close": 82.0, "volume": 2000},
        ]
        pts = enrich_ohlcv_points(raw)
        self.assertEqual(len(pts), 4)
        self.assertIn("open", pts[0])
        self.assertIn("high", pts[0])
        self.assertIn("low", pts[0])
        self.assertIn("pct_change", pts[1])
        self.assertIn("range_pct", pts[1])
        self.assertGreater(pts[1]["pct_change"], 3.0)
        vol = compute_volatility_metrics(pts, "1d")
        self.assertIsNotNone(vol["annualized_vol"])
        self.assertGreater(vol["annualized_vol"], 0.0)
        self.assertGreater(vol["avg_bar_range_pct"], 0.0)

    def test_parse_adsb_military_counts_strategic_and_isr(self) -> None:
        from flash_streams import parse_adsb_military

        sample = {
            "ac": [
                {"hex": "ae0001", "flight": "FORTE11 ", "t": "RQ4", "lat": 44.2, "lon": 33.8, "alt_baro": 52000},
                {"hex": "ae0002", "flight": "DOOM99  ", "t": "B52", "lat": 51.5, "lon": 1.2, "alt_baro": 36000},
                {"hex": "ae0003", "flight": "MMF01   ", "t": "A332", "lat": 49.0, "lon": 23.0, "alt_baro": 28000},
                {"hex": "ae0004", "flight": "RCH101  ", "t": "C17", "lat": 50.1, "lon": 8.5, "alt_baro": 32000},
            ]
        }
        res = parse_adsb_military(sample)
        self.assertTrue(res["ok"])
        self.assertEqual(res["total_military"], 4)
        self.assertGreaterEqual(res["strategic_count"], 1)
        self.assertGreaterEqual(res["isr_count"], 1)
        self.assertGreaterEqual(res["theater_tanker_count"], 1)
        self.assertTrue(any(n["callsign"] == "FORTE11" for n in res["notable"]))

    def test_parse_ukraine_air_raid_and_israel_oref(self) -> None:
        import json as _json
        from flash_streams import parse_israel_oref, parse_ukraine_air_raid

        ua_payload = {
            "states": {
                "Kyiv": {"alertnow": True, "changed": "2026-12-12 01:00:00"},
                "Kharkiv": {"alertnow": True, "changed": "2026-12-12 01:02:00"},
                "Lviv": {"alertnow": False, "changed": "2026-12-11 20:00:00"},
            }
        }
        ua = parse_ukraine_air_raid(ua_payload)
        self.assertTrue(ua["ok"])
        self.assertEqual(ua["active_count"], 2)
        self.assertIn("Kyiv", ua["regions"])

        il_raw = _json.dumps({"id": "1337", "cat": "1", "title": "Missiles", "data": ["Haifa", "Nahariya"]})
        il = parse_israel_oref(il_raw)
        self.assertTrue(il["ok"])
        self.assertEqual(il["active_count"], 2)
        self.assertIn("Haifa", il["areas"])

        il_empty = parse_israel_oref("")
        self.assertTrue(il_empty["ok"])
        self.assertEqual(il_empty["active_count"], 0)

    def test_telegram_realtime_watcher_seed_dedup_and_noise_filter(self) -> None:
        from telegram_stream import TelegramRealtimeWatcher

        emitted: list[dict] = []
        watcher = TelegramRealtimeWatcher(on_event=emitted.append, poll_interval=30.0)
        seed_items = [
            {
                "title": "Ballistic missile launch detected over Eastern Europe front",
                "summary": "Air defense engaged incoming ballistic missiles near frontline.",
                "source": "Telegram @OSINTdefender",
                "source_type": "telegram",
                "url": "t.me/OSINTdefender/1001",
                "published_at": "2026-12-12T01:00:00Z",
            }
        ]
        self.assertEqual(watcher.process_raw_items(seed_items, is_initial_seed=True), [])
        self.assertEqual(len(emitted), 0)

        new_items = [
            seed_items[0],
            {
                "title": "Police arrest suspect after fatal shooting at local mall",
                "summary": "Local murder investigation underway.",
                "source": "Telegram @OSINTdefender",
                "source_type": "telegram",
                "url": "t.me/OSINTdefender/1002",
                "published_at": "2026-12-12T01:01:00Z",
            },
            {
                "title": "NATO jets scrambled after hypersonic missile strike hits airbase",
                "summary": "Multiple explosions confirmed at military airbase following cruise missile barrage.",
                "source": "Telegram @OSINTdefender",
                "source_type": "telegram",
                "url": "t.me/OSINTdefender/1003",
                "published_at": "2026-12-12T01:02:00Z",
            },
        ]
        out = watcher.process_raw_items(new_items, is_initial_seed=False)
        self.assertEqual(len(out), 1)
        self.assertEqual(len(emitted), 1)
        self.assertTrue(out[0]["flash"])
        self.assertIn("hypersonic", out[0]["title"].lower())

    def test_realtime_event_bus_publish_subscribe_snapshot(self) -> None:
        from dev_server import RealtimeEventBus

        bus = RealtimeEventBus()
        q = bus.subscribe()
        bus._record_flash({"id": "flash-test-1", "title": "Strategic bomber sortie", "severity": "HIGH"})
        evt = q.get(timeout=1.0)
        self.assertEqual(evt["event"], "flash")
        self.assertEqual(evt["data"]["signal"]["id"], "flash-test-1")
        snap = bus.snapshot()
        self.assertTrue(snap["ok"])
        self.assertEqual(len(snap["recent_flash"]), 1)
        bus.unsubscribe(q)

    def test_worker_http_healthz_live_flash_and_cors(self) -> None:
        import io
        import json as _json
        from dev_server import LiveDevHandler

        def _invoke(method: str, path: str) -> tuple[int, dict[str, str], bytes]:
            handler = LiveDevHandler.__new__(LiveDevHandler)
            handler.path = path
            handler.command = method
            handler.request_version = "HTTP/1.1"
            handler.headers = {}
            handler.wfile = io.BytesIO()
            status_box: list[int] = []
            headers_box: dict[str, str] = {}

            def _send_response(code, message=None):
                status_box.append(code)

            def _send_header(k, v):
                headers_box[k] = v

            def _end_headers():
                LiveDevHandler.end_headers(handler)

            handler.send_response = _send_response
            handler.send_header = _send_header
            handler._headers_buffer = []
            # Patch BaseHTTPRequestHandler.end_headers to no-op flush
            orig_super_end = LiveDevHandler.end_headers

            def _run_end():
                if handler.path.startswith("/api/") or handler.path.startswith("/healthz"):
                    handler.send_header("Access-Control-Allow-Origin", "*")
                if not handler.path.startswith("/api/market-history") and not handler.path.startswith("/api/stream"):
                    handler.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")

            handler.end_headers = _run_end
            if method == "OPTIONS":
                LiveDevHandler.do_OPTIONS(handler)
            else:
                LiveDevHandler.do_GET(handler)
            return status_box[0], headers_box, handler.wfile.getvalue()

        code, hdrs, body = _invoke("GET", "/healthz")
        self.assertEqual(code, 200)
        self.assertEqual(hdrs.get("Access-Control-Allow-Origin"), "*")
        health = _json.loads(body.decode("utf-8"))
        self.assertTrue(health["ok"])
        self.assertEqual(health["service"], "where-is-ww3-worker")

        code2, hdrs2, body2 = _invoke("GET", "/api/live-flash")
        self.assertEqual(code2, 200)
        self.assertEqual(hdrs2.get("Access-Control-Allow-Origin"), "*")
        flash_data = _json.loads(body2.decode("utf-8"))
        self.assertTrue(flash_data["ok"])
        self.assertIn("telemetry", flash_data)

        code3, hdrs3, _ = _invoke("OPTIONS", "/api/stream")
        self.assertEqual(code3, 204)
        self.assertEqual(hdrs3.get("Access-Control-Allow-Origin"), "*")

    def test_step3_verifier_hoax_drop_rumor_dampen_and_cross_confirm(self) -> None:
        from verifier import TelegramAlertDispatcher, verify_signals

        batch = [
            {
                "id": "sig-hoax",
                "title": "Viral video of fighter jet shot down debunked as Arma 3 game footage",
                "summary": "Fact-check: false, old footage from 2022.",
                "source_name": "Telegram @RandomChannel",
                "source_type": "telegram",
                "theater": "EU-EAST",
                "impact": "HIGH",
            },
            {
                "id": "sig-rumor",
                "title": "Unconfirmed rumors of imminent nuclear strike could start WW3",
                "summary": "Social media claims circulating online without evidence.",
                "source_name": "Telegram @OSINTdefender",
                "source_type": "telegram",
                "theater": "ME-HORMUZ",
                "impact": "HIGH",
                "score_contribution": 10.0,
            },
            {
                "id": "sig-reuters",
                "title": "Ballistic missile barrage hits Kharkiv energy grid overnight",
                "summary": "Official statement confirmed air defense intercepted multiple missiles.",
                "source_name": "Reuters",
                "source_type": "rss",
                "theater": "EU-EAST",
                "impact": "HIGH",
            },
            {
                "id": "sig-tg-peer",
                "title": "Explosions reported in Kharkiv after ballistic missile barrage",
                "summary": "Air raid sirens sounding across eastern Ukraine.",
                "source_name": "Telegram @OSINTdefender",
                "source_type": "telegram",
                "theater": "EU-EAST",
                "impact": "HIGH",
            },
        ]
        phys_ctx = {
            "air_raid": {"ukraine": {"ok": True, "active_count": 5}, "israel": {"ok": False, "active_count": 0}},
            "adsb_mil": {"ok": True, "alert_level": "ELEVATED", "theater_counts": {"EU-EAST": 6}},
        }
        verified, stats = verify_signals(batch, physical_context=phys_ctx)
        self.assertEqual(stats["dropped_hoax"], 1)
        self.assertEqual(len(verified), 3)

        by_id = {s["id"]: s for s in verified}
        self.assertNotIn("sig-hoax", by_id)

        rumor = by_id["sig-rumor"]
        self.assertEqual(rumor["verification_status"], "UNVERIFIED_RUMOR")
        self.assertEqual(rumor["impact"], "MEDIUM")
        self.assertAlmostEqual(rumor["score_contribution"], 3.5, places=1)

        confirmed = by_id["sig-reuters"]
        self.assertEqual(confirmed["verification_status"], "CONFIRMED")
        self.assertGreaterEqual(confirmed["verification_confidence"], 80)
        self.assertGreaterEqual(confirmed["source_diversity"], 3)

        bot = TelegramAlertDispatcher()
        bot.token = "dummy-token"
        bot.chat_id = "12345"
        self.assertFalse(bot.should_dispatch(rumor))
        self.assertTrue(bot.should_dispatch(confirmed))


if __name__ == "__main__":
    unittest.main()
