"""Telegram-бот: аккаунтты байланыстыру, webhook, командалар және хабарламалар (Telegram API — жалған)."""
import re

import pytest

from app import telegram as tg
from tests.conftest import new_incident


@pytest.fixture
def sent(app, monkeypatch):
    app.config.update(TELEGRAM_BOT_TOKEN="123:TEST", TELEGRAM_BOT_USERNAME="qamqor_test_bot")
    calls = []
    monkeypatch.setattr(tg, "_api", lambda token, method, payload: calls.append((method, payload)) or {"ok": True})
    return calls


def _hook(client, app, text, chat_id=555, username="aya", secret=None):
    return client.post("/api/telegram/webhook",
                       json={"update_id": 1, "message": {"message_id": 1, "text": text,
                                                         "chat": {"id": chat_id, "type": "private"},
                                                         "from": {"id": chat_id, "username": username}}},
                       headers={"X-Telegram-Bot-Api-Secret-Token": secret or tg.webhook_secret(app)})


def _link(api, client, app, chat_id=555):
    url = api.post("/api/telegram/link").json["url"]
    code = re.search(r"start=(.+)$", url).group(1)
    assert _hook(client, app, f"/start {code}", chat_id).status_code == 200
    return code


def test_not_configured(as_, client):
    c = as_("citizen")
    assert c.get("/api/telegram/status").json["configured"] is False
    assert c.post("/api/telegram/link").status_code == 503
    assert client.post("/api/telegram/webhook", json={}).status_code == 404


def test_link_flow(app, client, as_, db, sent):
    c = as_("citizen")
    r = c.post("/api/telegram/link")
    assert r.status_code == 200 and r.json["url"].startswith("https://t.me/qamqor_test_bot?start=")
    code = _link(c, client, app)
    st = c.get("/api/telegram/status").json
    assert st["linked"] is True and st["tg_username"] == "aya" and st["bot_username"] == "qamqor_test_bot"
    reply = sent[-1][1]
    assert sent[-1][0] == "sendMessage" and reply["chat_id"] == "555" and "қосылды" in reply["text"]
    # сілтеме бір рет қана жарайды, дерекқорда кодтың өзі сақталмайды
    assert db.scalar("SELECT COUNT(*) AS c FROM telegram_links") == 0
    _hook(client, app, f"/start {code}", chat_id=777)
    assert "жарамсыз" in sent[-1][1]["text"]
    assert {"telegram_linked"} <= {r["action"] for r in db.query("SELECT action FROM audit_logs")}


def test_webhook_requires_secret(app, client, sent):
    r = _hook(client, app, "/help", secret="wrong")
    assert r.status_code == 403 and not sent


def test_expired_link(app, client, as_, db, sent):
    c = as_("citizen")
    url = c.post("/api/telegram/link").json["url"]
    db.execute("UPDATE telegram_links SET expires_at = '2020-01-01T00:00:00Z'")
    _hook(client, app, "/start " + url.split("start=")[1])
    assert "жарамсыз" in sent[-1][1]["text"]
    assert c.get("/api/telegram/status").json["linked"] is False


def test_status_and_stop_commands(app, client, as_, sent):
    c = as_("citizen")
    inc = new_incident(c)
    _hook(client, app, "/status")
    assert "қосылмаған" in sent[-1][1]["text"]
    _link(c, client, app)
    _hook(client, app, "/status")
    assert f"№{inc['number']}" in sent[-1][1]["text"] and "Жаңа" in sent[-1][1]["text"]
    _hook(client, app, "/help")
    assert "/status" in sent[-1][1]["text"]
    _hook(client, app, "/stop")
    assert "өшірілді" in sent[-1][1]["text"]
    assert c.get("/api/telegram/status").json["linked"] is False


def test_operator_and_patrol_status(app, client, as_, users, sent):
    op, pt = as_("operator"), as_("patrol")
    _link(op, client, app, chat_id=1001)
    _link(pt, client, app, chat_id=1002)
    inc = new_incident(as_("citizen"))
    _hook(client, app, "/status", chat_id=1001)
    assert "Жаңа: 1" in sent[-1][1]["text"]
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    _hook(client, app, "/status", chat_id=1002)
    assert f"№{inc['number']}" in sent[-1][1]["text"]


def test_notifications(app, client, as_, users, sent):
    cit, op, pt = as_("citizen"), as_("operator"), as_("patrol")
    _link(cit, client, app, chat_id=2001)
    _link(op, client, app, chat_id=2002)
    _link(pt, client, app, chat_id=2003)
    sent.clear()
    inc = new_incident(cit, lat=43.25, lng=76.95)
    to_op = [p for m, p in sent if p["chat_id"] == "2002"]
    assert to_op and f"Жаңа шақыру №{inc['number']}" in to_op[0]["text"]

    sent.clear()
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    by_chat = {p["chat_id"]: p for m, p in sent}
    assert "патруль тағайындалды" in by_chat["2001"]["text"].lower()
    assert f"Жаңа тапсырма №{inc['number']}" in by_chat["2003"]["text"]
    assert "google.com/maps" in by_chat["2003"]["text"]
    # localhost сілтемесі батырмаға қойылмайды (Telegram тек https қабылдайды)
    assert "reply_markup" not in by_chat["2001"]

    sent.clear()
    cit.delete("/api/telegram/link")
    assert "өшірілді" in sent[-1][1]["text"]
    sent.clear()
    pt.patch(f"/api/incidents/{inc['id']}/status", json={"status": "en_route"})
    assert not [p for m, p in sent if p["chat_id"] == "2001"]


def test_https_button_and_escaping(app, sent):
    with app.app_context():
        tg.send(1, "<b>a</b>", "https://qamqor.example/#/x", "Ашу")
        tg.send(1, "b", "http://localhost/")
    assert sent[0][1]["reply_markup"]["inline_keyboard"][0][0]["url"] == "https://qamqor.example/#/x"
    assert "reply_markup" not in sent[1][1]
    assert tg.esc("<script>") == "&lt;script&gt;"


def test_setup_webhook_skipped_without_public_url(app, sent):
    tg.setup_webhook(app)  # TESTING режимінде ештеңе жібермейді
    assert not sent


def test_env_cleanup(monkeypatch):
    from app.config import _telegram_env

    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", ' "bot123456789:AAbbCC\\ ')
    monkeypatch.setenv("TELEGRAM_BOT_USERNAME", "https://t.me/qamqor_102_bot ")
    assert _telegram_env() == ("123456789:AAbbCC", "qamqor_102_bot")
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "@qamqor_102_bot")
    monkeypatch.setenv("TELEGRAM_BOT_USERNAME", "123456789:AAbbCC")
    assert _telegram_env() == ("123456789:AAbbCC", "qamqor_102_bot")


def test_token_hint_hides_secret():
    hint = tg.token_hint("123456789:SECRETSECRET")
    assert hint["has_colon"] and hint["id_len"] == 9 and hint["secret_len"] == 12
    assert "SECRET" not in str(hint)
