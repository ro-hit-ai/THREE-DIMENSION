from fastapi import FastAPI

from .avatars import router as avatars_router
from .config import get_settings

settings = get_settings()
app = FastAPI(title=settings.app_name, version=settings.version)
app.include_router(avatars_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name, "version": settings.version}
