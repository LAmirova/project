from __future__ import annotations

from typing import Literal

from pydantic import BaseModel

from app.db.models_deals import Deal, DealStatus, SignMethod


class SettlementStep(BaseModel):
    key: str
    label: str
    active: bool
    done: bool


class SettlementAction(BaseModel):
    key: str
    label: str


class DealSettlementResponse(BaseModel):
    deal_id: int
    role: Literal["owner", "renter", "admin"]
    steps: list[SettlementStep]
    actions: list[SettlementAction]
    summary: dict


STEP_ORDER: list[tuple[str, str]] = [
    ("requested", "Запрос"),
    ("owner_decision", "Решение владельца"),
    ("contract_draft", "Черновик договора"),
    ("signing", "Подписание"),
    ("handover", "Выдача"),
    ("in_rent", "В аренде"),
    ("return", "Возврат"),
    ("review", "Проверка"),
    ("completed", "Завершено"),
]


def current_step_key(status: DealStatus) -> str:
    raw = status.value if isinstance(status, DealStatus) else str(status)
    if raw in ("requested",):
        return "requested"
    if raw in ("await_owner_decision",):
        return "owner_decision"
    if raw in ("kyc_required", "contract_drafted", "amendment_pending", "negotiation_in_progress"):
        return "contract_draft"
    if raw in ("waiting_signature", "amendment_waiting_signature"):
        return "signing"
    if raw in ("pre_handover",):
        return "handover"
    if raw in ("in_rent",):
        return "in_rent"
    if raw in ("waiting_return",):
        return "return"
    if raw in ("return_check",):
        return "review"
    if raw in ("completed",):
        return "completed"
    if raw in ("cancelled_before_sign", "cancelled_after_sign", "dispute_opened"):
        return "review"
    return "requested"



def build_steps(current_key: str) -> list[SettlementStep]:
    steps: list[SettlementStep] = []
    passed = True
    for key, label in STEP_ORDER:
        if key == current_key:
            steps.append(SettlementStep(key=key, label=label, active=True, done=False))
            passed = False
        else:
            steps.append(SettlementStep(key=key, label=label, active=False, done=passed))
    return steps



def role_for(user_id: int, deal: Deal, is_admin: bool) -> Literal["owner", "renter", "admin"]:
    if is_admin:
        return "admin"
    if user_id == deal.owner_id:
        return "owner"
    return "renter"



def allowed_actions(deal: Deal, role: str) -> list[SettlementAction]:
    status = deal.status.value if hasattr(deal.status, "value") else str(deal.status)
    actions: list[SettlementAction] = []

    if status in ("await_owner_decision",):
        if role == "owner":
            actions += [
                SettlementAction(key="accept", label="Подтвердить запрос"),
                SettlementAction(key="decline", label="Отклонить запрос"),
            ]
    elif status in ("kyc_required", "contract_drafted", "amendment_pending", "negotiation_in_progress"):
        if role == "owner":
            actions += [SettlementAction(key="upload_contract", label="Загрузить/обновить договор")]
        if role == "renter" and status != "negotiation_in_progress":
            actions += [
                SettlementAction(key="choose_sign_method_manual", label="Выбрать ручное подписание"),
                SettlementAction(key="choose_sign_method_sms", label="Выбрать СМС-подписание"),
            ]
    elif status in ("waiting_signature", "amendment_waiting_signature"):
        sign_method = getattr(deal, "sign_method", None)
        if role == "renter":
            if sign_method == SignMethod.MANUAL or str(sign_method) == "manual":
                actions += [SettlementAction(key="sign_manual", label="Загрузить подписанный договор")]
            else:
                actions += [SettlementAction(key="sign_sms", label="Подписать договор по СМС-коду")]
    elif status in ("pre_handover",):
        if role == "renter":
            actions += [
                SettlementAction(key="handover_ok", label="Принял ОК"),
                SettlementAction(key="handover_issues", label="Принял с замечаниями"),
                SettlementAction(key="handover_decline", label="Не беру"),
                SettlementAction(key="mark_taken", label="Забрал"),
            ]
    elif status in ("in_rent",):
        if role == "renter":
            actions += [SettlementAction(key="start_return", label="Начать возврат")]
    elif status in ("waiting_return",):
        if role == "owner":
            actions += [SettlementAction(key="confirm_return", label="Подтвердить возврат")]
    elif status in ("return_check",):
        if role == "renter":
            actions += [
                SettlementAction(
                    key="confirm_return",
                    label="Подтвердить результат проверки и завершить сделку",
                )
            ]
    return actions



def build_settlement_summary(deal: Deal) -> dict:
    return {
        "status": deal.status.value if hasattr(deal.status, "value") else str(deal.status),
        "item_id": deal.item_id,
        "chat_id": deal.chat_id,
        "period": {
            "start_at": deal.start_at,
            "end_at": deal.end_at,
            "agreed_start_at": deal.agreed_start_at,
            "agreed_end_at": deal.agreed_end_at,
        },
        "price": {
            "total": deal.price_total,
            "currency": deal.price_currency,
            "basis": deal.price_basis,
            "breakdown": deal.price_breakdown or {},
        },
        "signing": {
            "method": (
                deal.sign_method.value
                if getattr(deal.sign_method, "value", None)
                else str(deal.sign_method)
                if deal.sign_method
                else None
            ),
            "contract_document_id": getattr(deal, "contract_document_id", None),
            "chooser_role": "renter",
        },
    }
