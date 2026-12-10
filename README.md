# WHERE IS WW3? — Global Outbreak Gauge (0% Peace → 100% WW3)

Real-time geopolitical escalation & outbreak thermometer (**0% Peace → 100% Formal World War III Declaration**), combining multi-channel intelligence collection, category-normalized war-risk markets, an interactive world map, 5-stage civilian survival guidance, a What-If scenario lab, and a login-free Reddit-style community forum.

## Architecture

- **Frontend (`index.html`, `styles.css`, `app.js`, `map.js`, `community.js`):** Static multi-tab SPA with EN/KO localization, Dark/Light themes, Top-3 Escalation Drivers strip (`WHY THE DIAL MOVED`), 14-day sparklines on 12 `War Markets` + 5 Regional Flashpoints, Leaflet + Esri ArcGIS map (`World Map` with Naval/CSG & live USGS Seismic/Nuclear Watch layers), 5-stage `Survival Kit` lowest-price finder, `What-If Lab` shareable URL scenarios, `Intel Feed`, and Supabase-backed `Community` forum + prediction polls (enforcing 45s post / 12s reply DB cooldowns, SHA-256 device-hash tag locking, 3-report auto-quarantine, and author self-delete).
- **OG Image Endpoint (`api/og.js`):** Vercel Serverless SVG/PNG Open Graph card generator for social sharing.
- **Collector Pipeline (`collector/`):** Zero-dependency Python collector (`collect.py`, `sources.py`, `scoring.py`, `supplies.py`) updating `data/tension.json`, `data/baseline.json`, and `data/supplies.json` via GitHub Actions (`.github/workflows/update-data.yml`).
  - **CH-01 Wire & News:** Major global wires (BBC, Al Jazeera, Guardian, DW World, NPR) + GDELT Doc API (with Reuters/AP Google News RSS fallback).
  - **CH-02 War-Risk Markets:** 12 live assets grouped by class (`energy`: Brent/WTI/NatGas, `food`: Wheat/Corn/DBA, `currency`: DXY/USD-KRW, `safe_haven`: Gold, `defense`: ITA, `crypto`: 24/7 BTC, `volatility`: ^VIX) — category-averaged before weighting against a 30-day MAD baseline.
  - **CH-03 OSINT & Defense:** Defense RSS feeds, 5 Telegram OSINT preview channels & USGS Seismic/Nuclear watch (`2.5_week.geojson`).
  - **CH-04 Public Attention:** YouTube defense channels & Google Trends search surges (including hoarding radar).
- **Static Data (`data/`):** `tension.json`, `baseline.json`, `supplies.json`, and `military_power.json` (18 nations + 5 flashpoint zones).

## Local Development

```bash
# Run collector unit tests
python3 -m unittest discover -s collector -p "test_*.py" -v

# Run live data update (or --mock for offline fixture)
python3 collector/collect.py

# Serve locally
python3 -m http.server 4173
```
