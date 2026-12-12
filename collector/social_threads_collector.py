#!/usr/bin/env python3
"""
Background Meta Threads OSINT Collector (Phase 3).

Uses Meta's official Threads API keyword search endpoint:
  GET https://graph.threads.com/v1.0/keyword_search
Requires an approved `threads_keyword_search` token in `THREADS_ACCESS_TOKEN`.
If not configured, exits 0 cleanly without modifying output.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT_DIR / "data" / "social_threads.json"

DEFAULT_KEYWORDS = ["airstrike", "missile", "Taiwan Strait", "Hormuz", "NATO", "ceasefire"]
THREADS_API_BASE = "https://graph.threads.com/v1.0/keyword_search"


def _clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def _normalize_iso(raw: str | None) -> str:
    if not raw:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    txt = str(raw).strip()
    try:
        dt = datetime.fromisoformat(txt.replace("Z", "+00:00").replace("+0000", "+00:00"))
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def fetch_threads_signals(token: str, keywords: list[str], limit_per_kw: int = 15) -> list[dict]:
    items: list[dict] = []
    seen: set[str] = set()
    for kw in keywords:
        qs = urllib.parse.urlencode(
            {
                "q": kw,
                "search_type": "RECENT",
                "fields": "id,text,media_type,permalink,timestamp,username",
                "limit": str(max(1, min(100, limit_per_kw))),
                "access_token": token,
            }
        )
        req = urllib.request.Request(f"{THREADS_API_BASE}?{qs}", headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
        for post in data.get("data") or []:
            text = _clean_text(post.get("text") or "")
            if len(text) < 20:
                continue
            permalink = str(post.get("permalink") or "").strip()
            pid = str(post.get("id") or "").strip()
            key = permalink.lower() or pid or text[:60].lower()
            if key in seen:
                continue
            seen.add(key)
            username = post.get("username") or "threads"
            items.append(
                {
                    "title": f"{text[:135]}..." if len(text) > 138 else text,
                    "url": permalink or f"https://www.threads.com/@{username}",
                    "source_name": f"Threads · @{username}",
                    "source_type": "threads",
                    "published_at": _normalize_iso(post.get("timestamp")),
                    "summary": text[:220],
                }
            )
    items.sort(key=lambda x: str(x.get("published_at") or ""), reverse=True)
    return items[:40]


def write_atomic(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Collect Threads OSINT signals into JSON cache.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--limit", type=int, default=15)
    args = parser.parse_args()

    token = os.environ.get("THREADS_ACCESS_TOKEN", "").strip()
    if not token:
        print("INFO: THREADS_ACCESS_TOKEN is not set. Skipping Threads collection.", file=sys.stderr)
        return 0

    try:
        items = fetch_threads_signals(token, DEFAULT_KEYWORDS, args.limit)
    except urllib.error.HTTPError as exc:
        print(f"ERROR: Threads API HTTP {exc.code}: {exc.reason}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"ERROR: Threads fetch failed: {exc}", file=sys.stderr)
        return 1

    payload = {
        "ok": True,
        "provider": "threads-graph-api",
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }
    write_atomic(args.output, payload)
    print(f"OK: Saved {len(items)} Threads signals -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
