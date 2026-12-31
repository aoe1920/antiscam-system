import hashlib
import hmac
import os
import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEFAULT_DEV_SECRET = "super_secret_temporary_key_replace_in_prod_123456789"
_EPHEMERAL_FALLBACK_SECRET = secrets.token_hex(32)

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="allow")

    PROJECT_NAME: str = "SmartGuard"
    VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    API_V1_STR: str = "/api/v1"

    DATABASE_URL: str = ""
    POSTGRES_USER: str = "antiscam_admin"
    POSTGRES_PASSWORD: str = "antiscam_secret_pass"
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "antiscam_db"
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""
    SUPABASE_KYC_BUCKET: str = "dispute-documents"
    KYC_RETENTION_DAYS: int = 30

    @property
    def SQLALCHEMY_DATABASE_URI(self) -> str:
        raw = self.DATABASE_URL or (
            f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_SERVER}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )
        try:
            import asyncpg
            driver = "postgresql+asyncpg://"
        except ImportError:
            driver = "postgresql+psycopg://"
        for prefix in ("postgresql+asyncpg://", "postgresql+psycopg://", "postgresql://", "postgres://"):
            if raw.startswith(prefix):
                return driver + raw[len(prefix):]
        return raw

    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_USERNAME: str = ""
    NEO4J_PASSWORD: str = "antiscam_neo4j_pass"
    NEO4J_DATABASE: str = ""

    @property
    def EFFECTIVE_NEO4J_USER(self) -> str:
        return self.NEO4J_USERNAME or self.NEO4J_USER

    SECRET_KEY: str = _DEFAULT_DEV_SECRET
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24
    USER_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 30
    SOS_REQUIRE_AUTH: bool = False
    HISTORY_REQUIRE_AUTH: bool = False
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "https://antiscam-system.vercel.app"

    @property
    def EFFECTIVE_SECRET_KEY(self) -> str:
        raw = (self.SECRET_KEY or "").strip()
        if self.APP_ENV.lower() != "production":
            return raw or _DEFAULT_DEV_SECRET
        if raw and raw != _DEFAULT_DEV_SECRET and len(raw) >= 24:
            return raw
        seed = (self.DATABASE_URL or self.SUPABASE_SERVICE_KEY or self.NEO4J_PASSWORD or "").strip()
        if seed and seed not in ("antiscam_secret_pass", "antiscam_neo4j_pass"):
            return hmac.new(b"smartguard-jwt-key-derivation-v1", seed.encode("utf-8"), hashlib.sha256).hexdigest()
        return _EPHEMERAL_FALLBACK_SECRET

    GEMINI_MODEL: str = "gemini-3.1-flash-lite-preview"
    GEMINI_API_KEY: str = ""
    GEMINI_API_KEYS: str = ""
    GOOGLE_SAFE_BROWSING_KEY: str = ""
    GOOGLE_CLIENT_ID: str = ""

    @property
    def GEMINI_KEY_POOL(self) -> list[str]:
        pool = [k.strip() for k in self.GEMINI_API_KEYS.split(",") if k.strip()]
        if self.GEMINI_API_KEY and self.GEMINI_API_KEY.strip() not in pool:
            pool.insert(0, self.GEMINI_API_KEY.strip())
        return pool

    FAST_PATH_BUDGET_MS: int = 100
    MOBILE_SCREENING_BUDGET_MS: int = 500
    REDIS_URL: str = ""
    PG_POOL_MAX_IDLE: int = 4
    CORS_ORIGINS: str = "*"

    @property
    def EFFECTIVE_CORS_ORIGINS(self) -> list[str]:
        raw = (self.CORS_ORIGINS or "*").strip()
        if raw == "*":
            return ["*"]
        return [item.strip() for item in raw.split(",") if item.strip()] or ["*"]

settings = Settings()
