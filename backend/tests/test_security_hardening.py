import asyncio
from concurrent.futures import ThreadPoolExecutor
import os
import tempfile
from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest
from starlette.websockets import WebSocketDisconnect

# Ensure an isolated temp SQLite DB if running this file standalone.
_tmp_db = os.path.join(tempfile.gettempdir(), "dineyatra_sec_test.db")
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp_db}")
os.environ.setdefault("REDIS_URL", "")
os.environ.setdefault("ENABLE_BACKGROUND_WORKERS", "false")

from app.config import Settings, get_settings  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app, create_app  # noqa: E402
from app.models import Feedback, MenuItem, Order, Party, Reward, ServiceCall, Station, Table, Ticket, Venue, Zone  # noqa: E402
from app.observability import metrics, redact_sensitive  # noqa: E402
from app.security import get_client_ip, sanitize_text  # noqa: E402
from app.ws.hub import EventHub, hub  # noqa: E402


@pytest.fixture(scope="module")
def client():
    get_settings.cache_clear()
    with TestClient(app) as c:
        yield c


@pytest.fixture
def reset_settings(monkeypatch):
    yield monkeypatch
    get_settings.cache_clear()


def _create_second_venue_records():
    """Creates a second tenant venue with zone, table, station, menu item, party, order, ticket, service call."""
    db = SessionLocal()
    try:
        existing = db.query(Venue).filter(Venue.code == "v_other").first()
        if existing:
            zone = db.query(Zone).filter(Zone.venue_id == existing.id).first()
            table = db.query(Table).filter(Table.zone_id == zone.id).first()
            station = db.query(Station).filter(Station.venue_id == existing.id).first()
            party = db.query(Party).filter(Party.venue_id == existing.id).first()
            order = db.query(Order).filter(Order.venue_id == existing.id).first()
            ticket = db.query(Ticket).filter(Ticket.order_id == order.id).first()
            call = db.query(ServiceCall).filter(ServiceCall.venue_id == existing.id).first()
            return {
                "venue_id": existing.id,
                "table_id": table.id,
                "station_id": station.id,
                "party_id": party.id,
                "ticket_id": ticket.id,
                "call_id": call.id,
            }

        v2 = Venue(code="v_other", name="Other Tenant")
        db.add(v2)
        db.flush()

        z2 = Zone(venue_id=v2.id, name="Other Zone", is_quiet=False)
        db.add(z2)
        db.flush()

        t2 = Table(zone_id=z2.id, code="O1", seats=4, status="CLEANING")
        db.add(t2)
        db.flush()

        s2 = Station(venue_id=v2.id, name="OtherGrill", max_concurrent=2, avg_prep_sec=300)
        db.add(s2)
        db.flush()

        m2 = MenuItem(station_id=s2.id, name="Other Kebab", price_inr=200, prep_sec=300)
        db.add(m2)
        db.flush()

        p2 = Party(venue_id=v2.id, name="Other Guest", size=2, status="WAITING")
        db.add(p2)
        db.flush()

        o2 = Order(venue_id=v2.id, party_id=p2.id, table_code="O1", total_inr=200, status="OPEN")
        db.add(o2)
        db.flush()

        tk2 = Ticket(order_id=o2.id, station_id=s2.id, summary="1x Other Kebab", item_count=1, status="NEW")
        db.add(tk2)
        db.flush()

        sc2 = ServiceCall(venue_id=v2.id, party_id=p2.id, table_code="O1", reason="Other help", resolved=False)
        db.add(sc2)
        db.commit()

        return {
            "venue_id": v2.id,
            "table_id": t2.id,
            "station_id": s2.id,
            "party_id": p2.id,
            "ticket_id": tk2.id,
            "call_id": sc2.id,
        }
    finally:
        db.close()


