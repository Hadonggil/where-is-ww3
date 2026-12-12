#!/usr/bin/env python3
"""
Real-Time Telegram OSINT Streamer (Step 2).

Operates in two modes:
1. MTProto 1-second Push Mode (`mode = "mtproto"`):
   Active when `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` (and optional
   `TELEGRAM_STRING_SESSION` or local session) are configured and `telethon`
   is installed. Receives new channel messages within ~1 second.
2. Keyless Fast Public Poll Mode (`mode = "fast_poll"`):
   Zero-config fallback using public Telegram channel web previews every
   20 seconds, deduplicated and scored through `scoring.filter_and_score_articles`
   (including civilian/local-emergency noise filtering).
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import importlib.util
import os
import threading
from typing import Callable, Dict, List, Optional, Set

try:
    from .scoring import filter_and_score_articles
    from .sources import DEFAULT_TELEGRAM_CHANNELS, fetch_telegram_osint
except ImportError:
    from scoring import filter_and_score_articles
    from sources import DEFAULT_TELEGRAM_CHANNELS, fetch_telegram_osint

TG_SCHEME = "https"
TG_HOST = "t.me"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _build_tg_url(username: str, msg_id: str = "") -> str:
    base = f"{TG_SCHEME}://{TG_HOST}"
    if msg_id:
        return f"{base}/{username}/{msg_id}"
    return f"{base}/s/{username}"


def _signal_key(item: Dict) -> str:
    url = (item.get("url") or "").strip()
    if url:
        return url
    src = (item.get("source") or "").strip().lower()
    title = (item.get("title") or "").strip().lower()[:90]
    return f"{src}|{title}"


class TelegramRealtimeWatcher:
    """Watches OSINT Telegram channels and emits newly scored flash signals."""

    def __init__(
        self,
        on_event: Callable[[Dict], None],
        channels: Optional[List[str]] = None,
        poll_interval: float = 20.0,
    ) -> None:
        self.on_event = on_event
        self.channels = list(channels) if channels else list(DEFAULT_TELEGRAM_CHANNELS)
        self.poll_interval = max(10.0, float(poll_interval))
        self._stop_event = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self._seen_keys: Set[str] = set()
        self._seen_order: List[str] = []
        self._seeded = False
        self.mode = "idle"
        self.last_poll_at: Optional[str] = None
        self.events_emitted = 0
        self.last_error: Optional[str] = None

    @staticmethod
    def _can_use_mtproto() -> bool:
        api_id = (os.environ.get("TELEGRAM_API_ID") or "").strip()
        api_hash = (os.environ.get("TELEGRAM_API_HASH") or "").strip()
        if not (api_id.isdigit() and api_hash):
            return False
        return importlib.util.find_spec("telethon") is not None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        target = self._run_mtproto_or_fallback if self._can_use_mtproto() else self._run_fast_poll_loop
        self._thread = threading.Thread(
            target=target,
            name="telegram-realtime-watcher",
            daemon=True,
        )
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()

    def status(self) -> Dict:
        return {
            "mode": self.mode,
            "channels": len(self.channels),
            "poll_interval_sec": self.poll_interval if self.mode != "mtproto" else 1.0,
            "last_poll_at": self.last_poll_at,
            "events_emitted": self.events_emitted,
            "mtproto_configured": self._can_use_mtproto(),
            "last_error": self.last_error,
        }

    def _remember_key(self, key: str) -> None:
        if key in self._seen_keys:
            return
        self._seen_keys.add(key)
        self._seen_order.append(key)
        if len(self._seen_order) > 600:
            oldest = self._seen_order.pop(0)
            self._seen_keys.discard(oldest)

    def process_raw_items(self, raw_items: List[Any], *, is_initial_seed: bool = False) -> List[Dict]:
        """Score, filter noise, deduplicate, and emit genuinely new signals."""
        if not raw_items:
            return []
        from sources import ArticleSignal

        normalized: List[ArticleSignal] = []
        for item in raw_items:
            if isinstance(item, ArticleSignal):
                normalized.append(item)
            elif isinstance(item, dict):
                normalized.append(
                    ArticleSignal(
                        title=str(item.get("title") or "").strip(),
                        url=str(item.get("url") or "").strip(),
                        source_name=str(item.get("source_name") or item.get("source") or "Telegram OSINT"),
                        published_at=str(item.get("published_at") or _utc_now_iso()),
                        source_type=str(item.get("source_type") or "telegram"),
                        summary=str(item.get("summary") or ""),
                    )
                )
        if not normalized:
            return []
        scored, _, _, _ = filter_and_score_articles(normalized)
        emitted: List[Dict] = []
        now_iso = _utc_now_iso()
        for sig in scored:
            key = _signal_key(sig)
            if key in self._seen_keys:
                continue
            self._remember_key(key)
            if is_initial_seed:
                continue
            enriched = dict(sig)
            enriched["flash"] = True
            enriched["transport"] = self.mode
            enriched["detected_at"] = now_iso
            emitted.append(enriched)
            self.events_emitted += 1
            try:
                self.on_event(enriched)
            except Exception as exc:
                self.last_error = f"callback error: {exc}"
        return emitted

    def _poll_once(self) -> None:
        raw_items, _ = fetch_telegram_osint(channels=self.channels, timeout=6)
        self.last_poll_at = _utc_now_iso()
        if not self._seeded:
            # Seed seen keys on first pass so startup doesn't flood historical posts as breaking alerts
            self.process_raw_items(raw_items, is_initial_seed=True)
            self._seeded = True
            return
        self.process_raw_items(raw_items, is_initial_seed=False)

    def _run_fast_poll_loop(self) -> None:
        self.mode = "fast_poll"
        while not self._stop_event.is_set():
            try:
                self._poll_once()
                self.last_error = None
            except Exception as exc:
                self.last_error = str(exc)
            self._stop_event.wait(self.poll_interval)

    def _run_mtproto_or_fallback(self) -> None:
        try:
            asyncio.run(self._run_mtproto_async())
        except Exception as exc:
            self.last_error = f"MTProto unavailable ({exc}); falling back to fast_poll"
            if not self._stop_event.is_set():
                self._run_fast_poll_loop()

    async def _run_mtproto_async(self) -> None:
        from telethon import TelegramClient, events
        from telethon.sessions import StringSession

        api_id = int(os.environ["TELEGRAM_API_ID"].strip())
        api_hash = os.environ["TELEGRAM_API_HASH"].strip()
        string_session = (os.environ.get("TELEGRAM_STRING_SESSION") or "").strip()
        session_path = os.environ.get("TELEGRAM_SESSION_PATH", "collector/.telegram_osint")
        session = StringSession(string_session) if string_session else session_path

        client = TelegramClient(session, api_id, api_hash)
        await client.connect()
        if not await client.is_user_authorized():
            await client.disconnect()
            raise RuntimeError("Telegram session is not authorized (set TELEGRAM_STRING_SESSION)")

        self.mode = "mtproto"
        self.last_error = None
        self._seeded = True

        @client.on(events.NewMessage(chats=self.channels))
        async def _handler(event) -> None:
            text = (event.raw_text or "").strip()
            if len(text) < 12:
                return
            chat = await event.get_chat()
            username = getattr(chat, "username", None) or "telegram_osint"
            msg_id = str(getattr(event.message, "id", "") or "")
            first_line = text.splitlines()[0].strip()
            title = first_line[:200] if len(first_line) >= 12 else text[:200]
            published = (
                event.message.date.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
                if getattr(event.message, "date", None)
                else _utc_now_iso()
            )
            raw_item = {
                "title": title,
                "url": _build_tg_url(username, msg_id),
                "source": f"Telegram @{username}",
                "published": published,
                "channel": "telegram",
            }
            self.last_poll_at = _utc_now_iso()
            self.process_raw_items([raw_item], is_initial_seed=False)

        try:
            while not self._stop_event.is_set():
                await asyncio.sleep(1.0)
        finally:
            await client.disconnect()
