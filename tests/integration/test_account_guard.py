"""Аккаунтты бұзудан қорғау (бұғаттау, жаңа құрылғы, сессиялар) және аудит журналының хеш-тізбегі."""
from app import audit_chain
from app.db import Database

from tests.conftest import PASSWORD, login

CHROME_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
SAFARI_IOS = ("Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) "
              "Version/17.1 Mobile/15E148 Safari/604.1")


def _login(client, email, password=PASSWORD, ip="198.51.100.7", ua=CHROME_WIN):
    return client.post("/api/auth/login", json={"email": email, "password": password},
                       headers={"User-Agent": ua}, environ_base={"REMOTE_ADDR": ip})


# ---------------------------------------------------------------- бұғаттау


def test_lockout_after_five_failures_per_email_and_ip(client, users, db):
    for _ in range(4):
        assert _login(client, "citizen@test.kz", "wrong").status_code == 401
    fifth = _login(client, "citizen@test.kz", "wrong")
    assert fifth.status_code == 423 and fifth.json["error"]["code"] == "account_locked"
    # дұрыс құпиясөз де қабылданбайды — іріктеу тоқтайды
    assert _login(client, "citizen@test.kz").status_code == 423
    # иесі басқа IP-ден кіре алады (шабуылдаушы аккаунтты бәріне бұғаттай алмайды)
    assert _login(client, "citizen@test.kz", ip="203.0.113.9").status_code == 200
    # иесіне ескерту хаты, аудитте жазба
    mail = db.one("SELECT subject, body FROM email_outbox WHERE kind = 'security_alert' AND to_email = 'citizen@test.kz'")
    assert mail and "бұғатталды" in mail["subject"] and "198.51.100.7" in mail["body"]
    assert db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'account_locked'") == 1


def test_lockout_does_not_reveal_unknown_email(client, users):
    codes = [_login(client, "nobody@test.kz", "wrong").status_code for _ in range(6)]
    assert codes == [401, 401, 401, 401, 423, 423]  # бар аккаунттағыдай жауап


def test_success_resets_failure_counter(client, users):
    for _ in range(4):
        _login(client, "citizen@test.kz", "wrong")
    assert _login(client, "citizen@test.kz").status_code == 200
    for _ in range(4):
        assert _login(client, "citizen@test.kz", "wrong").status_code == 401


# ---------------------------------------------------------------- жаңа құрылғы және сессиялар


def test_new_device_alert(client, users, db):
    assert _login(client, "citizen@test.kz").status_code == 200          # бірінші кіру — ескертусіз
    assert _login(client, "citizen@test.kz").status_code == 200          # сол құрылғы — ескертусіз
    assert db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'login_new_device'") == 0
    assert _login(client, "citizen@test.kz", ua=SAFARI_IOS, ip="203.0.113.50").status_code == 200
    ev = db.one("SELECT details FROM audit_logs WHERE action = 'login_new_device'")
    assert ev and "iOS" in ev["details"] and "203.0.113.50" in ev["details"]
    mail = db.one("SELECT body FROM email_outbox WHERE kind = 'security_alert'")
    assert "жаңа құрылғыдан" in mail["body"] and "Белсенді сессиялар" in mail["body"]


def test_sessions_list_and_revoke(client, users):
    a = _login(client, "citizen@test.kz").json["access_token"]
    b = _login(client, "citizen@test.kz", ua=SAFARI_IOS).json["access_token"]
    c = _login(client, "citizen@test.kz", ua=SAFARI_IOS).json["access_token"]
    ha = {"Authorization": f"Bearer {a}"}
    items = client.get("/api/auth/sessions", headers=ha).json["items"]
    assert len(items) == 3 and sum(i["current"] for i in items) == 1
    assert all(len(i["id"]) == 12 and "jti" not in i for i in items)
    other = next(i for i in items if not i["current"] and "iOS" in i["device"])
    assert client.delete(f"/api/auth/sessions/{other['id']}", headers=ha).status_code == 200
    current = next(i for i in items if i["current"])
    assert client.delete(f"/api/auth/sessions/{current['id']}", headers=ha).status_code == 409
    r = client.post("/api/auth/sessions/revoke-others", headers=ha)
    assert r.status_code == 200 and r.json["revoked"] == 1
    for tok in (b, c):
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
    assert client.get("/api/auth/me", headers=ha).status_code == 200
    assert len(client.get("/api/auth/sessions", headers=ha).json["items"]) == 1


