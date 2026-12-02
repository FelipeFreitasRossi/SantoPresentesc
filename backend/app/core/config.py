from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "SantoPresentesc API"

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db: str = "santopresentesc"

    jwt_secret: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    jwt_expires_minutes: int = 60 * 24 * 7

    cors_origins: str = "http://localhost:8081,http://127.0.0.1:8081"

    # Fidelidade
    loyalty_welcome_bonus: int = 100
    loyalty_points_per_real: float = 1.0
    loyalty_point_value_cents: int = 5
    loyalty_min_redeem: int = 100
    loyalty_max_redeem_percent: int = 30

    # Frete
    shipping_standard_cents: int = 1990
    shipping_express_cents: int = 3490
    shipping_free_from_cents: int = 29900

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
