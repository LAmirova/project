from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.router_registry import include_api_routers
from app.bootstrap import configure_cors, configure_mimetypes, configure_static_files
from app.core.config import get_settings, setup_logging
from app.db.base import init_db
from app.services.deal_scheduler import run_deal_scheduler
from app.services.ocr_service import OCRService
from app.services.token_blacklist import close_blacklist_client, get_redis_client

settings = get_settings()
setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing database...")
    await init_db()
    logger.info("Initialized.")

    redis_client = await get_redis_client()
    if redis_client is not None:
        logger.info("Connected to Redis.")
    else:
        logger.warning("Redis not available, continuing without it.")

    app.state.ocr_service = OCRService(enabled=True, device="cpu")

    stop_event = asyncio.Event()
    app.state.stop_event = stop_event
    tasks = [asyncio.create_task(run_deal_scheduler(stop_event))]
    try:
        yield
    finally:
        stop_event.set()
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await close_blacklist_client()
        logger.info("Shutdown complete.")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_TITLE,
        description=settings.APP_DESCRIPTION,
        version=settings.APP_VERSION,
        lifespan=lifespan,
    )

    configure_mimetypes()
    configure_static_files(app)
    configure_cors(app)

    @app.get("/health")
    async def health():
        return {"status": "ok"}

    include_api_routers(app)
    return app
