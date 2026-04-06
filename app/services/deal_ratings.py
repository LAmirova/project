from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User
from app.db.models_deals import Deal, DealStatus, ItemRating, DealRating
from app.db.schemas import DealItemRatingResponse, DealRatingsStatusResponse, DealUserRatingResponse


async def get_deal_for_rating(db: AsyncSession, deal_id: int, user_id: int) -> Deal:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(status_code=404, detail="Сделка не найдена")
    user = await db.get(User, user_id)
    is_admin = bool(getattr(user, "is_admin", False))
    if user_id not in (deal.owner_id, deal.renter_id) and not is_admin:
        raise HTTPException(status_code=403, detail="Нет доступа")
    return deal



def require_completed(deal: Deal) -> None:
    if deal.status != DealStatus.COMPLETED:
        raise HTTPException(status_code=409, detail="Оценка доступна только после завершения сделки")


async def get_rating_records(
    db: AsyncSession,
    *,
    deal_id: int,
    current_user_id: int,
) -> tuple[DealRating | None, ItemRating | None]:
    user_rating_res = await db.execute(
        select(DealRating).where(
            DealRating.deal_id == deal_id,
            DealRating.from_user_id == current_user_id,
        )
    )
    item_rating_res = await db.execute(select(ItemRating).where(ItemRating.deal_id == deal_id))
    return user_rating_res.scalars().first(), item_rating_res.scalars().first()



def build_user_rating_response(user_rating: DealRating | None) -> DealUserRatingResponse | None:
    if not user_rating:
        return None
    return DealUserRatingResponse(
        id=user_rating.id,
        deal_id=user_rating.deal_id,
        from_user_id=user_rating.from_user_id,
        to_user_id=user_rating.to_user_id,
        stars=user_rating.stars,
        comment=user_rating.comment,
        created_at=user_rating.created_at,
    )



def build_item_rating_response(item_rating: ItemRating | None) -> DealItemRatingResponse | None:
    if not item_rating:
        return None
    return DealItemRatingResponse(
        id=item_rating.id,
        deal_id=item_rating.deal_id,
        item_id=item_rating.item_id,
        from_user_id=item_rating.from_user_id,
        stars=item_rating.stars,
        comment=item_rating.comment,
        created_at=item_rating.created_at,
    )


async def get_ratings_status_response(
    db: AsyncSession,
    *,
    deal: Deal,
    current_user_id: int,
) -> DealRatingsStatusResponse:
    completed = deal.status == DealStatus.COMPLETED
    user_rating, item_rating = await get_rating_records(db, deal_id=deal.id, current_user_id=current_user_id)

    can_rate_user = completed and (user_rating is None)
    can_rate_item = completed and (current_user_id == deal.renter_id) and (item_rating is None)

    reason_user = None
    if not completed:
        reason_user = "deal_not_completed"
    elif user_rating is not None:
        reason_user = "already_rated"

    reason_item = None
    if not completed:
        reason_item = "deal_not_completed"
    elif current_user_id != deal.renter_id:
        reason_item = "only_renter"
    elif item_rating is not None:
        reason_item = "already_rated"

    return DealRatingsStatusResponse(
        can_rate_user=bool(can_rate_user),
        reason_user=reason_user if not can_rate_user else None,
        can_rate_item=bool(can_rate_item),
        reason_item=reason_item if not can_rate_item else None,
        user_rating=build_user_rating_response(user_rating),
        item_rating=build_item_rating_response(item_rating),
    )


from app.db.models_deals import DealEvent, DealEventType
from app.services.deal_notifications import notify_deal_updated, notify_deal_settlement_updated
from app.db.schemas import RatingCreate


async def create_user_rating_response_for_deal(
    db: AsyncSession,
    *,
    deal: Deal,
    body: RatingCreate,
    current_user_id: int,
) -> DealUserRatingResponse:
    if current_user_id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(status_code=403, detail="Нет доступа")
    require_completed(deal)

    exists = await db.execute(
        select(DealRating).where(
            DealRating.deal_id == deal.id,
            DealRating.from_user_id == current_user_id,
        )
    )
    if exists.scalars().first():
        raise HTTPException(status_code=409, detail="Вы уже оставили оценку по этой сделке")

    to_user_id = deal.renter_id if current_user_id == deal.owner_id else deal.owner_id
    rating = DealRating(
        deal_id=deal.id,
        from_user_id=current_user_id,
        to_user_id=to_user_id,
        stars=int(body.stars),
        comment=(body.comment or None),
    )
    db.add(rating)
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user_id,
            type=DealEventType.RATED,
            payload={"kind": "user"},
        )
    )
    await db.commit()
    await db.refresh(rating)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return DealUserRatingResponse(
        id=rating.id,
        deal_id=rating.deal_id,
        from_user_id=rating.from_user_id,
        to_user_id=rating.to_user_id,
        stars=rating.stars,
        comment=rating.comment,
        created_at=rating.created_at,
    )


async def create_item_rating_response_for_deal(
    db: AsyncSession,
    *,
    deal: Deal,
    body: RatingCreate,
    current_user_id: int,
) -> DealItemRatingResponse:
    if current_user_id != deal.renter_id:
        raise HTTPException(status_code=403, detail="Только арендатор может оценить товар")
    require_completed(deal)

    exists = await db.execute(select(ItemRating).where(ItemRating.deal_id == deal.id))
    if exists.scalars().first():
        raise HTTPException(status_code=409, detail="Вы уже оценили товар по этой сделке")

    rating = ItemRating(
        deal_id=deal.id,
        item_id=deal.item_id,
        from_user_id=current_user_id,
        stars=int(body.stars),
        comment=(body.comment or None),
    )
    db.add(rating)
    db.add(
        DealEvent(
            deal_id=deal.id,
            actor_id=current_user_id,
            type=DealEventType.RATED,
            payload={"kind": "item"},
        )
    )
    await db.commit()
    await db.refresh(rating)
    await notify_deal_updated(deal)
    await notify_deal_settlement_updated(deal)
    return DealItemRatingResponse(
        id=rating.id,
        deal_id=rating.deal_id,
        item_id=rating.item_id,
        from_user_id=rating.from_user_id,
        stars=rating.stars,
        comment=rating.comment,
        created_at=rating.created_at,
    )
