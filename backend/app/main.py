from contextlib import asynccontextmanager
import logging
import uuid

from fastapi import FastAPI, Header, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.api import demo, guest, orders, seating, sim, venue
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.observability import RequestLogMiddleware, send_alert_webhook
from app.security import (
    BodySizeLimitMiddleware,
    SecurityHeadersMiddleware,
    issue_ws_ticket,
    validate_ws_connection,
)
from app.seed import seed_demo_data
from app.services.automation import start_workers, stop_workers
from app.ws.hub import hub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("dineyatra")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()
    await hub.start()
    start_workers()
    yield
    await stop_workers()
    await hub.stop()


def create_app() -> FastAPI:
    settings = get_settings()
    disable_docs = settings.app_env == "production" and not settings.enable_docs

    application = FastAPI(
        title="DineYatra Backend API",
        description="Kitchen-aware table allotment, KDS realtime hub, OR-Tools CP-SAT, scikit-learn no-show ML, and SimPy rush lab.",
        version="0.2.0",
        lifespan=lifespan,
        docs_url=None if disable_docs else "/docs",
        redoc_url=None if disable_docs else "/redoc",
        openapi_url=None if disable_docs else "/openapi.json",
    )

    # Middleware runs LIFO (last added = outermost).
    application.add_middleware(GZipMiddleware, minimum_size=1024)
    application.add_middleware(RequestLogMiddleware)
    application.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.max_request_bytes)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-API-Key", "Idempotency-Key", "X-Request-ID"],
        max_age=600,
    )
    application.add_middleware(SecurityHeadersMiddleware)
    if settings.trusted_hosts.strip() != "*":
        application.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_host_list)

    @application.exception_handler(Exception)
    async def global_exception_handler(request: Request, exc: Exception):
        req_id = getattr(request.state, "req_id", None) or request.headers.get("X-Request-ID") or str(uuid.uuid4())[:8]
        logger.exception("Unhandled exception [req_id=%s] on %s %s", req_id, request.method, request.url.path)
        await send_alert_webhook(
            event_type="unhandled_exception",
            message=f"Unhandled 500 on {request.method} {request.url.path}",
            details={"req_id": req_id, "error_type": type(exc).__name__},
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error", "request_id": req_id},
            headers={"X-Request-ID": req_id},
        )

    application.include_router(venue.router)
    application.include_router(orders.router)
    application.include_router(seating.router)
    application.include_router(guest.router)
    application.include_router(sim.router)
    application.include_router(demo.router)

    class _WsTicketIn(BaseModel):
        role: str

    @application.post("/ws/ticket")
    async def create_ws_ticket(
        data: _WsTicketIn,
        x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    ):
        return await issue_ws_ticket(data.role, x_api_key)

    @application.websocket("/ws/{role}")
    async def websocket_endpoint(websocket: WebSocket, role: str):
        ok = await validate_ws_connection(websocket, role)
        if not ok:
            return
        await hub.connect(role, websocket)
        try:
            while True:
                text = await websocket.receive_text()
                if text == "ping":
                    await websocket.send_text("pong")
        except WebSocketDisconnect:
            pass
        finally:
            hub.disconnect(role, websocket)

    return application


app = create_app()