def test_db_url_normalization():
    assert (
        Settings(database_url="postgres://user:pass@host:5432/db").normalized_database_url
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        Settings(database_url="postgresql://user:pass@host:5432/db").normalized_database_url
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        Settings(database_url="postgresql+psycopg://user:pass@host:5432/db").normalized_database_url
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert Settings(database_url="sqlite:///./local.db").normalized_database_url == "sqlite:///./local.db"
    assert Settings().expose_wifi_password_public is False


def test_webhook_ssrf_guard():
    from app.observability import is_safe_webhook_url

    assert is_safe_webhook_url("https://hooks.slack.com/services/T000/B000/XXXX") is True
    assert is_safe_webhook_url("http://hooks.slack.com/services/T000/B000/XXXX") is False
    assert is_safe_webhook_url("https://localhost/hook") is False
    assert is_safe_webhook_url("https://127.0.0.1/hook") is False
    assert is_safe_webhook_url("https://169.254.169.254/latest/meta-data/") is False
    assert is_safe_webhook_url("https://10.0.0.5/internal") is False


def test_sqlite_wal_and_foreign_keys_enabled():
    with engine.connect() as conn:
        jm = conn.exec_driver_sql("PRAGMA journal_mode").scalar()
        fk = conn.exec_driver_sql("PRAGMA foreign_keys").scalar()
        bt = conn.exec_driver_sql("PRAGMA busy_timeout").scalar()
    assert str(jm).lower() == "wal"
    assert fk == 1
    assert bt >= 5000


def test_security_headers_and_hsts_and_docs_toggle(client: TestClient, reset_settings):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert r.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert r.headers["Permissions-Policy"] == "camera=(), microphone=(), geolocation=()"
    assert r.headers["Content-Security-Policy"] == "default-src 'none'; frame-ancestors 'none'"

    # CSP skipped on /docs
    docs = client.get("/docs")
    assert docs.status_code == 200
    assert "Content-Security-Policy" not in docs.headers

    # Cache-Control on GET /menu
    menu = client.get("/menu")
    assert menu.status_code == 200
    assert menu.headers.get("Cache-Control") == "public, max-age=30"

    # Production HSTS + wifi password hiding + docs disabled
    reset_settings.setenv("APP_ENV", "production")
    reset_settings.setenv("EXPOSE_WIFI_PASSWORD_PUBLIC", "false")
    reset_settings.setenv("ENABLE_DOCS", "false")
    get_settings.cache_clear()

    r_prod = client.get("/health")
    assert r_prod.headers.get("Strict-Transport-Security") == "max-age=31536000; includeSubDomains"

    state_prod = client.get("/venue/state")
    assert state_prod.status_code == 200
    assert state_prod.json()["venue"]["wifi_password"] is None

    prod_app = create_app()
    with TestClient(prod_app) as pc:
        assert pc.get("/docs").status_code == 404
        assert pc.get("/redoc").status_code == 404


def test_body_size_limit_413(client: TestClient):
    oversized = "x" * (262144 + 1024)
    r = client.post(
        "/parties",
        content=oversized,
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 413
    assert r.json()["detail"] == "Payload Too Large"


def test_global_500_json_without_traceback():
    test_app = create_app()

    @test_app.get("/_boom")
    def _boom():
        raise RuntimeError("super secret db password leak")

    with TestClient(test_app, raise_server_exceptions=False) as tc:
        r = tc.get("/_boom")
    assert r.status_code == 500
    body = r.json()
    assert body["detail"] == "Internal server error"
    assert "request_id" in body
    assert "super secret" not in r.text
    assert "Traceback" not in r.text
    assert r.headers.get("X-Request-ID") == body["request_id"]


def test_auth_enabled_rbac_matrix(client: TestClient, reset_settings):
    reset_settings.setenv("AUTH_ENABLED", "true")
    reset_settings.setenv("HOST_API_KEY", "host-secret-key")
    reset_settings.setenv("KDS_API_KEY", "kds-secret-key")
    reset_settings.setenv("OWNER_API_KEY", "owner-secret-key")
    reset_settings.setenv("ADMIN_API_KEY", "admin-secret-key")
    reset_settings.setenv("APP_ENV", "staging")
    get_settings.cache_clear()

    # Missing key -> 401
    assert client.get("/metrics").status_code == 401
    assert client.get("/parties").status_code == 401
    assert client.post("/demo/reset").status_code == 401

    # Invalid key -> 401
    assert client.get("/metrics", headers={"X-API-Key": "wrong"}).status_code == 401

    # Wrong role -> 403
    assert client.get("/metrics", headers={"X-API-Key": "host-secret-key"}).status_code == 403
    assert client.get("/metrics", headers={"X-API-Key": "kds-secret-key"}).status_code == 403
    assert client.post("/demo/reset", headers={"X-API-Key": "host-secret-key"}).status_code == 403
    assert client.get("/parties", headers={"X-API-Key": "kds-secret-key"}).status_code == 403

    # Allowed role -> 200
    assert client.get("/metrics", headers={"X-API-Key": "owner-secret-key"}).status_code == 200
    assert client.get("/metrics", headers={"X-API-Key": "admin-secret-key"}).status_code == 200
    assert client.get("/parties", headers={"X-API-Key": "host-secret-key"}).status_code == 200
    assert client.get("/tickets", headers={"X-API-Key": "kds-secret-key"}).status_code == 200

    # Staff WS requires a single-use ?ticket= issued via POST /ws/ticket (raw ?token= rejected!)
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/host"):
            pass
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/host?token=host-secret-key"):
            pass
    # Wrong role cannot mint host ticket
    assert client.post("/ws/ticket", json={"role": "host"}, headers={"X-API-Key": "kds-secret-key"}).status_code == 403
    assert client.post("/ws/ticket", json={"role": "host"}).status_code == 401
    # Valid host key mints single-use 30s ticket
    t_resp = client.post("/ws/ticket", json={"role": "host"}, headers={"X-API-Key": "host-secret-key"})
    assert t_resp.status_code == 200
    ticket = t_resp.json()["ticket"]
    with client.websocket_connect(f"/ws/host?ticket={ticket}") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"
    # Replay of same single-use ticket must be rejected!
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/ws/host?ticket={ticket}"):
            pass

    # Public routes remain accessible
    assert client.get("/health").status_code == 200
    assert client.get("/menu").status_code == 200


def test_demo_endpoints_blocked_in_production(client: TestClient, reset_settings):
    reset_settings.setenv("APP_ENV", "production")
    reset_settings.setenv("AUTH_ENABLED", "false")
    get_settings.cache_clear()

    assert client.post("/demo/reset").status_code == 403
    assert client.post("/demo/seed-rush").status_code == 403


def test_bola_cross_venue_rejection(client: TestClient):
    other = _create_second_venue_records()

    # Cross-venue ticket status update
    r_tk = client.patch(f"/tickets/{other['ticket_id']}/status", json={"status": "COOKING"})
    assert r_tk.status_code == 404

    # Cross-venue table release & mark-clean
    assert client.post(f"/tables/{other['table_id']}/release").status_code == 404
    assert client.post(f"/tables/{other['table_id']}/mark-clean").status_code == 404

    # Cross-venue service call resolve
    assert client.patch(f"/service-calls/{other['call_id']}/resolve").status_code == 404

    # Cross-venue reward claim
    assert client.post("/rewards/claim", json={"party_id": other["party_id"], "requested_points": 10}).status_code == 404

    # Cross-venue data delete
    assert client.delete(f"/parties/{other['party_id']}/data").status_code == 404


def test_ws_all_and_bare_guest_rejected_and_party_isolation(client: TestClient):
    # A1: /ws/all rejected
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/all"):
            pass

    # A2: bare /ws/guest and empty /ws/guest: rejected
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/guest"):
            pass
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/guest:   "):
            pass

    # Ping -> pong heartbeat
    with client.websocket_connect("/ws/host") as ws:
        ws.send_text("ping")
        assert ws.receive_text() == "pong"

    # A2: party-scoped guest:{party_id} isolation
    pa = client.post("/parties", json={"name": "Party A", "size": 2}).json()
    pb = client.post("/parties", json={"name": "Party B", "size": 2}).json()

    with client.websocket_connect(f"/ws/guest:{pa['id']}") as ws_a, client.websocket_connect(
        f"/ws/guest:{pb['id']}"
    ) as ws_b:
        # Publish targeted event for party A, then sentinel for party B
        asyncio.run(hub.publish("eta.updated", {"party_id": pa["id"], "eta_min": 5, "eta_max": 10}, "v_demo"))
        asyncio.run(hub.publish("eta.updated", {"party_id": pb["id"], "eta_min": 20, "eta_max": 25}, "v_demo"))

        msg_a = ws_a.receive_json()
        msg_b = ws_b.receive_json()
        assert msg_a["payload"]["party_id"] == pa["id"]
        assert msg_b["payload"]["party_id"] == pb["id"]
        assert msg_b["payload"]["eta_min"] == 20


def test_delete_party_data_and_analytics_event_and_readyz(client: TestClient, monkeypatch):
    # Create party with feedback, reward, and service call
    p = client.post("/parties", json={"name": "Alice\x00\nInject", "size": 2}).json()
    assert "\x00" not in p["name"] and "\n" not in p["name"]

    client.post("/feedback", json={"party_id": p["id"], "stars": 4, "comment": "Good\r\nline"})
    client.post("/rewards/claim", json={"party_id": p["id"], "requested_points": 25})
    client.post("/service-calls", json={"party_id": p["id"], "table_code": "T1", "reason": "Water\x07"})

    del_resp = client.delete(f"/parties/{p['id']}/data")
    assert del_resp.status_code == 200
    assert del_resp.json()["anonymized"] is True
    assert del_resp.json()["deleted"] == {"feedback": 1, "rewards": 1, "service_calls": 1}

    db = SessionLocal()
    try:
        party_row = db.get(Party, p["id"])
        assert party_row.name == "Deleted Guest"
        assert db.query(Feedback).filter(Feedback.party_id == p["id"]).count() == 0
        assert db.query(Reward).filter(Reward.party_id == p["id"]).count() == 0
        assert db.query(ServiceCall).filter(ServiceCall.party_id == p["id"]).count() == 0
    finally:
        db.close()

    # Cookieless analytics event
    before = metrics.counters.get("funnel:qr_menu_viewed", 0)
    ev = client.post("/analytics/event", json={"event": "qr_menu_viewed"})
    assert ev.status_code == 202
    assert not ev.cookies
    assert metrics.counters["funnel:qr_menu_viewed"] == before + 1
    assert client.post("/analytics/event", json={"event": "bad event!"}).status_code == 422

    # /readyz healthy
    rz = client.get("/readyz")
    assert rz.status_code == 200
    assert rz.json()["status"] == "ready"

    # /readyz unhealthy (503) when Redis ping fails
    class _BrokenRedis:
        async def ping(self):
            raise ConnectionError("redis down")

    monkeypatch.setattr(hub, "mode", "redis")
    monkeypatch.setattr(hub, "redis", _BrokenRedis())
    rz_bad = client.get("/readyz")
    assert rz_bad.status_code == 503
    assert rz_bad.json()["status"] == "unhealthy"


def test_reward_double_claim_race_is_capped(client: TestClient):
    p = client.post("/parties", json={"name": "Race Guest", "size": 2}).json()

    def _claim():
        return client.post("/rewards/claim", json={"party_id": p["id"], "requested_points": 80}).json()

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda _: _claim(), range(4)))

    total_awarded = sum(r["points_awarded"] for r in results)
    assert total_awarded == get_settings().max_reward_per_party


