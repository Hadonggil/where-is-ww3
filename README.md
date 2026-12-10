# WHERE IS WW3? — Global Outbreak Gauge (0% Peace → 100% WW3)

Real-time geopolitical escalation & outbreak thermometer (**0% Peace → 100% Formal World War III Declaration**), combining multi-channel intelligence collection, category-normalized war-risk markets, an interactive world map, 5-stage civilian survival guidance, a What-If scenario lab, and a login-free Reddit-style community forum.

## Architecture

- **Frontend (`index.html`, `styles.css`, `app.js`, `map.js`, `community.js`):** Static multi-tab SPA with EN/KO localization, Dark/Light themes, Top-3 Escalation Drivers strip (`WHY THE DIAL MOVED`), live Surging War Topics bar (`🔥 LIVE SURGE`), Threat-to-Prep Auto-Bridge (`#overview-threat-bridge` & 5-domain priority supply spotlighting/early-unlocking in `Survival Kit`), opt-in Browser Breaking Alerts (`Web Notification API` + in-app `.flash-alert-toast`), Always-On Situation Room polling (`/api/live-markets` 45s + `/api/live-intel` 120s Edge micro-caches + browser Binance 24/7 WebSocket for `BTC-USD` & `PAXG-USD` Weekend Gold), separated `War Markets` (`#tab-markets` with 14-day sparklines & CH-02 stress strip) and `5 Fronts` (`#tab-theaters` with 5 regional fronts & 4-channel telemetry weights), Leaflet + Esri ArcGIS map (`World Map` with Naval/CSG & live USGS Seismic/Nuclear Watch layers), 5-stage `Survival Kit` lowest-price finder, `What-If Lab` shareable URL scenarios, `Intel Feed`, and Supabase-backed `Community` forum + prediction polls (enforcing 45s post / 12s reply DB cooldowns, SHA-256 device-hash tag locking, 3-report auto-quarantine, and author self-delete).
- **Serverless Endpoints (`api/`):** `api/og.js` Open Graph card generator, `api/live-markets.js` Edge micro-cached (`s-maxage=45`) 13-asset market feed, and `api/live-intel.js` Edge micro-cached (`s-maxage=120`) breaking wire/OSINT/diplomatic/seismic/topic stream.
- **Collector Pipeline (`collector/`):** Zero-dependency Python collector (`collect.py`, `sources.py`, `scoring.py`, `supplies.py`) updating `data/tension.json`, `data/baseline.json`, and `data/supplies.json` via GitHub Actions (`.github/workflows/update-data.yml`).
  - **CH-01 Wire & News:** Major global wires (BBC, Al Jazeera, Guardian, DW World, NPR), 1H Breaking Google News (`when:1h`) + GDELT Doc API (with Reuters/AP Google News RSS fallback).
  - **CH-02 War-Risk Markets:** 13 live assets grouped by class (`energy`: Brent/WTI/NatGas, `food`: Wheat/Corn/DBA, `currency`: DXY/USD-KRW, `safe_haven`: Gold + 24/7 PAXG Gold, `defense`: ITA, `crypto`: 24/7 BTC, `volatility`: ^VIX) — category-averaged before weighting against a 30-day MAD baseline.
  - **CH-03 OSINT & Defense:** Defense RSS feeds, 5 Telegram OSINT preview channels, US State Dept Level-4 diplomatic alerts, HN Algolia cyber/subsea feed & USGS Seismic/Nuclear watch.
  - **CH-04 Public Attention:** YouTube defense channels & Google Trends search surges across 6 countries (`US`, `GB`, `DE`, `KR`, `JP`, `TW`, including hoarding radar).
- **Static Data (`data/`):** `tension.json`, `baseline.json`, `supplies.json`, and `military_power.json` (18 nations + 5 flashpoint zones).

## Local Development

```bash
# Run collector unit tests
python3 -m unittest discover -s collector -p "test_*.py" -v

# Run live data update (or --mock for offline fixture)
python3 collector/collect.py

# Serve locally with live /api/live-markets endpoint (45s cache)
python3 collector/dev_server.py --port 4173
```
