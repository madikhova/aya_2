"""Telegram: аккаунтты байланыстыру және бот webhook-ы."""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

from flask import Blueprint, current_app, g, jsonify, request

from .. import telegram as tg
from ..db import get_db, utcnow
from ..errors import ApiError
from ..monitoring import audit
from ..security import login_required

bp = Blueprint("telegram", __name__, url_prefix="/api/telegram")

LINK_TTL_MINUTES = 15
NUMBER_OFFSET = 10000
STATUS_KK = {"new": "Жаңа", "accepted": "Қабылданды", "assigned": "Патруль тағайындалды", "en_route": "Патруль жолда",
             "on_scene": "Оқиға орнында", "resolved": "Аяқталды", "rejected": "Қабылданбады", "cancelled": "Қайтарылды"}
OPEN = ("new", "accepted", "assigned", "en_route", "on_scene")


def _hash(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def _site() -> str:
    return (current_app.config.get("PUBLIC_URL") or request.host_url).rstrip("/")


# ---------------------------------------------------------------- сайт жағы (профиль)


@bp.get("/status")
@login_required
def status():
    row = get_db().one("SELECT tg_username, linked_at FROM user_telegram WHERE user_id = ?", (g.user["id"],))
    return jsonify({"configured": tg.configured(), "bot_username": current_app.config.get("TELEGRAM_BOT_USERNAME") or None,
                    "linked": bool(row), "tg_username": row["tg_username"] if row else None,
                    "linked_at": row["linked_at"] if row else None})


@bp.post("/link")
@login_required
def create_link():
    if not tg.configured():
        raise ApiError(503, "telegram_not_configured", "Telegram-бот бапталмаған")
    code = secrets.token_urlsafe(18)
    expires = datetime.now(timezone.utc) + timedelta(minutes=LINK_TTL_MINUTES)
    db = get_db()
    db.execute("DELETE FROM telegram_links WHERE user_id = ? OR expires_at < ?", (g.user["id"], utcnow()))
    db.execute("INSERT INTO telegram_links (code_hash, user_id, expires_at) VALUES (?, ?, ?)",
               (_hash(code), g.user["id"], expires.strftime("%Y-%m-%dT%H:%M:%SZ")))
    bot = current_app.config["TELEGRAM_BOT_USERNAME"]
    return jsonify({"url": f"https://t.me/{bot}?start={code}", "expires_in": LINK_TTL_MINUTES * 60})


@bp.delete("/link")
@login_required
def unlink():
    db = get_db()
    row = db.one("SELECT chat_id FROM user_telegram WHERE user_id = ?", (g.user["id"],))
    if row:
        db.execute("DELETE FROM user_telegram WHERE user_id = ?", (g.user["id"],))
        audit("telegram_unlinked", "user", g.user["id"])
        tg.send(row["chat_id"], "🔕 QAMQOR 2.0 хабарламалары өшірілді. Қайта қосу үшін сайттағы Профиль бөлімін ашыңыз.")
    return jsonify({"linked": False})


# ---------------------------------------------------------------- бот жағы (webhook)

HELP = ("<b>QAMQOR 2.0 · 102</b>\n\n"
        "Бұл бот өтініштеріңіздің мәртебесі өзгергенде хабарлама жібереді.\n\n"
        "Қосу: сайтта <b>Профиль → Telegram → Қосу</b> батырмасын басыңыз.\n\n"
        "/status — өтініштерім (патрульге — тапсырмалар)\n/stop — хабарламаларды өшіру\n/help — көмек\n\n"
        "⚠️ Шұғыл жағдайда бірден <b>102</b> нөміріне қоңырау шалыңыз.")


def _linked_user(chat_id: str):
    return get_db().one(
        "SELECT u.id, u.full_name, u.role FROM user_telegram t JOIN users u ON u.id = t.user_id "
        "WHERE t.chat_id = ? AND u.is_active = 1", (chat_id,))


def _cmd_start(chat_id: str, arg: str, username: str | None) -> str:
    if not arg:
        user = _linked_user(chat_id)
        if user:
            return f"Сәлеметсіз бе, {tg.esc(user['full_name'])}! Аккаунтыңыз қосулы ✅\n\n/status — өтініштерім"
        return HELP
    db = get_db()
    link = db.one("SELECT user_id, expires_at FROM telegram_links WHERE code_hash = ?", (_hash(arg),))
    if not link or link["expires_at"] < utcnow():
        return "Сілтеме жарамсыз немесе мерзімі өтті. Сайттағы <b>Профиль → Telegram</b> бөлімінен жаңа сілтеме алыңыз."
    user = db.one("SELECT id, full_name, role FROM users WHERE id = ? AND is_active = 1", (link["user_id"],))
    db.execute("DELETE FROM telegram_links WHERE user_id = ?", (link["user_id"],))
    if not user:
        return "Аккаунт табылмады немесе бұғатталған."
    db.execute("DELETE FROM user_telegram WHERE user_id = ? OR chat_id = ?", (user["id"], chat_id))
    db.execute("INSERT INTO user_telegram (user_id, chat_id, tg_username, linked_at) VALUES (?, ?, ?, ?)",
               (user["id"], chat_id, username, utcnow()))
    audit("telegram_linked", "user", user["id"], f"@{username}" if username else None, user_id=user["id"])
    what = {"citizen": "өтінішіңіздің мәртебесі өзгергенде", "patrol": "сізге жаңа тапсырма тағайындалғанда",
            "operator": "жаңа шақыру түскенде"}.get(user["role"], "маңызды оқиғалар болғанда")
    return (f"✅ Сәлеметсіз бе, {tg.esc(user['full_name'])}!\nQAMQOR 2.0 аккаунтыңыз қосылды.\n\n"
            f"Енді {what} осында хабарлама келеді.\n/status — қазіргі жағдай")


def _cmd_status(chat_id: str) -> str:
    user = _linked_user(chat_id)
    if not user:
        return "Аккаунт қосылмаған. Сайтта <b>Профиль → Telegram → Қосу</b> басыңыз."
    db = get_db()
    marks = ",".join("?" * len(OPEN))
    if user["role"] == "citizen":
        rows = db.query("SELECT i.id, i.status, i.address, t.name_kk AS type_name FROM incidents i "
                        "JOIN incident_types t ON t.id = i.type_id WHERE i.citizen_id = ? ORDER BY i.id DESC LIMIT 5",
                        (user["id"],))
        if not rows:
            return "Сізде әзірге өтініш жоқ."
        lines = [f"№{r['id'] + NUMBER_OFFSET} · {tg.esc(r['type_name'])}\n   {STATUS_KK.get(r['status'], r['status'])}"
                 for r in rows]
        return "<b>Соңғы өтініштеріңіз:</b>\n\n" + "\n".join(lines)
    if user["role"] == "patrol":
        rows = db.query(f"SELECT i.id, i.status, i.address FROM incidents i JOIN patrols p ON p.id = i.patrol_id "
                        f"WHERE p.user_id = ? AND i.status IN ({marks}) ORDER BY i.id DESC", (user["id"], *OPEN))
        if not rows:
            return "Белсенді тапсырма жоқ."
        return "<b>Белсенді тапсырмалар:</b>\n\n" + "\n".join(
            f"№{r['id'] + NUMBER_OFFSET} · {STATUS_KK.get(r['status'])}\n   {tg.esc(r['address'])}" for r in rows)
    new = db.scalar("SELECT COUNT(*) AS c FROM incidents WHERE status = 'new'")
    active = db.scalar(f"SELECT COUNT(*) AS c FROM incidents WHERE status IN ({marks})", OPEN)
    return f"<b>102 шақырулары</b>\nЖаңа: {new}\nБарлық ашық: {active}"


def _cmd_stop(chat_id: str) -> str:
    user = _linked_user(chat_id)
    if not user:
        return "Аккаунт қосылмаған."
    get_db().execute("DELETE FROM user_telegram WHERE chat_id = ?", (chat_id,))
    audit("telegram_unlinked", "user", user["id"], user_id=user["id"])
    return "🔕 Хабарламалар өшірілді. Қайта қосу үшін сайттағы Профиль бөлімін ашыңыз."


@bp.post("/webhook")
def webhook():
    """Telegram серверінен келетін жаңартулар. Тек құпия тақырыппен келген сұрау қабылданады."""
    if not tg.configured():
        raise ApiError(404, "not_found", "Ресурс табылмады")
    got = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    if not hmac.compare_digest(got, tg.webhook_secret()):
        raise ApiError(403, "forbidden", "Бұл әрекетке рұқсат жоқ")
    update = request.get_json(silent=True) or {}
    msg = update.get("message") or {}
    chat = msg.get("chat") or {}
    text = (msg.get("text") or "").strip()
    if not chat.get("id") or not text or chat.get("type", "private") != "private":
        return jsonify({"ok": True})
    chat_id = str(chat["id"])
    username = (msg.get("from") or {}).get("username")
    cmd, _, arg = text.partition(" ")
    cmd = cmd.split("@")[0].lower()
    if cmd == "/start":
        reply = _cmd_start(chat_id, arg.strip()[:64], username)
    elif cmd == "/status":
        reply = _cmd_status(chat_id)
    elif cmd == "/stop":
        reply = _cmd_stop(chat_id)
    else:
        reply = HELP
    tg.send(chat_id, reply, _site() + "/" if cmd in ("/start", "/help") else None, "Сайтты ашу")
    return jsonify({"ok": True})
