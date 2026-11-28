"""Аутентификация: регистрация, вход, выход, профиль."""
from flask import Blueprint, g, jsonify, request

from ..db import get_db, utcnow
from ..errors import ApiError
from ..monitoring import audit, metrics
from ..security import (clear_auth_cookies, client_ip, hash_password, issue_token, limiter,
                        login_required, revoke_token, set_auth_cookies, verify_password)
from ..validation import LoginIn, ProfileUpdateIn, RegisterIn

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

PUBLIC_USER_FIELDS = "id, full_name, email, phone, role, is_active, created_at, last_login_at"


def user_search_text(full_name: str, email: str, phone: str | None) -> str:
    return " ".join(filter(None, [full_name, email, phone])).lower()


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "bad_request", "JSON денесі күтілді")
    return data


def _session_response(user: dict, status: int = 200):
    token, csrf = issue_token(user)
    body = {"user": user, "access_token": token, "csrf_token": csrf}
    resp = jsonify(body)
    resp.status_code = status
    set_auth_cookies(resp, token, csrf, user["role"])
    return resp


@bp.post("/register")
def register():
    if not limiter.hit(f"register:{client_ip()}", 20):
        raise ApiError(429, "too_many_requests", "Тым көп әрекет. Бір минуттан кейін қайталаңыз.")
    data = RegisterIn.model_validate(_json())
    db = get_db()
    if db.one("SELECT id FROM users WHERE email = ?", (data.email,)):
        raise ApiError(409, "email_taken", "Бұл email бұрын тіркелген",
                       [{"field": "email", "message": "Бұл email бұрын тіркелген"}])
    uid = db.insert("users", {
        "full_name": data.full_name, "email": data.email, "phone": data.phone,
        "password_hash": hash_password(data.password), "role": "citizen", "is_active": 1,
        "search_text": user_search_text(data.full_name, data.email, data.phone), "created_at": utcnow(),
    })
    user = db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (uid,))
    audit("user_registered", "user", uid, user_id=uid)
    return _session_response(user, 201)


@bp.post("/login")
def login():
    ip = client_ip()
    from flask import current_app

    if not limiter.hit(f"login:{ip}", current_app.config["LOGIN_RATE_LIMIT"]):
        metrics.inc("login_rate_limited")
        raise ApiError(429, "too_many_requests", "Тым көп кіру әрекеті. Бір минуттан кейін қайталаңыз.")
    data = LoginIn.model_validate(_json())
    db = get_db()
    row = db.one(f"SELECT {PUBLIC_USER_FIELDS}, password_hash FROM users WHERE email = ?", (data.email,))
    # Одинаковое сообщение для «нет пользователя» и «неверный пароль» — не раскрываем, какие email существуют
    if not row or not verify_password(row["password_hash"], data.password):
        audit("login_failed", "user", row["id"] if row else None, details=data.email,
              user_id=row["id"] if row else None)
        raise ApiError(401, "invalid_credentials", "Email немесе құпиясөз қате")
    if not row["is_active"]:
        raise ApiError(403, "account_disabled", "Аккаунт бұғатталған. Әкімшіге хабарласыңыз.")
    row.pop("password_hash")
    db.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utcnow(), row["id"]))
    audit("login_success", "user", row["id"], user_id=row["id"])
    return _session_response(row)


@bp.post("/logout")
@login_required
def logout():
    revoke_token(g.claims)
    audit("logout", "user", g.user["id"])
    resp = jsonify({"ok": True})
    clear_auth_cookies(resp, g.user["role"])
    return resp


@bp.get("/me")
@login_required
def me():
    resp = {"user": g.user}
    if g.user["role"] == "patrol":
        resp["patrol"] = get_db().one("SELECT * FROM patrols WHERE user_id = ?", (g.user["id"],))
    return jsonify(resp)


@bp.patch("/me")
@login_required
def update_me():
    data = ProfileUpdateIn.model_validate(_json())
    db = get_db()
    changes = {}
    if data.full_name:
        changes["full_name"] = data.full_name
    if "phone" in data.model_fields_set:
        changes["phone"] = data.phone
    if data.new_password:
        row = db.one("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],))
        if not data.current_password or not verify_password(row["password_hash"], data.current_password):
            raise ApiError(400, "wrong_password", "Ағымдағы құпиясөз қате",
                           [{"field": "current_password", "message": "Ағымдағы құпиясөз қате"}])
        changes["password_hash"] = hash_password(data.new_password)
    if changes:
        merged = {**g.user, **changes}
        changes["search_text"] = user_search_text(merged["full_name"], merged["email"], merged.get("phone"))
        db.update("users", g.user["id"], changes)
        audit("profile_updated", "user", g.user["id"], ",".join(k for k in changes if k != "search_text"))
    user = db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (g.user["id"],))
    return jsonify({"user": user})
