"""Physical telemetry sensors: NASA FIRMS satellite thermal hotspots & IODA internet outages."""

from __future__ import annotations

import csv
from datetime import datetime, timedelta, timezone
import io
import json
import os
from typing import Any
from urllib.error import HTTPError, URLError

FIRMS_GLOBAL_24H_CSV_URL = (
    "https://firms.modaps.eosdis.nasa.gov/data/active_fire/"
    "noaa-20-viirs-c2/Global/J1_VIIRS_C2_Global_24h.csv"
)

IODA_ALERTS_BASE_URL = "https://api.ioda.inetintel.cc.gatech.edu/v2/outages/alerts"

THEATER_BBOXES: tuple[dict[str, Any], ...] = (
    {
        "theater": "EU-EAST",
        "name": "Ukraine / Black Sea Corridor",
        "name_ko": "동유럽·흑해 전선",
        "lat_min": 44.3,
        "lat_max": 51.8,
        "lon_min": 30.0,
        "lon_max": 40.5,
    },
    {
        "theater": "ME-HORMUZ",
        "name": "Middle East / Persian Gulf",
        "name_ko": "중동·호르무즈 권역",
        "lat_min": 24.5,
        "lat_max": 35.5,
        "lon_min": 34.0,
        "lon_max": 57.5,
    },
    {
        "theater": "EA-TAIWAN",
        "name": "Taiwan Strait Corridor",
        "name_ko": "대만해협 권역",
        "lat_min": 21.8,
        "lat_max": 26.5,
        "lon_min": 117.5,
        "lon_max": 122.5,
    },
    {
        "theater": "KR-DMZ",
        "name": "Korean Peninsula / DMZ",
        "name_ko": "한반도·DMZ 권역",
        "lat_min": 37.5,
        "lat_max": 41.8,
        "lon_min": 124.5,
        "lon_max": 130.0,
    },
)

WATCH_COUNTRIES: dict[str, str] = {
    "UA": "EU-EAST",
    "RU": "EU-EAST",
    "PL": "EU-EAST",
    "EE": "EU-EAST",
    "LV": "EU-EAST",
    "LT": "EU-EAST",
    "IR": "ME-HORMUZ",
    "IL": "ME-HORMUZ",
    "LB": "ME-HORMUZ",
    "YE": "ME-HORMUZ",
    "IQ": "ME-HORMUZ",
    "SY": "ME-HORMUZ",
    "TW": "EA-TAIWAN",
    "CN": "EA-TAIWAN",
    "JP": "EA-TAIWAN",
    "PH": "EA-TAIWAN",
    "KR": "KR-DMZ",
    "KP": "KR-DMZ",
}


def parse_firms_csv(raw_csv: str, min_frp: float = 25.0, high_frp: float = 50.0) -> dict[str, Any]:
    by_theater: dict[str, dict[str, Any]] = {
        b["theater"]: {
            "theater": b["theater"],
            "name": b["name"],
            "name_ko": b["name_ko"],
            "count": 0,
            "high_frp_count": 0,
            "max_frp": 0.0,
            "status": "BASELINE",
        }
        for b in THEATER_BBOXES
    }

    reader = csv.DictReader(io.StringIO(raw_csv or ""))
    total_matched = 0
    total_high = 0

    for row in reader:
        try:
            lat = float(row.get("latitude") or 0)
            lon = float(row.get("longitude") or 0)
            frp = float(row.get("frp") or 0)
        except (TypeError, ValueError):
            continue
        conf = str(row.get("confidence") or "").strip().lower()
        if conf in ("l", "low") or frp < min_frp:
            continue

        for box in THEATER_BBOXES:
            if box["lat_min"] <= lat <= box["lat_max"] and box["lon_min"] <= lon <= box["lon_max"]:
                entry = by_theater[box["theater"]]
                entry["count"] += 1
                total_matched += 1
                if frp >= high_frp:
                    entry["high_frp_count"] += 1
                    total_high += 1
                if frp > entry["max_frp"]:
                    entry["max_frp"] = round(frp, 1)
                break

    alerts: list[dict[str, Any]] = []
    for code, entry in by_theater.items():
        if entry["high_frp_count"] >= 12:
            entry["status"] = "SURGE"
            alerts.append(entry)
        elif entry["high_frp_count"] >= 4:
            entry["status"] = "ELEVATED"
            alerts.append(entry)

    return {
        "ok": True,
        "source": "NASA FIRMS VIIRS 24H",
        "total_hotspots": total_matched,
        "total_high_frp": total_high,
        "by_theater": by_theater,
        "alerts": alerts,
    }


