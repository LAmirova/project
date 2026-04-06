from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.services.notification_stream import build_streaming_response
from app.services.notification_stream import get_current_user_from_access_token as get_current_user_from_access_token_service

router = APIRouter(prefix="/notifications", tags=["Notifications"])


async def get_current_user_from_access_token(
    access_token: str = Query(..., alias="access_token"),
    db: AsyncSession = Depends(get_db),
):
    return await get_current_user_from_access_token_service(access_token=access_token, db=db)


@router.get("/stream")
async def notifications_stream(user=Depends(get_current_user_from_access_token)):
    return build_streaming_response(user)
