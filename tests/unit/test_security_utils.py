"""Модульные тесты: пароли, JWT, rate limiter, LIKE-экранирование, CSV, расстояние."""
import time

import jwt
import pytest

from app.errors import ApiError
from app.listing import like
from app.routes.incidents import haversine_km
from app.routes.stats import _csv_safe
from app.security import RateLimiter, decode_token, hash_password, issue_token, verify_password


def test_password_hash_roundtrip():
    h = hash_password("Qamqor2026")
    assert h.startswith("scrypt:") and "Qamqor2026" not in h
    assert verify_password(h, "Qamqor2026")
    assert not verify_password(h, "qamqor2026")


def test_password_hash_is_salted():
    assert hash_password("same1234") != hash_password("same1234")


def test_jwt_roundtrip(app):
    with app.app_context():
        token, csrf = issue_token({"id": 7, "role": "operator"})
        claims = decode_token(token)
        assert claims["sub"] == "7" and claims["role"] == "operator" and claims["csrf"] == csrf


def test_jwt_tampered_rejected(app):
    with app.app_context():
        forged = jwt.encode({"sub": "1", "role": "admin", "jti": "x", "csrf": "y", "exp": time.time() + 60},
                            "wrong-key-wrong-key-wrong-key-wrong-key", algorithm="HS256")
        with pytest.raises(ApiError) as e:
            decode_token(forged)
        assert e.value.status == 401


def test_jwt_expired(app):
    with app.app_context():
        old = jwt.encode({"sub": "1", "exp": time.time() - 10}, app.config["SECRET_KEY"], algorithm="HS256")
        with pytest.raises(ApiError) as e:
            decode_token(old)
        assert e.value.code == "token_expired"


def test_rate_limiter():
    rl = RateLimiter()
    assert all(rl.hit("k", 3) for _ in range(3))
    assert not rl.hit("k", 3)
    assert rl.hit("other", 3)


def test_like_escapes_wildcards():
    assert like("50%_off") == "%50\\%\\_off%"
    assert like("АБАЙ") == "%абай%"


@pytest.mark.parametrize("v,expected", [("=SUM(A1)", "'=SUM(A1)"), ("+7701", "'+7701"), ("@cmd", "'@cmd"),
                                        ("Абай", "Абай"), (None, ""), (5, "5")])
def test_csv_injection_guard(v, expected):
    assert _csv_safe(v) == expected


def test_haversine_almaty():
    # Абылай хан / Төле би → Әл-Фараби / Назарбаев ≈ 4.3 км
    assert 3.5 < haversine_km(43.2565, 76.9445, 43.2185, 76.9280) < 5
