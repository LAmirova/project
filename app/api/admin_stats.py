from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin_user
from app.db.base import get_db
from app.services.admin_stats_service import average_prices_by_category_stats
from app.services.admin_stats_service import items_by_category_stats
from app.services.admin_stats_service import items_by_section_stats
from app.services.admin_stats_service import items_by_status_stats

router = APIRouter(prefix="/admin/stats", tags=["Admin"])


@router.get("/items_by_category")
async def items_by_category(db: AsyncSession = Depends(get_db), admin=Depends(get_current_admin_user)):
    del admin
    return await items_by_category_stats(db)


@router.get("/items_by_section")
async def items_by_section(db: AsyncSession = Depends(get_db), admin=Depends(get_current_admin_user)):
    del admin
    return await items_by_section_stats(db)


@router.get("/items_by_status")
async def items_by_status(db: AsyncSession = Depends(get_db), admin=Depends(get_current_admin_user)):
    del admin
    return await items_by_status_stats(db)


@router.get("/average_prices_by_category")
async def avg_prices_by_category(db: AsyncSession = Depends(get_db), admin=Depends(get_current_admin_user)):
    del admin
    return await average_prices_by_category_stats(db)
