import os

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import MenuItem, Station, Table, Venue, Zone


def seed_demo_data(db: Session) -> Venue:
    """Idempotently seeds one demo venue with 2 zones, 10 tables (with 2+2 pairs), 4 stations, and 10 menu items."""
    settings = get_settings()
    existing = db.scalar(select(Venue).where(Venue.code == settings.venue_code))
    if existing:
        return existing

    demo_wifi_password = os.environ.get("DEMO_WIFI_PASSWORD", "") if settings.app_env == "production" else os.environ.get("DEMO_WIFI_PASSWORD", "demo-guest-only")
    venue = Venue(
        code=settings.venue_code,
        name="DineYatra Demo Bistro",
        wifi_ssid="DineYatra-Guest",
        wifi_password=demo_wifi_password,
    )
    db.add(venue)
    db.flush()

    main_zone = Zone(venue_id=venue.id, name="Main Floor", is_quiet=False)
    quiet_zone = Zone(venue_id=venue.id, name="Quiet Corner", is_quiet=True)
    db.add_all([main_zone, quiet_zone])
    db.flush()

    # T3+T4, T5+T6, T9+T10 are adjacent 2-seaters for 2+2 merging.
    # Start with no free 4-seater? Keep T7 as a 4-seater and let demos fill T7 or merge pairs directly.
    tables = [
        Table(zone_id=main_zone.id, code="T1", seats=2, x=40, y=40, wheelchair_ok=True, is_quiet=False, adjacent_group="G1", status="FREE"),
        Table(zone_id=main_zone.id, code="T2", seats=2, x=140, y=40, wheelchair_ok=True, is_quiet=False, adjacent_group="G1", status="FREE"),
        Table(zone_id=main_zone.id, code="T3", seats=2, x=40, y=150, wheelchair_ok=False, is_quiet=False, adjacent_group="G2", status="FREE"),
        Table(zone_id=main_zone.id, code="T4", seats=2, x=140, y=150, wheelchair_ok=False, is_quiet=False, adjacent_group="G2", status="FREE"),
        Table(zone_id=main_zone.id, code="T5", seats=2, x=280, y=40, wheelchair_ok=True, is_quiet=False, adjacent_group="G3", status="FREE"),
        Table(zone_id=main_zone.id, code="T6", seats=2, x=380, y=40, wheelchair_ok=False, is_quiet=False, adjacent_group="G3", status="FREE"),
        Table(zone_id=main_zone.id, code="T7", seats=4, x=280, y=150, wheelchair_ok=True, is_quiet=False, adjacent_group=None, status="FREE"),
        Table(zone_id=main_zone.id, code="T8", seats=6, x=430, y=150, wheelchair_ok=True, is_quiet=False, adjacent_group=None, status="FREE"),
        Table(zone_id=quiet_zone.id, code="T9", seats=2, x=40, y=280, wheelchair_ok=True, is_quiet=True, adjacent_group="G4", status="FREE"),
        Table(zone_id=quiet_zone.id, code="T10", seats=2, x=140, y=280, wheelchair_ok=True, is_quiet=True, adjacent_group="G4", status="FREE"),
    ]
    db.add_all(tables)

    grill = Station(venue_id=venue.id, name="Grill", max_concurrent=3, avg_prep_sec=480, weight=1.2)
    fryer = Station(venue_id=venue.id, name="Fryer", max_concurrent=4, avg_prep_sec=300, weight=1.0)
    curry = Station(venue_id=venue.id, name="Curry", max_concurrent=3, avg_prep_sec=540, weight=1.3)
    drinks = Station(venue_id=venue.id, name="Drinks", max_concurrent=6, avg_prep_sec=150, weight=0.6)
    db.add_all([grill, fryer, curry, drinks])
    db.flush()

    menu_items = [
        MenuItem(station_id=grill.id, name="Paneer Tikka", category="Starter", price_inr=290, prep_sec=450),
        MenuItem(station_id=grill.id, name="Tandoori Chicken", category="Main", price_inr=420, prep_sec=540),
        MenuItem(station_id=grill.id, name="Garlic Naan", category="Bread", price_inr=80, prep_sec=240),
        MenuItem(station_id=fryer.id, name="Masala Fries", category="Starter", price_inr=180, prep_sec=240),
        MenuItem(station_id=fryer.id, name="Crispy Corn", category="Starter", price_inr=210, prep_sec=300),
        MenuItem(station_id=curry.id, name="Butter Chicken", category="Main", price_inr=390, prep_sec=540),
        MenuItem(station_id=curry.id, name="Dal Makhani", category="Main", price_inr=320, prep_sec=480),
        MenuItem(station_id=curry.id, name="Veg Biryani", category="Main", price_inr=310, prep_sec=510),
        MenuItem(station_id=drinks.id, name="Mango Lassi", category="Drink", price_inr=140, prep_sec=120),
        MenuItem(station_id=drinks.id, name="Masala Chai", category="Drink", price_inr=90, prep_sec=150),
    ]
    db.add_all(menu_items)
    db.commit()
    db.refresh(venue)
    return venue
