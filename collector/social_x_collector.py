#!/usr/bin/env python3
"""
Background X (Twitter) OSINT Collector (Phase 2).

Designed to run on a schedule (e.g. GitHub Actions every 15-30 min) rather than
per-user page load so API spend stays predictable and capped.

Supported providers (auto-selected by environment variable):
  1. BLIPBIRD_API_KEY       -> paid advanced search, one page per query
     (charged for returned posts before local filtering or --max-per-query)
  2. TWITTERAPI_IO_API_KEY  -> legacy TwitterAPI.io configuration (retired)
  3. X_BEARER_TOKEN         -> https://api.x.com/2/tweets/search/recent
     (Official X API v2 pay-per-use, ~$0.005 per post read)

If no key is configured, exits 0 cleanly without modifying output.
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
DEFAULT_OUTPUT = ROOT_DIR / "data" / "social_x.json"

DEFAULT_QUERIES = [
    '(missile OR airstrike OR blockade OR "red sea" OR hormuz OR taiwan) -is:retweet -filter:retweets lang:en',
    '(NATO OR ceasefire OR mobilization OR warship OR nuclear) (iran OR israel OR ukraine OR russia OR korea OR china) -is:retweet -filter:retweets lang:en',
]

NOISE_TERMS = (
    "call of duty",
    "battlefield",
    "video game",
    "playstation",
    "xbox",
    "steam",
    "netflix",
    "trailer",
    "movie",
    "box office",
    "world war ii",
    "world war 2",
    "wwii",
    "1945",
    "airdrop crypto",
    "memecoin",
)


def _clean_text(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def _normalize_iso(raw: str | None) -> str:
    if not raw:
        return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    txt = str(raw).strip()
    try:
        if txt.endswith("Z"):
            dt = datetime.fromisoformat(txt.replace("Z", "+00:00"))
        else:
            dt = datetime.fromisoformat(txt)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        pass
    for fmt in ("%a %b %d %H:%M:%S %z %Y", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime(txt, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        except ValueError:
            continue
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _http_get_json(url: str, headers: dict[str, str], timeout: int = 12) -> dict:
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    for name, value in headers.items():
        req.add_unredirected_header(name, value)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
    return json.loads(raw)


def _is_noise(text: str) -> bool:
    low = text.lower()
    return any(term in low for term in NOISE_TERMS)


def _dedup_key(text: str) -> str:
    low = text.lower()
    low = re.sub(r"^(rt\s+@?[a-z0-9_.-]+:?\s*|breaking:\s*|\[breaking\]\s*)", "", low)
    low = re.sub(r"[^a-z0-9가-힣\s]", " ", low)
    low = re.sub(r"\s+", " ", low).strip()
    return low[:64]


def fetch_via_twitterapi_io(
    api_key: str, queries: list[str], max_per_query: int, *, blipbird: bool = False,
) -> list[dict]:
    host = "api.blipbird.com" if blipbird else "api.twitterapi.io"
    items: list[dict] = []
    for q in queries:
        qs = urllib.parse.urlencode({"query": q, "queryType": "Latest"})
        url = f"https://{host}/twitter/tweet/advanced_search?{qs}"
        data = _http_get_json(url, {"X-API-Key": api_key})
        if not isinstance(data, dict) or data.get("status") == "error" or not isinstance(data.get("tweets"), list):
            raise ValueError("X provider returned an invalid search page")
        tweets = data["tweets"]
        for tw in tweets[:max_per_query]:
            text = _clean_text(tw.get("text") or "")
            if len(text) < 20 or _is_noise(text):
                continue
            author = tw.get("author") or {}
            handle = author.get("userName") or author.get("username") or "x_user"
            tid = str(tw.get("id") or "").strip()
            tw_url = tw.get("url") or (
                f"https://x.com/{handle}/status/{tid}" if tid else f"https://x.com/{handle}"
            )
            items.append(
                {
                    "title": f"{text[:135]}..." if len(text) > 138 else text,
                    "url": tw_url,
                    "source_name": f"X · @{handle}",
                    "source_type": "x",
                    "published_at": _normalize_iso(tw.get("createdAt")),
                    "summary": text[:220],
                }
            )
    return items


def fetch_via_official_x(bearer_token: str, queries: list[str], max_per_query: int) -> list[dict]:
    items: list[dict] = []
    limit = max(10, min(100, max_per_query))
    for q in queries:
        clean_q = q.replace(" -filter:retweets", "")
        qs = urllib.parse.urlencode(
            {
                "query": clean_q,
                "max_results": str(limit),
                "tweet.fields": "created_at,author_id",
                "expansions": "author_id",
                "user.fields": "username",
            }
        )
        url = f"https://api.x.com/2/tweets/search/recent?{qs}"
        data = _http_get_json(url, {"Authorization": f"Bearer {bearer_token}"})
        users = {
            u.get("id"): u.get("username")
            for u in ((data.get("includes") or {}).get("users") or [])
            if u.get("id")
        }
        for tw in data.get("data") or []:
            text = _clean_text(tw.get("text") or "")
            if len(text) < 20 or _is_noise(text):
                continue
            handle = users.get(tw.get("author_id")) or "x_user"
            tid = str(tw.get("id") or "").strip()
            tw_url = f"https://x.com/{handle}/status/{tid}" if tid else f"https://x.com/{handle}"
            items.append(
                {
                    "title": f"{text[:135]}..." if len(text) > 138 else text,
                    "url": tw_url,
                    "source_name": f"X · @{handle}",
                    "source_type": "x",
                    "published_at": _normalize_iso(tw.get("created_at")),
                    "summary": text[:220],
                }
            )
    return items


def dedup_and_sort(items: list[dict], max_items: int = 40) -> list[dict]:
    seen_urls: set[str] = set()
    seen_prefixes: set[str] = set()
    out: list[dict] = []
    for it in items:
        url = str(it.get("url") or "").lower()
        key = _dedup_key(it.get("title") or "")
        if (url and url in seen_urls) or (key and key in seen_prefixes):
            continue
        if url:
            seen_urls.add(url)
        if key:
            seen_prefixes.add(key)
        out.append(it)
    out.sort(key=lambda x: str(x.get("published_at") or ""), reverse=True)
    return out[:max_items]


def write_atomic(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Collect X (Twitter) OSINT signals into JSON cache.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--max-per-query", type=int, default=15)
    parser.add_argument("--max-items", type=int, default=40)
    args = parser.parse_args()

    blipbird_key = os.environ.get("BLIPBIRD_API_KEY", "").strip()
    search_key = blipbird_key or os.environ.get("TWITTERAPI_IO_API_KEY", "").strip()
    x_bearer = os.environ.get("X_BEARER_TOKEN", "").strip()

    if not search_key and not x_bearer:
        print(
            "INFO: No X credentials configured. Skipping X collection.",
            file=sys.stderr,
        )
        return 0

    try:
        if search_key:
            provider = "blipbird" if blipbird_key else "twitterapi.io"
            raw_items = fetch_via_twitterapi_io(
                search_key, DEFAULT_QUERIES, args.max_per_query, blipbird=bool(blipbird_key),
            )
        else:
            provider = "x-api-v2"
            raw_items = fetch_via_official_x(x_bearer, DEFAULT_QUERIES, args.max_per_query)
    except urllib.error.HTTPError as exc:
        print(f"ERROR: X fetch HTTP {exc.code}: {exc.reason}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"ERROR: X fetch failed: {exc}", file=sys.stderr)
        return 1

    items = dedup_and_sort(raw_items, max_items=args.max_items)
    payload = {
        "ok": True,
        "provider": provider,
        "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }
    write_atomic(args.output, payload)
    print(f"OK: Saved {len(items)} X signals via {provider} -> {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
