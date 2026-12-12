"""1st-Tier Zero-Latency Flash Streams: ADS-B Military Aircraft & Air Raid Sirens.

Zero mandatory API keys. Uses public feeds with graceful timeout/geo-block fallbacks:
- ADS-B Military transponder stream (adsb.lol v2/mil)
- Ukraine Air Raid Siren status (ubilling public mirror)
- Israel Home Front Command Red Alert (oref.org.il)
"""

from __future__ import annotations

import json
import ssl
import urllib.error
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple


USER_AGENT = "WhereIsWW3-FlashWorker/1.0 (+https://whereisww3.local)"

ADSB_MIL_HOST = "api.adsb.lol"
ADSB_MIL_PATH = "/v2/mil"

UKRAINE_ALERTS_HOST = "ubilling.net.ua"
UKRAINE_ALERTS_PATH = "/aerialalerts/"

ISRAEL_OREF_HOST = "www.oref.org.il"
ISRAEL_OREF_PATH = "/WarningMessages/alert/alerts.json"

# Strategic / nuclear command & heavy bomber ICAO type codes
DOOMSDAY_TYPES = {"E4", "E4B", "E6", "E6B", "B52", "B52H", "B2", "B1", "B1B", "TU95", "TU160", "IL80"}
# Airborne ISR / Maritime Patrol / AWACS
ISR_TYPES = {"R135", "RC135", "RQ4", "E3", "E3TF", "E3CF", "P8", "P8A", "U2", "E8", "E8C", "GLF5", "G550", "E2", "E2D"}
# Aerial refueling tankers (surge indicator)
TANKER_TYPES = {"K35R", "K35E", "KC135", "KC46", "B762", "KC10", "DC10", "A332", "A330", "IL78"}

