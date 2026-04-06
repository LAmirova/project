from __future__ import annotations

import hashlib
import os
import uuid
from datetime import datetime, timedelta
from typing import Dict, Optional

from fastapi import HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from jinja2 import Template as JinjaTemplate
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from weasyprint import HTML

from app.db.models import User
from app.db.models_deals import Deal, DealDocument, DealStatus, ItemBooking, ScheduledJob
from app.db.models_signing import SignedDocument, SigningSession, SigningStatus
from app.services.sms_service import send_sms
from app.services.signing_schemas import DealSignSessionIn, SignFinalizeIn, SignSendCodeIn, SignSessionCreate, SignVerifyIn

SIGN_DIR = os.path.join("uploads", "sign")
os.makedirs(SIGN_DIR, exist_ok=True)
OTP_TTL_SECONDS = 5 * 60
GRACE_RENTAL_START_MIN = 120

_AUDIT_HTML = JinjaTemplate(
    """
<!doctype html>
<html><head><meta charset="utf-8"><style>
body{ font-family: -apple-system, Segoe UI, Roboto, Arial; font-size:14px; }
.box{ border:1px solid #ddd; padding:12px; border-radius:6px; }
.row{ margin:6px 0; }
.muted{ color:#555; }
code{ background:#f6f6f6; padding:2px 4px; border-radius:3px; }
</style></head>
<body>
  <h1>Квитанция подписи (ПЭП)</h1>
  <div class="box">
    <div class="row"><b>Audit ID:</b> {{ audit_id }}</div>
    <div class="row"><b>Документ:</b> {{ file_name }} (SHA-256: <code>{{ file_hash }}</code>)</div>
    <div class="row"><b>Метод:</b> SMS-OTP (ПЭП)</div>
    <div class="row"><b>Телефон:</b> {{ phone_masked }}</div>
    <div class="row"><b>Подписано (UTC):</b> {{ signed_at }}</div>
    <div class="row"><b>IP:</b> {{ ip }} &nbsp; <b>User-Agent:</b> <span class="muted">{{ ua }}</span></div>
    <div class="row"><b>Проверка:</b> {{ verify_url }}</div>
    <div class="row muted">Ввод одноразового кода рассматривается сторонами как выражение воли подписанта. Для юридически значимого ЭДО используйте внешнего провайдера.</div>
  </div>
</body></html>
    """
)


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def session_public_url(token: str) -> str:
    return f"/sign/public/{token}"


def render_audit_pdf(
    path: str,
    *,
    audit_id: str,
    file_name: str,
    file_hash: str,
    phone: str,
    signed_at_iso: str,
    ip: Optional[str],
    ua: Optional[str],
    verify_url: str,
) -> None:
    html = _AUDIT_HTML.render(
        audit_id=audit_id,
        file_name=file_name,
        file_hash=file_hash,
        phone_masked=(phone[:-4] + "****") if phone and len(phone) > 4 else phone,
        signed_at=signed_at_iso,
        ip=ip or "-",
        ua=ua or "-",
        verify_url=verify_url,
    )
    HTML(string=html).write_pdf(path)


async def schedule_job(
    db: AsyncSession, deal_id: int, job_type: str, run_at: datetime, payload: Optional[Dict] = None
) -> None:
    db.add(ScheduledJob(deal_id=deal_id, job_type=job_type, run_at=run_at, payload=payload or {}))


async def cancel_job(db: AsyncSession, deal_id: int, job_type: str) -> None:
    await db.execute(
        update(ScheduledJob)
        .where(
            ScheduledJob.deal_id == deal_id,
            ScheduledJob.job_type == job_type,
            ScheduledJob.done_at.is_(None),
        )
        .values(done_at=datetime.utcnow())
    )


async def create_session_for_existing_file(
    db: AsyncSession,
    *,
    file_path: str,
    original_name: str,
    target_phone: str,
    deal_id: Optional[int],
    deal_document_id: Optional[int],
    created_by: Optional[int],
) -> SigningSession:
    if not os.path.exists(file_path):
        raise HTTPException(404, "Файл договора не найден")

    with open(file_path, "rb") as f:
        raw = f.read()

    file_hash = sha256_hex(raw)
    fname = f"{uuid.uuid4()}_{os.path.basename(original_name)}"
    dest_path = os.path.join(SIGN_DIR, fname)

    with open(dest_path, "wb") as f:
        f.write(raw)

    token = uuid.uuid4().hex
    ss = SigningSession(
        token=token,
        created_by=created_by,
        target_phone=target_phone,
        file_name=fname,
        file_hash=file_hash,
        status=SigningStatus.PENDING,
        deal_id=deal_id,
        deal_document_id=deal_document_id,
        meta={"original_name": original_name},
    )
    db.add(ss)
    await db.flush()
    return ss


