"""CLI entrypoint to collect multi-channel signals and update tension.json."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

COLLECTOR_DIR = Path(__file__).resolve().parent
if str(COLLECTOR_DIR) not in sys.path:
    sys.path.insert(0, str(COLLECTOR_DIR))

from scoring import build_tension_payload, evaluate_crisis_lifecycle, merge_dynamic_crises  # noqa: E402
from sources import (  # noqa: E402
    BREAKING_1H_WIRE_FEEDS,
    fetch_defense_feeds,
    fetch_diplomatic_advisories,
    fetch_gdelt_articles,
    fetch_google_trends,
    fetch_hn_cyber_incidents,
    fetch_market_indicators,
    fetch_physical_sensors,
    fetch_polymarket_geopolitics,
    fetch_reddit_optional,
    fetch_rss_feeds,
    fetch_telegram_osint,
    fetch_think_tank_reports,
    fetch_usgs_seismic_events,
    fetch_youtube_feeds,
    get_mock_bundle,
    get_mock_physical_sensors,
    get_mock_prediction_markets,
    get_mock_seismic_events,
    get_mock_think_tank_reports,
)
from supplies import update_supplies_payload  # noqa: E402

DEFAULT_OUTPUT = COLLECTOR_DIR.parent / "data" / "tension.json"
DEFAULT_BASELINE = COLLECTOR_DIR.parent / "data" / "baseline.json"
DEFAULT_SUPPLIES = COLLECTOR_DIR.parent / "data" / "supplies.json"
DEFAULT_DYNAMIC_CRISES = COLLECTOR_DIR.parent / "data" / "dynamic_crises.json"


def load_json(path: Path) -> dict:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def write_atomic(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def run_collection(
    output_path: Path,
    baseline_path: Path = DEFAULT_BASELINE,
    mock: bool = False,
    dry_run: bool = False,
    supplies_path: Path | None = None,
) -> int:
    existing = load_json(output_path)
    baseline = load_json(baseline_path)
    resolved_supplies = supplies_path or (output_path.parent / "supplies.json")
    existing_supplies = load_json(resolved_supplies) or load_json(DEFAULT_SUPPLIES)

    if mock:
        articles, quotes = get_mock_bundle()
        seismic_events = get_mock_seismic_events()
        prediction_markets = get_mock_prediction_markets()
        think_tank_reports = get_mock_think_tank_reports()
        physical_sensors = get_mock_physical_sensors()
        errors: list[str] = []
        mode = "mock"
    else:
        rss_articles, rss_errors = fetch_rss_feeds()
        breaking_articles, breaking_errors = fetch_rss_feeds(
            feeds=BREAKING_1H_WIRE_FEEDS, timeout=6, source_type="rss", per_feed_limit=15
        )
        def_articles, def_errors = fetch_defense_feeds()
        gdelt_articles, gdelt_errors = fetch_gdelt_articles()
        yt_articles, yt_errors = fetch_youtube_feeds()
        trends_articles, trends_errors = fetch_google_trends()
        tg_articles, tg_errors = fetch_telegram_osint()
        diplo_articles, diplo_errors = fetch_diplomatic_advisories()
        hn_articles, hn_errors = fetch_hn_cyber_incidents()
        reddit_articles, reddit_errors = fetch_reddit_optional()
        quotes, market_errors = fetch_market_indicators()
        seismic_events, usgs_errors = fetch_usgs_seismic_events()
        prediction_markets, poly_errors = fetch_polymarket_geopolitics()
        think_tank_reports, report_errors = fetch_think_tank_reports()
        physical_sensors, sensor_errors = fetch_physical_sensors()
        for warn in breaking_errors + diplo_errors + hn_errors + poly_errors + report_errors + sensor_errors:
            print(f"  [intel-warn] {warn}", file=sys.stderr)
        if usgs_errors and not seismic_events:
            seismic_events = list(existing.get("seismic_events") or [])
            for err in usgs_errors:
                print(f"  [usgs-warn] {err}", file=sys.stderr)
        if poly_errors and not prediction_markets:
            prediction_markets = list(existing.get("prediction_markets") or [])
        if report_errors and not think_tank_reports:
            think_tank_reports = list(existing.get("think_tank_reports") or [])
        if sensor_errors and physical_sensors.get("sensor_health", {}).get("online", 0) == 0:
            physical_sensors = dict(existing.get("physical_sensors") or {})

        articles = (
            rss_articles
            + breaking_articles
            + def_articles
            + gdelt_articles
            + yt_articles
            + trends_articles
            + tg_articles
            + diplo_articles
            + hn_articles
            + reddit_articles
        )
        errors = (
            rss_errors
            + def_errors
            + gdelt_errors
            + yt_errors
            + trends_errors
            + tg_errors
            + reddit_errors
            + market_errors
        )
        mode = "live"

        if not articles and not quotes:
            print(
                "[WARN] All live sources failed; preserving existing data/tension.json.",
                file=sys.stderr,
            )
            for err in errors:
                print(f"  - {err}", file=sys.stderr)
            return 1

    payload, next_baseline = build_tension_payload(
        existing_data=existing,
        articles=articles,
        quotes=quotes,
        source_errors=errors,
        mode=mode,
        baseline_data=baseline,
        seismic_events=seismic_events,
        prediction_markets=prediction_markets,
        think_tank_reports=think_tank_reports,
        physical_sensors=physical_sensors,
    )

    overall = payload["overall"]
    print(
        f"[{payload['mode'].upper()}] score={overall['score']}% "
        f"delta_24h={overall['delta_24h']:+.1f}p "
        f"articles={len(articles)} quotes={len(quotes)} "
        f"signals={len(payload['signals'])} errors={len(errors)}"
    )
    for err in errors:
        print(f"  [source-warn] {err}", file=sys.stderr)

    if dry_run:
        print("[DRY-RUN] Skipped writing", output_path)
        return 0

    write_atomic(output_path, payload)
    if existing_supplies.get("stages"):
        next_supplies = update_supplies_payload(existing_supplies, articles, mock=mock)
        write_atomic(resolved_supplies, next_supplies)
    if not mock:
        write_atomic(baseline_path, next_baseline)
        resolved_dynamic = output_path.parent / "dynamic_crises.json"
        existing_dynamic = load_json(resolved_dynamic) or {"version": "1.1", "events": []}
        merged_events = merge_dynamic_crises(
            existing_dynamic.get("events") or [],
            payload.get("live_crises") or [],
            max_events=60,
            dedup_days=7,
        )
        lifecycle_events = evaluate_crisis_lifecycle(
            merged_events,
            signals=payload.get("signals") or [],
            quotes=payload.get("market_tape") or [],
            theaters=payload.get("theaters") or [],
        )
        active_cnt = sum(1 for e in lifecycle_events if e.get("status") == "active")
        dynamic_payload = {
            "version": "1.1",
            "updated_at": payload.get("updated_at"),
            "events": lifecycle_events,
        }
        write_atomic(resolved_dynamic, dynamic_payload)
        print(f"[OK] Wrote {output_path}, {baseline_path}, {resolved_supplies}, and {resolved_dynamic} ({active_cnt} active / {len(lifecycle_events)} total dynamic crises)")
    else:
        print(f"[OK] Wrote {output_path}")
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Collect WW3 escalation telemetry.")
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help="Path to output tension.json",
    )
    parser.add_argument(
        "--baseline",
        type=Path,
        default=DEFAULT_BASELINE,
        help="Path to rolling baseline.json",
    )
    parser.add_argument(
        "--mock",
        action="store_true",
        help="Run using offline deterministic mock sources",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Compute and print summary without overwriting output JSON",
    )
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = parse_args()
    raise SystemExit(
        run_collection(
            output_path=args.output,
            baseline_path=args.baseline,
            mock=args.mock,
            dry_run=args.dry_run,
        )
    )
