"""Аутентификация: регистрация, вход, выход, профиль."""
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, g, jsonify, request

from .. import account_guard as guard
from .. import totp
from ..db import get_db, utcnow
from ..errors import ApiError
from ..mailer import send_email
from ..monitoring import audit, metrics
from ..security import (clear_auth_cookies, client_ip, decode_token, hash_password, issue_mfa_token, issue_token,
                        limiter, login_required, revoke_token, set_auth_cookies, verify_password)
from ..validation import (ForgotPasswordIn, LoginIn, MfaCodeIn, MfaDisableIn, MfaLoginIn, ProfileUpdateIn,
                          RegisterIn, ResetPasswordIn)

bp = Blueprint("auth", __name__, url_prefix="/api/auth")

PUBLIC_USER_FIELDS = "id, full_name, email, phone, role, is_active, created_at, last_login_at"


def user_search_text(full_name: str, email: str, phone: str | None) -> str:
    return " ".join(filter(None, [full_name, email, phone])).lower()


DEMO_LOCK_MESSAGE = ("Ортақ демо-аккаунттың құпиясөзі мен 2FA баптауларын өзгертуге болмайды — басқалар кіре алмай қалады. "
                     "Бұл мүмкіндікті тексеру үшін жаңа аккаунт тіркеңіз (әкімші оператор/әкімші аккаунтын құра алады).")


def is_protected_demo(email: str) -> bool:
    """SEED_DEMO режимінде ортақ демо-аккаунттарды бұзудан қорғау (қоғамдық демо-сайт)."""
    from ..seed import DEMO_USERS

    return bool(current_app.config.get("SEED_DEMO")) and email in {u[1] for u in DEMO_USERS}


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "bad_request", "JSON денесі күтілді")
    return data


def _session_response(user: dict, status: int = 200):
    token, csrf = issue_token(user)
    claims = decode_token(token)
    guard.on_login(user, claims["jti"], datetime.fromtimestamp(claims["exp"], tz=timezone.utc), client_ip())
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
    _check_lock(data.email, ip)  # бұғатталса — құпиясөз тексерілмейді де
    db = get_db()
    row = db.one(f"SELECT {PUBLIC_USER_FIELDS}, password_hash FROM users WHERE email = ?", (data.email,))
    # Одинаковое сообщение для «нет пользователя» и «неверный пароль» — не раскрываем, какие email существуют
    if not row or not verify_password(row["password_hash"], data.password):
        audit("login_failed", "user", row["id"] if row else None, details=data.email,
              user_id=row["id"] if row else None)
        if guard.register_failure(data.email, ip, row):
            metrics.inc("account_locked")
            _check_lock(data.email, ip)
        raise ApiError(401, "invalid_credentials", "Email немесе құпиясөз қате")
    guard.clear_failures(data.email, ip)
    if not row["is_active"]:
        raise ApiError(403, "account_disabled", "Аккаунт бұғатталған. Әкімшіге хабарласыңыз.")
    row.pop("password_hash")
    if _mfa_row(row["id"], enabled_only=True):
        # Құпиясөз дұрыс, бірақ сессия тек 2FA кодынан кейін беріледі
        audit("login_mfa_required", "user", row["id"], user_id=row["id"])
        return jsonify({"mfa_required": True, "mfa_token": issue_mfa_token(row)})
    return _finish_login(row)


def _check_lock(email: str, ip: str) -> None:
    until = guard.locked_until(email, ip)
    if until:
        minutes = max(1, int((until - datetime.now(timezone.utc)).total_seconds() // 60) + 1)
        raise ApiError(423, "account_locked",
                       f"Қате құпиясөз тым көп енгізілді. Бұл аккаунтқа осы желіден (IP) кіру {minutes} минутқа "
                       "бұғатталды. Аккаунт иесіне ескерту жіберілді.")


def _finish_login(row: dict):
    get_db().execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utcnow(), row["id"]))
    audit("login_success", "user", row["id"], user_id=row["id"])
    return _session_response(row)


# ---------------------------------------------------------------- 2FA (TOTP)


def _mfa_row(user_id: int, enabled_only: bool = False) -> dict | None:
    row = get_db().one("SELECT user_id, secret, enabled, last_step FROM user_mfa WHERE user_id = ?", (user_id,))
    if row and enabled_only and not row["enabled"]:
        return None
    return row


def _check_code(row: dict, code: str) -> None:
    step = totp.verify(row["secret"], code, row["last_step"])
    if step is None:
        metrics.inc("mfa_failed")
        raise ApiError(400, "invalid_code", "Код қате немесе мерзімі өтті",
                       [{"field": "code", "message": "Код қате немесе мерзімі өтті"}])
    get_db().execute("UPDATE user_mfa SET last_step = ? WHERE user_id = ?", (step, row["user_id"]))


