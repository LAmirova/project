from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_active_user
from app.db.base import get_db
from app.db.schemas import PackageBuyIn, PaymentOut
from app.services.billing_service import buy_package as buy_package_service
from app.services.billing_service import pay_deal_edo as pay_deal_edo_service

router = APIRouter(prefix="/billing/edo", tags=["Billing"])


@router.post("/packages/pay", response_model=PaymentOut)
async def buy_package(
    payload: PackageBuyIn,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await buy_package_service(payload=payload, db=db, current_user=current_user)


@router.post("/deal/{deal_id}/pay", response_model=PaymentOut)
async def pay_deal_edo(
    deal_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    return await pay_deal_edo_service(deal_id=deal_id, db=db, current_user=current_user)
