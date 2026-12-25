#!/usr/bin/env python3
"""Post-deploy HTTP smoke test for DineYatra backend.

Verifies:
  - GET /health (200 JSON)
  - GET /readyz (200 JSON)
  - GET /venue/state (200 JSON)
  - GET /menu (200 JSON list + Cache-Control header)
  - Security headers (X-Content-Type-Options, X-Frame-Options, Referrer-Policy)
  - 404 handling on unknown route
  - GET /metrics (200 when auth disabled, or 200 with --api-key / 401 when auth enabled)

Uses Python stdlib only so it runs anywhere with zero extra dependencies.
"""

from __future__ import annotations

import argparse
import json
import sys
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

REQUIRED_SECURITY_HEADERS = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
}


def fetch(
    base_url: str,
    path: str,
    timeout: float = 10.0,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], str]:
    url = base_url.rstrip("/") + path
    req = Request(url, headers=headers or {}, method="GET")
    try:
        with urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            resp_headers = {k.lower(): v for k, v in resp.headers.items()}
            return int(resp.status), resp_headers, body
    except HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        resp_headers = {k.lower(): v for k, v in err.headers.items()}
        return int(err.code), resp_headers, body
    except URLError as err:
        return 0, {}, str(err.reason)


def run_checks(base_url: str, api_key: str | None, timeout: float) -> dict[str, Any]:
    checks: list[dict[str, Any]] = []

    def record(name: str, passed: bool, detail: str) -> None:
        checks.append({"check": name, "passed": passed, "detail": detail})

    # 1. /health
    status, headers, body = fetch(base_url, "/health", timeout=timeout)
    try:
        payload = json.loads(body) if body else {}
    except json.JSONDecodeError:
        payload = {}
    record("health", status == 200 and payload.get("status") == "ok", f"status={status} body={body[:160]}")

    # 2. Security headers (checked on /health response)
    missing_headers = []
    for hdr, expected in REQUIRED_SECURITY_HEADERS.items():
        actual = headers.get(hdr, "")
        if actual.lower() != expected.lower():
            missing_headers.append(f"{hdr}: got {actual!r}, expected {expected!r}")
    record(
        "security_headers",
        status > 0 and not missing_headers,
        "all required headers present" if not missing_headers else "; ".join(missing_headers),
    )

    # 3. /readyz
    status, _, body = fetch(base_url, "/readyz", timeout=timeout)
    record("readyz", status == 200, f"status={status} body={body[:160]}")

    # 4. /venue/state
    status, _, body = fetch(base_url, "/venue/state", timeout=timeout)
    ok_state = status == 200 and "venue" in body and "tables" in body
    record("venue_state", ok_state, f"status={status} len={len(body)}")

    # 5. /menu
    status, m_headers, body = fetch(base_url, "/menu", timeout=timeout)
    try:
        menu_items = json.loads(body) if body else None
    except json.JSONDecodeError:
        menu_items = None
    cache_ctrl = m_headers.get("cache-control", "")
    record(
        "menu",
        status == 200 and isinstance(menu_items, list),
        f"status={status} items={len(menu_items) if isinstance(menu_items, list) else 'invalid'} cache-control={cache_ctrl!r}",
    )

    # 6. 404 handling
    status, _, _ = fetch(base_url, "/__smoke_test_missing_route__", timeout=timeout)
    record("not_found_404", status == 404, f"status={status}")

    # 7. /metrics (supports AUTH_ENABLED=true when --api-key provided)
    metric_headers = {"X-API-Key": api_key} if api_key else None
    status, _, body = fetch(base_url, "/metrics", timeout=timeout, headers=metric_headers)
    if api_key:
        record("metrics", status == 200, f"status={status} (authenticated)")
    else:
        # 200 when AUTH_ENABLED=false, 401 when AUTH_ENABLED=true and no key passed
        record("metrics", status in (200, 401), f"status={status} (pass --api-key to assert 200 under auth)")

    passed_all = all(c["passed"] for c in checks)
    return {
        "status": "pass" if passed_all else "fail",
        "base_url": base_url,
        "checks_passed": sum(1 for c in checks if c["passed"]),
        "checks_total": len(checks),
        "checks": checks,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Run DineYatra HTTP smoke tests.")
    parser.add_argument("--base-url", default="http://localhost:8080", help="Target backend base URL.")
    parser.add_argument("--api-key", default=None, help="Optional X-API-Key for authenticated /metrics check.")
    parser.add_argument("--timeout", type=float, default=10.0, help="Per-request timeout in seconds.")
    args = parser.parse_args()

    report = run_checks(args.base_url, args.api_key, args.timeout)
    print(json.dumps(report, indent=2))
    return 0 if report["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
