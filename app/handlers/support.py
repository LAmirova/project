from __future__ import annotations
from aiogram import Router
from aiogram.filters import Command
from aiogram.types import Message
from ..config import settings

router = Router()

# Simple support: tells to contact username
@router.message(Command("support"))
async def support(message: Message):
    await message.answer(
        f"💬 Поддержка: {settings.SUPPORT_USERNAME}\n"
        "Напишите туда, и мы поможем."
    )
