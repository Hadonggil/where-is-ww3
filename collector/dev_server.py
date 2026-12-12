"""Local development HTTP server with 45s micro-cached /api/live-markets endpoint."""

from __future__ import annotations

import argparse
import csv
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import gzip
import hashlib
import io
import json
import math
import mimetypes
import os
from pathlib import Path
import queue
import signal
import subprocess
import sys
import threading
import time

COLLECTOR_DIR = Path(__file__).resolve().parent
ROOT_DIR = COLLECTOR_DIR.parent
if str(COLLECTOR_DIR) not in sys.path:
    sys.path.insert(0, str(COLLECTOR_DIR))

from scoring import (  # noqa: E402
    detect_live_crises,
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
    fetch_physical_sensors,
    fetch_polymarket_geopolitics,
    fetch_rss_feeds,
    fetch_telegram_osint,
    fetch_think_tank_reports,
    fetch_usgs_seismic_events,
)
from official_feeds import fetch_official_defense_feeds  # noqa: E402
from embassy_monitor import fetch_multinational_embassy_alerts  # noqa: E402
from flash_streams import (  # noqa: E402
    fetch_adsb_military,
    fetch_air_raid_alerts,
)
from telegram_stream import TelegramRealtimeWatcher  # noqa: E402
from verifier import TelegramAlertDispatcher, verify_signals  # noqa: E402
from ai_analyst import ask_ai_analyst, get_ai_briefing  # noqa: E402

from urllib.parse import parse_qs, quote, urlparse
import urllib.request

CACHE_TTL_SECONDS = 45.0
INTEL_CACHE_TTL_SECONDS = 60.0
HISTORY_CACHE_TTL_SECONDS = 300.0
_CACHE_LOCK = threading.Lock()
_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}
_INTEL_CACHE_LOCK = threading.Lock()
_INTEL_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}
_HISTORY_CACHE_LOCK = threading.Lock()
_HISTORY_CACHE: dict[tuple[str, str], tuple[float, dict]] = {}

ALLOWED_HISTORY_SYMBOLS = {
    "BZ=F",
    "CL=F",
    "NG=F",
    "ZW=F",
    "ZC=F",
    "DBA",
    "GC=F",
    "PAXG-USD",
    "DX-Y.NYB",
    "KRW=X",
    "EURUSD=X",
    "JPY=X",
    "CNY=X",
    "GBPUSD=X",
    "CHF=X",
    "TWD=X",
    "ITA",
    "BTC-USD",
    "^VIX",
    "^SOX",
    "TSM",
    "005930.KS",
    "000660.KS",
    "ASML",
    "8035.T",
    "NVDA",
}

HISTORY_RANGE_MAP = {
    "1d": {"yahoo_range": "5d", "interval": "15m", "binance_interval": "15m", "binance_limit": 96, "stooq_interval": "d", "lookback_days": 5, "max_bars": 96, "intraday": True},
    "7d": {"yahoo_range": "1mo", "interval": "1h", "binance_interval": "1h", "binance_limit": 168, "stooq_interval": "d", "lookback_days": 10, "max_bars": 168, "intraday": True},
    "3m": {"yahoo_range": "3mo", "interval": "1d", "binance_interval": "1d", "binance_limit": 95, "stooq_interval": "d", "lookback_days": 95},
    "1y": {"yahoo_range": "1y", "interval": "1d", "binance_interval": "1d", "binance_limit": 365, "stooq_interval": "d", "lookback_days": 370},
    "5y": {"yahoo_range": "5y", "interval": "1wk", "binance_interval": "1w", "binance_limit": 265, "stooq_interval": "w", "lookback_days": 1840},
}

BINANCE_HISTORY_MAP = {
    "BTC-USD": "BTCUSDT",
    "PAXG-USD": "PAXGUSDT",
}

BINANCE_PROXY_FALLBACK_MAP = {
    "GC=F": ("PAXGUSDT", "Binance Gold Proxy (PAXG 24/7 OHLCV)"),
}

STOOQ_HISTORY_MAP = {
    "BZ=F": "cb.f",
    "CL=F": "cl.f",
    "NG=F": "ng.f",
    "ZW=F": "zw.f",
    "ZC=F": "zc.f",
    "DBA": "dba.us",
    "GC=F": "gc.f",
    "PAXG-USD": "xauusd",
    "DX-Y.NYB": "dx.f",
    "KRW=X": "usdkrw",
    "EURUSD=X": "eurusd",
    "JPY=X": "usdjpy",
    "CNY=X": "usdcny",
    "GBPUSD=X": "gbpusd",
    "CHF=X": "usdchf",
    "TWD=X": "usdtwd",
    "ITA": "ita.us",
    "BTC-USD": "btc.v",
    "^VIX": "^vix",
    "^SOX": "^sox",
    "TSM": "tsm.us",
    "005930.KS": "005930.kr",
    "000660.KS": "000660.kr",
    "ASML": "asml.us",
    "8035.T": "8035.jp",
    "NVDA": "nvda.us",
}

FRED_HISTORY_MAP = {
    "BZ=F": ("DCOILBRENTEU", "FRED Brent Crude (DCOILBRENTEU)"),
    "CL=F": ("DCOILWTICO", "FRED WTI Crude (DCOILWTICO)"),
    "NG=F": ("DHHNGSP", "FRED Henry Hub Gas (DHHNGSP)"),
    "KRW=X": ("DEXKOUS", "FRED USD/KRW (DEXKOUS)"),
    "EURUSD=X": ("DEXUSEU", "FRED EUR/USD (DEXUSEU)"),
    "JPY=X": ("DEXJPUS", "FRED USD/JPY (DEXJPUS)"),
    "CNY=X": ("DEXCHUS", "FRED USD/CNY (DEXCHUS)"),
    "GBPUSD=X": ("DEXUSUK", "FRED GBP/USD (DEXUSUK)"),
    "CHF=X": ("DEXSZUS", "FRED USD/CHF (DEXSZUS)"),
    "TWD=X": ("DEXTAUS", "FRED USD/TWD (DEXTAUS)"),
    "^VIX": ("VIXCLS", "FRED CBOE VIX (VIXCLS)"),
    "DX-Y.NYB": ("DTWEXBGS", "FRED Broad USD Index (DTWEXBGS)"),
    "ZW=F": ("PWHEAMTUSDM", "FRED Global Wheat (PWHEAMTUSDM)"),
    "ZC=F": ("PMAIZMTUSDM", "FRED Global Corn (PMAIZMTUSDM)"),
}

