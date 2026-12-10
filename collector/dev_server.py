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

from scoring import score_market_stress  # noqa: E402
from sources import MARKET_META, fetch_market_indicators  # noqa: E402

CACHE_TTL_SECONDS = 45.0
_CACHE_LOCK = threading.Lock()
_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}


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
