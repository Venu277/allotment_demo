from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api import demo, guest, orders, seating, sim, venue
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.observability import RequestLogMiddleware
from app.seed import seed_demo_data
from app.services.automation import start_workers, stop_workers
from app.ws.hub import hub

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")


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
    application = FastAPI(
        title="DineYatra Backend API",
        description="Kitchen-aware table allotment, KDS realtime hub, OR-Tools CP-SAT, scikit-learn no-show ML, and SimPy rush lab.",
        version="0.2.0",
        lifespan=lifespan,
    )

    application.add_middleware(RequestLogMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(venue.router)
    application.include_router(orders.router)
    application.include_router(seating.router)
    application.include_router(guest.router)
    application.include_router(sim.router)
    application.include_router(demo.router)

    @application.websocket("/ws/{role}")
    async def websocket_endpoint(websocket: WebSocket, role: str):
        await hub.connect(role, websocket)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            hub.disconnect(role, websocket)

    return application


app = create_app()
