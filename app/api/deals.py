from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional, Union

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.base import get_db
from app.db.models import User
from app.db.models_deals import Deal, MediaPhase, SignMethod
from app.db.schemas import (
    DealListResponse,
    DealPriceOfferCreate,
    DealPriceOfferResponse,
    DealResponse,
    DealItemRatingResponse,
    DealRatingsStatusResponse,
    DealUserRatingResponse,
    RatingCreate,
)
from app.services.deal_negotiation import (
    accept_price_offer_for_deal,
    create_price_offer_for_deal,
    reject_price_offer_for_deal,
)
from app.services.deal_orchestration import (
    cancel_deal_for_actor,
    check_kyc_and_generate_contract_for_deal,
    choose_sign_method_for_deal,
    confirm_return_for_deal,
    create_deal_from_request,
    handle_edo_callback_for_deal,
    handover_decision_for_deal,
    init_return_for_deal,
    manual_upload_contract_for_deal,
    owner_decision_for_deal,
    upload_return_media_for_deal,
)
from app.services.deal_queries import (
    download_contract_for_actor,
    get_deal_for_actor,
    get_deals_by_chat_for_actor,
    list_deals_for_user,
    list_price_offers_for_actor,
)
from app.services.deal_ratings import (
    create_item_rating_response_for_deal,
    create_user_rating_response_for_deal,
    get_ratings_status_response,
)
from app.services.deal_views import (
    DealSettlementResponse,
    allowed_actions,
    build_settlement_summary,
    build_steps,
    current_step_key,
    role_for,
)

router = APIRouter(prefix="/deals", tags=["Deals"])


class OwnerDecision(BaseModel):
    accept: bool


class SignMethodIn(BaseModel):
    sign_method: Union[SignMethod, str]


class HandoverDecision(BaseModel):
    kind: Literal["ok", "issues", "decline"]
    notes: Optional[str] = None


class EDOCallbackPayload(BaseModel):
    status: Literal["success", "failed"]
    provider: Optional[str] = None
    raw: Optional[Dict[str, Any]] = None


@router.get("/", response_model=DealListResponse, summary="List deals for current user")
async def list_deals(
    role: Optional[Literal["owner", "renter"]] = Query(
        None, description="Фильтр по роли пользователя в сделке"
    ),
    status: Optional[str] = None,
    offset: int = Query(0, ge=0, le=10_000),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await list_deals_for_user(db, current_user, role, status, offset, limit)


@router.post("/", response_model=DealResponse)
async def create_deal(
    request: Request,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_active_user),
):
    return await create_deal_from_request(request, db, user)


