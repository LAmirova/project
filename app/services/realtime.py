# app/services/realtime.py
from __future__ import annotations

import asyncio
import json
from typing import Any, AsyncGenerator, Dict, Set

# Все активные подписчики (по одному Queue на подключение)
_subscribers: Set[asyncio.Queue[str]] = set()
_subscribers_lock = asyncio.Lock()

# keepalive, чтобы соединение не “засыпало” на проксях
_KEEPALIVE_INTERVAL_SEC = 20


def _to_sse_data(payload: Dict[str, Any]) -> str:
    # default=str чтобы datetime и прочие типы не падали на json.dumps
    return f"data: {json.dumps(payload, ensure_ascii=False, default=str)}\n\n"


async def publish_event(payload: Dict[str, Any]) -> None:
    """
    Публикует событие всем подписчикам.
    """
    chunk = _to_sse_data(payload)

    async with _subscribers_lock:
        queues = list(_subscribers)

    # не держим lock во время put (чтобы не блокировать event_stream)
    for q in queues:
        try:
            q.put_nowait(chunk)
        except Exception:
            # если очередь умерла/переполнена — игнорируем
            pass


async def event_stream() -> AsyncGenerator[str, None]:
    """
    Async generator для SSE: каждый клиент получает свою очередь.
    """
    q: asyncio.Queue[str] = asyncio.Queue(maxsize=200)

    async with _subscribers_lock:
        _subscribers.add(q)

    try:
        # Сразу “пинг”, чтобы клиент понял, что канал жив
        yield ": connected\n\n"

        while True:
            try:
                chunk = await asyncio.wait_for(q.get(), timeout=_KEEPALIVE_INTERVAL_SEC)
                yield chunk
            except asyncio.TimeoutError:
                # keepalive comment
                yield ": keepalive\n\n"
    finally:
        async with _subscribers_lock:
            _subscribers.discard(q)
