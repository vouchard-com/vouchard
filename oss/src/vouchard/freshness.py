"""Freshness SLO evaluation engine."""

from __future__ import annotations

from datetime import datetime, timezone

from .types import FreshnessResult


def compute_freshness(
    last_verified_at: datetime | None,
    created_at: datetime,
    slo_days: int,
    now: datetime | None = None,
) -> FreshnessResult:
    """Evaluate claim freshness against its SLO days."""
    now = now or datetime.now(timezone.utc)
    anchor = last_verified_at or created_at
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    days_since = max(0, int((now - anchor).total_seconds() // 86400))

    if days_since <= slo_days:
        status = "fresh"
    elif days_since <= slo_days * 2:
        status = "stale"
    else:
        status = "expired"

    return FreshnessResult(status=status, days_since=days_since, expires_in=slo_days - days_since)
