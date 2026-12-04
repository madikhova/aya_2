"""Безопасность: хеширование паролей, JWT, CSRF, роли, rate limit, заголовки, очистка ввода."""
import hmac
import ipaddress
import re
import secrets
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from functools import wraps

import jwt
from flask import current_app, g, request
from werkzeug.security import check_password_hash, generate_password_hash

from .db import get_db, utcnow
from .errors import ApiError

ROLES = ("citizen", "operator", "patrol", "admin")
ACCESS_COOKIE = "qamqor_access"   # фактическое имя: qamqor_access_<role>
CSRF_COOKIE = "qamqor_csrf"       # фактическое имя: qamqor_csrf_<role>
ROLE_COOKIE = "qamqor_role"       # роль последнего входа (не секрет)
ROLE_HEADER = "X-Session-Role"    # роль сессии конкретной вкладки
CSRF_HEADER = "X-CSRF-Token"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

# ---------------------------------------------------------------- пароли


def hash_password(password: str) -> str:
    # scrypt — медленная функция с солью, устойчива к перебору на GPU
    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


# ---------------------------------------------------------------- очистка ввода

_TAG_RE = re.compile(r"<[^>]*>")
_CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_text(value: str | None) -> str | None:
    """Удаляет HTML-теги и управляющие символы, нормализует пробелы по краям.

    Это первый рубеж защиты от XSS; второй — фронтенд выводит данные только
    через textContent, третий — заголовок Content-Security-Policy.
    """
    if value is None:
        return None
    value = _TAG_RE.sub("", value)
    value = _CTRL_RE.sub("", value)
    return value.strip()


# ---------------------------------------------------------------- JWT


def issue_token(user: dict) -> tuple[str, str]:
    """Возвращает (jwt, csrf_token). CSRF-токен зашит в claims, что связывает его с сессией."""
    csrf = secrets.token_urlsafe(24)
    now = datetime.now(timezone.utc)
    claims = {
        "sub": str(user["id"]),
        "role": user["role"],
        "csrf": csrf,
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": now + timedelta(minutes=current_app.config["JWT_TTL_MINUTES"]),
    }
    token = jwt.encode(claims, current_app.config["SECRET_KEY"], algorithm="HS256")
    return token, csrf


