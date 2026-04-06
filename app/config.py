from __future__ import annotations
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import List
from pathlib import Path

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    BOT_TOKEN: str
    ADMIN_IDS: str = ""
    SUPPORT_USERNAME: str = "@StepaZima"
    BRAND_NAME: str = "Telegram TURBO"

    # Public website (static) URL for compliance + legal docs
    PUBLIC_SITE_URL: str = ""  # e.g. https://turbo.example.ru

    BASE_PRICE_RUB: int = 199
    REFERRAL_DISCOUNT_INVITER_RUB: int = 50
    REFERRAL_DISCOUNT_INVITEE_RUB: int = 20
    MAX_USERS_PER_PROXY_DEFAULT: int = 10

    DB_URL: str = "sqlite+aiosqlite:///./data/app.db"

    PAYMENTS_ENABLED: bool = False
    PAYMENT_PROVIDER: str = "tinkoff"

    # Manual payment requisites (SBP / bank transfer)
    SBP_PHONE: str = ""          # e.g. +79991234567
    SBP_BANK: str = ""           # e.g. T-Банк
    SBP_RECIPIENT: str = ""      # e.g. ИП Иванов И.И.

    # Future Tinkoff
    TINKOFF_TERMINAL_KEY: str = ""
    TINKOFF_PASSWORD: str = ""
    SUCCESS_URL: str = ""
    FAIL_URL: str = ""

    @field_validator("ADMIN_IDS")
    @classmethod
    def _validate_admin_ids(cls, v: str) -> str:
        return v.strip()

    def admin_id_list(self) -> List[int]:
        if not self.ADMIN_IDS:
            return []
        return [int(x.strip()) for x in self.ADMIN_IDS.split(",") if x.strip()]

settings = Settings()

# --- Legal documents stored inside the project ---
# Keep versions as constants for auditability.
OFFER_VERSION = "2026-02-26"
PD_VERSION = "2026-02-26"

BASE_DIR = Path(__file__).resolve().parent.parent
DOCS_DIR = BASE_DIR / "assets" / "docs"

def offer_pdf_path() -> Path:
    return DOCS_DIR / f"offer_v{OFFER_VERSION}.pdf"

def pd_policy_pdf_path() -> Path:
    return DOCS_DIR / f"pd_policy_v{PD_VERSION}.pdf"


def public_url(path: str) -> str:
    """Join PUBLIC_SITE_URL with a path beginning with '/'."""
    base = (settings.PUBLIC_SITE_URL or "").rstrip("/")
    if not base:
        return path  # fallback; Telegram will ignore if not valid URL
    if not path.startswith("/"):
        path = "/" + path
    return base + path

def doc_page_url(slug: str) -> str:
    """URL to an HTML page under /docs/<slug>.html on the public site."""
    return public_url(f"/docs/{slug}.html")
