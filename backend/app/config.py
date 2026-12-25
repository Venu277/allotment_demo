from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "dev"
    database_url: str = "sqlite:///./dineyatra.db"
    redis_url: str = ""
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    google_review_url: str = "https://g.page/r/dineyatra-demo/review"
    max_reward_per_party: int = 100
    default_grace_seconds: int = 600
    venue_code: str = "v_demo"
    overload_threshold: int = 80
    auto_replan_enabled: bool = False
    auto_replan_interval_sec: int = 30
    grace_sweep_interval_sec: int = 15
    rate_limit_per_min: int = 60
    enable_background_workers: bool = True

    # Auth & security hardening
    auth_enabled: bool = False
    host_api_key: str = ""
    kds_api_key: str = ""
    owner_api_key: str = ""
    admin_api_key: str = ""
    trusted_hosts: str = "*"
    trust_proxy_headers: bool = False
    max_request_bytes: int = 262144
    max_ws_connections: int = 200
    error_webhook_url: str = ""
    sentry_dsn: str = ""
    expose_wifi_password_public: bool = False
    enable_docs: bool = True

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def trusted_host_list(self) -> list[str]:
        return [h.strip() for h in self.trusted_hosts.split(",") if h.strip()]

    @property
    def normalized_database_url(self) -> str:
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