async def load_signing_session(db: AsyncSession, token: str) -> SigningSession:
    res = await db.execute(select(SigningSession).where(SigningSession.token == token))
    ss = res.scalars().first()
    if not ss:
        raise HTTPException(404, "Сессия не найдена")
    return ss


async def create_sign_session(
    payload: SignSessionCreate,
    file: UploadFile,
    db: AsyncSession,
    current_user,
) -> dict[str, object]:
    raw = await file.read()
    file_hash = sha256_hex(raw)
    fname = f"{uuid.uuid4()}_{file.filename}"
    fpath = os.path.join(SIGN_DIR, fname)
    with open(fpath, "wb") as f:
        f.write(raw)

    token = uuid.uuid4().hex
    ss = SigningSession(
        token=token,
        created_by=(current_user.id if current_user else None),
        target_phone=payload.target_phone,
        file_name=fname,
        file_hash=file_hash,
        status=SigningStatus.PENDING,
        deal_id=payload.deal_id,
        deal_document_id=payload.deal_document_id,
    )
    db.add(ss)
    await db.flush()

    try:
        if payload.deal_id:
            from app.db.models_deals import DealEvent, DealEventType

            db.add(
                DealEvent(
                    deal_id=payload.deal_id,
                    actor_id=(current_user.id if current_user else None),
                    type=DealEventType.SIGN_STARTED,
                    payload={"sign_session_id": ss.id, "token": token},
                )
            )
    except Exception:
        pass

    await db.commit()
    return {
        "session_id": ss.id,
        "token": token,
        "file_hash": file_hash,
        "public_url": session_public_url(token),
    }


async def create_deal_sign_session(
    deal_id: int,
    payload: DealSignSessionIn,
    db: AsyncSession,
    current_user,
) -> dict[str, object]:
    deal = await db.get(Deal, deal_id)
    if not deal:
        raise HTTPException(404, "Сделка не найдена")
    if not current_user:
        raise HTTPException(401, "Требуется авторизация")
    if current_user.id not in (deal.owner_id, deal.renter_id):
        raise HTTPException(403, "Вы не участник сделки")

    role = (payload.role or "").lower()
    if role not in ("owner", "renter"):
        role = "owner" if current_user.id == deal.owner_id else "renter"

    if not getattr(deal, "contract_document_id", None):
        raise HTTPException(409, "Для сделки ещё не сформирован договор")

    doc = await db.get(DealDocument, deal.contract_document_id)
    if not doc or not doc.file_path:
        raise HTTPException(404, "Документ договора не найден")

    ss = await create_session_for_existing_file(
        db=db,
        file_path=doc.file_path,
        original_name=os.path.basename(doc.file_path),
        target_phone=current_user.phone,
        deal_id=deal.id,
        deal_document_id=doc.id,
        created_by=current_user.id,
    )

    try:
        from app.db.models_deals import DealEvent, DealEventType

        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=current_user.id,
                type=DealEventType.SIGN_STARTED,
                payload={
                    "role": role,
                    "sign_session_id": ss.id,
                    "token": ss.token,
                    "phone": current_user.phone,
                    "source": "sms_pep_internal",
                },
            )
        )
    except Exception:
        pass

    await db.commit()
    return {"session_id": ss.id, "token": ss.token, "public_url": session_public_url(ss.token)}


async def get_public_sign_info(token: str, db: AsyncSession) -> dict[str, object]:
    ss = await load_signing_session(db, token)
    return {
        "status": ss.status,
        "file_name": ss.meta.get("original_name") if ss.meta else ss.file_name,
        "file_hash": ss.file_hash,
        "created_at": ss.created_at.isoformat(),
        "expires_at": (ss.otp_expires_at.isoformat() if ss.otp_expires_at else None),
        "allow_download_url": f"/sign/public/{token}/file",
    }


async def download_public_file(token: str, db: AsyncSession) -> FileResponse:
    ss = await load_signing_session(db, token)
    path = os.path.join(SIGN_DIR, ss.file_name)
    if not os.path.exists(path):
        raise HTTPException(404, "Файл отсутствует")

    basename = os.path.basename(path)
    headers = {
        "Content-Disposition": f'inline; filename="{basename}"',
        "X-Content-Type-Options": "nosniff",
    }
    return FileResponse(path, media_type="application/pdf", headers=headers)


async def sign_send_code(payload: SignSendCodeIn, db: AsyncSession) -> dict[str, bool]:
    ss = await load_signing_session(db, payload.token)
    if ss.status in (SigningStatus.SIGNED, SigningStatus.CANCELED, SigningStatus.EXPIRED):
        raise HTTPException(400, "Сессия недоступна")

    code = str(uuid.uuid4().int)[-6:]
    ss.otp_hash = hashlib.sha256(code.encode()).hexdigest()
    ss.otp_expires_at = datetime.utcnow() + timedelta(seconds=OTP_TTL_SECONDS)
    ss.status = SigningStatus.OTP_SENT

    ok = await send_sms(ss.target_phone, code)
    if not ok:
        raise HTTPException(502, "Не удалось отправить SMS")

    await db.commit()
    return {"ok": True}


