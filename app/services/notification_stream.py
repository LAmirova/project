from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User
from app.services.access_tokens import AccessTokenError, get_token_subject
from app.services.auth_helpers import get_user_by_phone
from app.services.realtime import event_stream
from app.services.token_blacklist import is_token_blacklisted


async def get_current_user_from_access_token(access_token: str, db: AsyncSession) -> User:
    if await is_token_blacklisted(access_token):
        raise HTTPException(status_code=401, detail="Invalid token")

    try:
        phone = get_token_subject(access_token)
    except AccessTokenError as exc:
        raise HTTPException(status_code=401, detail="Invalid token") from exc

    user = await get_user_by_phone(db, phone)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    return user


def extract_event_json(chunk: str) -> Optional[dict[str, Any]]:
    if not isinstance(chunk, str) or not chunk.startswith("data:"):
        return None

    raw = chunk[len("data:") :].lstrip().strip()
    if not raw:
        return None

    try:
        return json.loads(raw)
    except Exception:
        return None


def user_can_receive_event(event: dict[str, Any], user_id: int) -> bool:
    to_user_ids = event.get("to_user_ids")
    if isinstance(to_user_ids, list) and to_user_ids:
        return user_id in to_user_ids
    return True


def build_streaming_response(user: User) -> StreamingResponse:
    async def gen():
        async for chunk in event_stream():
            event = extract_event_json(chunk)
            if event is not None and not user_can_receive_event(event, user.id):
                continue
            yield chunk

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
