from datetime import datetime, timedelta, timezone
from vouchard.freshness import compute_freshness


def test_0_days_fresh():
    now = datetime(2026, 12, 19, tzinfo=timezone.utc)
    res = compute_freshness(now, now, 30, now=now)
    assert res.status == "fresh"
    assert res.expires_in == 30


def test_31_days_stale():
    now = datetime(2026, 12, 19, tzinfo=timezone.utc)
    verified = now - timedelta(days=31)
    res = compute_freshness(verified, verified, 30, now=now)
    assert res.status == "stale"
    assert res.expires_in == -1


def test_61_days_expired():
    now = datetime(2026, 12, 19, tzinfo=timezone.utc)
    verified = now - timedelta(days=61)
    res = compute_freshness(verified, verified, 30, now=now)
    assert res.status == "expired"