async def sign_verify(payload: SignVerifyIn, request: Request, db: AsyncSession) -> dict[str, bool]:
    ss = await load_signing_session(db, payload.token)
    if not ss.otp_hash or not ss.otp_expires_at or ss.otp_expires_at < datetime.utcnow():
        raise HTTPException(400, "Код истёк")
    if hashlib.sha256(payload.code.encode()).hexdigest() != ss.otp_hash:
        raise HTTPException(400, "Неверный код")
    ss.status = SigningStatus.VERIFIED
    ss.signer_ip = request.client.host if request.client else None
    ss.user_agent = request.headers.get("user-agent")
    await db.commit()
    return {"ok": True}


async def _mark_deal_document_signed(db: AsyncSession, ss: SigningSession, audit_id: str) -> None:
    if not ss.deal_id or not ss.deal_document_id:
        return

    deal = await db.get(Deal, ss.deal_id)
    doc = await db.get(DealDocument, ss.deal_document_id)
    if not deal or not doc:
        return

    ur = await db.execute(select(User).where(User.phone == ss.target_phone))
    u = ur.scalars().first()
    now = datetime.utcnow()
    if u:
        if u.id == deal.owner_id:
            doc.is_signed_owner = True
            doc.signed_at_owner = now
        if u.id == deal.renter_id:
            doc.is_signed_renter = True
            doc.signed_at_renter = now

    if doc.is_signed_owner and doc.is_signed_renter:
        await db.execute(
            update(ItemBooking)
            .where(
                ItemBooking.item_id == deal.item_id,
                ItemBooking.hold_from == deal.start_at,
                ItemBooking.hold_to == deal.end_at,
                ItemBooking.status == "HOLD_TEMP",
            )
            .values(status="CONFIRMED", deal_id=deal.id)
        )

        deal.status = DealStatus.PRE_HANDOVER
        deal.handover_deadline_at = deal.start_at

        await cancel_job(db, deal.id, "signing_deadline")
        await schedule_job(
            db,
            deal.id,
            "rental_autostart",
            (deal.start_at + timedelta(minutes=GRACE_RENTAL_START_MIN)),
        )

        from app.db.models_deals import DealEvent, DealEventType

        db.add(
            DealEvent(
                deal_id=deal.id,
                actor_id=u.id if u else None,
                type=DealEventType.MANUAL_SIGN_UPLOADED,
                payload={"method": "sms_otp", "audit_id": audit_id},
            )
        )


async def sign_finalize(payload: SignFinalizeIn, db: AsyncSession) -> dict[str, object]:
    ss = await load_signing_session(db, payload.token)
    if ss.status != SigningStatus.VERIFIED:
        raise HTTPException(400, "Сессия не подтверждена")

    audit_id = str(uuid.uuid4())
    audit_pdf = os.path.join(SIGN_DIR, f"{audit_id}_audit.pdf")
    render_audit_pdf(
        audit_pdf,
        audit_id=audit_id,
        file_name=ss.file_name,
        file_hash=ss.file_hash,
        phone=ss.target_phone,
        signed_at_iso=datetime.utcnow().isoformat(),
        ip=ss.signer_ip,
        ua=ss.user_agent,
        verify_url=f"/sign/verify/{audit_id}",
    )

    signed_path = os.path.join(SIGN_DIR, f"{audit_id}_signed.pdf")
    src = os.path.join(SIGN_DIR, ss.file_name)
    if os.path.exists(src):
        with open(src, "rb") as rf, open(signed_path, "wb") as wf:
            wf.write(rf.read())

    db.add(
        SignedDocument(
            session_id=ss.id,
            file_hash=ss.file_hash,
            signed_pdf_path=signed_path,
            audit_pdf_path=audit_pdf,
        )
    )

    ss.status = SigningStatus.SIGNED
    ss.signed_at = datetime.utcnow()
    ss.audit_id = audit_id

    await _mark_deal_document_signed(db, ss, audit_id)

    await db.commit()
    return {"ok": True, "audit_id": audit_id}


async def public_verify(audit_id: str, db: AsyncSession) -> dict[str, object]:
    res = await db.execute(select(SigningSession).where(SigningSession.audit_id == audit_id))
    ss = res.scalars().first()
    if not ss:
        return {"valid": False}

    res2 = await db.execute(select(SignedDocument).where(SignedDocument.session_id == ss.id))
    sd = res2.scalars().first()
    return {
        "valid": ss.status == SigningStatus.SIGNED,
        "document_hash": sd.file_hash if sd else None,
        "signed_at_utc": ss.signed_at.isoformat() if ss.signed_at else None,
        "method": "sms-otp",
        "phone_masked": (ss.target_phone[:-4] + "****") if ss.target_phone and len(ss.target_phone) > 4 else None,
        "session_token": ss.token,
    }
