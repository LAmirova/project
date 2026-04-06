from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional, Set

from fastapi import HTTPException
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Chat, ChatParticipant, ChatType, Item, ItemPhotoType, Message, User
from app.db.schemas import ChatParticipantResponse, ChatResponse, MessageCreate, MessageResponse
from app.services.realtime import publish_event


def user_display_name(user: User) -> str:
    pd = getattr(user, "passport_data", None)

    first = getattr(pd, "first_name", None) if pd is not None else None
    middle = getattr(pd, "middle_name", None) if pd is not None else None
    last = getattr(pd, "last_name", None) if pd is not None else None

    parts = [p.strip() for p in [first, middle] if p and p.strip()]
    if parts:
        return " ".join(parts)

    parts = [p.strip() for p in [first, last] if p and p.strip()]
    if parts:
        return " ".join(parts)

    return "Без имени"


def pick_item_cover(item: Optional[Item]) -> Optional[str]:
    if not item:
        return None

    photos = getattr(item, "photos", None) or []
    if not photos:
        return None

    main = next((p for p in photos if getattr(p, "is_main", False)), None)
    if main is not None:
        return getattr(main, "path", None)

    card = next((p for p in photos if getattr(p, "type", None) == ItemPhotoType.CARD), None)
    if card is not None:
        return getattr(card, "path", None)

    return getattr(photos[0], "path", None)


async def load_item_with_photos(db: AsyncSession, item_id: Optional[int]) -> Optional[Item]:
    if not item_id:
        return None
    res = await db.execute(select(Item).options(selectinload(Item.photos)).where(Item.id == item_id))
    return res.scalars().first()


async def chat_to_response(db: AsyncSession, chat: Chat, current_user: Optional[User] = None) -> ChatResponse:
    user_ids: Set[int] = {p.user_id for p in chat.participants}
    users_by_id: Dict[int, User] = {}

    if user_ids:
        res_users = await db.execute(
            select(User).options(selectinload(User.passport_data)).where(User.id.in_(user_ids))
        )
        users = res_users.scalars().all()
        users_by_id = {u.id: u for u in users}

    participants: List[ChatParticipantResponse] = []
    for p in chat.participants:
        u = users_by_id.get(p.user_id)
        if not u:
            raise HTTPException(status_code=404, detail="Участник чата не найден")
        participants.append(
            ChatParticipantResponse(
                user_id=p.user_id,
                phone=u.phone,
                is_active=p.is_active,
                joined_at=p.joined_at,
            )
        )

    companion_name: Optional[str] = None
    companion_user_id: Optional[int] = None
    companion_avatar_path: Optional[str] = None
    if current_user is not None and users_by_id:
        for uid, u in users_by_id.items():
            if uid == current_user.id:
                continue
            companion_user_id = uid
            companion_name = user_display_name(u)
            companion_avatar_path = getattr(u, "avatar_path", None)
            break

    last_msg: Optional[MessageResponse] = None
    if chat.messages:
        m = sorted(chat.messages, key=lambda x: x.sent_at or datetime.min)[-1]

        sender = users_by_id.get(m.sender_id)
        if sender is None:
            sender = await db.get(User, m.sender_id)
            if sender is None:
                raise HTTPException(status_code=404, detail="Отправитель не найден")

        last_msg = MessageResponse(
            id=m.id,
            chat_id=m.chat_id,
            sender_id=m.sender_id,
            content=m.content,
            type=m.type,
            sent_at=m.sent_at,
            is_read=m.is_read,
            sender_phone=sender.phone,
        )

    item_title: Optional[str] = None
    item_cover_path: Optional[str] = None
    if chat.item_id:
        item = await load_item_with_photos(db, chat.item_id)
        if item is not None:
            item_title = getattr(item, "title", None)
            item_cover_path = pick_item_cover(item)

    return ChatResponse(
        id=chat.id,
        type=chat.type,
        item_id=chat.item_id,
        item_title=item_title,
        item_cover_path=item_cover_path,
        created_at=chat.created_at,
        updated_at=chat.updated_at,
        participants=participants,
        last_message=last_msg,
        companion_name=companion_name,
        companion_user_id=companion_user_id,
        companion_avatar_path=companion_avatar_path,
    )