def issue_mfa_token(user: dict) -> str:
    """Құпиясөз дұрыс, бірақ 2FA коды әлі енгізілмеген кездегі қысқа мерзімді (5 мин) аралық токен."""
    now = datetime.now(timezone.utc)
    claims = {"sub": str(user["id"]), "typ": "mfa", "jti": uuid.uuid4().hex, "iat": now,
              "exp": now + timedelta(minutes=5)}
    return jwt.encode(claims, current_app.config["SECRET_KEY"], algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise ApiError(401, "token_expired", "Сессия мерзімі өтті, қайта кіріңіз")
    except jwt.InvalidTokenError:
        raise ApiError(401, "invalid_token", "Жарамсыз токен")


def revoke_token(claims: dict):
    exp = datetime.fromtimestamp(claims["exp"], tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    db = get_db()
    if not db.one("SELECT jti FROM revoked_tokens WHERE jti = ?", (claims["jti"],)):
        db.execute("INSERT INTO revoked_tokens (jti, expires_at) VALUES (?, ?)", (claims["jti"], exp))
    # заодно чистим просроченные записи
    db.execute("DELETE FROM revoked_tokens WHERE expires_at < ?", (utcnow(),))


def set_auth_cookies(response, token: str, csrf: str, role: str):
    """Сессия хранится в отдельной cookie для каждой роли.

    Так в одном браузере можно одновременно открыть вкладки гражданина, оператора и патруля
    (вкладка сообщает свою роль заголовком X-Session-Role) — удобно для демонстрации,
    и вход под одной ролью не «перезаписывает» сессию другой.
    """
    cfg = current_app.config
    max_age = cfg["JWT_TTL_MINUTES"] * 60
    response.set_cookie(f"{ACCESS_COOKIE}_{role}", token, max_age=max_age, httponly=True,
                        secure=cfg["COOKIE_SECURE"], samesite="Lax", path="/")
    # CSRF-cookie читается JS и отправляется в заголовке (double submit)
    response.set_cookie(f"{CSRF_COOKIE}_{role}", csrf, max_age=max_age, httponly=False,
                        secure=cfg["COOKIE_SECURE"], samesite="Lax", path="/")
    response.set_cookie(ROLE_COOKIE, role, max_age=max_age, httponly=False,
                        secure=cfg["COOKIE_SECURE"], samesite="Lax", path="/")


def clear_auth_cookies(response, role: str):
    response.delete_cookie(f"{ACCESS_COOKIE}_{role}", path="/")
    response.delete_cookie(f"{CSRF_COOKIE}_{role}", path="/")
    if request.cookies.get(ROLE_COOKIE) == role:
        response.delete_cookie(ROLE_COOKIE, path="/")


def session_role() -> str | None:
    header = request.headers.get(ROLE_HEADER)
    if header == "none":  # вкладка явно открыта «без сессии» (вход под другой ролью)
        return None
    for role in (header, request.cookies.get(ROLE_COOKIE)):
        if role in ROLES:
            return role
    return None


def _load_current_user():
    """Определяет пользователя по Bearer-токену или cookie. Для cookie проверяет CSRF."""
    auth = request.headers.get("Authorization", "")
    via_cookie = False
    if auth.startswith("Bearer "):
        token = auth[7:].strip()
    else:
        role = session_role()
        token = request.cookies.get(f"{ACCESS_COOKIE}_{role}") if role else None
        via_cookie = True
    if not token:
        raise ApiError(401, "unauthorized", "Жүйеге кіру қажет")

    claims = decode_token(token)
    if claims.get("typ") == "mfa":  # 2FA аралық токені — сессия емес
        raise ApiError(401, "invalid_token", "Жарамсыз токен")
    db = get_db()
    if db.one("SELECT jti FROM revoked_tokens WHERE jti = ?", (claims["jti"],)):
        raise ApiError(401, "token_revoked", "Сессия аяқталған, қайта кіріңіз")
    from .account_guard import touch_session

    touch_session(claims["jti"])

    # CSRF нужен только когда браузер сам прикладывает cookie
    if via_cookie and request.method not in SAFE_METHODS:
        sent = request.headers.get(CSRF_HEADER, "")
        if not sent or not hmac.compare_digest(sent, claims.get("csrf", "")):
            raise ApiError(403, "csrf_failed", "CSRF тексеруі сәтсіз аяқталды")

    user = db.one("SELECT id, full_name, email, phone, role, is_active, created_at FROM users WHERE id = ?",
                  (int(claims["sub"]),))
    if not user or not user["is_active"]:
        raise ApiError(401, "unauthorized", "Пайдаланушы бұғатталған немесе жоқ")
    g.user = user
    g.claims = claims
    return user


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        _load_current_user()
        return fn(*args, **kwargs)

    return wrapper


def roles_required(*roles):
    def deco(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = _load_current_user()
            if user["role"] not in roles:
                raise ApiError(403, "forbidden", "Бұл бөлімге рұқсатыңыз жоқ")
            return fn(*args, **kwargs)

        return wrapper

    return deco


# ---------------------------------------------------------------- rate limit


class RateLimiter:
    """Простой in-memory ограничитель «N запросов за окно» (скользящее окно)."""

    def __init__(self):
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: int = 60) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def reset(self):
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


_INTERNAL_NETS = [ipaddress.ip_network(n) for n in (
    "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
    "::1/128", "fc00::/7", "fe80::/10")]


def _is_internal(value: str) -> bool:
    try:
        ip = ipaddress.ip_address(value)
    except ValueError:
        return True
    return any(ip in net for net in _INTERNAL_NETS)


def client_ip() -> str:
    """Клиенттің нақты IP-і.

    Render-де сұрау бірнеше прокси арқылы өтеді (CDN → балансировщик), сондықтан `remote_addr`
    ішкі 10.x адресі болып қалады. X-Forwarded-For тізімін оңнан солға қарап, ішкі желі емес
    бірінші адресті аламыз: оны біздің прокси қосқан, клиент оны жалғандай алмайды
    (клиент тек тізімнің сол жағына жазба қоса алады).
    """
    trusted = current_app.config.get("CLIENT_IP_HEADER")
    if trusted and (value := request.headers.get(trusted, "").strip()) and not _is_internal(value):
        return value
    forwarded = request.headers.get("X-Forwarded-For", "")
    for part in reversed([p.strip() for p in forwarded.split(",") if p.strip()]):
        if not _is_internal(part):
            return part
    return request.remote_addr or "unknown"


# ---------------------------------------------------------------- заголовки

CSP = (
    "default-src 'self'; "
    "script-src 'self' https://unpkg.com; "
    "style-src 'self' 'unsafe-inline' https://unpkg.com https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://unpkg.com; "
    "media-src 'self' https: blob:; "
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


def apply_security_headers(response):
    response.headers.setdefault("Content-Security-Policy", CSP)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(self), camera=(), microphone=()"
    if current_app.config["COOKIE_SECURE"]:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response
