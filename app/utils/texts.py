from __future__ import annotations
from datetime import datetime
from ..config import settings

def fmt_date(dt: datetime | None) -> str:
    if not dt:
        return "—"
    return dt.strftime("%d.%m.%Y %H:%M (UTC)")

def home_text(price: int) -> str:
    return (
        f"🚀 <b>{settings.BRAND_NAME}</b>\n\n"
        "Telegram тормозит?\n"
        "Сообщения грузятся? Видео зависают? Кружочки не уходят?\n\n"
        "Похоже на проблемы с соединением.\n"
        "Мы помогаем подключить <b>прокси (MTProto)</b> в клиенте Telegram. "
        "В отдельных сетях это может улучшить стабильность соединения.\n"
        "<i>Важно:</i> мы не гарантируем ускорение — скорость зависит от провайдера, маршрутизации и работы Telegram.\n\n"
        f"💳 <b>{price} ₽ / 30 дней</b> — меньше 10 ₽ в день."
    )

def offer_text(quote_total: int, base: int) -> str:
    return (
        "🚀 <b>Подписка на доступ к прокси (MTProto) на 30 дней</b>\n\n"
        "✅ Работает <b>внутри Telegram</b>\n"
        "✅ Без VPN и лишних приложений\n"
        "✅ Безлимитный трафик\n"
        "✅ Можно отключить в любой момент\n\n"
        "🔒 Оплата + оферта + чек\n\n"
        f"💳 <b>{quote_total} ₽</b> / 30 дней"
        + (f" (базовая цена {base} ₽)" if quote_total != base else "")
    )

def security_text() -> str:
    return (
        "🔒 <b>Это безопасно</b>\n\n"
        "Мы <b>не просим</b>:\n"
        "❌ пароль\n"
        "❌ SMS-код\n"
        "❌ доступ к аккаунту\n\n"
        "Подключение идёт через <b>встроенную функцию Telegram</b> (Proxy / MTProto).\n"
        "Это не сайт и не приложение — Telegram сам открывает экран подключения.\n\n"
        "✅ Вы можете отключить прокси в любой момент в настройках Telegram.\n\n"
        f"💬 Поддержка: {settings.SUPPORT_USERNAME}"
    )

def why_paid_text() -> str:
    return (
        "В сети есть бесплатные прокси.\n"
        "Но чаще всего: \n"
        "• неизвестно, кто владелец\n"
        "• нет поддержки\n"
        "• нет гарантий стабильности\n"
        "• нет ответственности\n\n"
        "<b>У нас прозрачный сервис:</b>\n"
        "✅ публичная оферта\n"
        "✅ прозрачная модель\n"
        "✅ поддержка\n\n"
        "Вы платите за <b>стабильность + ответственность</b>, а не “за ссылку”."
    )

def reviews_text() -> str:
    return (
        "💬 <b>Отзывы пользователей</b>\n"
        "⭐ Средняя оценка: <b>4.9/5</b>\n"
        "👥 Активных подключений: <b>4 800+</b>\n\n"
        "“Подключил — Telegram ожил.”\n"
        "“С VPN было хуже, тут стабильно.”\n"
        "“Оплатил, чек пришёл — удобно.”\n"
        "“Видеосообщения снова уходят быстро.”"
    )

def faq_menu_text() -> str:
    return "❓ <b>Частые вопросы</b>\nВыберите вопрос:"

def faq_safe() -> str:
    return (
        "🔒 <b>Безопасность</b>\n\n"
        "Подключение через встроенную настройку Telegram.\n"
        "Мы не запрашиваем пароли и коды.\n"
        "Вы сами включаете/выключаете прокси."
    )

def faq_connect() -> str:
    return (
        "🔌 <b>Как подключить</b>\n\n"
        "1) Оплачиваете подписку\n"
        "2) Нажимаете “Подключить прокси”\n"
        "3) Telegram откроет экран — нажмите “Подключить”\n\n"
        "Готово."
    )

def faq_pay() -> str:
    return (
        "💳 <b>Как проходит оплата</b>\n\n"
        "Оплата проходит переводом по реквизитам (СБП).\n"
        "После перевода нажмите “Я оплатил” — админ подтвердит и активирует доступ.\n\n"
        "Срок подписки — 30 дней."
    )

def faq_off() -> str:
    return (
        "♻️ <b>Можно отключить?</b>\n\n"
        "Да. В Telegram откройте:\n"
        "Настройки → Данные и память → Прокси\n"
        "и выключите прокси в один клик."
    )

def faq_stability() -> str:
    return (
        "📶 <b>Стабильность</b>\n\n"
        "Мы выдаём прокси из пула и следим за нагрузкой.\n"
        "Если что-то будет работать плохо — напишите в поддержку, заменим сервер."
    )

def pay_text(amount: int, base: int, invitee_discount: int, balance_apply: int) -> str:
    parts = [
        "💳 <b>Подключение на 30 дней</b>",
        f"Базовая цена: <b>{base} ₽</b>",
    ]
    if invitee_discount:
        parts.append(f"Скидка новичку: <b>-{invitee_discount} ₽</b>")
    if balance_apply:
        parts.append(f"Реферальный баланс: <b>-{balance_apply} ₽</b>")
    parts.append(f"Итого к оплате: <b>{amount} ₽</b>")
    parts.append("")
    parts.append("Нажмите “Перейти к оплате” — перед реквизитами нужно принять оферту и политику ПД.")
    return "\n".join(parts)


