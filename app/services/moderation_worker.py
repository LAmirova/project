from __future__ import annotations

import asyncio
import logging
from typing import Optional

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import select

from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# --- Подключение к БД (отдельный engine для фонового воркера) ---
_connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite+") else {}
_engine = create_async_engine(settings.DATABASE_URL, echo=settings.DEBUG, future=True, connect_args=_connect_args)
_Session: async_sessionmaker[AsyncSession] = async_sessionmaker(bind=_engine, expire_on_commit=False)

# Пытаемся импортировать модели модерации. Если их нет — воркер работает как no-op.
try:
    from app.db.models import Item, ModerationQueue, ModerationStatus  # type: ignore[attr-defined]
    HAVE_MODERATION_MODELS = True
except Exception:  # noqa: BLE001
    Item = ModerationQueue = ModerationStatus = None  # type: ignore[assignment]
    HAVE_MODERATION_MODELS = False
    logger.debug("Moderation models are not available; worker will run in no-op mode.", exc_info=True)


async def _ensure_queue_entry(session: AsyncSession, item) -> None:
    """Создаёт запись в ModerationQueue для item, если её ещё нет."""
    if not HAVE_MODERATION_MODELS:
        return

    try:
        # Ищем существующую запись очереди для item
        result = await session.execute(
            select(ModerationQueue).where(ModerationQueue.item_id == getattr(item, "id"))
        )
        row = result.scalars().first()
        if row:
            return

        # Определяем статус "PENDING"
        pending_status = getattr(ModerationStatus, "PENDING", None) or "PENDING"

        # Создаём новую запись в очереди
        row = ModerationQueue(item_id=getattr(item, "id"), status=pending_status)  # type: ignore[arg-type]
        session.add(row)
        await session.flush()
        logger.info("Queued item %s for moderation.", getattr(item, "id"))
    except Exception as e:  # noqa: BLE001
        logger.debug("Unable to ensure queue entry for item %s: %s", getattr(item, "id", "?"), e, exc_info=True)


async def _scan_new_items(session: AsyncSession, last_seen_id: Optional[int]) -> Optional[int]:
    """Находит новые Item и добавляет их в очередь модерации. Возвращает последний обработанный id."""
    if not HAVE_MODERATION_MODELS:
        return last_seen_id

    try:
        q = select(Item).order_by(Item.id.asc())
        if isinstance(last_seen_id, int):
            q = q.where(Item.id > last_seen_id)
        q = q.limit(200)

        result = await session.execute(q)
        items = result.scalars().all()
        if not items:
            return last_seen_id

        for it in items:
            await _ensure_queue_entry(session, it)
            last_seen_id = getattr(it, "id", last_seen_id)

        return last_seen_id
    except Exception as e:  # noqa: BLE001
        logger.debug("Scan new items failed: %s", e, exc_info=True)
        return last_seen_id


async def _process_pending(session: AsyncSession) -> None:
    """Обрабатывает PENDING-записи (если есть логика авто-проверки/перехода статусов)."""
    if not HAVE_MODERATION_MODELS:
        return

    try:
        # Здесь оставляем безопасный no-op: только подтверждаем, что записи существуют.
        # Если в проекте есть автоправила — их можно навесить здесь.
        result = await session.execute(select(ModerationQueue).where(
            getattr(ModerationQueue, "status") == (getattr(ModerationStatus, "PENDING", "PENDING"))
        ).limit(100))
        _ = result.scalars().all()
        # Ничего не меняем автоматически, чтобы не нарушить бизнес-логику.
    except Exception as e:  # noqa: BLE001
        logger.debug("Process pending failed: %s", e, exc_info=True)


async def moderation_worker(stop_event: asyncio.Event) -> None:
    """
    Фоновый воркер модерации.
    - Безопасно запускается даже если таблиц модерации нет (no-op).
    - Находит новые Item и гарантирует, что для них появится запись в ModerationQueue со статусом PENDING.
    - Интервал тика берётся из Settings.MODERATION_WORKER_INTERVAL (по умолчанию 5 сек).
    """
    interval = max(1, int(getattr(settings, "MODERATION_WORKER_INTERVAL", 5)))
    last_seen_id: Optional[int] = None

    logger.info("Moderation worker started (interval=%ss, have_models=%s).", interval, HAVE_MODERATION_MODELS)
    try:
        while not stop_event.is_set():
            try:
                async with _Session() as session:
                    # Шаг 1: найти новые items и поставить их в очередь
                    last_seen_id = await _scan_new_items(session, last_seen_id)
                    # Шаг 2: выполнить «обработку» очереди (пока no-op, чтобы ничего не сломать)
                    await _process_pending(session)
                    await session.commit()
            except Exception as e:  # noqa: BLE001
                logger.debug("Worker iteration failed: %s", e, exc_info=True)
            # Ожидаем, но выходим раньше, если пришёл сигнал остановки
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=interval)
            except asyncio.TimeoutError:
                pass
    finally:
        logger.info("Moderation worker stopped.")
