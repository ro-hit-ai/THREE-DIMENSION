import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .avatars import router as avatars_router
from .chat_api import router as chat_router
from .dating import router as dating_router
from .dating_matches import router as dating_matches_router
from .dating_photos import router as dating_photos_router
from .dating_reports import router as dating_reports_router
from .dating_reveal import router as dating_reveal_router
from .dating_video import router as dating_video_router
from .config import API_SCHEMA, get_settings
from .heads import router as heads_router
from .lobby_dating import LobbyDating
from .rooms import start_room_server
from .speech import router as speech_router
from .talking_api import router as talking_router
from .whispers import router as whispers_router

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """The room server (rooms.py) runs next to the API, on its own port, for as long as the backend does."""
    rooms = None
    if settings.rooms_port:
        try:
            rooms = await start_room_server(settings.rooms_host, settings.rooms_port, settings.rooms_capacity, LobbyDating(settings.storage_dir))
        except OSError as e:  # the port is taken (another backend running?): the rest of the app still works
            logging.getLogger("avatar.rooms").warning("Live rooms are off: port %s could not be opened (%s)", settings.rooms_port, e)
    yield
    if rooms:
        rooms.close()
        await rooms.wait_closed()


app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan)
app.include_router(avatars_router)
app.include_router(speech_router)
app.include_router(talking_router)
app.include_router(heads_router)
app.include_router(chat_router)
app.include_router(dating_router)
app.include_router(dating_matches_router)
app.include_router(dating_photos_router)
app.include_router(dating_reports_router)
app.include_router(dating_reveal_router)
app.include_router(dating_video_router)
app.include_router(whispers_router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "app": settings.app_name, "version": settings.version, "schema": API_SCHEMA}


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """Same {"error": {code, message}} shape as the rest of the API."""
    parts = [f"{'.'.join(str(p) for p in e['loc'] if p != 'body')}: {e['msg']}" for e in exc.errors()]
    return JSONResponse(status_code=422, content={"error": {"code": "invalid_request", "message": "; ".join(parts)}})