async def assert_chat_access(db: AsyncSession, chat_id: int, user_id: int) -> None:
    res = await db.execute(
        select(ChatParticipant).where(
            ChatParticipant.chat_id == chat_id,
            ChatParticipant.user_id == user_id,
        )
    )
    if not res.scalars().first():
        raise HTTPException(status_code=403, detail="Нет доступа к чату")


async def list_my_chats(db: AsyncSession, current_user: User) -> list[ChatResponse]:
    stmt = (
        select(Chat)
        .join(ChatParticipant)
        .where(ChatParticipant.user_id == current_user.id)
        .options(selectinload(Chat.participants), selectinload(Chat.messages))
        .order_by(desc(Chat.updated_at))
    )
    chats = (await db.execute(stmt)).scalars().unique().all()
    return [await chat_to_response(db, c, current_user) for c in chats]


async def start_chat(
    db: AsyncSession,
    current_user: User,
    *,
    other_user_id: Optional[int] = None,
    item_id: Optional[int] = None,
    support: bool = False,
) -> ChatResponse:
    if support:
        ctype = ChatType.SUPPORT
    elif other_user_id:
        ctype = ChatType.PRIVATE
    else:
        raise HTTPException(status_code=400, detail="Укажите support=True или other_user_id")

    chat = Chat(type=ctype, item_id=item_id)
    db.add(chat)
    await db.flush()

    db.add(ChatParticipant(chat_id=chat.id, user_id=current_user.id))
    if other_user_id:
        db.add(ChatParticipant(chat_id=chat.id, user_id=other_user_id))

    await db.flush()
    await db.refresh(chat, attribute_names=["participants", "messages"])
    return await chat_to_response(db, chat, current_user)


async def get_chat(db: AsyncSession, chat_id: int, current_user: User) -> ChatResponse:
    chat = await db.get(Chat, chat_id)
    if not chat:
        raise HTTPException(status_code=404, detail="Чат не найден")

    await assert_chat_access(db, chat_id, current_user.id)
    await db.refresh(chat, attribute_names=["participants", "messages"])
    return await chat_to_response(db, chat, current_user)


async def list_messages(db: AsyncSession, chat_id: int, current_user: User) -> list[MessageResponse]:
    await assert_chat_access(db, chat_id, current_user.id)

    stmt = (
        select(Message)
        .where(Message.chat_id == chat_id)
        .order_by(Message.sent_at)
        .options(selectinload(Message.sender))
    )
    msgs = (await db.execute(stmt)).scalars().all()

    out: List[MessageResponse] = []
    for m in msgs:
        sender = m.sender or await db.get(User, m.sender_id)
        if sender is None:
            raise HTTPException(status_code=404, detail="Отправитель не найден")

        out.append(
            MessageResponse(
                id=m.id,
                chat_id=m.chat_id,
                sender_id=m.sender_id,
                content=m.content,
                type=m.type,
                sent_at=m.sent_at,
                is_read=m.is_read,
                sender_phone=sender.phone,
            )
        )
    return out


async def send_message(
    db: AsyncSession,
    chat_id: int,
    payload: MessageCreate,
    current_user: User,
) -> MessageResponse:
    await assert_chat_access(db, chat_id, current_user.id)

    msg = Message(
        chat_id=chat_id,
        sender_id=current_user.id,
        content=payload.content,
        type=payload.type,
    )
    db.add(msg)

    chat = await db.get(Chat, chat_id)
    if chat:
        chat.updated_at = datetime.utcnow()

    await db.flush()
    await db.refresh(msg)

    resp = MessageResponse(
        id=msg.id,
        chat_id=msg.chat_id,
        sender_id=msg.sender_id,
        content=msg.content,
        type=msg.type,
        sent_at=msg.sent_at,
        is_read=msg.is_read,
        sender_phone=current_user.phone,
    )

    try:
        part_res = await db.execute(select(ChatParticipant.user_id).where(ChatParticipant.chat_id == chat_id))
        participant_ids = [uid for (uid,) in part_res.all()]
    except Exception:
        participant_ids = []

    to_user_ids = [uid for uid in participant_ids if uid != current_user.id]

    await publish_event(
        {
            "type": "chat_message",
            "chat_id": chat_id,
            "message": resp.model_dump(),
            "to_user_ids": to_user_ids,
        }
    )

    return resp
