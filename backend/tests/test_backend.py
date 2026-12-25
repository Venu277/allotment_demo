import os
import tempfile

from fastapi.testclient import TestClient
import pytest

# Force an isolated temporary SQLite DB before importing the app.
_tmp_db = os.path.join(tempfile.gettempdir(), "dineyatra_test.db")
if os.path.exists(_tmp_db):
    os.remove(_tmp_db)
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"
os.environ["REDIS_URL"] = ""
os.environ["ENABLE_BACKGROUND_WORKERS"] = "false"

from app.config import get_settings  # noqa: E402
get_settings.cache_clear()

from app.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Party  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_and_seed_state(client: TestClient):
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"
    assert h.json()["bus"] == "memory"

    state = client.get("/venue/state")
    assert state.status_code == 200
    body = state.json()
    assert len(body["tables"]) == 10
    assert body["kitchen_load"]["overall_score"] == 0

    menu = client.get("/menu")
    assert menu.status_code == 200
    assert len(menu.json()) == 10


def test_hero_loop_order_load_kds_ws_and_2plus2_merge(client: TestClient):
    menu = client.get("/menu").json()
    grill_item = next(m for m in menu if m["station_name"] == "Grill")
    curry_item = next(m for m in menu if m["station_name"] == "Curry")

    # Add waiting party of 4 with wheelchair preference; fill T7 first so next 4-top MUST merge 2+2!
    p1 = client.post("/parties", json={"name": "First Four", "size": 4, "needs_wheelchair": True}).json()
    s1 = client.post(f"/parties/{p1['id']}/seat", json={"strategy": "rule_2plus2"})
    assert s1.status_code == 200
    assert s1.json()["table_codes"] == ["T7"]
    assert s1.json()["merged"] is False

    # Now add a second party of 4 needing quiet zone -> MUST merge T9 + T10 (2+2)!
    p2 = client.post("/parties", json={"name": "Quiet Four", "size": 4, "prefers_quiet": True}).json()
    assert p2["noshow_simulated"] is True

    with client.websocket_connect("/ws/host") as ws_host, client.websocket_connect("/ws/kds") as ws_kds:
        # Seat p2 -> expect 2+2 merge event.
        s2 = client.post(f"/parties/{p2['id']}/seat", json={"strategy": "rule_2plus2"})
        assert s2.status_code == 200
        seat_data = s2.json()
        assert seat_data["merged"] is True
        assert set(seat_data["table_codes"]) == {"T9", "T10"}

        ev1 = ws_host.receive_json()
        assert ev1["event"] == "table.merged"

        # Place QR order for p2 -> load rises and KDS receives ticket.created.
        order_resp = client.post(
            "/orders",
            json={
                "party_id": p2["id"],
                "table_code": "T9",
                "items": [
                    {"menu_item_id": grill_item["id"], "quantity": 2},
                    {"menu_item_id": curry_item["id"], "quantity": 1},
                ],
            },
        )
        assert order_resp.status_code == 201
        order_body = order_resp.json()
        assert len(order_body["tickets"]) == 2
        assert order_body["kitchen_load"]["overall_score"] > 0

        kds_events = [ws_kds.receive_json()["event"] for _ in range(3)]
        assert "order.created" in kds_events
        assert "ticket.created" in kds_events

        # Move first ticket NEW -> COOKING -> READY.
        t_id = order_body["tickets"][0]["id"]
        r_cook = client.patch(f"/tickets/{t_id}/status", json={"status": "COOKING"})
        assert r_cook.status_code == 200
        r_ready = client.patch(f"/tickets/{t_id}/status", json={"status": "READY"})
        assert r_ready.status_code == 200

        # Invalid backward transition rejected.
        r_bad = client.patch(f"/tickets/{t_id}/status", json={"status": "NEW"})
        assert r_bad.status_code == 409

    # Release merged table T9 -> splits both T9 and T10 back to FREE.
    t9_id = seat_data["table_ids"][0]
    rel = client.post(f"/tables/{t9_id}/release")
    assert rel.status_code == 200
    assert rel.json()["split"] is True
    assert set(rel.json()["released_table_codes"]) == {"T9", "T10"}


def test_cpsat_replan_batch(client: TestClient):
    pa = client.post("/parties", json={"name": "Batch Pair", "size": 2, "prefers_quiet": True}).json()
    pb = client.post("/parties", json={"name": "Batch Six", "size": 6, "needs_wheelchair": True}).json()

    resp = client.post("/optimize/replan")
    assert resp.status_code == 200
    body = resp.json()
    assert body["strategy"] == "cpsat"
    assigned_ids = {a["party_id"] for a in body["assigned"]}
    assert pa["id"] in assigned_ids
    assert pb["id"] in assigned_ids


