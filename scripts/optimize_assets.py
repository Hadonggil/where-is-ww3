#!/usr/bin/env python3
"""Zero-dependency asset auditor & production dist/ builder for WHERE IS WW3?."""

from __future__ import annotations

import argparse
import gzip
import json
from pathlib import Path
import re
import shutil

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

CORE_FILES = [
    "index.html",
    "styles.css",
    "score-engine.js",
    "app.js",
    "market-dossier.js",
    "map.js",
    "community.js",
]

DATA_FILES = [
    "data/baseline.json",
    "data/dynamic_crises.json",
    "data/market_dossiers.json",
    "data/market_history_cache.json",
    "data/military_power.json",
    "data/scoring_rubric.json",
    "data/supplies.json",
    "data/tension.json",
    "data/weapons_range.json",
]


def minify_css_safe(css: str) -> str:
    """Safely minify CSS while preserving strings, calc() spaces, and custom properties."""
    # Protect quoted strings and url(...) tokens
    tokens: list[str] = []

    def _hold(m: re.Match[str]) -> str:
        tokens.append(m.group(0))
        return f"__CSS_TOK_{len(tokens) - 1}__"

    protected = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|url\([^)]*\)', _hold, css)
    # Strip block comments
    protected = re.sub(r"/\*[\s\S]*?\*/", "", protected)
    # Collapse whitespace
    protected = re.sub(r"\s+", " ", protected)
    # Trim spaces around structural punctuation (keep spaces around + and - for calc())
    protected = re.sub(r"\s*([{}:;,>~])\s*", r"\1", protected)
    protected = protected.replace(";}", "}")
    protected = protected.strip()

    for idx, tok in enumerate(tokens):
        protected = protected.replace(f"__CSS_TOK_{idx}__", tok)
    return protected


def run_audit() -> None:
    print(f"{'Asset':36s} {'Raw KB':>9s} {'Min KB':>9s} {'Gzip KB':>9s} {'Saved':>8s}")
    print("-" * 76)
    tot_raw = tot_min = tot_gz = 0
    for rel in CORE_FILES + DATA_FILES:
        p = ROOT / rel
        if not p.exists():
            continue
        raw_b = p.read_bytes()
        if rel.endswith(".css"):
            min_b = minify_css_safe(raw_b.decode("utf-8")).encode("utf-8")
        elif rel.endswith(".json"):
            obj = json.loads(raw_b.decode("utf-8"))
            min_b = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        else:
            min_b = raw_b
        gz_b = gzip.compress(min_b, compresslevel=6)
        tot_raw += len(raw_b)
        tot_min += len(min_b)
        tot_gz += len(gz_b)
        saved = (1 - len(gz_b) / max(1, len(raw_b))) * 100
        print(f"{rel:36s} {len(raw_b)/1024:9.1f} {len(min_b)/1024:9.1f} {len(gz_b)/1024:9.1f} {saved:7.1f}%")
    print("-" * 76)
    tot_saved = (1 - tot_gz / max(1, tot_raw)) * 100
    print(f"{'TOTAL':36s} {tot_raw/1024:9.1f} {tot_min/1024:9.1f} {tot_gz/1024:9.1f} {tot_saved:7.1f}%")


def build_dist() -> None:
    if DIST.exists():
        shutil.rmtree(DIST)
    (DIST / "data").mkdir(parents=True, exist_ok=True)

    for rel in CORE_FILES:
        src = ROOT / rel
        if not src.exists():
            continue
        dst = DIST / rel
        raw_b = src.read_bytes()
        if rel.endswith(".css"):
            out_b = minify_css_safe(raw_b.decode("utf-8")).encode("utf-8")
        else:
            out_b = raw_b
        dst.write_bytes(out_b)
        if len(out_b) >= 1024:
            dst.with_name(dst.name + ".gz").write_bytes(gzip.compress(out_b, compresslevel=6))

    for rel in DATA_FILES:
        src = ROOT / rel
        if not src.exists():
            continue
        dst = DIST / rel
        obj = json.loads(src.read_text(encoding="utf-8"))
        out_b = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        dst.write_bytes(out_b)
        if len(out_b) >= 1024:
            dst.with_name(dst.name + ".gz").write_bytes(gzip.compress(out_b, compresslevel=6))

    print(f"DIST_BUILD_OK -> {DIST}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Audit and build optimized dist/ assets.")
    parser.add_argument("--audit-only", action="store_true", help="Print size report without writing dist/.")
    args = parser.parse_args()
    run_audit()
    if not args.audit_only:
        build_dist()


if __name__ == "__main__":
    main()