FX_CURRENCY_MAP = {
    "KRW=X": "KRW",
    "JPY=X": "JPY",
    "CNY=X": "CNY",
    "CHF=X": "CHF",
    "TWD=X": "TWD",
    "005930.KS": "KRW",
    "000660.KS": "KRW",
    "8035.T": "JPY",
}

HISTORY_DISK_CACHE_PATH = ROOT_DIR / "data" / "market_history_cache.json"
_HISTORY_DISK_LOCK = threading.Lock()
_REQ_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; WhereIsWW3-Collector/3.0; +https://github.com/where-is-ww3)",
    "Accept": "*/*",
}


def enrich_ohlcv_points(raw_points: list[dict]) -> list[dict]:
    enriched: list[dict] = []
    prev_close: float | None = None
    for pt in raw_points:
        try:
            c_val = float(pt.get("close"))  # type: ignore[arg-type]
            t_val = int(pt.get("ts"))  # type: ignore[arg-type]
        except (TypeError, ValueError):
            continue
        if not math.isfinite(c_val) or c_val <= 0:
            continue
        try:
            o_raw = float(pt.get("open"))  # type: ignore[arg-type]
            o_val = o_raw if math.isfinite(o_raw) and o_raw > 0 else (prev_close if prev_close else c_val)
        except (TypeError, ValueError):
            o_val = prev_close if prev_close else c_val
        try:
            h_raw = float(pt.get("high"))  # type: ignore[arg-type]
            h_val = max(h_raw, o_val, c_val) if math.isfinite(h_raw) and h_raw > 0 else max(o_val, c_val)
        except (TypeError, ValueError):
            h_val = max(o_val, c_val)
        try:
            l_raw = float(pt.get("low"))  # type: ignore[arg-type]
            l_val = min(l_raw, o_val, c_val) if math.isfinite(l_raw) and l_raw > 0 else min(o_val, c_val)
        except (TypeError, ValueError):
            l_val = min(o_val, c_val)
        try:
            v_raw = float(pt.get("volume") or 0)
            v_val = int(round(v_raw)) if math.isfinite(v_raw) and v_raw >= 0 else 0
        except (TypeError, ValueError):
            v_val = 0
        pct_change = ((c_val - prev_close) / prev_close * 100.0) if (prev_close and prev_close > 0) else 0.0
        range_pct = ((h_val - l_val) / o_val * 100.0) if o_val > 0 else 0.0
        date_str = str(pt.get("date") or datetime.fromtimestamp(t_val, tz=timezone.utc).strftime("%Y-%m-%d"))
        enriched.append(
            {
                "ts": t_val,
                "date": date_str,
                "open": round(o_val, 4),
                "high": round(h_val, 4),
                "low": round(l_val, 4),
                "close": round(c_val, 4),
                "volume": v_val,
                "pct_change": round(pct_change, 2),
                "range_pct": round(range_pct, 2),
            }
        )
        prev_close = c_val
    return enriched


def compute_volatility_metrics(points: list[dict], interval: str) -> dict:
    if len(points) < 3:
        return {"annualized_vol": None, "avg_bar_range_pct": None, "return_recent_pct": None, "max_swing_pct": None}
    if interval == "1wk":
        periods_per_year = 52
    elif interval == "1h":
        periods_per_year = 24 * 365
    elif interval == "15m":
        periods_per_year = 96 * 365
    else:
        periods_per_year = 252
    win = points[-min(20, len(points)):]
    rets = [float(p.get("pct_change", 0.0)) / 100.0 for p in win[1:]]
    mean = sum(rets) / max(1, len(rets))
    var = sum((r - mean) ** 2 for r in rets) / max(1, len(rets) - 1)
    ann_vol = math.sqrt(max(0.0, var)) * math.sqrt(periods_per_year) * 100.0
    avg_range = sum(float(p.get("range_pct", 0.0)) for p in win) / max(1, len(win))
    first_close = float(win[0].get("close", 1.0)) or 1.0
    last_close = float(win[-1].get("close", first_close))
    ret_recent = ((last_close - first_close) / first_close) * 100.0
    max_swing = max(abs(float(p.get("pct_change", 0.0))) for p in win)
    return {
        "annualized_vol": round(ann_vol, 1),
        "avg_bar_range_pct": round(avg_range, 2),
        "return_recent_pct": round(ret_recent, 2),
        "max_swing_pct": round(max_swing, 2),
    }


_HISTORY_DISK_MEM: dict | None = None
_HISTORY_DISK_MTIME: int = 0
_HISTORY_RANGE_MAX_POINTS = {"5y": 265, "1y": 260, "3m": 75, "7d": 180, "1d": 120}


def _compact_history_payload(range_key: str, payload: dict) -> dict:
    if not isinstance(payload, dict):
        return payload
    pts = payload.get("points")
    if isinstance(pts, list):
        cap = _HISTORY_RANGE_MAX_POINTS.get(range_key, 265)
        trimmed = pts[-cap:] if len(pts) > cap else pts
        cleaned = []
        for pt in trimmed:
            if not isinstance(pt, dict):
                continue
            item = dict(pt)
            for fk in ("open", "high", "low", "close"):
                val = item.get(fk)
                if isinstance(val, float):
                    item[fk] = round(val, 2 if abs(val) >= 100 else 4)
            for pk in ("pct_change", "range_pct"):
                val = item.get(pk)
                if isinstance(val, float):
                    item[pk] = round(val, 2)
            cleaned.append(item)
        out = dict(payload)
        out["points"] = cleaned
        return out
    return payload


