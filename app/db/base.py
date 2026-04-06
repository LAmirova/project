from __future__ import annotations

import os
from contextlib import asynccontextmanager

from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import declarative_base, Session

from app.core.config import get_settings

settings = get_settings()

# SQLite needs `check_same_thread=False`; other drivers ignore this kwarg
_connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite+") else {}

engine = create_async_engine(
    settings.DATABASE_URL,
    connect_args=_connect_args,
)

# Global async session factory
async_session: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine, expire_on_commit=False
)

# Base class for models
Base = declarative_base()


@asynccontextmanager
async def lifespan_session():
    """Context manager for ad-hoc DB work during startup/shutdown."""
    async with async_session() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def get_db():
    """FastAPI dependency that provides an AsyncSession with commit/rollback."""
    async with async_session() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


def _setup_orm_event_hooks() -> None:
    """
    Глобальные ORM-хуки.

    1) Нормализуем таксономии: section_id/category_id/subcategory_id
       Если приходит 0/"0"/"" — превращаем в NULL, чтобы не ловить FK violation.
    """
    try:
        from app.db.models import Item  # type: ignore[attr-defined]
    except Exception:
        return

    @event.listens_for(Session, "before_flush", named=True)
    def _normalize_taxonomy_ids(session: Session, flush_context, instances) -> None:
        try:
            candidates = list(getattr(session, "new", [])) + list(getattr(session, "dirty", []))
            for obj in candidates:
                if isinstance(obj, Item):
                    for field in ("section_id", "category_id", "subcategory_id"):
                        val = getattr(obj, field, None)
                        if val in (0, "0", "", False):
                            setattr(obj, field, None)
        except Exception:
            pass


def _import_all_models() -> None:
    """Лениво импортируем все модули с моделями, чтобы зарегистрировать маппинги."""
    import importlib
    importlib.import_module("app.db.models")
    importlib.import_module("app.db.models_deals")
    importlib.import_module("app.db.models_signing")


async def init_db() -> None:
    """(!) В проде таблицы создаём только через Alembic.
    Dev-автосоздание управляется переменной окружения AUTO_CREATE_TABLES.
    """
    _import_all_models()
    _setup_orm_event_hooks()

    auto_flag = os.getenv("AUTO_CREATE_TABLES", "auto").lower()
    if auto_flag == "true" or (auto_flag == "auto" and settings.DATABASE_URL.startswith("sqlite+")):
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