@bp.post("/login/2fa")
def login_2fa():
    if not limiter.hit(f"mfa:{client_ip()}", current_app.config["LOGIN_RATE_LIMIT"]):
        raise ApiError(429, "too_many_requests", "Тым көп кіру әрекеті. Бір минуттан кейін қайталаңыз.")
    data = MfaLoginIn.model_validate(_json())
    claims = decode_token(data.mfa_token)
    db = get_db()
    if claims.get("typ") != "mfa" or db.one("SELECT jti FROM revoked_tokens WHERE jti = ?", (claims["jti"],)):
        raise ApiError(401, "invalid_token", "Жарамсыз токен")
    row = db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (int(claims["sub"]),))
    mfa = _mfa_row(int(claims["sub"]), enabled_only=True)
    if not row or not row["is_active"] or not mfa:
        raise ApiError(401, "invalid_token", "Жарамсыз токен")
    try:
        _check_code(mfa, data.code)
    except ApiError:
        audit("login_mfa_failed", "user", row["id"], user_id=row["id"])
        raise
    revoke_token(claims)  # аралық токенді қайта қолдануға болмайды
    return _finish_login(row)


@bp.get("/2fa")
@login_required
def mfa_status():
    row = _mfa_row(g.user["id"])
    return jsonify({"enabled": bool(row and row["enabled"]), "pending": bool(row and not row["enabled"])})


@bp.post("/2fa/setup")
@login_required
def mfa_setup():
    if is_protected_demo(g.user["email"]):
        raise ApiError(403, "demo_account", DEMO_LOCK_MESSAGE)
    if _mfa_row(g.user["id"], enabled_only=True):
        raise ApiError(409, "mfa_enabled", "Екі факторлы қорғау бұрын қосылған")
    secret = totp.generate_secret()
    db = get_db()
    db.execute("DELETE FROM user_mfa WHERE user_id = ?", (g.user["id"],))
    db.execute("INSERT INTO user_mfa (user_id, secret, enabled, last_step, created_at) VALUES (?, ?, 0, 0, ?)",
               (g.user["id"], secret, utcnow()))
    return jsonify({"secret": secret, "otpauth_uri": totp.provisioning_uri(secret, g.user["email"])})


@bp.post("/2fa/enable")
@login_required
def mfa_enable():
    data = MfaCodeIn.model_validate(_json())
    row = _mfa_row(g.user["id"])
    if not row:
        raise ApiError(409, "mfa_not_setup", "Алдымен кілтті алыңыз")
    if row["enabled"]:
        raise ApiError(409, "mfa_enabled", "Екі факторлы қорғау бұрын қосылған")
    _check_code(row, data.code)
    get_db().execute("UPDATE user_mfa SET enabled = 1 WHERE user_id = ?", (g.user["id"],))
    audit("mfa_enabled", "user", g.user["id"])
    return jsonify({"enabled": True})