def _load_disk_history_cache() -> dict:
    global _HISTORY_DISK_MEM, _HISTORY_DISK_MTIME
    if not HISTORY_DISK_CACHE_PATH.exists():
        _HISTORY_DISK_MEM = {}
        _HISTORY_DISK_MTIME = 0
        return {}
    try:
        st = HISTORY_DISK_CACHE_PATH.stat()
        if _HISTORY_DISK_MEM is not None and st.st_mtime_ns == _HISTORY_DISK_MTIME:
            return _HISTORY_DISK_MEM
        data = json.loads(HISTORY_DISK_CACHE_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            _HISTORY_DISK_MEM = data
            _HISTORY_DISK_MTIME = st.st_mtime_ns
            return data
        return {}
    except Exception:
        return _HISTORY_DISK_MEM or {}


def _save_disk_history_entry(symbol: str, range_key: str, payload: dict) -> None:
    global _HISTORY_DISK_MEM, _HISTORY_DISK_MTIME
    with _HISTORY_DISK_LOCK:
        store = dict(_load_disk_history_cache())
        store[f"{symbol}|{range_key}"] = _compact_history_payload(range_key, payload)
        try:
            tmp_path = HISTORY_DISK_CACHE_PATH.with_suffix(".json.tmp")
            tmp_path.write_text(
                json.dumps(store, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            tmp_path.replace(HISTORY_DISK_CACHE_PATH)
            _HISTORY_DISK_MEM = store
            _HISTORY_DISK_MTIME = HISTORY_DISK_CACHE_PATH.stat().st_mtime_ns
        except Exception:
            pass


def _fetch_binance_history(symbol: str, cfg: dict, pair_override: str | None = None, source_label: str = "Binance 24/7 OHLCV") -> dict:
    pair = pair_override or BINANCE_HISTORY_MAP.get(symbol)
    if not pair:
        raise ValueError("Not a Binance symbol")
    url = (
        f"https://api.binance.com/api/v3/klines?symbol={quote(pair, safe='')}"
        f"&interval={cfg['binance_interval']}&limit={cfg['binance_limit']}"
    )
    req = urllib.request.Request(url, headers=_REQ_HEADERS)
    with urllib.request.urlopen(req, timeout=7) as resp:
        rows = json.loads(resp.read().decode("utf-8"))
    raw_pts = [
        {
            "ts": int(r[0]) // 1000,
            "open": r[1],
            "high": r[2],
            "low": r[3],
            "close": r[4],
            "volume": r[5],
        }
        for r in (rows or [])
    ]
    points = enrich_ohlcv_points(raw_pts)
    if len(points) < 3:
        raise ValueError("Insufficient Binance points")
    return {
        "source": source_label,
        "currency": "USD",
        "exchangeName": "Binance",
        "regularMarketPrice": points[-1]["close"],
        "points": points,
    }


def _fetch_yahoo_history_host(host: str, symbol: str, yahoo_range: str, interval: str) -> dict:
    url = (
        f"https://{host}/v8/finance/chart/{quote(symbol, safe='')}"
        f"?range={yahoo_range}&interval={interval}"
    )
    req = urllib.request.Request(url, headers=_REQ_HEADERS)
    with urllib.request.urlopen(req, timeout=7) as resp:
        raw = json.loads(resp.read().decode("utf-8"))
    results = (raw.get("chart") or {}).get("result") or []
    if not results:
        raise ValueError(f"Empty Yahoo({host}) result")
    result = results[0]
    meta = result.get("meta") or {}
    timestamps = result.get("timestamp") or []
    q = ((result.get("indicators") or {}).get("quote") or [{}])[0]
    opens = q.get("open") or []
    highs = q.get("high") or []
    lows = q.get("low") or []
    closes = q.get("close") or []
    volumes = q.get("volume") or []
    raw_pts = []
    for idx, ts in enumerate(timestamps):
        close = closes[idx] if idx < len(closes) else None
        if ts is None or close is None:
            continue
        raw_pts.append(
            {
                "ts": ts,
                "open": opens[idx] if idx < len(opens) else None,
                "high": highs[idx] if idx < len(highs) else None,
                "low": lows[idx] if idx < len(lows) else None,
                "close": close,
                "volume": volumes[idx] if idx < len(volumes) else 0,
            }
        )
    points = enrich_ohlcv_points(raw_pts)
    if len(points) < 3:
        raise ValueError(f"Insufficient Yahoo({host}) points")
    rmp = meta.get("regularMarketPrice")
    return {
        "source": f"Yahoo Finance OHLCV ({host.split('.')[0]})",
        "currency": meta.get("currency"),
        "exchangeName": meta.get("exchangeName"),
        "regularMarketPrice": round(float(rmp), 4) if isinstance(rmp, (int, float)) else points[-1]["close"],
        "points": points,
    }


def _fetch_stooq_history(symbol: str, cfg: dict) -> dict:
    stooq_sym = STOOQ_HISTORY_MAP.get(symbol)
    if not stooq_sym:
        raise ValueError("No Stooq mapping")
    url = f"https://stooq.com/q/d/l/?s={quote(stooq_sym, safe='')}&i={cfg['stooq_interval']}"
    req = urllib.request.Request(url, headers=_REQ_HEADERS)
    with urllib.request.urlopen(req, timeout=8) as resp:
        text = resp.read().decode("utf-8", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=int(cfg["lookback_days"]))
    raw_pts = []
    for row in reader:
        date_str = (row.get("Date") or "").strip()
        if not date_str:
            continue
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if dt < cutoff_dt:
            continue
        raw_pts.append(
            {
                "ts": int(dt.timestamp()),
                "date": date_str,
                "open": row.get("Open"),
                "high": row.get("High"),
                "low": row.get("Low"),
                "close": row.get("Close"),
                "volume": row.get("Volume") or 0,
            }
        )
    points = enrich_ohlcv_points(raw_pts)
    if len(points) < 3:
        raise ValueError("Insufficient Stooq points")
    return {
        "source": "Stooq Daily/Weekly OHLCV",
        "currency": FX_CURRENCY_MAP.get(symbol, "USD"),
        "exchangeName": "Stooq",
        "regularMarketPrice": points[-1]["close"],
        "points": points,
    }


def _fetch_fred_history(symbol: str, cfg: dict) -> dict:
    fred_entry = FRED_HISTORY_MAP.get(symbol)
    if not fred_entry:
        raise ValueError("No FRED mapping")
    series_id, source_label = fred_entry
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={quote(series_id, safe='')}"
    req = urllib.request.Request(url, headers=_REQ_HEADERS)
    with urllib.request.urlopen(req, timeout=8) as resp:
        text = resp.read().decode("utf-8", errors="replace")
    reader = csv.reader(io.StringIO(text))
    header = next(reader, None)
    if not header or len(header) < 2:
        raise ValueError("Invalid FRED CSV")
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=int(cfg["lookback_days"]))
    daily_rows: list[tuple[datetime, str, float]] = []
    for row in reader:
        if len(row) < 2:
            continue
        date_str = row[0].strip()
        val_str = row[1].strip()
        if not date_str or not val_str or val_str == ".":
            continue
        try:
            dt = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            val = float(val_str)
        except ValueError:
            continue
        if dt < cutoff_dt or not math.isfinite(val) or val <= 0:
            continue
        daily_rows.append((dt, date_str, val))
    if len(daily_rows) < 3:
        raise ValueError("Insufficient FRED points")

    raw_pts: list[dict] = []
    if cfg["interval"] == "1wk" and len(daily_rows) > 90:
        buckets: dict[tuple[int, int], list[tuple[datetime, str, float]]] = {}
        for item in daily_rows:
            iso_cal = item[0].isocalendar()
            buckets.setdefault((iso_cal[0], iso_cal[1]), []).append(item)
        for key in sorted(buckets.keys()):
            grp = buckets[key]
            vals = [x[2] for x in grp]
            last_dt, last_date, last_val = grp[-1]
            raw_pts.append(
                {
                    "ts": int(last_dt.timestamp()),
                    "date": last_date,
                    "open": grp[0][2],
                    "high": max(vals),
                    "low": min(vals),
                    "close": last_val,
                    "volume": 0,
                }
            )
    else:
        for dt, date_str, val in daily_rows:
            raw_pts.append({"ts": int(dt.timestamp()), "date": date_str, "open": val, "high": val, "low": val, "close": val, "volume": 0})

    points = enrich_ohlcv_points(raw_pts)
    if len(points) < 3:
        raise ValueError("Insufficient enriched FRED points")
    return {
        "source": source_label,
        "currency": FX_CURRENCY_MAP.get(symbol, "USD"),
        "exchangeName": "FRED",
        "regularMarketPrice": points[-1]["close"],
        "points": points,
    }


def build_market_history_payload(symbol: str, range_key: str, force_fresh: bool = False) -> tuple[int, dict]:
    clean_symbol = symbol.strip()
    clean_range = (range_key or "1y").strip().lower()
    if clean_symbol not in ALLOWED_HISTORY_SYMBOLS:
        return 400, {"ok": False, "error": "Unsupported symbol"}
    if clean_range not in HISTORY_RANGE_MAP:
        clean_range = "1y"

    cache_key = (clean_symbol, clean_range)
    now_ts = time.monotonic()
    if not force_fresh:
        with _HISTORY_CACHE_LOCK:
            cached = _HISTORY_CACHE.get(cache_key)
            if cached and now_ts < cached[0]:
                return 200, cached[1]

    cfg = HISTORY_RANGE_MAP[clean_range]
    errors: list[str] = []
    fetched: dict | None = None

    if clean_symbol in BINANCE_HISTORY_MAP:
        try:
            fetched = _fetch_binance_history(clean_symbol, cfg)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Binance: {exc}")

    if fetched is None:
        for host in ("query1.finance.yahoo.com", "query2.finance.yahoo.com"):
            try:
                fetched = _fetch_yahoo_history_host(host, clean_symbol, cfg["yahoo_range"], cfg["interval"])
                break
            except Exception as exc:  # noqa: BLE001
                errors.append(f"{host}: {exc}")

    if fetched is None:
        try:
            fetched = _fetch_stooq_history(clean_symbol, cfg)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"Stooq: {exc}")

    if fetched is None and clean_symbol in BINANCE_PROXY_FALLBACK_MAP:
        pair, src_lbl = BINANCE_PROXY_FALLBACK_MAP[clean_symbol]
        try:
            fetched = _fetch_binance_history(clean_symbol, cfg, pair_override=pair, source_label=src_lbl)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"BinanceProxy: {exc}")

    if fetched is None and clean_symbol in FRED_HISTORY_MAP:
        try:
            fetched = _fetch_fred_history(clean_symbol, cfg)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"FRED: {exc}")

    if fetched is None:
        disk_store = _load_disk_history_cache()
        disk_hit = disk_store.get(f"{clean_symbol}|{clean_range}")
        if isinstance(disk_hit, dict) and disk_hit.get("points"):
            fallback_payload = dict(disk_hit)
            fallback_payload["source"] = "Cached OHLCV Snapshot"
            return 200, fallback_payload
        return 502, {"ok": False, "error": " | ".join(errors) or "All history providers failed"}

    pts = fetched["points"]
    max_bars = cfg.get("max_bars")
    if max_bars and len(pts) > int(max_bars):
        pts = pts[-int(max_bars):]
    volatility = compute_volatility_metrics(pts, cfg["interval"])
    payload = {
        "ok": True,
        "symbol": clean_symbol,
        "range": clean_range,
        "interval": cfg["interval"],
        "source": fetched["source"],
        "has_ohlc": True,
        "intraday": bool(cfg.get("intraday")),
        "currency": fetched.get("currency"),
        "exchangeName": fetched.get("exchangeName"),
        "regularMarketPrice": fetched.get("regularMarketPrice"),
        "volatility": volatility,
        "points": pts,
        "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    ttl = 15.0 if cfg.get("intraday") else 120.0
    with _HISTORY_CACHE_LOCK:
        _HISTORY_CACHE[cache_key] = (time.monotonic() + ttl, payload)
    if not cfg.get("intraday"):
        _save_disk_history_entry(clean_symbol, clean_range, payload)
    return 200, payload


def build_live_intel_payload(force_fresh: bool = False) -> dict:
    now_ts = time.monotonic()
    if not force_fresh:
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
    official_articles, _ = fetch_official_defense_feeds(timeout=6, per_feed_limit=6)
    embassy_articles, embassy_status, _ = fetch_multinational_embassy_alerts(timeout=6, per_feed_limit=8)
    tg_articles, _ = fetch_telegram_osint(channels=DEFAULT_TELEGRAM_CHANNELS[:3], timeout=6)
    hn_articles, _ = fetch_hn_cyber_incidents(timeout=5)
    trends_articles, _ = fetch_google_trends(geos=("US", "KR", "JP", "TW"), timeout=6)
    seismic_events, _ = fetch_usgs_seismic_events(timeout=6, url=USGS_DAY_GEOJSON_URL)
    prediction_markets, _ = fetch_polymarket_geopolitics(timeout=6)

    articles = (
        embassy_articles + official_articles + breaking_articles + def_articles + tg_articles + hn_articles + trends_articles
    )
    signals, _, _, _ = filter_and_score_articles(articles)
    official_sigs = [s for s in signals if s.get("channel") == "CH-05"][:14]
    other_sigs = [s for s in signals if s.get("channel") != "CH-05"][:31]
    fresh_signals = official_sigs + other_sigs
    trending_topics = extract_trending_topics(fresh_signals)
    live_crises = detect_live_crises(
        signals=fresh_signals,
        seismic_events=seismic_events,
    )

    payload = {
        "ok": True,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "local-intel",
        "scanned": len(articles),
        "fresh_signals": fresh_signals,
        "embassy_status": embassy_status,
        "trending_topics": trending_topics,
        "seismic_events": seismic_events,
        "prediction_markets": prediction_markets,
        "live_crises": live_crises,
    }
    with _INTEL_CACHE_LOCK:
        _INTEL_CACHE_STATE["payload"] = payload
        _INTEL_CACHE_STATE["expires_at"] = time.monotonic() + INTEL_CACHE_TTL_SECONDS
    return payload


def build_live_markets_payload(force_fresh: bool = False) -> dict:
    now_ts = time.monotonic()
    if not force_fresh:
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


_REPORTS_CACHE_LOCK = threading.Lock()
_REPORTS_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}
REPORTS_CACHE_TTL_SECONDS = 900.0


