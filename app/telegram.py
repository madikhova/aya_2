"""Telegram-бот: хабарламалар жіберу және webhook баптау.

Бот @BotFather арқылы жасалады. Орта айнымалылары:
  TELEGRAM_BOT_TOKEN    — бот токені (құпия, кодқа жазылмайды)
  TELEGRAM_BOT_USERNAME — боттың username-і, мысалы qamqor_102_bot
  PUBLIC_URL            — сайттың сыртқы адресі (Render-де RENDER_EXTERNAL_URL өзі беріледі)

Токен берілмесе, бот функциялары өшірулі тұрады, сайттың қалған бөлігі әдеттегідей жұмыс істейді.
Telegram API-ге сұраулар бөлек ағында жіберіледі — сайттың жауабын баяулатпайды.
"""
import hashlib
import html
import json
import logging
import threading
import urllib.request

from flask import current_app

from .db import get_db

log = logging.getLogger("qamqor.telegram")
API = "https://api.telegram.org/bot{token}/{method}"
COMMANDS = [
    {"command": "status", "description": "Менің өтініштерім / тапсырмаларым"},
    {"command": "stop", "description": "Хабарламаларды өшіру"},
    {"command": "help", "description": "Көмек"},
]


def configured(app=None) -> bool:
    cfg = (app or current_app).config
    return bool(cfg.get("TELEGRAM_BOT_TOKEN") and cfg.get("TELEGRAM_BOT_USERNAME"))


def webhook_secret(app=None) -> str:
    """Webhook-тың құпия кілті SECRET_KEY-ден шығарылады — бөлек айнымалы қажет емес."""
    key = (app or current_app).config["SECRET_KEY"]
    return hashlib.sha256(f"{key}:telegram-webhook".encode()).hexdigest()[:48]


def esc(text) -> str:
    return html.escape(str(text if text is not None else ""), quote=False)


def _api(token: str, method: str, payload: dict) -> dict:
    """Telegram Bot API-ге бір сұрау (тесттерде monkeypatch арқылы ауыстырылады)."""
    req = urllib.request.Request(API.format(token=token, method=method), data=json.dumps(payload).encode(),  # noqa: S310
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=10) as resp:  # noqa: S310 — тек https://api.telegram.org
        return json.loads(resp.read().decode())


def _call(token: str, method: str, payload: dict) -> bool:
    try:
        res = _api(token, method, payload)
        if not res.get("ok"):
            log.warning("telegram %s failed: %s", method, res.get("description"))
            return False
        return True
    except Exception as exc:  # pragma: no cover — сыртқы желі
        log.warning("telegram %s error: %s", method, exc)
        return False


def token_hint(token: str) -> dict:
    """Токенді ашпай, оның пішінін логқа жазу үшін (қате көшірілгенін табуға көмектеседі)."""
    left, _, right = token.partition(":")
    return {"length": len(token), "has_colon": ":" in token, "id_digits": left.isdigit(), "id_len": len(left),
            "secret_len": len(right), "expected": "id 8-10 сан + «:» + 35 таңба"}


def call(method: str, payload: dict) -> None:
    """Сұрауды фонда жібереді (тесттерде — бірден, тексеру оңай болуы үшін)."""
    app = current_app._get_current_object()
    token = app.config.get("TELEGRAM_BOT_TOKEN")
    if not token:
        return
    if app.config.get("TESTING"):
        _call(token, method, payload)
    else:
        threading.Thread(target=_call, args=(token, method, payload), daemon=True).start()


def send(chat_id, text: str, url: str | None = None, button: str = "Ашу") -> None:
    payload = {"chat_id": chat_id, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}
    # Telegram батырмаға тек https сілтемесін қабылдайды (localhost жарамайды)
    if url and url.startswith("https://"):
        payload["reply_markup"] = {"inline_keyboard": [[{"text": button, "url": url}]]}
    call("sendMessage", payload)


def notify_user(user_id: int | None, text: str, url: str | None = None, button: str = "Ашу") -> bool:
    """Пайдаланушыға (Telegram қосылған болса) хабарлама жібереді."""
    if not user_id or not configured():
        return False
    row = get_db().one("SELECT chat_id FROM user_telegram WHERE user_id = ?", (user_id,))
    if not row:
        return False
    send(row["chat_id"], text, url, button)
    return True


def notify_role(role: str, text: str, url: str | None = None) -> int:
    """Telegram қосқан барлық белсенді осы рөлдегі пайдаланушыларға хабарлама."""
    if not configured():
        return 0
    rows = get_db().query(
        "SELECT t.chat_id FROM user_telegram t JOIN users u ON u.id = t.user_id WHERE u.role = ? AND u.is_active = 1",
        (role,))
    for r in rows:
        send(r["chat_id"], text, url)
    return len(rows)


def setup_webhook(app) -> None:
    """Іске қосылғанда webhook пен командалар тізімін тіркейді (токен мен PUBLIC_URL берілсе)."""
    if not configured(app) or app.config.get("TESTING") or not app.config.get("PUBLIC_URL"):
        return
    token = app.config["TELEGRAM_BOT_TOKEN"]
    url = app.config["PUBLIC_URL"].rstrip("/") + "/api/telegram/webhook"

    def run():
        if not _call(token, "getMe", {}):
            log.error("Telegram токені қате: Telegram оны танымады. Render → Environment → TELEGRAM_BOT_TOKEN "
                      "мәнін BotFather берген соңғы токенмен ауыстырыңыз.", extra={"token_shape": token_hint(token)})
            return
        ok = _call(token, "setWebhook", {"url": url, "secret_token": webhook_secret(app),
                                         "allowed_updates": ["message"], "drop_pending_updates": True})
        _call(token, "setMyCommands", {"commands": COMMANDS})
        if ok:
            log.info("telegram webhook set", extra={"webhook": url})

    threading.Thread(target=run, daemon=True).start()
