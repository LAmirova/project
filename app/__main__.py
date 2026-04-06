from __future__ import annotations
import asyncio
from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from .config import settings
from .utils.logging import setup_logging
from .handlers.router import router
from .db.session import init_db
from aiogram.fsm.storage.memory import MemoryStorage

async def main():
    logger = setup_logging()
    await init_db()
    bot = Bot(token=settings.BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher(storage=MemoryStorage())
    dp.include_router(router)

    logger.info("Bot started\n")
    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