def build_live_reports_payload(force_fresh: bool = False) -> dict:
    now_ts = time.monotonic()
    if not force_fresh:
        with _REPORTS_CACHE_LOCK:
            cached = _REPORTS_CACHE_STATE.get("payload")
            if cached is not None and now_ts < float(_REPORTS_CACHE_STATE.get("expires_at", 0.0)):
                return cached  # type: ignore[return-value]

    reports, errors = fetch_think_tank_reports(timeout=8, per_feed_limit=6)
    payload = {
        "ok": bool(reports),
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "think-tank-rss",
        "count": len(reports),
        "errors": errors,
        "reports": reports,
    }
    if reports:
        with _REPORTS_CACHE_LOCK:
            _REPORTS_CACHE_STATE["payload"] = payload
            _REPORTS_CACHE_STATE["expires_at"] = time.monotonic() + REPORTS_CACHE_TTL_SECONDS
    return payload


def _load_ai_snapshot() -> dict:
    """Assemble freshest grounded snapshot (tension.json + cached live markets/reports) for Gemini AI."""
    snapshot: dict = {}
    tension_file = ROOT_DIR / "data" / "tension.json"
    if tension_file.exists():
        try:
            snapshot = json.loads(tension_file.read_text(encoding="utf-8"))
        except Exception:
            snapshot = {}
    with _CACHE_LOCK:
        mkt_payload = _CACHE_STATE.get("payload")
        if isinstance(mkt_payload, dict) and mkt_payload.get("quotes"):
            snapshot["market_tape"] = mkt_payload["quotes"]
    with _INTEL_CACHE_LOCK:
        intel_payload = _INTEL_CACHE_STATE.get("payload")
        if isinstance(intel_payload, dict):
            if intel_payload.get("fresh_signals"):
                fresh = list(intel_payload["fresh_signals"])
                snapshot["official_signals"] = [s for s in fresh if s.get("channel") == "CH-05"][:8]
                snapshot["live_signals"] = [s for s in fresh if s.get("channel") != "CH-05"][:12]
            if intel_payload.get("embassy_status"):
                snapshot["embassy_status"] = intel_payload["embassy_status"]
    with _REPORTS_CACHE_LOCK:
        rep_payload = _REPORTS_CACHE_STATE.get("payload")
        if isinstance(rep_payload, dict) and rep_payload.get("reports"):
            snapshot["reports"] = rep_payload["reports"]
    return snapshot