def test_compliant_feedback_rewards_and_service_call(client: TestClient):
    p = client.post("/parties", json={"name": "Guest Five", "size": 2}).json()

    # Waiter call.
    sc = client.post("/service-calls", json={"party_id": p["id"], "table_code": "T1", "reason": "Need water"})
    assert sc.status_code == 201

    # Low rating MUST still show Google review link (no review gating) AND alert manager.
    low = client.post("/feedback", json={"party_id": p["id"], "stars": 2, "comment": "Food slow"})
    assert low.status_code == 201
    assert low.json()["google_link_shown"] is True
    assert low.json()["google_review_url"].startswith("https://")
    assert low.json()["manager_alerted"] is True

    # High rating also shows Google review link without alerting manager.
    high = client.post("/feedback", json={"party_id": p["id"], "stars": 5, "comment": "Great!"})
    assert high.status_code == 201
    assert high.json()["google_link_shown"] is True
    assert high.json()["manager_alerted"] is False

    # Capped reward per party (MAX_REWARD_PER_PARTY = 100).
    r1 = client.post("/rewards/claim", json={"party_id": p["id"], "requested_points": 70}).json()
    assert r1["points_awarded"] == 70
    assert r1["capped"] is False
    r2 = client.post("/rewards/claim", json={"party_id": p["id"], "requested_points": 60}).json()
    assert r2["points_awarded"] == 30
    assert r2["capped"] is True
    assert r2["total_awarded_for_party"] == 100


def test_simpy_rush_comparison(client: TestClient):
    resp = client.post("/sim/rush", json={"duration_minutes": 90, "arrival_rate_per_hour": 16, "seed": 7, "runs": 3})
    assert resp.status_code == 200
    body = resp.json()
    assert body["simulated"] is True
    assert body["first_fit"]["parties_seated"] > 0
    assert body["dineyatra"]["parties_seated"] > 0
    assert len(body["dineyatra"]["timeline"]) > 0
    assert body["multi_seed_summary"]["runs"] == 3
    assert "mean_parties_seated" in body["multi_seed_summary"]["dineyatra"]


def test_ml_noshow_and_cpsat_explainability(client: TestClient):
    ml = client.get("/ml/noshow/status")
    assert ml.status_code == 200
    assert ml.json()["simulated"] is True
    assert ml.json()["trained"] is True
    assert ml.json()["sample_count"] == 800

    client.post("/demo/reset")
    p = client.post("/parties", json={"name": "Explain Pair", "size": 2, "prefers_quiet": True}).json()
    assert 0.01 <= p["noshow_score"] <= 0.95
    replan = client.post("/optimize/replan")
    assert replan.status_code == 200
    body = replan.json()
    assert body["solve_time_ms"] >= 0
    assert "explanation" in body["assigned"][0]
    assert "reason" in body["assigned"][0]["explanation"]


def test_demo_cleaning_service_resolve_sweep_idempotency_and_metrics(client: TestClient):
    # Reset + seed rush
    assert client.post("/demo/reset").status_code == 200
    rush = client.post("/demo/seed-rush")
    assert rush.status_code == 200
    assert rush.json()["orders_created"] == 4
    assert len(rush.json()["parties_created"]) == 3

    # Auto CP-SAT toggle
    auto = client.post("/optimize/auto", json={"enabled": True, "interval_sec": 30})
    assert auto.status_code == 200
    assert auto.json()["auto_replan_enabled"] is True
    client.post("/optimize/auto", json={"enabled": False, "interval_sec": 30})

    # Idempotency-Key on POST /orders prevents duplicate tickets
    menu = client.get("/menu").json()
    payload = {"table_code": "T1", "items": [{"menu_item_id": menu[0]["id"], "quantity": 1}]}
    o1 = client.post("/orders", json=payload, headers={"Idempotency-Key": "qr-tap-123"})
    o2 = client.post("/orders", json=payload, headers={"Idempotency-Key": "qr-tap-123"})
    assert o1.status_code == 201 and o2.status_code == 201
    assert o1.json()["order_id"] == o2.json()["order_id"]

    # Service call list + resolve
    sc = client.post("/service-calls", json={"table_code": "T2", "reason": "Need bill"}).json()
    open_calls = client.get("/service-calls?resolved=false").json()
    assert any(c["id"] == sc["id"] for c in open_calls)
    res = client.patch(f"/service-calls/{sc['id']}/resolve")
    assert res.status_code == 200 and res.json()["resolved"] is True

    # Release -> CLEANING -> FREE
    p = client.post("/parties", json={"name": "Clean Check", "size": 2}).json()
    seat = client.post(f"/parties/{p['id']}/seat").json()
    tid = seat["table_ids"][0]
    rel = client.post(f"/tables/{tid}/release?require_cleaning=true").json()
    assert rel["status"] == "CLEANING"
    cleaned = client.post(f"/tables/{tid}/mark-clean").json()
    assert cleaned["status"] == "FREE"

    # Reservation expiry sweep -> NO_SHOW
    from datetime import datetime, timedelta, timezone
    res_party = client.post("/parties", json={"name": "Late Res", "size": 2, "is_reservation": True}).json()
    db = SessionLocal()
    try:
        row = db.get(Party, res_party["id"])
        row.grace_expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    sweep = client.post("/reservations/sweep").json()
    assert sweep["expired_count"] >= 1

    # Metrics + X-Request-ID
    m = client.get("/metrics")
    assert m.status_code == 200
    assert "X-Request-ID" in m.headers
    assert m.json()["counters"]["orders_created"] >= 1
    assert m.json()["counters"]["reservations_expired"] >= 1
