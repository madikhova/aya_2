"""Аккаунтты бұзудан қорғау.

1. **Құпиясөзді іріктеуден қорғау.** Бір email-ге бір IP-ден 15 минут ішінде 5 рет қате құпиясөз
   енгізілсе, сол email осы IP-ден 15 минутқа бұғатталады, ал аккаунт иесіне Telegram мен email-ге
   ескерту жіберіледі. Бұғаттау (email, IP) жұбы бойынша: шабуылдаушы бөтен аккаунтты бәріне бірдей
   бұғаттап тастай алмайды (DoS), иесі өз құрылғысынан кіре береді. Жоқ email-дер де дәл солай
   есептеледі — жауап аккаунттың бар-жоғын ашпайды.
2. **Жаңа құрылғыдан кіру туралы ескерту.** Аккаунтқа бұрын көрілмеген құрылғы/браузерден кірсе,
   иесіне «Бұл сіз бе?» хабарламасы жіберіледі.
3. **Белсенді сессиялар.** Әр кіру `user_sessions`-ке жазылады: пайдаланушы өз сессияларын көріп,
   кез келгенін немесе «басқа құрылғылардың бәрін» шығара алады (токен `revoked_tokens`-ке түседі).
"""
from __future__ import annotations

import hashlib
import logging
import re
from datetime import datetime, timedelta, timezone

from flask import current_app, request

from . import telegram as tg
from .antifraud import ip_hash, parse_ua
from .db import get_db, utcnow

log = logging.getLogger("qamqor.guard")

FMT = "%Y-%m-%dT%H:%M:%SZ"


def _ts(dt: datetime) -> str:
    return dt.strftime(FMT)


def _parse(ts: str) -> datetime:
    return datetime.strptime(ts, FMT).replace(tzinfo=timezone.utc)


def email_hash(email: str) -> str:
    key = current_app.config["SECRET_KEY"]
    return hashlib.sha256(f"{key}|email|{(email or '').strip().lower()}".encode()).hexdigest()[:16]


def _limits() -> tuple[int, int]:
    cfg = current_app.config
    return int(cfg.get("LOCKOUT_THRESHOLD", 5)), int(cfg.get("LOCKOUT_MINUTES", 15))


# ---------------------------------------------------------------- құпиясөзді іріктеу

def locked_until(email: str, ip: str) -> datetime | None:
    """(email, IP) бұғатталған болса — бұғаттаудың аяқталу уақыты."""
    threshold, minutes = _limits()
    since = _ts(datetime.now(timezone.utc) - timedelta(minutes=minutes))
    rows = get_db().query(
        "SELECT created_at FROM login_failures WHERE email_hash = ? AND ip_hash = ? AND created_at >= ? "
        "ORDER BY created_at DESC LIMIT ?", (email_hash(email), ip_hash(ip), since, threshold))
    if len(rows) < threshold:
        return None
    # Соңғы `threshold` әрекеттің ең ескісінен бастап `minutes` минут
    return _parse(rows[-1]["created_at"]) + timedelta(minutes=minutes)


def register_failure(email: str, ip: str, user: dict | None) -> bool:
    """Сәтсіз әрекетті жазады. Осы әрекетпен бұғаттау басталса — True (және иесіне ескерту)."""
    db = get_db()
    db.execute("INSERT INTO login_failures (email_hash, ip_hash, created_at) VALUES (?, ?, ?)",
               (email_hash(email), ip_hash(ip), utcnow()))
    # ескі жазбаларды тазалау
    db.execute("DELETE FROM login_failures WHERE created_at < ?",
               (_ts(datetime.now(timezone.utc) - timedelta(days=1)),))
    until = locked_until(email, ip)
    if not until:
        return False
    from .monitoring import audit

    threshold, minutes = _limits()
    audit("account_locked", "user", user["id"] if user else None,
          details=f"{email} · {threshold} қате әрекет · {minutes} мин", user_id=user["id"] if user else None)
    if user:
        _alert(user, "Аккаунтқа кіру әрекеттері бұғатталды",
               f"Сіздің аккаунтыңызға ({user['email']}) {threshold} рет қате құпиясөзбен кіру әрекеті болды.\n"
               f"IP: {ip}\nҚұрылғы: {_device_label(request.headers.get('User-Agent', ''))}\n"
               f"Осы IP-ден кіру {minutes} минутқа бұғатталды.\n\n"
               "Бұл сіз болмасаңыз, құпиясөзді ауыстырып, 2FA қосыңыз.")
    return True


def clear_failures(email: str, ip: str) -> None:
    get_db().execute("DELETE FROM login_failures WHERE email_hash = ? AND ip_hash = ?",
                     (email_hash(email), ip_hash(ip)))


# ---------------------------------------------------------------- құрылғылар мен сессиялар

def _device_label(ua: str) -> str:
    info = parse_ua(ua)
    return f"{info['type']} · {info['os']} · {info['browser']}"


