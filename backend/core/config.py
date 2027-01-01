from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    GEMINI_API_KEY: str = ""
    AI_DETERMINISTIC_ONLY: bool = True
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    DATABASE_URL: str = "sqlite:///./theotax.db"
    FRONTEND_ORIGIN: str = "http://localhost:5173"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def supabase_rest_url(self) -> str:
        raw = (self.SUPABASE_URL or "").strip().rstrip("/")
        if not raw:
            return ""
        if raw.endswith("/rest/v1"):
            return raw
        return f"{raw}/rest/v1"

    @property
    def has_supabase(self) -> bool:
        url = self.supabase_rest_url
        key = (self.SUPABASE_SERVICE_ROLE_KEY or "").strip()
        return (
            bool(url)
            and bool(key)
            and not key.lower().startswith(("your_", "isi_"))
        )

    @property
    def has_gemini_key(self) -> bool:
        if self.AI_DETERMINISTIC_ONLY:
            return False
        key = (self.GEMINI_API_KEY or "").strip()
        return (
            bool(key)
            and len(key) > 20
            and not key.lower().startswith(("your_", "isi_", "paste_"))
        )


settings = Settings()
