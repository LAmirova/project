from __future__ import annotations

from datetime import datetime

from fastapi import HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models_deals import Deal, DealEvent, DealEventType, DealPriceOffer, DealStatus
from app.services.deal_notifications import (
    notify_deal_settlement_updated,
    notify_deal_updated,
)
from app.services.deal_support import get_pending_offer


async def create_price_offer_for_deal(
    db: AsyncSession,
    deal_id: int,
    body,
    current_user,
):
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id != deal.renter_id:
        raise HTTPException(403, "Только арендатор может предлагать цену")
    if deal.status not in (
        DealStatus.KYC_REQUIRED,
        DealStatus.CONTRACT_DRAFTED,
        DealStatus.AMENDMENT_PENDING,
    ):
        raise HTTPException(409, "На этом этапе нельзя торговаться")
    if body.proposed_price_total is None or float(body.proposed_price_total) <= 0:
        raise HTTPException(422, "Цена должна быть больше 0")
    pending = await get_pending_offer(db, deal.id)
    if pending:
        raise HTTPException(409, "Уже есть предложение, ожидающее решения владельца")

    offer = DealPriceOffer(
        deal_id=deal.id,
        proposed_price_total=float(body.proposed_price_total),
        currency=getattr(deal, "price_currency", None) or "RUB",
        created_by_role="renter",
        status="pending",
        comment=(body.comment or None),
        created_at=datetime.utcnow(),
    )
    db.add(offer)

    if deal.status != DealStatus.NEGOTIATION_IN_PROGRESS:
        deal.status = DealStatus.NEGOTIATION_IN_PROGRESS
        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=current_user.id,
                type=DealEventType.NEGOTIATION_STARTED,
            )
        )

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.NEGOTIATION_OFFER,
            payload={
                "proposed_price_total": float(body.proposed_price_total),
                "currency": offer.currency,
            },
        )
    )

    await db.commit()
    await db.refresh(offer)
    await db.refresh(deal)
    payload = {"negotiation": "offer_created"}
    await notify_deal_updated(deal, payload)
    await notify_deal_settlement_updated(deal, payload)
    return offer


async def accept_price_offer_for_deal(
    db: AsyncSession,
    deal_id: int,
    offer_id: int,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id != deal.owner_id:
        raise HTTPException(403, "Только владелец может принять цену")

    offer = await db.get(DealPriceOffer, offer_id)
    if not offer or offer.deal_id != deal.id:
        raise HTTPException(404, "Предложение не найдено")
    if offer.status != "pending":
        raise HTTPException(409, "Предложение уже обработано")
    if deal.status != DealStatus.NEGOTIATION_IN_PROGRESS:
        raise HTTPException(409, "Сделка не находится в торге")

    prev_price = deal.price_total
    offer.status = "accepted"
    deal.price_total = float(offer.proposed_price_total)
    deal.price_currency = getattr(offer, "currency", None) or (
        getattr(deal, "price_currency", None) or "RUB"
    )
    deal.contract_document_id = None
    deal.status = DealStatus.CONTRACT_DRAFTED

    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.NEGOTIATION_ACCEPTED,
            payload={
                "prev_price_total": prev_price,
                "new_price_total": deal.price_total,
                "currency": deal.price_currency,
            },
        )
    )

    await db.commit()
    await db.refresh(deal)
    payload = {"negotiation": "accepted"}
    await notify_deal_updated(deal, payload)
    await notify_deal_settlement_updated(deal, payload)
    return deal


async def reject_price_offer_for_deal(
    db: AsyncSession,
    deal_id: int,
    offer_id: int,
    current_user,
) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if current_user.id != deal.owner_id:
        raise HTTPException(403, "Только владелец может отклонить цену")

    offer = await db.get(DealPriceOffer, offer_id)
    if not offer or offer.deal_id != deal.id:
        raise HTTPException(404, "Предложение не найдено")
    if offer.status != "pending":
        raise HTTPException(409, "Предложение уже обработано")
    if deal.status != DealStatus.NEGOTIATION_IN_PROGRESS:
        raise HTTPException(409, "Сделка не находится в торге")

    offer.status = "rejected"
    deal.status = DealStatus.CONTRACT_DRAFTED
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user.id,
            type=DealEventType.NEGOTIATION_REJECTED,
            payload={
                "proposed_price_total": float(offer.proposed_price_total),
                "currency": offer.currency,
            },
        )
    )

    await db.commit()
    await db.refresh(deal)
    payload = {"negotiation": "rejected"}
    await notify_deal_updated(deal, payload)
    await notify_deal_settlement_updated(deal, payload)
    return deal
