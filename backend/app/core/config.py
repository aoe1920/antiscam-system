import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="allow")

    PROJECT_NAME: str = "SmartGuard AntiScam API"
    VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    API_V1_STR: str = "/api/v1"

    # PostgreSQL / Supabase
    DATABASE_URL: str = ""
    POSTGRES_USER: str = "antiscam_admin"
    POSTGRES_PASSWORD: str = "antiscam_secret_pass"
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "antiscam_db"
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_KEY: str = ""

    @property
    def SQLALCHEMY_DATABASE_URI(self) -> str:
        raw = self.DATABASE_URL or (
            f"postgresql://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_SERVER}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )
        try:
            import asyncpg  # noqa: F401
            driver = "postgresql+asyncpg://"
        except ImportError:
            driver = "postgresql+psycopg://"
        for prefix in ("postgresql+asyncpg://", "postgresql+psycopg://", "postgresql://", "postgres://"):
            if raw.startswith(prefix):
                return driver + raw[len(prefix):]
        return raw

    # Neo4j Graph DB
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_USERNAME: str = ""
    NEO4J_PASSWORD: str = "antiscam_neo4j_pass"
    NEO4J_DATABASE: str = ""

    @property
    def EFFECTIVE_NEO4J_USER(self) -> str:
        return self.NEO4J_USERNAME or self.NEO4J_USER

    # Security & JWT
    SECRET_KEY: str = "super_secret_temporary_key_replace_in_prod_123456789"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 1 ngày

    # AI Services (Supports single GEMINI_API_KEY or comma-separated GEMINI_API_KEYS rotation)
    GEMINI_MODEL: str = "gemini-3.1-flash-lite-preview"
    GEMINI_API_KEY: str = ""
    GEMINI_API_KEYS: str = ""
    GOOGLE_SAFE_BROWSING_KEY: str = ""

    @property
    def GEMINI_KEY_POOL(self) -> list[str]:
        pool = [k.strip() for k in self.GEMINI_API_KEYS.split(",") if k.strip()]
        if self.GEMINI_API_KEY and self.GEMINI_API_KEY.strip() not in pool:
            pool.insert(0, self.GEMINI_API_KEY.strip())
        return pool

    # Latency Budgets (ms)
    FAST_PATH_BUDGET_MS: int = 100
    MOBILE_SCREENING_BUDGET_MS: int = 500

settings = Settings()
