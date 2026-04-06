"""Inline keyboards for the bot.

Why this file exists:
- Telegram renders inline keyboards row-by-row.
- If you don't explicitly define rows (layout), buttons fall into a single column.
- This module centralizes layouts + button labels so the whole project looks consistent.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Optional

from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from aiogram.utils.keyboard import InlineKeyboardBuilder

from ..config import doc_page_url


@dataclass(frozen=True)
class Btn:
    text: str
    cb: Optional[str] = None
    url: Optional[str] = None
    switch_inline_query: Optional[str] = None

    def to_aiogram(self) -> InlineKeyboardButton:
        return InlineKeyboardButton(
            text=self.text,
            callback_data=self.cb,
            url=self.url,
            switch_inline_query=self.switch_inline_query,
        )


def _mk(buttons: Iterable[Btn], layout: tuple[int, ...]) -> InlineKeyboardMarkup:
    builder = InlineKeyboardBuilder()
    for b in buttons:
        builder.add(b.to_aiogram())
    builder.adjust(*layout)
    return builder.as_markup()


class UI:
    """Layout presets for reuse."""

    # CTA as full-width row, then 2 actions side-by-side, then back.
    CTA_FULL_THEN_ACTIONS = (1, 2, 1)


BTN = {
    "speed": "⚡ Ускорить Telegram",
    "security": "🔐 Это безопасно?",
    "security_short": "🔐 Безопасность",
    "reviews": "💬 Отзывы",
    "faq": "❓ Вопросы",
    "cabinet": "👤 Кабинет",
    "pay_299": "💳 Подключить за 299 ₽",
    "pay_299_alt": "💳 Подключиться за 299 ₽",
    "pay": "💳 Подключиться",
    "why_paid": "❓ Почему платно?",
    "guarantees": "🔒 Гарантии безопасности",
    "legal": "📜 Оферта и реквизиты",
    "support": "💬 Поддержка",
    "back": "◀ Назад",
    "home": "🏠 Главная",
    "paid": "✅ Я оплатил",
    "pay_go": "💳 Перейти к оплате",
    "connect_proxy": "🔌 Подключить прокси",
    "reconnect": "🔄 Переподключить",
    "status": "📊 Статус",
    "renew": "💳 Продлить на 30 дней",
    "ref": "🤝 Реферальная скидка",
    "share": "📩 Поделиться ссылкой",
    "invites": "📊 Мои приглашения",
    "renew_short": "💳 Подключиться/Продлить",
    "offer_short": "📜 Оферта (кратко)",
    "details_short": "🧾 Реквизиты (заполнить позже)",
    "docs": "📎 Документы",
    "connected": "✅ Я подключил",
    "back_cabinet": "◀ Назад в кабинет",
    "back_faq": "◀ Назад к вопросам",
}


def kb_documents() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("📄 Оферта (PDF)", cb="doc_offer"),
            Btn("🔐 Политика ПД (PDF)", cb="doc_pd"),
            Btn(BTN["back"], cb="go_security"),
        ],
        layout=(1, 1, 1),
    )


def kb_payment_consent(payment_id: int) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("📄 Получить оферту (PDF)", cb=f"pay_doc_offer:{payment_id}"),
            Btn("🔐 Получить политику ПД (PDF)", cb=f"pay_doc_pd:{payment_id}"),
            Btn("✅ Принимаю условия", cb=f"pay_accept:{payment_id}"),
            Btn("❌ Отмена", cb=f"pay_cancel:{payment_id}"),
        ],
        layout=(1, 1, 1, 1),
    )


def kb_payment_email(payment_id: int) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("Пропустить (чек в Telegram)", cb=f"pay_skip_email:{payment_id}"),
            Btn("❌ Отмена", cb=f"pay_cancel:{payment_id}"),
        ],
        layout=(1, 1),
    )


def kb_payment_requisites(payment_id: int) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("✅ Я оплатил", cb=f"pay_paid:{payment_id}"),
            Btn(BTN["back"], cb="go_pay"),
        ],
        layout=(1, 1),
    )


def kb_payment_acquiring(payment_url: str, payment_id: int) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("💳 Оплатить", url=payment_url),
            Btn("🔄 Проверить оплату", cb=f"pay_check:{payment_id}"),
            Btn("❌ Отмена", cb=f"pay_cancel:{payment_id}"),
        ],
        layout=(1, 1, 1),
    )


def kb_home(is_active: bool) -> InlineKeyboardMarkup:
    buttons = [
        Btn(BTN["speed"], cb="go_speed"),
        Btn(BTN["security"], cb="go_security"),
        Btn(BTN["reviews"], cb="go_reviews"),
        Btn(BTN["faq"], cb="go_faq"),
    ]
    if is_active:
        # speed | cabinet, then security, then reviews | faq
        buttons.insert(1, Btn(BTN["cabinet"], cb="go_cabinet"))
        return _mk(buttons, layout=(2, 1, 2))
    # speed, security, then reviews | faq
    return _mk(buttons, layout=(1, 1, 2))


def kb_offer() -> InlineKeyboardMarkup:
    # 2-column grid + back
    return _mk(
        [
            Btn(BTN["pay_299"], cb="go_pay"),
            Btn(BTN["guarantees"], cb="go_security"),
            Btn(BTN["why_paid"], cb="go_why_paid"),
            Btn(BTN["reviews"], cb="go_reviews"),
            Btn(BTN["back"], cb="go_home"),
        ],
        layout=(2, 2, 1),
    )


def kb_security() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["pay_go"], cb="go_pay"),
            Btn(BTN["docs"], cb="go_docs"),
            Btn("❓ FAQ", cb="go_faq"),
            Btn(BTN["back"], cb="go_offer"),
        ],
        layout=(2, 1, 1),
    )


def kb_why_paid() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("💳 Подключить прокси (MTProto)", cb="go_pay"),
            Btn(BTN["security_short"], cb="go_security"),
            Btn(BTN["back"], cb="go_offer"),
        ],
        layout=(2, 1),
    )


def kb_reviews() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["pay_299_alt"], cb="go_pay"),
            Btn(BTN["security_short"], cb="go_security"),
            Btn(BTN["back"], cb="go_offer"),
        ],
        layout=(2, 1),
    )


def kb_faq_menu() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("🔐 Это безопасно?", cb="faq_safe"),
            Btn("🔌 Как подключить?", cb="faq_connect"),
            Btn("💳 Как проходит оплата?", cb="faq_pay"),
            Btn("♻️ Можно отключить?", cb="faq_off"),
            Btn("📶 Будет ли стабильно?", cb="faq_stability"),
            Btn(BTN["support"], cb="go_support"),
            Btn(BTN["pay"], cb="go_pay"),
            Btn(BTN["back"], cb="go_offer"),
        ],
        # 2-column grid where possible, then CTA + back
        layout=(2, 2, 2, 1, 1),
    )


def kb_pay(amount_text: str) -> InlineKeyboardMarkup:
    # CTA full-width, then "I paid" + "Security" on one row, then back.
    return _mk(
        [
            Btn(f"💳 Перейти к оплате ({amount_text})", cb="pay_link"),
            Btn(BTN["paid"], cb="pay_check"),
            Btn(BTN["security_short"], cb="go_security"),
            Btn(BTN["back"], cb="go_offer"),
        ],
        layout=UI.CTA_FULL_THEN_ACTIONS,
    )


def kb_paid_ready() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["connect_proxy"], cb="connect_proxy"),
            Btn(BTN["cabinet"], cb="go_cabinet"),
            Btn(BTN["support"], cb="go_support"),
        ],
        layout=(2, 1),
    )


def kb_connect(proxy_link: str) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn("🔌 Подключить в Telegram", url=proxy_link),
            Btn(BTN["connected"], cb="post_connect"),
            Btn(BTN["back_cabinet"], cb="go_cabinet"),
        ],
        layout=(1, 2),
    )


def kb_cabinet() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["status"], cb="cabinet_status"),
            Btn(BTN["reconnect"], cb="connect_proxy"),
            Btn(BTN["renew"], cb="go_renew"),
            Btn(BTN["ref"], cb="go_ref"),
            Btn(BTN["support"], cb="go_support"),
            Btn("❓ FAQ", cb="go_faq"),
            Btn(BTN["home"], cb="go_home"),
        ],
        layout=(2, 2, 2, 1),
    )


def kb_renew(amount_text: str) -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(f"💳 Продлить ({amount_text})", cb="renew_pay_link"),
            Btn(BTN["back"], cb="go_cabinet"),
        ],
        layout=(1, 1),
    )


def kb_ref() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(
                BTN["share"],
                switch_inline_query="Telegram TURBO — прокси (MTProto) для Telegram",
            ),
            Btn(BTN["invites"], cb="ref_stats"),
            Btn(BTN["renew_short"], cb="go_renew"),
            Btn(BTN["back"], cb="go_cabinet"),
        ],
        layout=(1, 2, 1),
    )


def kb_legal() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["offer_short"], cb="legal_offer"),
            Btn(BTN["details_short"], cb="legal_details"),
            Btn(BTN["pay"], cb="go_pay"),
            Btn(BTN["back"], cb="go_security"),
        ],
        layout=(2, 2),
    )


def kb_back_to_faq() -> InlineKeyboardMarkup:
    return _mk(
        [
            Btn(BTN["pay"], cb="go_pay"),
            Btn(BTN["back_faq"], cb="go_faq"),
        ],
        layout=(2,),
    )
