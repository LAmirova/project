from __future__ import annotations

from fastapi import APIRouter, Depends, File, Request, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.base import get_db
from app.services.signing_schemas import DealSignSessionIn, SignFinalizeIn, SignSendCodeIn, SignSessionCreate, SignVerifyIn
from app.services.signing_service import (
    create_deal_sign_session as create_deal_sign_session_service,
)
from app.services.signing_service import create_sign_session as create_sign_session_service
from app.services.signing_service import download_public_file as download_public_file_service
from app.services.signing_service import get_public_sign_info as get_public_sign_info_service
from app.services.signing_service import public_verify as public_verify_service
from app.services.signing_service import sign_finalize as sign_finalize_service
from app.services.signing_service import sign_send_code as sign_send_code_service
from app.services.signing_service import sign_verify as sign_verify_service

router = APIRouter(prefix="/sign", tags=["Signing"])


@router.post("/session")
async def create_sign_session(
    payload: SignSessionCreate,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return await create_sign_session_service(payload, file, db, current_user)


@router.post("/deal/{deal_id}/session")
async def create_deal_sign_session(
    deal_id: int,
    payload: DealSignSessionIn,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(get_current_user),
):
    return await create_deal_sign_session_service(deal_id, payload, db, current_user)


@router.get("/public/{token}")
async def get_public_sign_info(token: str, db: AsyncSession = Depends(get_db)):
    return await get_public_sign_info_service(token, db)


@router.get("/public/{token}/file", response_class=FileResponse)
async def download_public_file(token: str, db: AsyncSession = Depends(get_db)):
    return await download_public_file_service(token, db)


@router.post("/send-code")
async def sign_send_code(payload: SignSendCodeIn, db: AsyncSession = Depends(get_db)):
    return await sign_send_code_service(payload, db)


@router.post("/verify")
async def sign_verify(payload: SignVerifyIn, request: Request, db: AsyncSession = Depends(get_db)):
    return await sign_verify_service(payload, request, db)


@router.post("/finalize")
async def sign_finalize(payload: SignFinalizeIn, db: AsyncSession = Depends(get_db)):
    return await sign_finalize_service(payload, db)


@router.get("/verify/{audit_id}")
async def public_verify(audit_id: str, db: AsyncSession = Depends(get_db)):
    return await public_verify_service(audit_id, db)