def test_password_change_logs_out_other_devices(client, users):
    a = login(client, "citizen@test.kz")
    b = login(client, "citizen@test.kz")
    assert a.patch("/api/auth/me", json={"current_password": PASSWORD, "new_password": "NewPass456"}).status_code == 200
    assert a.get("/api/auth/me").status_code == 200
    assert b.get("/api/auth/me").status_code == 401


# ---------------------------------------------------------------- аудит журналының хеш-тізбегі


def test_audit_chain_detects_tampering(app, client, users):
    admin = login(client, "admin@test.kz")
    login(client, "operator@test.kz")
    ok = admin.get("/api/security/audit-chain").json
    assert ok["ok"] and ok["checked"] >= 2 and ok["head"]["seq"] == ok["checked"]
    assert client.get("/api/security/audit-chain", headers=login(client, "operator@test.kz").h).status_code == 403

    db = Database(app.config["DATABASE_URL"])
    first = db.one("SELECT log_id FROM audit_chain ORDER BY seq LIMIT 1")["log_id"]
    db.execute("UPDATE audit_logs SET details = 'өзгертілді' WHERE id = ?", (first,))
    res = admin.get("/api/security/audit-chain").json
    assert not res["ok"] and res["problems"][0]["code"] == "log_modified" and res["problems"][0]["log_id"] == first

    db.execute("UPDATE audit_logs SET details = '' WHERE id = ?", (first,))  # бастапқы мән
    assert admin.get("/api/security/audit-chain").json["ok"]

    second = db.one("SELECT log_id FROM audit_chain WHERE seq = 2")["log_id"]
    db.execute("DELETE FROM audit_logs WHERE id = ?", (second,))
    assert {p["code"] for p in admin.get("/api/security/audit-chain").json["problems"]} == {"log_deleted"}
    db.execute("DELETE FROM audit_chain WHERE seq = 2")  # ізді жасыру әрекеті
    assert "chain_broken" in {p["code"] for p in admin.get("/api/security/audit-chain").json["problems"]}

    db.execute("INSERT INTO audit_logs (action, details, created_at) VALUES ('login_success', 'жалған', '2026-01-01T00:00:00Z')")
    assert "unchained" in {p["code"] for p in admin.get("/api/security/audit-chain").json["problems"]}
    db.close()


def test_audit_chain_cannot_be_recomputed_without_secret(app, client, users):
    login(client, "admin@test.kz")
    db = Database(app.config["DATABASE_URL"])
    row = db.one("SELECT c.seq, c.prev_hash, c.hash, a.* FROM audit_chain c JOIN audit_logs a ON a.id = c.log_id "
                 "ORDER BY c.seq LIMIT 1")
    with app.app_context():
        assert audit_chain._digest(row["seq"], row["prev_hash"], row) == row["hash"]
        app.config["SECRET_KEY"] = "басқа-кілт-0123456789abcdef"
        assert audit_chain._digest(row["seq"], row["prev_hash"], row) != row["hash"]
    db.close()


def test_tamper_simulation_and_restore(client, users):
    admin = login(client, "admin@test.kz")
    r = admin.post("/api/security/simulate/tamper")
    assert r.status_code == 200
    res = admin.get("/api/security/audit-chain").json
    assert not res["ok"] and res["demo_tampered"] and res["problems"][0]["log_id"] == r.json["log_id"]
    assert admin.post("/api/security/simulate/tamper/restore").json["restored"] == 1
    res = admin.get("/api/security/audit-chain").json
    assert res["ok"] and not res["demo_tampered"]
