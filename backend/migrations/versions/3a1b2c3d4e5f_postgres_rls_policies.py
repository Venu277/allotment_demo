"""PostgreSQL Row-Level Security (RLS) policies for tenant isolation.

Revision ID: 3a1b2c3d4e5f
Revises: 2dee82a42a86
Create Date: 2026-12-26 02:00:00.000000
"""
from typing import Sequence, Union

from alembic import op

revision: str = "3a1b2c3d4e5f"
down_revision: Union[str, None] = "2dee82a42a86"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_DIRECT_TENANT_TABLES = (
    "zones",
    "stations",
    "parties",
    "orders",
    "service_calls",
    "feedback",
)


def upgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for table in _DIRECT_TENANT_TABLES:
            policy = f"tenant_isolation_{table}"
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;")
            op.execute(f"DROP POLICY IF EXISTS {policy} ON {table};")
            op.execute(
                f"CREATE POLICY {policy} ON {table} "
                "USING (venue_id::text = current_setting('app.current_venue_id', true)) "
                "WITH CHECK (venue_id::text = current_setting('app.current_venue_id', true));"
            )

        # tables link to venue through zones.venue_id
        op.execute("ALTER TABLE tables ENABLE ROW LEVEL SECURITY;")
        op.execute("DROP POLICY IF EXISTS tenant_isolation_tables ON tables;")
        op.execute(
            "CREATE POLICY tenant_isolation_tables ON tables "
            "USING (EXISTS ("
            "SELECT 1 FROM zones z "
            "WHERE z.id = tables.zone_id "
            "AND z.venue_id::text = current_setting('app.current_venue_id', true)"
            ")) "
            "WITH CHECK (EXISTS ("
            "SELECT 1 FROM zones z "
            "WHERE z.id = tables.zone_id "
            "AND z.venue_id::text = current_setting('app.current_venue_id', true)"
            "));"
        )

        # event_logs stores venue code string in venue_id
        op.execute("ALTER TABLE event_logs ENABLE ROW LEVEL SECURITY;")
        op.execute("DROP POLICY IF EXISTS tenant_isolation_event_logs ON event_logs;")
        op.execute(
            "CREATE POLICY tenant_isolation_event_logs ON event_logs "
            "USING ("
            "venue_id = current_setting('app.current_venue_id', true) "
            "OR venue_id IN (SELECT code FROM venues WHERE id::text = current_setting('app.current_venue_id', true))"
            ") "
            "WITH CHECK ("
            "venue_id = current_setting('app.current_venue_id', true) "
            "OR venue_id IN (SELECT code FROM venues WHERE id::text = current_setting('app.current_venue_id', true))"
            ");"
        )


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for table in (*_DIRECT_TENANT_TABLES, "tables", "event_logs"):
            policy = f"tenant_isolation_{table}"
            op.execute(f"DROP POLICY IF EXISTS {policy} ON {table};")
            op.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;")
