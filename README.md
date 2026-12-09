# WHERE IS WW3? — Live Global Escalation Gauge & War Room

Global English-first (`EN` / `KO`) conflict friction tracker combining a CNN Fear & Greed–style analog dial, Doomsday countdown, 80-item multi-channel OSINT/defense/market feed, interactive What-If simulator, and a live **Supabase Realtime War Room & Prediction Arena**.

## Directory Structure

```text
where-is-ww3/
├── index.html                        # Analog dial hero, War Room, Live Intel Feed, What-If Lab
├── styles.css                        # Dark (default) & Light themes, responsive grids
├── app.js                            # Gauge physics, EN/KO i18n, What-If URL sharing, 1200x630 PNG card export
├── community.js                      # Supabase Realtime Crowd Panic, YES/NO Prediction Arena & Situation Room
├── api/
│   └── og.js                         # Vercel Edge dynamic Open Graph preview card (@vercel/og)
├── data/
│   ├── tension.json                  # Latest composite score, market tape, 5 flashpoints, 80 signals
│   └── baseline.json                 # 30-day rolling median/MAD normalization window
├── collector/                        # 25+ parallel global feeds (pure Python 3.11+ stdlib)
│   ├── collect.py                    # CLI entrypoint (--mock / --dry-run)
│   ├── sources.py                    # Wire, Google News, Defense Press, 5 OSINT Telegrams, YouTube, Trends, Markets
│   ├── scoring.py                    # Noise blocklist, event clustering, rolling 80-item archive, 0-100 scoring
│   ├── test_collector.py             # Unit test suite
│   └── requirements.txt
├── supabase/
│   └── migrations/                   # Reproducible Postgres DDL, RLS policies & security_invoker views
├── .github/
│   ├── ISSUE_TEMPLATE/scenario_proposal.yml
│   └── workflows/update-data.yml     # 3-hour automated collector & commit workflow
├── package.json                      # Pinned @supabase/supabase-js & @vercel/og versions
└── vercel.json                       # Cache-Control headers for /data/*
```

## Local Preview

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`.

## Collector & Tests

```bash
python3 -m unittest discover -s collector -p "test_*.py" -v
python3 collector/collect.py --mock --dry-run
python3 collector/collect.py
```
