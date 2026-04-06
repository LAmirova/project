from __future__ import annotations
from aiogram import Router
from aiogram.filters import CommandStart
from aiogram.types import Message
from sqlalchemy.ext.asyncio import AsyncSession
from ..db.session import SessionLocal
from ..services.users import upsert_user
from ..services.subscriptions import get_active_until
from ..services.pricing import quote_price
from ..utils.keyboards import kb_home
from ..utils.texts import home_text

router = Router()

def parse_ref(start_param: str | None) -> int | None:
    if not start_param:
        return None
    # start=ref_123
    if start_param.startswith("ref_"):
        try:
            return int(start_param.split("_", 1)[1])
        except Exception:
            return None
    return None

@router.message(CommandStart(deep_link=True))
async def start_deeplink(message: Message, command: CommandStart):
    ref = parse_ref(command.args)
    async with SessionLocal() as session:
        await upsert_user(session, message.from_user.id, message.from_user.username, message.from_user.first_name, referrer_id=ref)
        au = await get_active_until(session, message.from_user.id)
        quote = quote_price(user_balance_rub=0, invitee_discount_available=False)  # only for home price display
        text = home_text(price=quote.base)
        await message.answer(text, reply_markup=kb_home(is_active=bool(au and au is not None)), parse_mode="HTML")

@router.message(CommandStart())
async def start(message: Message):
    async with SessionLocal() as session:
        await upsert_user(session, message.from_user.id, message.from_user.username, message.from_user.first_name, referrer_id=None)
        au = await get_active_until(session, message.from_user.id)
        quote = quote_price(user_balance_rub=0, invitee_discount_available=False)
        text = home_text(price=quote.base)
        await message.answer(text, reply_markup=kb_home(is_active=bool(au and au is not None)), parse_mode="HTML")
