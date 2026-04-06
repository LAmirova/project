from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.base import get_db
from app.db.models import User
from app.db.schemas import ChatResponse, MessageCreate, MessageResponse
from app.services.chat_service import get_chat as get_chat_service
from app.services.chat_service import list_messages as list_messages_service
from app.services.chat_service import list_my_chats as list_my_chats_service
from app.services.chat_service import send_message as send_message_service
from app.services.chat_service import start_chat as start_chat_service

router = APIRouter(prefix="/chats", tags=["Chats"])


@router.get("", response_model=List[ChatResponse])
async def list_my_chats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await list_my_chats_service(db, current_user)


@router.post("/start", response_model=ChatResponse)
async def start_chat(
    other_user_id: Optional[int] = None,
    item_id: Optional[int] = None,
    support: bool = False,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await start_chat_service(
        db,
        current_user,
        other_user_id=other_user_id,
        item_id=item_id,
        support=support,
    )


@router.get("/{chat_id}", response_model=ChatResponse)
async def get_chat(
    chat_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await get_chat_service(db, chat_id, current_user)


@router.get("/{chat_id}/messages", response_model=List[MessageResponse])
async def list_messages(
    chat_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await list_messages_service(db, chat_id, current_user)


@router.post("/{chat_id}/messages", response_model=MessageResponse)
async def send_message(
    chat_id: int,
    payload: MessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    return await send_message_service(db, chat_id, payload, current_user)
