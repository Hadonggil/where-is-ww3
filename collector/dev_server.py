"""Local development HTTP server with 45s micro-cached /api/live-markets endpoint."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import sys
import threading
import time

COLLECTOR_DIR = Path(__file__).resolve().parent
ROOT_DIR = COLLECTOR_DIR.parent
if str(COLLECTOR_DIR) not in sys.path:
    sys.path.insert(0, str(COLLECTOR_DIR))

from scoring import (  # noqa: E402
    extract_trending_topics,
    filter_and_score_articles,
    score_market_stress,
)
from sources import (  # noqa: E402
    BREAKING_1H_WIRE_FEEDS,
    DEFAULT_DEFENSE_FEEDS,
    DEFAULT_TELEGRAM_CHANNELS,
    MARKET_META,
    USGS_DAY_GEOJSON_URL,
    fetch_diplomatic_advisories,
    fetch_google_trends,
    fetch_hn_cyber_incidents,
    fetch_market_indicators,
    fetch_rss_feeds,
    fetch_telegram_osint,
    fetch_usgs_seismic_events,
)

CACHE_TTL_SECONDS = 45.0
INTEL_CACHE_TTL_SECONDS = 120.0
_CACHE_LOCK = threading.Lock()
_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}
_INTEL_CACHE_LOCK = threading.Lock()
_INTEL_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}


def build_live_intel_payload() -> dict:
    now_ts = time.monotonic()
    with _INTEL_CACHE_LOCK:
        cached = _INTEL_CACHE_STATE.get("payload")
        if cached is not None and now_ts < float(_INTEL_CACHE_STATE.get("expires_at", 0.0)):
            return cached  # type: ignore[return-value]

    breaking_articles, _ = fetch_rss_feeds(
        feeds=BREAKING_1H_WIRE_FEEDS, timeout=6, source_type="rss", per_feed_limit=15
    )
    def_articles, _ = fetch_rss_feeds(
        feeds=DEFAULT_DEFENSE_FEEDS[:3], timeout=6, source_type="defense", per_feed_limit=12
    )
    tg_articles, _ = fetch_telegram_osint(channels=DEFAULT_TELEGRAM_CHANNELS[:3], timeout=6)
    diplo_articles, _ = fetch_diplomatic_advisories(timeout=6)
    hn_articles, _ = fetch_hn_cyber_incidents(timeout=5)
    trends_articles, _ = fetch_google_trends(geos=("US", "KR", "JP", "TW"), timeout=6)
    seismic_events, _ = fetch_usgs_seismic_events(timeout=6, url=USGS_DAY_GEOJSON_URL)

    articles = (
        breaking_articles + def_articles + tg_articles + diplo_articles + hn_articles + trends_articles
    )
    signals, _, _, _ = filter_and_score_articles(articles)
    fresh_signals = signals[:35]
    trending_topics = extract_trending_topics(fresh_signals)

    payload = {
        "ok": True,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "local-intel",
        "scanned": len(articles),
        "fresh_signals": fresh_signals,
        "trending_topics": trending_topics,
        "seismic_events": seismic_events,
    }
    with _INTEL_CACHE_LOCK:
        _INTEL_CACHE_STATE["payload"] = payload
        _INTEL_CACHE_STATE["expires_at"] = time.monotonic() + INTEL_CACHE_TTL_SECONDS
    return payload


def build_live_markets_payload() -> dict:
    now_ts = time.monotonic()
    with _CACHE_LOCK:
        cached = _CACHE_STATE.get("payload")
        if cached is not None and now_ts < float(_CACHE_STATE.get("expires_at", 0.0)):
            return cached  # type: ignore[return-value]

    quotes, _errors = fetch_market_indicators()
    _, market_raw, _, status = score_market_stress(quotes)
    serialized = [
        {
            "symbol": q.symbol,
            "label": q.label,
            "label_ko": MARKET_META.get(q.symbol, {}).get("label_ko", q.label),
            "category": MARKET_META.get(q.symbol, {}).get("category", q.category),
            "unit": MARKET_META.get(q.symbol, {}).get("unit", "usd"),
            "price": q.price,
            "prev_close": q.prev_close,
            "pct_change": q.pct_change,
            "sparkline": list(q.sparkline) if q.sparkline else [q.prev_close, q.price],
            "war_signal": MARKET_META.get(q.symbol, {}).get("war_signal_en", ""),
            "war_signal_ko": MARKET_META.get(q.symbol, {}).get("war_signal_ko", ""),
        }
        for q in quotes
    ]
    payload = {
        "ok": bool(serialized),
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "local-live",
        "status": status,
        "market_raw": market_raw,
        "quotes": serialized,
    }
    if serialized:
        with _CACHE_LOCK:
            _CACHE_STATE["payload"] = payload
            _CACHE_STATE["expires_at"] = time.monotonic() + CACHE_TTL_SECONDS
    return payload


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True


class LiveDevHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def do_GET(self) -> None:  # noqa: N802
        clean_path = self.path.split("?", 1)[0]
        if clean_path == "/api/live-markets":
            payload = build_live_markets_payload()
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200 if payload.get("ok") else 503)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if clean_path == "/api/live-intel":
            payload = build_live_intel_payload()
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(200 if payload.get("ok") else 503)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve WHERE IS WW3? with local /api/live-markets.")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    server = ReusableThreadingHTTPServer(("127.0.0.1", args.port), LiveDevHandler)
    print(f"[DEV] Serving {ROOT_DIR} at http://127.0.0.1:{args.port} (live-markets 45s cache)")
    server.serve_forever()


if __name__ == "__main__":
    main()
