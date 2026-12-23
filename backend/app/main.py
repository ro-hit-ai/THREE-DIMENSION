from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .avatars import router as avatars_router
from .chat_api import router as chat_router
from .config import API_SCHEMA, get_settings
from .heads import router as heads_router
from .speech import router as speech_router
from .talking_api import router as talking_router

settings = get_settings()
app = FastAPI(title=settings.app_name, version=settings.version)
app.include_router(avatars_router)
app.include_router(speech_router)
app.include_router(talking_router)
app.include_router(heads_router)
app.include_router(chat_router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "app": settings.app_name, "version": settings.version, "schema": API_SCHEMA}


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Same {"error": {code, message}} shape as the rest of the API."""
    parts = [f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()]
    return JSONResponse(status_code=422, content={"error": {"code": "invalid_request", "message": "; ".join(parts)}})