_SENSORS_CACHE_LOCK = threading.Lock()
_SENSORS_CACHE_STATE: dict[str, object] = {"expires_at": 0.0, "payload": None}
SENSORS_CACHE_TTL_SECONDS = 900.0


def build_live_sensors_payload(force_fresh: bool = False) -> dict:
    now_ts = time.monotonic()
    if not force_fresh:
        with _SENSORS_CACHE_LOCK:
            cached = _SENSORS_CACHE_STATE.get("payload")
            if cached is not None and now_ts < float(_SENSORS_CACHE_STATE.get("expires_at", 0.0)):
                return cached  # type: ignore[return-value]

    sensors, errors = fetch_physical_sensors(timeout=10)
    online = int((sensors.get("sensor_health") or {}).get("online", 0))
    payload = {
        "ok": online > 0,
        "updated_at": sensors.get("updated_at") or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "firms-ioda",
        "errors": errors,
        "physical_sensors": sensors,
    }
    if online > 0:
        with _SENSORS_CACHE_LOCK:
            _SENSORS_CACHE_STATE["payload"] = payload
            _SENSORS_CACHE_STATE["expires_at"] = time.monotonic() + SENSORS_CACHE_TTL_SECONDS
    return payload


class RealtimeEventBus:
    """Always-on in-process event bus powering /api/stream (SSE) and /api/live-flash."""

    def __init__(self, adsb_interval: float = 30.0, air_raid_interval: float = 20.0, telegram_poll: float = 20.0):
        self.adsb_interval = adsb_interval
        self.air_raid_interval = air_raid_interval
        self.telegram_poll = telegram_poll
        self._lock = threading.Lock()
        self._subscribers: list[queue.Queue] = []
        self._recent_flash: list[dict] = []
        self._adsb_state: dict = {"ok": False, "total_military": 0, "strategic_count": 0, "isr_count": 0, "theater_tanker_count": 0, "alert_level": "NORMAL", "notable": []}
        self._air_raid_state: dict = {"ok": False, "total_active_zones": 0, "ukraine": {"ok": False, "active_count": 0, "regions": []}, "israel": {"ok": False, "active_count": 0, "areas": []}}
        self._last_updated: str | None = None
        self._stop_event = threading.Event()
        self._started = False
        self._seen_sensor_keys: set[str] = set()
        self._telegram_watcher = TelegramRealtimeWatcher(
            on_event=self._on_telegram_flash,
            poll_interval=self.telegram_poll,
        )
        self._alert_bot = TelegramAlertDispatcher()

    def start(self) -> None:
        with self._lock:
            if self._started:
                return
            self._started = True
        self._telegram_watcher.start()
        threading.Thread(target=self._adsb_loop, name="flash-adsb", daemon=True).start()
        threading.Thread(target=self._air_raid_loop, name="flash-air-raid", daemon=True).start()

    def stop(self) -> None:
        self._stop_event.set()
        self._telegram_watcher.stop()

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=64)
        with self._lock:
            self._subscribers.append(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self._lock:
            if q in self._subscribers:
                self._subscribers.remove(q)

    def publish(self, event_type: str, data: dict) -> None:
        envelope = {"event": event_type, "data": data}
        with self._lock:
            subscribers = list(self._subscribers)
        for q in subscribers:
            try:
                q.put_nowait(envelope)
            except queue.Full:
                try:
                    q.get_nowait()
                    q.put_nowait(envelope)
                except queue.Empty:
                    pass

    def _record_flash(self, signal: dict) -> None:
        verified_list, _ = verify_signals([signal], physical_context=self.telemetry_payload())
        if not verified_list:
            return
        verified_sig = verified_list[0]
        with self._lock:
            self._recent_flash.insert(0, verified_sig)
            if len(self._recent_flash) > 30:
                self._recent_flash = self._recent_flash[:30]
            self._last_updated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.publish("flash", {"signal": verified_sig, "updated_at": self._last_updated})
        if self._alert_bot.should_dispatch(verified_sig):
            threading.Thread(target=self._alert_bot.dispatch, args=(verified_sig,), daemon=True).start()

    def _on_telegram_flash(self, signal: dict) -> None:
        self._record_flash(signal)

    def _emit_sensor_signals(self, signals: list[dict], source_tag: str) -> None:
        for sig in signals:
            key = f"{source_tag}:{sig.get('id') or sig.get('title', '')[:80]}"
            if key in self._seen_sensor_keys:
                continue
            self._seen_sensor_keys.add(key)
            if len(self._seen_sensor_keys) > 400:
                self._seen_sensor_keys.clear()
                self._seen_sensor_keys.add(key)
            enriched = dict(sig)
            enriched["flash"] = True
            enriched["transport"] = source_tag
            enriched["detected_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            self._record_flash(enriched)

    def _adsb_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                res = fetch_adsb_military(timeout=8)
                now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                with self._lock:
                    self._adsb_state = res
                    self._last_updated = now_iso
                if res.get("signals"):
                    self._emit_sensor_signals(res["signals"], "adsb_mil")
                self.publish("telemetry", self.telemetry_payload())
            except Exception:
                pass
            self._stop_event.wait(self.adsb_interval)

    def _air_raid_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                res = fetch_air_raid_alerts(timeout=6)
                now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                with self._lock:
                    self._air_raid_state = res
                    self._last_updated = now_iso
                if res.get("signals"):
                    self._emit_sensor_signals(res["signals"], "air_raid")
                self.publish("telemetry", self.telemetry_payload())
            except Exception:
                pass
            self._stop_event.wait(self.air_raid_interval)

    def telemetry_payload(self) -> dict:
        with self._lock:
            adsb = dict(self._adsb_state)
            air = dict(self._air_raid_state)
            updated_at = self._last_updated or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            subs = len(self._subscribers)
        return {
            "updated_at": updated_at,
            "subscribers": subs,
            "telegram": self._telegram_watcher.status(),
            "adsb_mil": {
                "ok": bool(adsb.get("ok")),
                "total_military": int(adsb.get("total_military", 0) or 0),
                "strategic_count": int(adsb.get("strategic_count", 0) or 0),
                "isr_count": int(adsb.get("isr_count", 0) or 0),
                "theater_tanker_count": int(adsb.get("theater_tanker_count", 0) or 0),
                "alert_level": str(adsb.get("alert_level") or "NORMAL"),
                "notable": (adsb.get("notable") or [])[:8],
                "error": adsb.get("error"),
            },
            "air_raid": {
                "ok": bool(air.get("ok")),
                "total_active_zones": int(air.get("total_active_zones", 0) or 0),
                "ukraine": air.get("ukraine", {"ok": False, "active_count": 0, "regions": []}),
                "israel": air.get("israel", {"ok": False, "active_count": 0, "areas": []}),
            },
        }

    def snapshot(self) -> dict:
        telemetry = self.telemetry_payload()
        with self._lock:
            recent = list(self._recent_flash)
        return {
            "ok": True,
            "source": "live-flash-bus",
            "updated_at": telemetry["updated_at"],
            "telemetry": telemetry,
            "recent_flash": recent,
        }


EVENT_BUS = RealtimeEventBus()
SERVER_STARTED_MONO = time.monotonic()
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "*")


def _start_snapshot_refresh_loop(interval_sec: int, stop_event: threading.Event) -> None:
    """Optionally refresh data/tension.json periodically inside the 24/7 worker."""
    if interval_sec < 60:
        return

    def _loop() -> None:
        while not stop_event.wait(interval_sec):
            try:
                subprocess.run(
                    [sys.executable, str(COLLECTOR_DIR / "collect.py")],
                    cwd=str(ROOT_DIR),
                    timeout=180,
                    check=False,
                )
            except Exception:
                pass

    threading.Thread(target=_loop, name="snapshot-refresh", daemon=True).start()


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


class LiveDevHandler(SimpleHTTPRequestHandler):
    _COMPRESSIBLE_EXTS = {".html", ".js", ".css", ".json", ".svg", ".txt", ".xml"}
    _STATIC_CACHE_LOCK = threading.Lock()
    _STATIC_GZ_CACHE: dict[str, tuple[int, int, str, bytes, bytes | None]] = {}

    def __init__(self, *args, **kwargs):
        self._custom_cache_control = False
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self) -> None:
        if self.path.startswith("/api/") or self.path.startswith("/healthz"):
            self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
            self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Cache-Control, If-None-Match")
        if not self._custom_cache_control and not self.path.startswith("/api/market-history") and not self.path.startswith("/api/stream"):
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def _send_bytes_optimized(
        self,
        status_code: int,
        body: bytes,
        content_type: str,
        cache_control: str = "no-cache",
        allow_etag: bool = True,
        precomputed_etag: str | None = None,
        precomputed_gz: bytes | None = None,
    ) -> None:
        self._custom_cache_control = True
        etag = precomputed_etag
        if allow_etag and status_code == 200:
            if not etag:
                digest = hashlib.sha1(body).hexdigest()[:16]
                etag = f'W/"{digest}"'
            inm = (self.headers.get("If-None-Match") or "").strip()
            if inm and (inm == etag or inm == "*"):
                self.send_response(304)
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", cache_control)
                self.send_header("Vary", "Accept-Encoding")
                self.end_headers()
                return

        accept_enc = (self.headers.get("Accept-Encoding") or "").lower()
        use_gzip = "gzip" in accept_enc and len(body) >= 1024
        if use_gzip:
            out = precomputed_gz if precomputed_gz is not None else gzip.compress(body, compresslevel=5)
        else:
            out = body

        self.send_response(status_code)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", cache_control)
        self.send_header("Vary", "Accept-Encoding")
        if etag:
            self.send_header("ETag", etag)
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def _serve_static_optimized(self, clean_path: str, params: dict) -> bool:
        rel = clean_path.lstrip("/") or "index.html"
        if rel.endswith("/"):
            rel += "index.html"
        try:
            target = (ROOT_DIR / rel).resolve()
            if not target.is_relative_to(ROOT_DIR.resolve()) or not target.is_file():
                return False
            st = target.stat()
        except Exception:
            return False

        ext = target.suffix.lower()
        if ext not in self._COMPRESSIBLE_EXTS:
            return False

        cache_key = str(target)
        cached = None
        with self._STATIC_CACHE_LOCK:
            entry = self._STATIC_GZ_CACHE.get(cache_key)
            if entry and entry[0] == st.st_mtime_ns and entry[1] == st.st_size:
                cached = entry

        if cached is not None:
            _, _, etag, body, gz_body = cached
        else:
            try:
                body = target.read_bytes()
            except OSError:
                return False
            if ext == ".css":
                try:
                    import re as _re
                    _txt = body.decode("utf-8")
                    _toks: list[str] = []
                    def _hold(m):
                        _toks.append(m.group(0))
                        return f"__T{len(_toks)-1}__"
                    _txt = _re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|url\([^)]*\)', _hold, _txt)
                    _txt = _re.sub(r"/\*[\s\S]*?\*/", "", _txt)
                    _txt = _re.sub(r"\s+", " ", _txt)
                    _txt = _re.sub(r"\s*([{}:;,>~])\s*", r"\1", _txt).replace(";}", "}").strip()
                    for _i, _t in enumerate(_toks):
                        _txt = _txt.replace(f"__T{_i}__", _t)
                    body = _txt.encode("utf-8")
                except Exception:
                    pass
            digest = hashlib.sha1(body).hexdigest()[:16]
            etag = f'W/"{digest}"'
            gz_body = gzip.compress(body, compresslevel=5) if len(body) >= 1024 else None
            with self._STATIC_CACHE_LOCK:
                if len(self._STATIC_GZ_CACHE) >= 64:
                    self._STATIC_GZ_CACHE.clear()
                self._STATIC_GZ_CACHE[cache_key] = (st.st_mtime_ns, st.st_size, etag, body, gz_body)

        ctype, _ = mimetypes.guess_type(str(target))
        if not ctype:
            ctype = "application/octet-stream"
        if ctype.startswith("text/") or ext in {".js", ".json", ".svg"}:
            if ext == ".js":
                ctype = "application/javascript; charset=utf-8"
            elif ext == ".json":
                ctype = "application/json; charset=utf-8"
            elif "charset=" not in ctype:
                ctype = f"{ctype}; charset=utf-8"

        is_versioned = bool(params.get("v")) and ext in {".js", ".css"}
        cache_ctrl = "public, max-age=31536000, immutable" if is_versioned else "no-cache"
        self._send_bytes_optimized(
            200,
            body,
            ctype,
            cache_control=cache_ctrl,
            allow_etag=True,
            precomputed_etag=etag,
            precomputed_gz=gz_body,
        )
        return True

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._custom_cache_control = True
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _handle_sse_stream(self) -> None:
        self._custom_cache_control = True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()

        sub_queue = EVENT_BUS.subscribe()
        try:
            init_payload = json.dumps(EVENT_BUS.snapshot(), ensure_ascii=False)
            self.wfile.write(f"event: snapshot\ndata: {init_payload}\n\n".encode("utf-8"))
            self.wfile.flush()
            while True:
                try:
                    item = sub_queue.get(timeout=15.0)
                    ev = item.get("event", "message")
                    data_str = json.dumps(item.get("data", {}), ensure_ascii=False)
                    self.wfile.write(f"event: {ev}\ndata: {data_str}\n\n".encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    hb = json.dumps({"ts": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")})
                    self.wfile.write(f"event: heartbeat\ndata: {hb}\n\n".encode("utf-8"))
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        finally:
            EVENT_BUS.unsubscribe(sub_queue)

    def do_GET(self) -> None:  # noqa: N802
        self._custom_cache_control = False
        parsed = urlparse(self.path)
        clean_path = parsed.path
        params = parse_qs(parsed.query)
        force_fresh = (params.get("fresh") or ["0"])[0] == "1"
        if clean_path == "/healthz":
            tel = EVENT_BUS.telemetry_payload()
            payload = {
                "ok": True,
                "service": "where-is-ww3-worker",
                "uptime_sec": round(time.monotonic() - SERVER_STARTED_MONO, 1),
                "subscribers": tel.get("subscribers", 0),
                "adsb_ok": bool(tel.get("adsb_mil", {}).get("ok")),
                "adsb_total": int(tel.get("adsb_mil", {}).get("total_military", 0)),
                "air_raid_ok": bool(tel.get("air_raid", {}).get("ok")),
                "telegram_mode": tel.get("telegram", {}).get("mode", "fast_poll"),
                "updated_at": tel.get("updated_at"),
            }
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200, body, "application/json; charset=utf-8", cache_control="no-store", allow_etag=False)
            return
        if clean_path == "/api/stream":
            self._handle_sse_stream()
            return
        if clean_path == "/api/live-flash":
            payload = EVENT_BUS.snapshot()
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200, body, "application/json; charset=utf-8", cache_control="no-cache", allow_etag=True)
            return
        if clean_path == "/api/live-markets":
            payload = build_live_markets_payload(force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200 if payload.get("ok") else 503, body, "application/json; charset=utf-8", cache_control="no-cache", allow_etag=not force_fresh)
            return
        if clean_path == "/api/live-intel":
            payload = build_live_intel_payload(force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200 if payload.get("ok") else 503, body, "application/json; charset=utf-8", cache_control="no-cache", allow_etag=not force_fresh)
            return
        if clean_path == "/api/live-reports":
            payload = build_live_reports_payload(force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200 if payload.get("ok") else 503, body, "application/json; charset=utf-8", cache_control="no-cache", allow_etag=not force_fresh)
            return
        if clean_path == "/api/live-sensors":
            payload = build_live_sensors_payload(force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200 if payload.get("ok") else 503, body, "application/json; charset=utf-8", cache_control="no-cache", allow_etag=not force_fresh)
            return
        if clean_path == "/api/market-history":
            sym = (params.get("symbol") or [""])[0]
            rng = (params.get("range") or ["1y"])[0]
            status_code, payload = build_market_history_payload(sym, rng, force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            is_intraday = rng.strip().lower() in ("1d", "7d")
            cache_ctrl = "no-store" if (force_fresh or is_intraday) else "public, max-age=60"
            self._send_bytes_optimized(status_code, body, "application/json; charset=utf-8", cache_control=cache_ctrl, allow_etag=not force_fresh)
            return
        if clean_path == "/api/ai/briefing":
            lang = (params.get("lang") or ["ko"])[0]
            snapshot = _load_ai_snapshot()
            payload = get_ai_briefing(snapshot, lang=lang, force_fresh=force_fresh)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self._send_bytes_optimized(200 if payload.get("ok") else 503, body, "application/json; charset=utf-8", cache_control="no-store", allow_etag=False)
            return
        if self._serve_static_optimized(clean_path, params):
            return
        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        clean_path = parsed.path
        if clean_path == "/api/ai/ask":
            try:
                content_len = min(16384, int(self.headers.get("Content-Length", "0") or "0"))
                raw_body = self.rfile.read(content_len) if content_len > 0 else b"{}"
                req_json = json.loads(raw_body.decode("utf-8", errors="replace") or "{}")
            except Exception:
                req_json = {}
            question = str(req_json.get("question") or "")
            lang = str(req_json.get("lang") or "ko")
            client_ip = self.client_address[0] if self.client_address else "127.0.0.1"
            snapshot = _load_ai_snapshot()
            status_code, payload = ask_ai_analyst(question, snapshot, lang=lang, client_ip=client_ip)
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_error(404, "Not Found")


def main() -> None:
    parser = argparse.ArgumentParser(description="Serve WHERE IS WW3? with 24/7 SSE push & live APIs.")
    parser.add_argument("--host", type=str, default=os.environ.get("HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "4173")))
    parser.add_argument(
        "--refresh-snapshot-sec",
        type=int,
        default=int(os.environ.get("SNAPSHOT_REFRESH_SECONDS", "0")),
        help="Optional periodic full data/tension.json refresh interval in seconds (0=disabled, e.g. 600).",
    )
    args = parser.parse_args()
    EVENT_BUS.start()
    snapshot_stop = threading.Event()
    if args.refresh_snapshot_sec >= 60 or os.environ.get("ENABLE_SNAPSHOT_LOOP") == "1":
        _start_snapshot_refresh_loop(max(60, args.refresh_snapshot_sec or 600), snapshot_stop)

    server = ReusableThreadingHTTPServer((args.host, args.port), LiveDevHandler)

    def _graceful_shutdown(signum, _frame):
        print(f"[LIVE] Received signal {signum}, shutting down gracefully...")
        snapshot_stop.set()
        EVENT_BUS.stop()
        threading.Thread(target=server.shutdown, daemon=True).start()

    for sig_name in ("SIGTERM", "SIGINT"):
        sig = getattr(signal, sig_name, None)
        if sig is not None:
            signal.signal(sig, _graceful_shutdown)

    tg_mode = EVENT_BUS.telemetry_payload().get("telegram", {}).get("mode", "fast_poll")
    print(
        f"[LIVE] Serving {ROOT_DIR} at http://{args.host}:{args.port} "
        f"(SSE /api/stream + /healthz + ADS-B mil + Air-Raid + Telegram:{tg_mode})"
    )
    try:
        server.serve_forever()
    finally:
        snapshot_stop.set()
        EVENT_BUS.stop()
        server.server_close()


if __name__ == "__main__":
    main()