def _fingerprint(ua: str) -> str:
    info = parse_ua(ua)  # ОЖ мен браузер нұсқасы есепке алынбайды — жаңартудан кейін «жаңа құрылғы» болмайды
    raw = "|".join(re.sub(r"[\s/]*[\d._]+$", "", info[k]) for k in ("type", "os", "browser"))
    return hashlib.sha256(raw.encode()).hexdigest()[:16]


def on_login(user: dict, jti: str, expires_at: datetime, ip: str) -> bool:
    """Сәтті кіруден кейін: сессияны жазу, жаңа құрылғыны тексеру. Жаңа құрылғы болса — True."""
    db = get_db()
    ua = (request.headers.get("User-Agent") or "")[:300]
    label = _device_label(ua)
    now = utcnow()
    db.execute("INSERT INTO user_sessions (jti, user_id, role, ip, device, user_agent, created_at, last_seen_at, "
               "expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
               (jti, user["id"], user["role"], ip, label, ua, now, now, _ts(expires_at)))
    db.execute("DELETE FROM user_sessions WHERE expires_at < ?", (_ts(datetime.now(timezone.utc) - timedelta(days=7)),))
    fp = _fingerprint(ua)
    known = db.query("SELECT fingerprint FROM known_devices WHERE user_id = ?", (user["id"],))
    if any(r["fingerprint"] == fp for r in known):
        db.execute("UPDATE known_devices SET last_seen = ? WHERE user_id = ? AND fingerprint = ?",
                   (now, user["id"], fp))
        return False
    db.execute("INSERT INTO known_devices (user_id, fingerprint, label, first_seen, last_seen) VALUES (?, ?, ?, ?, ?)",
               (user["id"], fp, label, now, now))
    if not known:  # бірінші кіру — салыстыратын ештеңе жоқ
        return False
    from .monitoring import audit

    audit("login_new_device", "user", user["id"], details=f"{label} · {ip}", user_id=user["id"])
    _alert(user, "Аккаунтқа жаңа құрылғыдан кірді",
           f"Сіздің аккаунтыңызға ({user['email']}) жаңа құрылғыдан кірді.\n"
           f"Құрылғы: {label}\nIP: {ip}\nУақыты (UTC): {now}\n\n"
           "Бұл сіз болсаңыз — ештеңе істемеңіз.\n"
           "Сіз болмасаңыз: Профиль → Белсенді сессиялар → «Басқа құрылғылардан шығу», содан кейін құпиясөзді ауыстырыңыз.")
    return True


def touch_session(jti: str) -> None:
    """Сессияның соңғы белсенділік уақыты (жиі жазбау үшін — минутына бір рет)."""
    now = datetime.now(timezone.utc)
    get_db().execute("UPDATE user_sessions SET last_seen_at = ? WHERE jti = ? AND last_seen_at < ?",
                     (_ts(now), jti, _ts(now - timedelta(minutes=1))))


def active_sessions(user_id: int, current_jti: str | None) -> list[dict]:
    rows = get_db().query(
        "SELECT jti, role, ip, device, created_at, last_seen_at, expires_at FROM user_sessions "
        "WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_seen_at DESC",
        (user_id, utcnow()))
    for r in rows:
        r["current"] = r["jti"] == current_jti
        r["id"] = r.pop("jti")[:12]  # толық jti клиентке берілмейді
    return rows


def revoke_sessions(user_id: int, short_id: str | None = None, except_jti: str | None = None) -> int:
    """Сессияларды шығару: біреуін (`short_id`) немесе ағымдағыдан басқасының бәрін."""
    db = get_db()
    rows = db.query("SELECT jti, expires_at FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL "
                    "AND expires_at > ?", (user_id, utcnow()))
    n = 0
    for r in rows:
        if short_id and not r["jti"].startswith(short_id):
            continue
        if except_jti and r["jti"] == except_jti:
            continue
        if not db.one("SELECT jti FROM revoked_tokens WHERE jti = ?", (r["jti"],)):
            db.execute("INSERT INTO revoked_tokens (jti, expires_at) VALUES (?, ?)", (r["jti"], r["expires_at"]))
        db.execute("UPDATE user_sessions SET revoked_at = ? WHERE jti = ?", (utcnow(), r["jti"]))
        n += 1
    return n


def mark_revoked(jti: str) -> None:
    get_db().execute("UPDATE user_sessions SET revoked_at = ? WHERE jti = ? AND revoked_at IS NULL", (utcnow(), jti))


# ---------------------------------------------------------------- ескерту

def _alert(user: dict, subject: str, body: str) -> None:
    from .mailer import send_email

    try:
        send_email(user["email"], f"QAMQOR 2.0 · {subject}", body, kind="security_alert")
    except Exception:  # pragma: no cover - ескерту негізгі әрекетті бұзбауы керек
        log.exception("security alert email failed")
    try:
        tg.notify_user(user["id"], f"🔐 <b>{tg.esc(subject)}</b>\n\n{tg.esc(body)}")
    except Exception:  # pragma: no cover
        log.exception("security alert telegram failed")