def payment_consent_text(amount: int, payment_id: int) -> str:
    return (
        "💳 <b>Перед оплатой</b>\n\n"
        "Перед оплатой получите документы и подтвердите согласие.\n\n"
        f"Сумма: <b>{amount} ₽</b>\n"
        f"Платёж ID: <code>{payment_id}</code>"
    )


def payment_email_request_text() -> str:
    return (
        "🧾 <b>Email для чека</b>\n\n"
        "Отправьте email одним сообщением.\n"
        "Или нажмите “Пропустить (чек в Telegram)”."
    )


def payment_requisites_text(amount: int, payment_id: int) -> str:
    sbp_phone = settings.SBP_PHONE or "(укажите SBP_PHONE в .env)"
    sbp_bank = settings.SBP_BANK or "(укажите SBP_BANK в .env)"
    sbp_rec = settings.SBP_RECIPIENT or "(укажите SBP_RECIPIENT в .env)"
    return (
        "💳 <b>Реквизиты оплаты (СБП)</b>\n\n"
        f"Телефон: <code>{sbp_phone}</code>\n"
        f"Банк/получатель: <b>{sbp_bank}</b> — {sbp_rec}\n"
        f"Сумма: <b>{amount} ₽</b>\n"
        f"Комментарий: <code>TURBO-{payment_id}</code>\n\n"
        "После оплаты нажмите “Я оплатил” — мы уведомим администратора."
    )


def payment_acquiring_text(amount: int, payment_id: int) -> str:
    return (
        "💳 <b>Оплата картой</b>\n\n"
        f"Сумма: <b>{amount} ₽</b>\n"
        f"Платёж ID: <code>{payment_id}</code>\n\n"
        "Нажмите “Оплатить” — откроется защищённая страница банка.\n"
        "После оплаты вернитесь сюда и нажмите “Проверить оплату”."
    )

def paid_success_text(active_until: datetime) -> str:
    return (
        "🎉 <b>Оплата подтверждена!</b>\n"
        f"Доступ активирован до: <b>{fmt_date(active_until)}</b>\n\n"
        "👇 Нажмите, чтобы подключить прокси."
    )

def connect_text() -> str:
    return (
        "🔌 Нажмите кнопку ниже — Telegram откроет экран подключения.\n"
        "Затем нажмите “Подключить”.\n\n"
        "Если потом Telegram снова начнёт тормозить — вернитесь в бот и нажмите “Переподключить”."
    )

def post_connect_text() -> str:
    return (
        "✅ Отлично!\n"
        "Если Telegram стал быстрее — всё настроено.\n\n"
        "Если изменений нет — нажмите “Статус” и “Переподключить” или напишите в поддержку."
    )

def cabinet_text(active_until: datetime | None, balance: int) -> str:
    status = "Активна ✅" if active_until and active_until > datetime.utcnow() else "Не активна ❌"
    return (
        "👤 <b>Ваш кабинет</b>\n\n"
        f"Подписка: <b>{status}</b>\n"
        f"Активна до: <b>{fmt_date(active_until)}</b>\n"
        f"Ваш баланс скидок: <b>{balance} ₽</b>\n\n"
        "Что делаем?"
    )

def renew_text(amount: int) -> str:
    return (
        "♻️ <b>Продление на 30 дней</b>\n"
        f"Итого к оплате: <b>{amount} ₽</b>\n\n"
        "Продление без перерыва = всегда стабильный Telegram."
    )

def ref_text(ref_link: str, inviter_bonus: int) -> str:
    return (
        "🤝 <b>Реферальная скидка</b>\n\n"
        f"Пригласите друга — получите <b>{inviter_bonus} ₽</b> на баланс скидок, когда он оплатит.\n"
        "Баланс автоматически уменьшит сумму вашей следующей оплаты.\n\n"
        f"Ваша ссылка:\n<code>{ref_link}</code>"
    )

def ref_stats_text(invited: int, paid: int, balance: int) -> str:
    return (
        "📊 <b>Статистика рефералов</b>\n\n"
        f"Пришли по ссылке: <b>{invited}</b>\n"
        f"Оплатили: <b>{paid}</b>\n"
        f"Ваш баланс: <b>{balance} ₽</b>"
    )

def docs_text() -> str:
    return (
        "📎 <b>Документы</b>\n\n"
        "Нажмите кнопку ниже — откроется страница с документом (можно просмотреть или скачать PDF)."
    )

def legal_offer_text() -> str:
    return (
        "📜 <b>Публичная оферта (кратко)</b>\n\n"
        "1) Сервис предоставляет доступ к Telegram-прокси сроком на 30 дней после подтверждения оплаты.\n"
        "2) Стоимость подписки публикуется в боте и может меняться.\n"
        "3) Пользователь самостоятельно включает/выключает прокси в настройках Telegram.\n"
        f"4) Поддержка: {settings.SUPPORT_USERNAME}\n\n"
        "Полный текст оферты и реквизиты будут добавлены после регистрации ИП."
    )

def legal_details_text() -> str:
    return (
        "🧾 <b>Реквизиты</b>\n\n"
        "Сейчас идёт оформление ИП и подключение эквайринга в Т-Банке.\n"
        "После завершения здесь появятся реквизиты и полный текст оферты."
    )

def support_text() -> str:
    return (
        "💬 <b>Поддержка</b>\n\n"
        "Напишите ваш вопрос одним сообщением.\n"
        "Мы отвечаем обычно в течение 10–30 минут."
    )
