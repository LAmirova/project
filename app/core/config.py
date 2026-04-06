import os
import logging
from logging.handlers import RotatingFileHandler
from dataclasses import dataclass, field
from typing import List, Optional

from dotenv import load_dotenv

# Load .env as early as possible
load_dotenv()


# ------------------------------
# Helpers
# ------------------------------
def _parse_origins_env(value: Optional[str]) -> List[str]:
    """
    Превращает строку из ENV в список origins.
    Примеры:
      None / ""                  -> ["*"]
      "*"                        -> ["*"]
      "http://a"                 -> ["http://a"]
      "http://a, https://b"      -> ["http://a", "https://b"]
    """
    if not value:
        return ["*"]
    v = value.strip()
    if v == "*":
        return ["*"]
    return [part.strip() for part in v.split(",") if part.strip()]


# ------------------------------
# Logging
# ------------------------------
def setup_logging() -> None:
    """Configure root logging once. Safe to call multiple times."""
    if getattr(setup_logging, "_configured", False):
        return

    log_level = os.getenv("LOG_LEVEL", "INFO").upper()

    handlers: List[logging.Handler] = [
        logging.StreamHandler(),
    ]

    # File handler is optional but useful in проде
    log_file = os.getenv("LOG_FILE", "app.log")
    try:
        handlers.insert(
            0,
            RotatingFileHandler(
                filename=log_file,
                maxBytes=int(os.getenv("LOG_MAX_BYTES", str(5 * 1024 * 1024))),
                backupCount=int(os.getenv("LOG_BACKUP_COUNT", "3")),
                encoding="utf-8",
            ),
        )
    except Exception:
        # если путь недоступен — не падаем, просто работаем без файла
        pass

    logging.basicConfig(
        level=getattr(logging, log_level, logging.INFO),
        format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
        handlers=handlers,
    )

    setup_logging._configured = True  # type: ignore[attr-defined]


# ------------------------------
# Settings
# ------------------------------
@dataclass(frozen=True)
class Settings:
    # App
    APP_TITLE: str = os.getenv("APP_TITLE", "Laurink")
    APP_DESCRIPTION: str = os.getenv("APP_DESCRIPTION", "API сервера по аренде")
    APP_VERSION: str = os.getenv("APP_VERSION", "1.0.0")
    DEBUG: bool = os.getenv("DEBUG", "false").lower() in {"1", "true", "yes"}

    # Security & Auth
    SECRET_KEY: str = os.getenv(
        "SECRET_KEY",
        "a1b2c3d4e5f678901234567890abcdefa1b2c3d4e5f67890abcd",
    )
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10000"))
    MAX_PASSWORD_LENGTH: int = int(os.getenv("MAX_PASSWORD_LENGTH", "128"))

    # Rate limits
    MAX_LOGIN_ATTEMPTS: int = int(os.getenv("MAX_LOGIN_ATTEMPTS", "5"))
    COOLDOWN_SECONDS: int = int(os.getenv("COOLDOWN_SECONDS", "30"))

    # CORS (оставляем обе переменные для обратной совместимости)
    CORS_ALLOW_ORIGINS: List[str] = field(
        default_factory=lambda: _parse_origins_env(os.getenv("CORS_ALLOW_ORIGINS"))
    )
    CORS_ORIGINS: List[str] = field(
        default_factory=lambda: _parse_origins_env(os.getenv("CORS_ORIGINS", "*"))
    )

    # Database
    # (!) добавлен дефолт для запуска «под чистую»
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./app.db")

    # Redis
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost")

    # Misc
    SMS_SENDER: str = os.getenv("SMS_SENDER", "YourApp")
    FASTAPI_BASE_URL: str = os.getenv("FASTAPI_BASE_URL", "localhost:8080")

    # Yandex Maps
    YANDEX_GEOCODER_API_KEY: str = os.getenv("YANDEX_GEOCODER_API_KEY", "")
    YANDEX_SUGGEST_API_KEY: str = os.getenv("YANDEX_SUGGEST_API_KEY", "")
    YANDEX_ROUTING_API_KEY: str = os.getenv("YANDEX_ROUTING_API_KEY", "")

    YANDEX_GEOCODER_URL: str = os.getenv("YANDEX_GEOCODER_URL", "https://geocode-maps.yandex.ru/v1/")
    YANDEX_SUGGEST_URL: str = os.getenv("YANDEX_SUGGEST_URL", "https://suggest-maps.yandex.ru/v1/suggest")
    YANDEX_ROUTING_URL: str = os.getenv("YANDEX_ROUTING_URL", "https://api.routing.yandex.net/v2/route")

    # --- Служебные производные поля/свойства (без изменения публичного API) ---

    @property
    def EFFECTIVE_CORS_ORIGINS(self) -> List[str]:
        """
        Совмещённый список origins:
        - если задан CORS_ORIGINS (новый формат) -> он имеет приоритет;
        - иначе — CORS_ALLOW_ORIGINS (старый формат);
        - иначе — ["*"].
        """
        return self.CORS_ORIGINS or self.CORS_ALLOW_ORIGINS or ["*"]


# Module-level singleton
_settings: Optional[Settings] = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = Settings()
    return _settings


# Convenience: initialize logging on import unless opted out
if os.getenv("INIT_LOGGING_ON_IMPORT", "1") == "1":
    setup_logging()
