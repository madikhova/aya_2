"""TOTP (RFC 6238) және патруль қозғалысының есебі."""
from datetime import datetime, timedelta

from app import totp
from app.tracking import route_state, trip_seconds

# RFC 6238, A қосымшасы: ASCII "12345678901234567890" кілті, SHA1, 8 сан → соңғы 6 санын тексереміз
RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"


def test_totp_matches_rfc6238_vectors():
    assert totp.now_code(RFC_SECRET, 59) == "287082"
    assert totp.now_code(RFC_SECRET, 1111111109) == "081804"
    assert totp.now_code(RFC_SECRET, 1234567890) == "005924"
    assert totp.now_code(RFC_SECRET, 2000000000) == "279037"


def test_totp_verify_window_and_replay():
    secret = totp.generate_secret()
    now = 1_800_000_000
    code = totp.now_code(secret, now)
    step = totp.verify(secret, code, 0, now)
    assert step == totp.current_step(now)
    assert totp.verify(secret, totp.now_code(secret, now - 30), 0, now) is not None  # ±1 қадам
    assert totp.verify(secret, totp.now_code(secret, now - 90), 0, now) is None
    assert totp.verify(secret, code, step, now) is None  # бір кодты екі рет қолдануға болмайды
    assert totp.verify(secret, "abcdef", 0, now) is None
    assert totp.verify(secret, "12345", 0, now) is None


def test_provisioning_uri():
    uri = totp.provisioning_uri("ABC", "user@qamqor.kz")
    assert uri.startswith("otpauth://totp/QAMQOR%202.0%3Auser%40qamqor.kz?secret=ABC")
    assert "issuer=QAMQOR%202.0" in uri and "period=30" in uri


def test_route_state_moves_towards_target():
    start = datetime(2026, 1, 1, 12, 0, 0)
    at = start.strftime("%Y-%m-%dT%H:%M:%SZ")
    s0 = route_state(43.0, 76.0, at, 43.1, 76.1, start)
    assert s0["moving"] and s0["lat"] == 43.0 and s0["route_progress"] == 0
    total = s0["trip_seconds"]
    mid = route_state(43.0, 76.0, at, 43.1, 76.1, start + timedelta(seconds=total / 2))
    assert 43.0 < mid["lat"] < 43.1 and mid["moving"]
    end = route_state(43.0, 76.0, at, 43.1, 76.1, start + timedelta(seconds=total + 5))
    assert not end["moving"] and end["lat"] == 43.1 and end["eta_seconds"] == 0


def test_trip_seconds_bounds():
    assert trip_seconds(0.01) == 60
    assert trip_seconds(100) == 240
    assert 60 < trip_seconds(2) < 240