@router.get("/{deal_id}", response_model=DealResponse)
async def get_deal(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await get_deal_for_actor(db, deal_id, current_user)


@router.post("/{deal_id}/owner-decision", response_model=DealResponse)
async def owner_decision(
    deal_id: int,
    payload: OwnerDecision,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await owner_decision_for_deal(db, deal_id, payload.accept, current_user)


@router.post("/{deal_id}/kyc/check", response_model=DealResponse)
async def check_kyc_and_generate_contract(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await check_kyc_and_generate_contract_for_deal(db, deal_id, current_user)


@router.get("/{deal_id}/contract")
async def download_contract(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await download_contract_for_actor(db, deal_id, current_user)


@router.post("/{deal_id}/sign-method", response_model=DealResponse)
async def choose_sign_method(
    deal_id: int,
    payload: SignMethodIn,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await choose_sign_method_for_deal(
        db, deal_id, payload.sign_method, current_user
    )


@router.post("/{deal_id}/documents/contract/manual-upload", response_model=DealResponse)
async def manual_upload_contract(
    deal_id: int,
    signed_file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await manual_upload_contract_for_deal(
        db, deal_id, signed_file, current_user
    )


@router.post("/{deal_id}/edo/callback", response_model=DealResponse)
async def edo_callback_stub(
    deal_id: int,
    payload: EDOCallbackPayload,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await handle_edo_callback_for_deal(db, deal_id, payload, current_user)


@router.post("/{deal_id}/handover/decision", response_model=DealResponse)
async def handover_decision(
    deal_id: int,
    body: HandoverDecision,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await handover_decision_for_deal(
        db, deal_id, body.kind, body.notes, current_user
    )


@router.post("/{deal_id}/return/media", response_model=DealResponse)
async def upload_return_media(
    deal_id: int,
    phase: MediaPhase = Form(...),
    image: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await upload_return_media_for_deal(
        db, deal_id, phase, image, current_user
    )


@router.post("/{deal_id}/return/init", response_model=DealResponse)
async def init_return(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await init_return_for_deal(db, deal_id, current_user)


@router.post("/{deal_id}/return/confirm", response_model=DealResponse)
async def confirm_return(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await confirm_return_for_deal(db, deal_id, current_user)


@router.post("/{deal_id}/cancel", response_model=DealResponse)
async def cancel_deal(
    deal_id: int,
    reason: str = Form(""),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await cancel_deal_for_actor(db, deal_id, reason, current_user)


@router.get("/by-chat/{chat_id}", response_model=List[DealResponse])
async def get_deals_by_chat(
    chat_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await get_deals_by_chat_for_actor(db, chat_id, current_user)


@router.post("/{deal_id}/price-offers", response_model=DealPriceOfferResponse)
async def create_price_offer(
    deal_id: int,
    body: DealPriceOfferCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await create_price_offer_for_deal(db, deal_id, body, current_user)


@router.get("/{deal_id}/price-offers", response_model=List[DealPriceOfferResponse])
async def list_price_offers(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await list_price_offers_for_actor(db, deal_id, current_user)


@router.post("/{deal_id}/price-offers/{offer_id}/accept", response_model=DealResponse)
async def accept_price_offer(
    deal_id: int,
    offer_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await accept_price_offer_for_deal(db, deal_id, offer_id, current_user)


@router.post("/{deal_id}/price-offers/{offer_id}/reject", response_model=DealResponse)
async def reject_price_offer(
    deal_id: int,
    offer_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await reject_price_offer_for_deal(db, deal_id, offer_id, current_user)


@router.get("/{deal_id}/settlement", response_model=DealSettlementResponse)
async def get_deal_settlement(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    deal: Deal = await get_deal_for_actor(db, deal_id, current_user)
    role = role_for(
        current_user.id, deal, bool(getattr(current_user, "is_admin", False))
    )
    cur_key = current_step_key(deal.status)
    steps = build_steps(cur_key)
    actions = allowed_actions(deal, role)
    summary = build_settlement_summary(deal)
    return DealSettlementResponse(
        deal_id=deal.id,
        role=role,
        steps=steps,
        actions=actions,
        summary=summary,
    )


@router.get("/{deal_id}/ratings", response_model=DealRatingsStatusResponse)
async def get_deal_ratings_status(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    deal = await get_deal_for_actor(db, deal_id, current_user)
    return await get_ratings_status_response(
        db,
        deal=deal,
        current_user_id=current_user.id,
    )


@router.post("/{deal_id}/ratings/user", response_model=DealUserRatingResponse)
async def create_user_rating_for_deal(
    deal_id: int,
    body: RatingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    deal = await get_deal_for_actor(db, deal_id, current_user)
    return await create_user_rating_response_for_deal(
        db,
        deal=deal,
        body=body,
        current_user_id=current_user.id,
    )


@router.post("/{deal_id}/ratings/item", response_model=DealItemRatingResponse)
async def create_item_rating_for_deal(
    deal_id: int,
    body: RatingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    deal = await get_deal_for_actor(db, deal_id, current_user)
    return await create_item_rating_response_for_deal(
        db,
        deal=deal,
        body=body,
        current_user_id=current_user.id,
    )
