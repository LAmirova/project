from __future__ import annotations

import os
from typing import List, Literal, Optional

from fastapi import HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import and_, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models_deals import Deal, DealDocument, DealPriceOffer
from app.db.schemas import DealListItem, DealListResponse


async def list_deals_for_user(
    db: AsyncSession,
    current_user,
    role: Optional[Literal["owner", "renter"]],
    status: Optional[str],
    offset: int,
    limit: int,
) -> DealListResponse:
    if role == "owner":
        role_clause = Deal.owner_id == current_user.id
    elif role == "renter":
        role_clause = Deal.renter_id == current_user.id
    else:
        role_clause = or_(
            Deal.owner_id == current_user.id, Deal.renter_id == current_user.id
        )

    where_clauses = [role_clause]
    if status:
        where_clauses.append(Deal.status == status)

    total = (
        await db.execute(
            select(func.count()).select_from(
                select(Deal).where(and_(*where_clauses)).subquery()
            )
        )
    ).scalar_one()

    rows = (
        await db.execute(
            select(Deal)
            .where(and_(*where_clauses))
            .order_by(desc(Deal.created_at))
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()

    items = [DealListItem.model_validate(row) for row in rows]
    return DealListResponse(total=total, items=items)


async def get_deal_for_actor(db: AsyncSession, deal_id: int, current_user) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id not in (deal.owner_id, deal.renter_id) and not getattr(
        current_user, "is_admin", False
    ):
        raise HTTPException(403, "Нет доступа")
    return deal


async def download_contract_for_actor(
    db: AsyncSession,
    deal_id: int,
    current_user,
):
    deal = await get_deal_for_actor(db, deal_id, current_user)
    if not deal.contract_document_id:
        raise HTTPException(404, "Документ не найден")
    doc = await db.get(DealDocument, deal.contract_document_id)
    if not doc:
        raise HTTPException(404, "Документ не найден")
    if not os.path.exists(doc.file_path):
        raise HTTPException(404, "Файл отсутствует")
    return FileResponse(doc.file_path, filename=os.path.basename(doc.file_path))


async def get_deals_by_chat_for_actor(
    db: AsyncSession,
    chat_id: int,
    current_user,
) -> List[Deal]:
    res = await db.execute(
        select(Deal)
        .where(Deal.chat_id == chat_id)
        .order_by(
            desc(Deal.updated_at),
            desc(Deal.created_at),
            desc(Deal.id),
        )
    )
    deals = res.scalars().all()
    if not deals:
        return []

    first = deals[0]
    if current_user.id not in (first.owner_id, first.renter_id) and not getattr(
        current_user, "is_admin", False
    ):
        raise HTTPException(403, "Нет доступа")
    return deals


async def list_price_offers_for_actor(
    db: AsyncSession,
    deal_id: int,
    current_user,
):
    deal = await get_deal_for_actor(db, deal_id, current_user)
    res = await db.execute(
        select(DealPriceOffer)
        .where(DealPriceOffer.deal_id == deal.id)
        .order_by(desc(DealPriceOffer.created_at), desc(DealPriceOffer.id))
    )
    return res.scalars().all()
