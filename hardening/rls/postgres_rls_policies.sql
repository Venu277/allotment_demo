-- ============================================================================
-- DineYatra PostgreSQL Row-Level Security (RLS) Policies
-- ============================================================================
-- Idempotent script enabling strict tenant isolation across venue-scoped tables.
--
-- Usage:
--   1. Run as a database owner / migration role:
--        psql "$DATABASE_URL" -f hardening/rls/postgres_rls_policies.sql
--   2. In every request/transaction, your application MUST set the active tenant:
--        SELECT set_config('app.current_venue_id', '<venue_uuid>', true);
--      (The third arg `true` scopes the setting to the current transaction.)
--   3. Connect the app with a NON-superuser role (without BYPASSRLS) so PostgreSQL
--      enforces these policies. Table owners are also constrained by FORCE RLS.
--
-- Notes verified against backend/app/models/entities.py:
--   * `tables` has NO direct `venue_id` column; it joins through `zones.venue_id`.
--   * `event_logs.venue_id` stores `venue.code` (e.g. 'v_demo') in current app
--     queries, whereas all other tenant tables store `venues.id` (UUID).
--     Keep `app.current_venue_id` aligned with `venues.id`, or set a matching
--     code setting / migrate `event_logs.venue_id` to UUID before enforcing
--     strict cross-table parity in multi-tenant production.
-- ============================================================================

DO $$
DECLARE
    tbl text;
BEGIN
    -- Direct venue_id tenant tables
    FOREACH tbl IN ARRAY ARRAY[
        'zones',
        'stations',
        'parties',
        'orders',
        'service_calls',
        'feedback',
        'event_logs'
    ]
    LOOP
        IF EXISTS (
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_name = tbl
        ) THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', tbl);
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', tbl || '_venue_isolation', tbl);
            EXECUTE format(
                'CREATE POLICY %I ON public.%I
                    USING (venue_id = current_setting(''app.current_venue_id'', true))
                    WITH CHECK (venue_id = current_setting(''app.current_venue_id'', true));',
                tbl || '_venue_isolation',
                tbl
            );
        END IF;
    END LOOP;

    -- `tables` is scoped via `zones.venue_id`
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'tables'
    ) AND EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name = 'zones'
    ) THEN
        ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
        ALTER TABLE public.tables FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS tables_venue_isolation ON public.tables;
        CREATE POLICY tables_venue_isolation ON public.tables
            USING (
                EXISTS (
                    SELECT 1
                    FROM public.zones z
                    WHERE z.id = tables.zone_id
                      AND z.venue_id = current_setting('app.current_venue_id', true)
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1
                    FROM public.zones z
                    WHERE z.id = tables.zone_id
                      AND z.venue_id = current_setting('app.current_venue_id', true)
                )
            );
    END IF;
END
$$;

-- Quick verification query:
-- SELECT tablename, rowsecurity
-- FROM pg_tables
-- WHERE schemaname = 'public'
--   AND tablename IN ('zones', 'tables', 'stations', 'parties', 'orders', 'service_calls', 'feedback', 'event_logs')
-- ORDER BY tablename;
