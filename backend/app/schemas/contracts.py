from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

TicketStatus = Literal["NEW", "COOKING", "READY", "SERVED", "CANCELLED"]


class EventEnvelope(BaseModel):
    event: str
    version: str = "1"
    ts: str
    venue_id: str
    payload: dict[str, Any] = Field(default_factory=dict)


class OrderItemIn(BaseModel):
    menu_item_id: str
    quantity: int = Field(ge=1, le=20, default=1)


class CreateOrderIn(BaseModel):
    party_id: str | None = None
    table_code: str | None = None
    items: list[OrderItemIn] = Field(min_length=1)


class UpdateTicketStatusIn(BaseModel):
    status: TicketStatus


class CreatePartyIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    size: int = Field(ge=1, le=8)
    needs_wheelchair: bool = False
    prefers_quiet: bool = False
    is_reservation: bool = False


class SeatPartyIn(BaseModel):
    strategy: Literal["rule_2plus2", "cpsat"] = "rule_2plus2"


class ServiceCallIn(BaseModel):
    party_id: str | None = None
    table_code: str = Field(min_length=1, max_length=20)
    reason: str = Field(default="Waiter requested", max_length=120)


class FeedbackIn(BaseModel):
    party_id: str | None = None
    stars: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


class RewardClaimIn(BaseModel):
    party_id: str
    game_name: str = Field(default="spice-tap", max_length=64)
    requested_points: int = Field(ge=1, le=500)


class RushSimIn(BaseModel):
    duration_minutes: int = Field(default=120, ge=30, le=360)
    arrival_rate_per_hour: int = Field(default=16, ge=6, le=90)
    seed: int = Field(default=42)
    kitchen_overload_threshold: int = Field(default=80, ge=40, le=100)
    runs: int = Field(default=1, ge=1, le=20)


class AutoReplanIn(BaseModel):
    enabled: bool
    interval_sec: int = Field(default=30, ge=5, le=300)


class AnalyticsEventIn(BaseModel):
    event: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9_.-]+$")


class StationLoadOut(BaseModel):
    station_id: str
    station_name: str
    open_tickets: int
    max_concurrent: int
    utilization: float
    avg_prep_sec: int


class KitchenLoadOut(BaseModel):
    overall_score: int
    level: Literal["LOW", "MODERATE", "HIGH", "OVERLOAD"]
    bottleneck_station: str | None
    stations: list[StationLoadOut]


class TicketOut(BaseModel):
    id: str
    order_id: str
    station_id: str
    station_name: str
    table_code: str | None
    summary: str
    item_count: int
    status: str
    created_at: datetime
    cooking_at: datetime | None
    ready_at: datetime | None


class TableOut(BaseModel):
    id: str
    zone_id: str
    zone_name: str
    code: str
    seats: int
    x: int
    y: int
    wheelchair_ok: bool
    is_quiet: bool
    adjacent_group: str | None
    status: str
    merge_group_id: str | None


class PartyOut(BaseModel):
    id: str
    name: str
    size: int
    needs_wheelchair: bool
    prefers_quiet: bool
    is_reservation: bool
    noshow_score: float
    noshow_simulated: bool = True
    grace_expires_at: datetime | None
    status: str
    eta_min: int | None
    eta_max: int | None
    arrival_at: datetime