@bp.post("/2fa/disable")
@login_required
def mfa_disable():
    data = MfaDisableIn.model_validate(_json())
    row = _mfa_row(g.user["id"], enabled_only=True)
    if not row:
        raise ApiError(409, "mfa_not_enabled", "Екі факторлы қорғау қосылмаған")
    pw = get_db().one("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],))
    if not verify_password(pw["password_hash"], data.password):
        raise ApiError(400, "wrong_password", "Құпиясөз қате", [{"field": "password", "message": "Құпиясөз қате"}])
    _check_code(row, data.code)
    get_db().execute("DELETE FROM user_mfa WHERE user_id = ?", (g.user["id"],))
    audit("mfa_disabled", "user", g.user["id"])
    return jsonify({"enabled": False})


# ---------------------------------------------------------------- құпиясөзді қалпына келтіру

RESET_TTL_MINUTES = 30
FORGOT_MESSAGE = ("Егер бұл email жүйеде тіркелген болса, оған құпиясөзді қалпына келтіру сілтемесі жіберілді. "
                  "Сілтеме 30 минут жарамды.")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


@bp.post("/password/forgot")
def forgot_password():
    if not limiter.hit(f"forgot:{client_ip()}", 5):
        raise ApiError(429, "too_many_requests", "Тым көп әрекет. Бір минуттан кейін қайталаңыз.")
    data = ForgotPasswordIn.model_validate(_json())
    db = get_db()
    user = db.one("SELECT id, full_name, email, is_active FROM users WHERE email = ?", (data.email,))
    # Жауап әрқашан бірдей: қай email тіркелгенін сыртқа ашпаймыз
    if user and user["is_active"] and not is_protected_demo(user["email"]):
        token = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        db.execute("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                   (utcnow(), user["id"]))
        db.insert("password_resets", {
            "user_id": user["id"], "token_hash": _token_hash(token), "created_at": utcnow(),
            "expires_at": (now + timedelta(minutes=RESET_TTL_MINUTES)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        })
        link = f"{request.host_url.rstrip('/')}/#/reset?token={token}"
        send_email(user["email"], "QAMQOR 2.0 — құпиясөзді қалпына келтіру",
                   f"Сәлеметсіз бе, {user['full_name']}!\n\n"
                   f"Құпиясөзді қалпына келтіру үшін мына сілтемені ашыңыз (30 минут жарамды):\n{link}\n\n"
                   "Егер сұрауды сіз жібермесеңіз, бұл хатты елемеңіз — құпиясөзіңіз өзгермейді.\n\nQAMQOR 2.0",
                   kind="password_reset")
        audit("password_reset_requested", "user", user["id"], user_id=user["id"])
    return jsonify({"ok": True, "message": FORGOT_MESSAGE})


@bp.post("/password/reset")
def reset_password():
    if not limiter.hit(f"reset:{client_ip()}", 10):
        raise ApiError(429, "too_many_requests", "Тым көп әрекет. Бір минуттан кейін қайталаңыз.")
    data = ResetPasswordIn.model_validate(_json())
    db = get_db()
    row = db.one("SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?",
                 (_token_hash(data.token),))
    if not row or row["used_at"] or row["expires_at"] < utcnow():
        raise ApiError(400, "invalid_reset_token", "Сілтеме жарамсыз немесе мерзімі өтті. Жаңа сілтеме сұраңыз.")
    db.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(data.new_password), row["user_id"]))
    guard.revoke_sessions(row["user_id"])  # барлық құрылғылардан шығару
    db.execute("UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
               (utcnow(), row["user_id"]))
    audit("password_reset", "user", row["user_id"], user_id=row["user_id"])
    return jsonify({"ok": True, "message": "Құпиясөз өзгертілді. Енді жаңа құпиясөзбен кіріңіз."})


@bp.post("/logout")
@login_required
def logout():
    revoke_token(g.claims)
    guard.mark_revoked(g.claims["jti"])
    audit("logout", "user", g.user["id"])
    resp = jsonify({"ok": True})
    clear_auth_cookies(resp, g.user["role"])
    return resp


# ---------------------------------------------------------------- белсенді сессиялар


@bp.get("/sessions")
@login_required
def list_sessions():
    return jsonify({"items": guard.active_sessions(g.user["id"], g.claims["jti"])})


@bp.delete("/sessions/<sid>")
@login_required
def revoke_session(sid: str):
    if len(sid) < 8 or not sid.isalnum():
        raise ApiError(400, "bad_request", "Жарамсыз сессия")
    if g.claims["jti"].startswith(sid):
        raise ApiError(409, "current_session", "Ағымдағы сессияны «Жүйеден шығу» батырмасымен жабыңыз")
    if not guard.revoke_sessions(g.user["id"], short_id=sid):
        raise ApiError(404, "not_found", "Сессия табылмады")
    audit("session_revoked", "user", g.user["id"], details=sid)
    return jsonify({"ok": True})


@bp.post("/sessions/revoke-others")
@login_required
def revoke_other_sessions():
    n = guard.revoke_sessions(g.user["id"], except_jti=g.claims["jti"])
    audit("session_revoked", "user", g.user["id"], details=f"басқа құрылғылар: {n}")
    return jsonify({"ok": True, "revoked": n})


@bp.get("/me")
@login_required
def me():
    resp = {"user": g.user, "mfa_enabled": bool(_mfa_row(g.user["id"], enabled_only=True)),
            "demo_locked": is_protected_demo(g.user["email"])}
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
        if is_protected_demo(g.user["email"]):
            raise ApiError(403, "demo_account", DEMO_LOCK_MESSAGE)
        row = db.one("SELECT password_hash FROM users WHERE id = ?", (g.user["id"],))
        if not data.current_password or not verify_password(row["password_hash"], data.current_password):
            raise ApiError(400, "wrong_password", "Ағымдағы құпиясөз қате",
                           [{"field": "current_password", "message": "Ағымдағы құпиясөз қате"}])
        changes["password_hash"] = hash_password(data.new_password)
        guard.revoke_sessions(g.user["id"], except_jti=g.claims["jti"])  # басқа құрылғылар шығарылады
    if changes:
        merged = {**g.user, **changes}
        changes["search_text"] = user_search_text(merged["full_name"], merged["email"], merged.get("phone"))
        db.update("users", g.user["id"], changes)
        audit("profile_updated", "user", g.user["id"], ",".join(k for k in changes if k != "search_text"))
    user = db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (g.user["id"],))
    return jsonify({"user": user})