# Conflict theater bounding boxes: (min_lat, max_lat, min_lon, max_lon)
THEATER_BBOXES: Dict[str, Tuple[float, float, float, float]] = {
    "EU-EAST": (43.0, 56.5, 19.0, 42.0),       # Ukraine / Black Sea / Poland / Romania / Baltics
    "ME-HORMUZ": (22.0, 38.0, 32.0, 60.0),     # Levant / Red Sea / Persian Gulf / Iran
    "EA-TAIWAN": (18.0, 29.0, 115.0, 128.0),   # Taiwan Strait / East China Sea / Luzon
    "KR-DMZ": (33.0, 41.0, 123.5, 132.5),      # Korean Peninsula / Yellow Sea / East Sea
}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _http_get_text(
    host: str,
    path: str,
    timeout: int = 8,
    extra_headers: Optional[Dict[str, str]] = None,
) -> str:
    url = f"https://{host}{path}"
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/plain, */*",
    }
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, headers=headers)
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
        raw = resp.read()
    return raw.decode("utf-8-sig", errors="replace")


def _match_theater(lat: Optional[float], lon: Optional[float]) -> Optional[str]:
    if lat is None or lon is None:
        return None
    for name, (min_lat, max_lat, min_lon, max_lon) in THEATER_BBOXES.items():
        if min_lat <= lat <= max_lat and min_lon <= lon <= max_lon:
            return name
    return None


def _classify_aircraft(ac: Dict[str, Any]) -> Tuple[str, int]:
    """Return (category, priority_weight) for a military aircraft record."""
    ac_type = str(ac.get("t") or "").strip().upper()
    desc = str(ac.get("desc") or "").strip().upper()
    flight = str(ac.get("flight") or "").strip().upper()

    if ac_type in DOOMSDAY_TYPES or any(k in desc for k in ("E-4B", "E-6B", "B-52", "B-2", "B-1B", "NIGHTWATCH", "MERCURY")):
        return "STRATEGIC_NUCLEAR", 3
    if any(flight.startswith(p) for p in ("GORDO", "ORDER", "TITAN", "DOOM", "MYTEE")):
        return "STRATEGIC_NUCLEAR", 3
    if ac_type in ISR_TYPES or any(k in desc for k in ("RC-135", "GLOBAL HAWK", "POSEIDON", "SENTRY", "RIVET JOINT", "COBRA BALL", "FORTE")):
        return "ISR_RECON", 2
    if any(flight.startswith(p) for p in ("FORTE", "JAKE", "HOMER", "LAGR", "NATO", "REDEYE")):
        return "ISR_RECON", 2
    if ac_type in TANKER_TYPES or any(k in desc for k in ("STRATOTANKER", "PEGASUS", "TANKER", "MRTT")):
        return "TANKER", 1
    return "MIL_OTHER", 0


def parse_adsb_military(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Parse adsb.lol /v2/mil payload into structured tactical telemetry."""
    aircraft = payload.get("ac")
    if not isinstance(aircraft, list):
        aircraft = []

    total_mil = len(aircraft)
    strategic_planes: List[Dict[str, Any]] = []
    isr_planes: List[Dict[str, Any]] = []
    theater_tankers: List[Dict[str, Any]] = []
    theater_counts: Dict[str, int] = {k: 0 for k in THEATER_BBOXES}

    for ac in aircraft:
        if not isinstance(ac, dict):
            continue
        lat = ac.get("lat")
        lon = ac.get("lon")
        try:
            lat_f = float(lat) if lat is not None else None
            lon_f = float(lon) if lon is not None else None
        except (TypeError, ValueError):
            lat_f, lon_f = None, None

        theater = _match_theater(lat_f, lon_f)
        if theater:
            theater_counts[theater] += 1

        category, _ = _classify_aircraft(ac)
        if category == "MIL_OTHER":
            continue

        item = {
            "hex": str(ac.get("hex") or "").strip().upper(),
            "callsign": str(ac.get("flight") or "").strip().upper() or str(ac.get("r") or "MIL"),
            "type": str(ac.get("t") or "").strip().upper() or "MIL",
            "desc": str(ac.get("desc") or "").strip(),
            "category": category,
            "theater": theater or "GLOBAL",
            "lat": round(lat_f, 3) if lat_f is not None else None,
            "lon": round(lon_f, 3) if lon_f is not None else None,
            "alt_ft": ac.get("alt_baro") if isinstance(ac.get("alt_baro"), (int, float)) else None,
            "gs_kt": round(float(ac["gs"]), 1) if isinstance(ac.get("gs"), (int, float)) else None,
        }

        if category == "STRATEGIC_NUCLEAR":
            strategic_planes.append(item)
        elif category == "ISR_RECON":
            isr_planes.append(item)
        elif category == "TANKER" and theater is not None:
            theater_tankers.append(item)

    # Prioritize theater-active aircraft first
    strategic_planes.sort(key=lambda x: (0 if x["theater"] != "GLOBAL" else 1, x["callsign"]))
    isr_planes.sort(key=lambda x: (0 if x["theater"] != "GLOBAL" else 1, x["callsign"]))
    theater_tankers.sort(key=lambda x: (x["theater"], x["callsign"]))

    alert_level = "NORMAL"
    if len(strategic_planes) >= 2 or any(p["theater"] != "GLOBAL" for p in strategic_planes):
        alert_level = "HIGH"
    elif len(strategic_planes) >= 1 or len(theater_tankers) >= 6 or len(isr_planes) >= 8:
        alert_level = "ELEVATED"

    return {
        "ok": True,
        "source": "adsb.lol/v2/mil",
        "updated_at": _utc_now_iso(),
        "total_military": total_mil,
        "strategic_count": len(strategic_planes),
        "isr_count": len(isr_planes),
        "theater_tanker_count": len(theater_tankers),
        "theater_counts": theater_counts,
        "alert_level": alert_level,
        "notable": (strategic_planes[:6] + isr_planes[:6] + theater_tankers[:6])[:12],
    }


def fetch_adsb_military(timeout: int = 8) -> Dict[str, Any]:
    try:
        text = _http_get_text(ADSB_MIL_HOST, ADSB_MIL_PATH, timeout=timeout)
        payload = json.loads(text)
        return parse_adsb_military(payload)
    except Exception as exc:
        return {
            "ok": False,
            "source": "adsb.lol/v2/mil",
            "updated_at": _utc_now_iso(),
            "total_military": 0,
            "strategic_count": 0,
            "isr_count": 0,
            "theater_tanker_count": 0,
            "theater_counts": {k: 0 for k in THEATER_BBOXES},
            "alert_level": "UNKNOWN",
            "notable": [],
            "error": str(exc)[:140],
        }


def parse_ukraine_air_raid(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Parse ubilling.net.ua/aerialalerts/ JSON into active Ukrainian regions."""
    states = payload.get("states")
    if not isinstance(states, dict):
        return {"ok": False, "active_count": 0, "regions": [], "error": "invalid_payload"}

    active_regions: List[str] = []
    for region_name, info in states.items():
        if isinstance(info, dict) and bool(info.get("alertnow")):
            active_regions.append(str(region_name).strip())

    active_regions.sort()
    return {
        "ok": True,
        "active_count": len(active_regions),
        "regions": active_regions,
    }


def parse_israel_oref(raw_text: str) -> Dict[str, Any]:
    """Parse Israel Home Front Command alerts.json response."""
    cleaned = (raw_text or "").strip().lstrip("\ufeff").strip()
    if not cleaned:
        return {"ok": True, "active_count": 0, "title": "", "areas": []}

    data = json.loads(cleaned)
    if not isinstance(data, dict):
        return {"ok": True, "active_count": 0, "title": "", "areas": []}

    areas_raw = data.get("data") or []
    areas = [str(a).strip() for a in areas_raw if str(a).strip()]
    return {
        "ok": True,
        "active_count": len(areas),
        "title": str(data.get("title") or "").strip(),
        "category": str(data.get("cat") or "").strip(),
        "areas": areas,
    }


def fetch_air_raid_alerts(timeout: int = 6) -> Dict[str, Any]:
    """Fetch live air-raid siren status from Ukraine and Israel with graceful fallback."""
    ukraine: Dict[str, Any] = {"ok": False, "active_count": 0, "regions": []}
    israel: Dict[str, Any] = {"ok": False, "active_count": 0, "title": "", "areas": []}

    try:
        ua_text = _http_get_text(UKRAINE_ALERTS_HOST, UKRAINE_ALERTS_PATH, timeout=timeout)
        ukraine = parse_ukraine_air_raid(json.loads(ua_text))
    except Exception as exc:
        ukraine["error"] = str(exc)[:120]

    try:
        il_text = _http_get_text(
            ISRAEL_OREF_HOST,
            ISRAEL_OREF_PATH,
            timeout=timeout,
            extra_headers={
                "Referer": f"https://{ISRAEL_OREF_HOST}/",
                "X-Requested-With": "XMLHttpRequest",
            },
        )
        israel = parse_israel_oref(il_text)
    except Exception as exc:
        # Oref frequently geo-blocks non-Israeli IPs; degrade gracefully.
        israel["error"] = str(exc)[:120]

    total_active = int(ukraine.get("active_count", 0)) + int(israel.get("active_count", 0))
    return {
        "ok": bool(ukraine.get("ok") or israel.get("ok")),
        "updated_at": _utc_now_iso(),
        "total_active_zones": total_active,
        "ukraine": ukraine,
        "israel": israel,
    }


def fetch_flash_snapshot(timeout: int = 8) -> Dict[str, Any]:
    """Fetch combined 1st-tier tactical telemetry snapshot."""
    return {
        "updated_at": _utc_now_iso(),
        "adsb_mil": fetch_adsb_military(timeout=timeout),
        "air_raid": fetch_air_raid_alerts(timeout=min(timeout, 6)),
    }