def test_helpers_sanitize_redact_client_ip_and_flush_namespace(reset_settings):
    assert sanitize_text("hello\x00world\r\n\x7f!") == "helloworld!"

    redacted = redact_sensitive(
        {"Authorization": "Bearer abc", "x-api-key": "k", "wifi_password": "secret", "password": "pw", "ok": 1}
    )
    assert redacted["Authorization"] == "[REDACTED]"
    assert redacted["x-api-key"] == "[REDACTED]"
    assert redacted["wifi_password"] == "[REDACTED]"
    assert redacted["password"] == "[REDACTED]"
    assert redacted["ok"] == 1

    fake_req = SimpleNamespace(
        headers={"X-Forwarded-For": "203.0.113.5, 10.0.0.1"},
        client=SimpleNamespace(host="127.0.0.1"),
    )
    reset_settings.setenv("TRUST_PROXY_HEADERS", "false")
    get_settings.cache_clear()
    assert get_client_ip(fake_req) == "127.0.0.1"

    reset_settings.setenv("TRUST_PROXY_HEADERS", "true")
    get_settings.cache_clear()
    assert get_client_ip(fake_req) == "203.0.113.5"

    local_hub = EventHub()
    asyncio.run(local_hub.set_kv("kitchen:load:v_demo", {"score": 10}))
    asyncio.run(local_hub.set_kv("eta:party:p1", {"eta_min": 5}))
    asyncio.run(local_hub.acquire_table_lock("t1"))
    asyncio.run(local_hub.flush_namespace("v_demo"))
    assert asyncio.run(local_hub.get_kv("kitchen:load:v_demo")) is None
    assert asyncio.run(local_hub.get_kv("eta:party:p1")) is None
    assert local_hub._locks == {}
