from __future__ import annotations

import asyncio
import contextlib
import logging
from typing import Optional

from aiogram import Bot, Dispatcher, F
from aiogram.fsm.storage.memory import MemoryStorage
from aiogram.types import Message

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_bot: Optional[Bot] = None
_dp: Optional[Dispatcher] = None

async def _register_handlers(dp: Dispatcher) -> None:
    @dp.message(F.text.startswith("/start"))
    async def start(message: Message):
        await message.answer("Бот запущен. Команды: /approve <item_id>, /reject <item_id> <reason>")

    @dp.message(F.text.startswith("/approve"))
    async def approve(message: Message):
        # TODO: связать с БД и таблицами модерации
        await message.answer("OK, одобрение (заглушка).")

    @dp.message(F.text.startswith("/reject"))
    async def reject(message: Message):
        # TODO: связать с БД и таблицами модерации
        await message.answer("OK, отклонение (заглушка).")

def get_bot_and_dispatcher() -> tuple[Bot, Dispatcher]:
    global _bot, _dp
    if _bot is None:
        if not settings.TELEGRAM_BOT_TOKEN:
            raise RuntimeError("TELEGRAM_BOT_TOKEN is not set")
        _bot = Bot(token=settings.TELEGRAM_BOT_TOKEN)
    if _dp is None:
        _dp = Dispatcher(storage=MemoryStorage())
        # регистрируем хэндлеры
        asyncio.get_running_loop().create_task(_register_handlers(_dp))
    return _bot, _dp

async def start_bot(stop_event: asyncio.Event) -> None:
    """Запускает поллинг aiogram до остановки (только если задан токен)."""
    if not settings.TELEGRAM_BOT_TOKEN:
        logger.warning("Telegram bot token not set; bot will not be started.")
        return
    try:
        bot, dp = get_bot_and_dispatcher()
    except Exception as e:
        logger.error("Cannot init telegram bot: %s", e)
        return

    logger.info("Starting Telegram bot polling...")
    polling = asyncio.create_task(dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types()))
    try:
        await stop_event.wait()
    finally:
        polling.cancel()
        with contextlib.suppress(Exception):
            await polling
        await bot.session.close()
        logger.info("Telegram bot stopped.")
