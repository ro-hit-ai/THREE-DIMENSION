"""Application configuration, read from environment variables / the git-ignored .env at the repo root."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore")

    app_name: str = "Avatar Studio"
    version: str = "0.0.1"
    backend_host: str = "127.0.0.1"
    backend_port: int = 8000
    # Private data (photos, generated avatars, recordings). Git-ignored.
    storage_dir: Path = REPO_ROOT / "storage"


@lru_cache
def get_settings() -> Settings:
    return Settings()
