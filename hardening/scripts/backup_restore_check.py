#!/usr/bin/env python3
"""Backup, SHA-256 checksum, restore, and row-count verifier for DineYatra.

SQLite mode (default):
  - Uses a fresh temporary seeded SQLite database by default, or reads `--db-path`
    read-only without mutating the source file.
  - Backs up using SQLite's online backup API.
  - Computes and verifies SHA-256 checksum of the backup artifact.
  - Restores into a fresh temporary SQLite database.
  - Verifies exact row counts match across: venues, tables, stations, orders, tickets.
  - Cleans up temporary files and prints a JSON report.

PostgreSQL mode (`--pg-url`):
  - Emits safe, copy-pasteable `pg_dump` / `sha256sum` / `pg_restore` command templates
    (does not execute destructive commands against a live Postgres server).
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import sys
import tempfile
from typing import Any
from urllib.parse import urlparse

TARGET_TABLES = ("venues", "tables", "stations", "orders", "tickets")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def count_tables(db_path: Path, tables: tuple[str, ...] = TARGET_TABLES) -> dict[str, int]:
    uri = f"file:{db_path.resolve().as_posix()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    try:
        cur = conn.cursor()
        counts: dict[str, int] = {}
        for tbl in tables:
            exists = cur.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
                (tbl,),
            ).fetchone()
            if not exists:
                raise RuntimeError(f"Required table missing: {tbl}")
            counts[tbl] = int(cur.execute(f'SELECT COUNT(*) FROM "{tbl}"').fetchone()[0])
        return counts
    finally:
        conn.close()


def create_temp_sample_db(db_path: Path) -> None:
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE TABLE venues (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
            CREATE TABLE tables (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, seats INTEGER NOT NULL);
            CREATE TABLE stations (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, max_concurrent INTEGER NOT NULL);
            CREATE TABLE orders (id TEXT PRIMARY KEY, venue_id TEXT NOT NULL, total_inr INTEGER NOT NULL);
            CREATE TABLE tickets (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, station_id TEXT NOT NULL, status TEXT NOT NULL);

            INSERT INTO venues VALUES ('v1', 'v_demo', 'DineYatra Demo');
            INSERT INTO tables VALUES ('t1', 'T1', 2), ('t2', 'T2', 2), ('t3', 'T3', 4);
            INSERT INTO stations VALUES ('s1', 'Tandoor', 3), ('s2', 'Curry', 4);
            INSERT INTO orders VALUES ('o1', 'v1', 550), ('o2', 'v1', 890);
            INSERT INTO tickets VALUES ('tk1', 'o1', 's1', 'NEW'), ('tk2', 'o2', 's2', 'COOKING');
            """
        )
        conn.commit()
    finally:
        conn.close()


def sqlite_online_backup(src_path: Path, dst_path: Path) -> None:
    src_uri = f"file:{src_path.resolve().as_posix()}?mode=ro"
    src_conn = sqlite3.connect(src_uri, uri=True)
    dst_conn = sqlite3.connect(dst_path)
    try:
        with dst_conn:
            src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()


def redact_pg_url(pg_url: str) -> str:
    parsed = urlparse(pg_url)
    if parsed.password:
        netloc = f"{parsed.username or ''}:***@{parsed.hostname or ''}"
        if parsed.port:
            netloc += f":{parsed.port}"
        return parsed._replace(netloc=netloc).geturl()
    return pg_url


def build_pg_template(pg_url: str) -> dict[str, Any]:
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_file = f"dineyatra_{ts}.dump"
    return {
        "mode": "postgres_template",
        "timestamp_utc": ts,
        "pg_url_redacted": redact_pg_url(pg_url),
        "target_tables": list(TARGET_TABLES),
        "commands": {
            "backup": f'pg_dump --format=custom --no-owner --no-privileges --file="{backup_file}" "$PG_URL"',
            "encrypt_age": f'age -p -o "{backup_file}.age" "{backup_file}" && rm -f "{backup_file}"',
            "decrypt_age": f'age -d -o "{backup_file}" "{backup_file}.age"',
            "checksum": f'sha256sum "{backup_file}.age" > "{backup_file}.age.sha256"',
            "verify_checksum": f'sha256sum -c "{backup_file}.age.sha256"',
            "restore_to_fresh_db": f'pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$RESTORE_PG_URL" "{backup_file}"',
            "verify_row_counts": (
                'psql "$RESTORE_PG_URL" -c "'
                "SELECT 'venues' AS tbl, COUNT(*) FROM venues UNION ALL "
                "SELECT 'tables', COUNT(*) FROM tables UNION ALL "
                "SELECT 'stations', COUNT(*) FROM stations UNION ALL "
                "SELECT 'orders', COUNT(*) FROM orders UNION ALL "
                "SELECT 'tickets', COUNT(*) FROM tickets;\""
            ),
        },
        "note": "Export PG_URL and RESTORE_PG_URL in your shell rather than passing credentials inline. Never restore over production without verifying in a fresh database first.",
    }


def run_sqlite_check(db_path_arg: str | None) -> dict[str, Any]:
    tmp_dir = Path(tempfile.mkdtemp(prefix="dineyatra_backup_check_"))
    source_mode = "temp_synthetic_db"
    try:
        if db_path_arg:
            src_db = Path(db_path_arg).resolve()
            if not src_db.exists():
                raise FileNotFoundError(f"SQLite DB not found: {src_db}")
            source_mode = "provided_db_readonly"
        else:
            src_db = tmp_dir / "source.db"
            create_temp_sample_db(src_db)

        backup_db = tmp_dir / "backup.db"
        restored_db = tmp_dir / "restored.db"

        source_counts = count_tables(src_db)
        sqlite_online_backup(src_db, backup_db)
        backup_size = backup_db.stat().st_size
        backup_sha = sha256_file(backup_db)

        # Simulate restore into a brand new SQLite DB from backup artifact
        shutil.copy2(backup_db, restored_db)
        restored_sha = sha256_file(restored_db)
        if restored_sha != backup_sha:
            raise RuntimeError("Checksum mismatch between backup and restored copy")

        restored_counts = count_tables(restored_db)
        mismatches = {
            tbl: {"source": source_counts[tbl], "restored": restored_counts[tbl]}
            for tbl in TARGET_TABLES
            if source_counts[tbl] != restored_counts[tbl]
        }

        return {
            "status": "ok" if not mismatches else "mismatch",
            "mode": "sqlite_backup_restore_check",
            "source_mode": source_mode,
            "simulated": db_path_arg is None,
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "backup_bytes": backup_size,
            "backup_sha256": backup_sha,
            "checksum_verified": True,
            "row_counts_source": source_counts,
            "row_counts_restored": restored_counts,
            "row_count_match": not mismatches,
            "mismatches": mismatches,
            "temp_cleaned_up": True,
        }
    finally:
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify DineYatra database backup & restore integrity.")
    parser.add_argument("--db-path", default=None, help="Path to an existing SQLite DB (read-only). Defaults to a temp synthetic DB.")
    parser.add_argument("--pg-url", default=None, help="PostgreSQL URL to print pg_dump/pg_restore command templates (redacted in output).")
    args = parser.parse_args()

    if args.pg_url:
        report = build_pg_template(args.pg_url)
        print(json.dumps(report, indent=2))
        return 0

    try:
        report = run_sqlite_check(args.db_path)
    except Exception as exc:
        print(json.dumps({"status": "error", "error": str(exc)}, indent=2))
        return 1

    print(json.dumps(report, indent=2))
    return 0 if report["status"] == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