def fetch_firms_thermal_hotspots(timeout: int = 10) -> tuple[dict[str, Any], list[str]]:
    from sources import _http_get_text

    map_key = os.environ.get("FIRMS_MAP_KEY", "").strip()
    url = (
        f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{map_key}/VIIRS_NOAA20_NRT/world/1"
        if map_key
        else FIRMS_GLOBAL_24H_CSV_URL
    )
    try:
        raw = _http_get_text(url, timeout=timeout)
        return parse_firms_csv(raw), []
    except (HTTPError, URLError, TimeoutError, OSError, ValueError) as exc:
        return {
            "ok": False,
            "source": "NASA FIRMS VIIRS 24H",
            "total_hotspots": 0,
            "total_high_frp": 0,
            "by_theater": {},
            "alerts": [],
        }, [f"FIRMS: {exc}"]


def parse_ioda_alerts(payload: Any) -> dict[str, Any]:
    rows = payload.get("data") if isinstance(payload, dict) else payload
    if not isinstance(rows, list):
        rows = []

    alerts: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in rows:
        if not isinstance(item, dict):
            continue
        entity = item.get("entity") if isinstance(item.get("entity"), dict) else {}
        code = str(entity.get("code") or item.get("entityCode") or "").upper().strip()
        if code not in WATCH_COUNTRIES:
            continue
        level = str(item.get("level") or "").lower().strip()
        if level not in ("critical", "warning"):
            continue
        key = f"{code}:{level}"
        if key in seen:
            continue
        seen.add(key)
        ts = item.get("time")
        iso_time = ""
        if isinstance(ts, (int, float)) and ts > 0:
            iso_time = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        alerts.append(
            {
                "country_code": code,
                "country_name": str(entity.get("name") or code),
                "theater": WATCH_COUNTRIES[code],
                "level": level,
                "datasource": str(item.get("datasource") or "ioda"),
                "time": iso_time,
            }
        )

    alerts.sort(key=lambda x: (0 if x["level"] == "critical" else 1, x["country_code"]))
    return {
        "ok": True,
        "source": "IODA Internet Outage Monitor",
        "active_outages": len(alerts),
        "critical_count": sum(1 for a in alerts if a["level"] == "critical"),
        "alerts": alerts[:10],
    }


def fetch_ioda_internet_outages(timeout: int = 8) -> tuple[dict[str, Any], list[str]]:
    from sources import _http_get_text

    now_ts = int(datetime.now(timezone.utc).timestamp())
    from_ts = int((datetime.now(timezone.utc) - timedelta(hours=24)).timestamp())
    url = f"{IODA_ALERTS_BASE_URL}?from={from_ts}&until={now_ts}&entityType=country"
    try:
        raw = _http_get_text(url, timeout=timeout)
        data = json.loads(raw)
        return parse_ioda_alerts(data), []
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
        return {
            "ok": False,
            "source": "IODA Internet Outage Monitor",
            "active_outages": 0,
            "critical_count": 0,
            "alerts": [],
        }, [f"IODA: {exc}"]


def fetch_physical_sensors(timeout: int = 10) -> tuple[dict[str, Any], list[str]]:
    firms, firms_err = fetch_firms_thermal_hotspots(timeout=timeout)
    internet, ioda_err = fetch_ioda_internet_outages(timeout=min(timeout, 8))

    confirmed_theaters: set[str] = set()
    for a in firms.get("alerts") or []:
        if a.get("status") == "SURGE":
            confirmed_theaters.add(str(a["theater"]))
    for a in internet.get("alerts") or []:
        if a.get("level") == "critical":
            confirmed_theaters.add(str(a["theater"]))

    online = int(bool(firms.get("ok"))) + int(bool(internet.get("ok")))
    payload = {
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "firms": firms,
        "internet": internet,
        "confirmed_theaters": sorted(confirmed_theaters),
        "sensor_health": {"online": online, "total": 2},
    }
    return payload, firms_err + ioda_err


def get_mock_physical_sensors() -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "updated_at": now_iso,
        "firms": {
            "ok": True,
            "source": "NASA FIRMS VIIRS 24H",
            "total_hotspots": 18,
            "total_high_frp": 6,
            "by_theater": {
                "EU-EAST": {
                    "theater": "EU-EAST",
                    "name": "Ukraine / Black Sea Corridor",
                    "name_ko": "동유럽·흑해 전선",
                    "count": 12,
                    "high_frp_count": 5,
                    "max_frp": 84.2,
                    "status": "ELEVATED",
                }
            },
            "alerts": [
                {
                    "theater": "EU-EAST",
                    "name": "Ukraine / Black Sea Corridor",
                    "name_ko": "동유럽·흑해 전선",
                    "count": 12,
                    "high_frp_count": 5,
                    "max_frp": 84.2,
                    "status": "ELEVATED",
                }
            ],
        },
        "internet": {
            "ok": True,
            "source": "IODA Internet Outage Monitor",
            "active_outages": 1,
            "critical_count": 0,
            "alerts": [
                {
                    "country_code": "UA",
                    "country_name": "Ukraine",
                    "theater": "EU-EAST",
                    "level": "warning",
                    "datasource": "bgp",
                    "time": now_iso,
                }
            ],
        },
        "confirmed_theaters": [],
        "sensor_health": {"online": 2, "total": 2},
    }
