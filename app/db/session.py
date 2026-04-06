from __future__ import annotations
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy import text
from ..config import settings

engine = create_async_engine(settings.DB_URL, echo=False)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

async def init_db():
    # create data dir if sqlite file path
    import os
    if settings.DB_URL.startswith("sqlite"):
        os.makedirs("data", exist_ok=True)
    from .base import Base
    from . import models  # noqa: F401
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # simple pragma for sqlite
        if settings.DB_URL.startswith("sqlite"):
            await conn.execute(text("PRAGMA journal_mode=WAL;"))

        # lightweight "migration" (project intentionally has no migrations)
        # Safe for repeated startups.
        async def _add_col_safe(table: str, col_def: str):
            try:
                await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_def}"))
            except Exception:
                # column already exists (or DB doesn't support ALTER in this way)
                pass

        await _add_col_safe("payments", "offer_version VARCHAR(32)")
        await _add_col_safe("payments", "offer_accepted_at DATETIME")
        await _add_col_safe("payments", "pd_version VARCHAR(32)")
        await _add_col_safe("payments", "pd_accepted_at DATETIME")
        await _add_col_safe("payments", "receipt_email VARCHAR(256)")
        await _add_col_safe("payments", "external_id VARCHAR(64)")
        await _add_col_safe("payments", "payment_url VARCHAR(512)")
        await _add_col_safe("payments", "offer_sent_at DATETIME")
        await _add_col_safe("payments", "pd_sent_at DATETIME")
        await _add_col_safe("payments", "receipt_sent_at DATETIME")

        # proxies: support socks5 + mtproto
        await _add_col_safe("proxies", "proxy_type VARCHAR(16)")
        await _add_col_safe("proxies", "login VARCHAR(128)")
        await _add_col_safe("proxies", "password VARCHAR(256)")

        # Backfill for older DBs:
        # - if proxy_type is NULL and secret looks like 'login:pass' -> treat as socks5
        # - otherwise default to mtproto
        try:
            await conn.execute(text(
                "UPDATE proxies SET proxy_type='socks5' "
                "WHERE (proxy_type IS NULL OR proxy_type='') "
                "AND secret LIKE '%:%' AND (login IS NULL OR login='') AND (password IS NULL OR password='')"
            ))
            await conn.execute(text(
                "UPDATE proxies SET proxy_type='mtproto' "
                "WHERE (proxy_type IS NULL OR proxy_type='')"
            ))
        except Exception:
            pass
