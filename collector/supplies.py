"""Civilian survival supply hoarding-signal detection and optional official Naver lowest-price refresh."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
import json
import os
from typing import Any
from urllib.parse import quote
from urllib.request import Request, urlopen

from scoring import _contains_term, is_noise
from sources import ArticleSignal

HOARDING_TERMS: tuple[str, ...] = (
    "비상식량",
    "전투식량",
    "방독면",
    "사재기",
    "민방위 대피소",
    "emergency rations",
    "emergency food",
    "gas mask",
    "potassium iodide",
    "iodine tablets",
    "fallout shelter",
    "bunker",
)


def detect_hoarding_signal(articles: list[ArticleSignal]) -> dict[str, Any]:
    """Detect panic-buying / prepper hoarding surges across non-noise articles."""
    hit_count = 0
    matched_terms: list[str] = []
    seen_terms: set[str] = set()

    for art in articles:
        combined = f"{art.title} {art.summary}".strip()
        if not combined or is_noise(combined):
            continue
        lower = combined.lower()
        article_matched = [term for term in HOARDING_TERMS if _contains_term(lower, term)]
        if article_matched:
            hit_count += 1
            for term in article_matched:
                if term not in seen_terms:
                    seen_terms.add(term)
                    matched_terms.append(term)

    if hit_count >= 3:
        status = "SURGE"
        note_en = (
            f"Panic-buying chatter detected across {hit_count} verified signals ({', '.join(matched_terms[:4])}). "
            "Verify supply essentials early before retail stockout."
        )
        note_ko = (
            f"수집된 {hit_count}개 신호에서 비상물자·사재기 검색 급등({', '.join(matched_terms[:4])})이 포착되었습니다. "
            "품절 전 필요 품목만 차분히 점검하세요."
        )
    elif hit_count >= 1:
        status = "WATCH"
        note_en = (
            f"Isolated civil-prep signals ({hit_count} mention(s): {', '.join(matched_terms[:3])}); "
            "normal retail availability remains stable."
        )
        note_ko = (
            f"일부 비상물자 관심 신호({hit_count}건: {', '.join(matched_terms[:3])})가 보이나 "
            "시중 재고는 대체로 안정적입니다."
        )
    else:
        status = "CALM"
        note_en = (
            "No panic-buying surge detected across monitored feeds — "
            "ideal time to prepare peacetime baseline essentials calmly."
        )
        note_ko = (
            "현재 시장 내 비상식량·방독면 사재기 급등 징후는 없습니다(CALM). "
            "패닉 없이 평시 기본 품목을 차분히 점검하기 좋은 시점입니다."
        )

    return {
        "status": status,
        "hit_count": hit_count,
        "matched_terms": matched_terms[:6],
        "note_en": note_en,
        "note_ko": note_ko,
    }


def parse_naver_shop_lowest(raw_json: dict[str, Any], ref_krw: int) -> dict[str, Any] | None:
    """Extract lowest valid Naver Shopping price filtering out low-price accessory bait."""
    items = raw_json.get("items") or []
    if not items or ref_krw <= 0:
        return None

    low_floor = int(ref_krw * 0.35)
    high_ceil = int(ref_krw * 3.5)
    candidates: list[tuple[int, dict[str, Any]]] = []

    for row in items:
        try:
            lprice = int(row.get("lprice", 0))
        except (TypeError, ValueError):
            continue
        if low_floor <= lprice <= high_ceil:
            candidates.append((lprice, row))

    if not candidates:
        return None

    best_price, best_row = min(candidates, key=lambda pair: pair[0])
    mall_name = str(best_row.get("mallName") or "Naver Shopping").strip()
    link = str(best_row.get("link") or "").strip()
    return {
        "live_krw": best_price,
        "live_mall_ko": mall_name,
        "live_url_ko": link,
    }


def fetch_naver_lowest_optional(
    query_ko: str,
    ref_krw: int,
    client_id: str,
    client_secret: str,
) -> dict[str, Any] | None:
    """Query official Naver Shopping Search Open API sorted by ascending price."""
    if not client_id or not client_secret or not query_ko:
        return None
    url = f"https://openapi.naver.com/v1/search/shop.json?query={quote(query_ko)}&display=10&sort=asc"
    req = Request(
        url,
        headers={
            "X-Naver-Client-Id": client_id,
            "X-Naver-Client-Secret": client_secret,
            "User-Agent": "WhereIsWW3-SupplyTracker/1.0",
        },
    )
    try:
        with urlopen(req, timeout=6) as resp:
            raw_json = json.loads(resp.read().decode("utf-8"))
        return parse_naver_shop_lowest(raw_json, ref_krw=ref_krw)
    except Exception:
        return None


def update_supplies_payload(
    existing_supplies: dict[str, Any],
    articles: list[ArticleSignal],
    mock: bool = False,
) -> dict[str, Any]:
    """Update hoarding_signal and refresh live Naver lowest prices when official API credentials exist."""
    payload = deepcopy(existing_supplies)
    payload["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload["hoarding_signal"] = detect_hoarding_signal(articles)

    client_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
    client_secret = os.environ.get("NAVER_CLIENT_SECRET", "").strip()

    live_updated = 0
    if not mock and client_id and client_secret:
        for item in payload.get("items", []):
            res = fetch_naver_lowest_optional(
                query_ko=str(item.get("query_ko") or ""),
                ref_krw=int(item.get("ref_krw") or 0),
                client_id=client_id,
                client_secret=client_secret,
            )
            if res:
                item["live_krw"] = res["live_krw"]
                item["live_mall_ko"] = res["live_mall_ko"]
                if res["live_url_ko"]:
                    item["live_url_ko"] = res["live_url_ko"]
                live_updated += 1

    if live_updated > 0:
        payload["price_source"] = "naver_openapi"
    elif not payload.get("price_source"):
        payload["price_source"] = "reference_benchmark"

    return payload
