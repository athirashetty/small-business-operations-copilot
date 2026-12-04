"""Backend runtime configuration loaded from environment variables."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

# Load .env from repo root or backend directory if present.
load_dotenv(REPO_ROOT / ".env")
load_dotenv(BACKEND_DIR / ".env")


def _default_sqlite_url() -> str:
    env_path = os.getenv("DUKAAN_DB_PATH")
    db_path = Path(env_path) if env_path else (BACKEND_DIR / "dukaan_saathi.sqlite3")
    return f"sqlite:///{db_path.resolve().as_posix()}"


class Settings:
    """Application configuration with safe local defaults."""

    def __init__(self) -> None:
        raw_db_url = os.getenv("DATABASE_URL", "").strip()
        self.database_url: str = raw_db_url or _default_sqlite_url()
        self.secret_key: str = (
            os.getenv("SECRET_KEY", "").strip()
            or "dev-only-dukaan-saathi-secret-key-change-in-production-32chars"
        )
        self.access_token_expire_minutes: int = int(
            os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60")
        )
        self.refresh_token_expire_days: int = int(
            os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7")
        )
        raw_origins = os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        )
        self.cors_origins: list[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]
        self.gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_model: str = (
            os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
        )
        self.whatsapp_business_token: str = os.getenv(
            "WHATSAPP_BUSINESS_TOKEN", ""
        ).strip()
        self.whatsapp_phone_number_id: str = os.getenv(
            "WHATSAPP_PHONE_NUMBER_ID", ""
        ).strip()
        self.disable_rate_limit: bool = os.getenv(
            "DISABLE_RATE_LIMIT", ""
        ).lower() in ("1", "true", "yes")


@lru_cache
def get_settings() -> Settings:
    return Settings()
