"""2FA, құпиясөзді қалпына келтіру, email-хабарламалар, патруль қозғалысы, жауап уақыты, жылу картасы."""
import re
from datetime import datetime, timedelta, timezone

from app import totp
from app.db import utcnow

from tests.conftest import PASSWORD, login, new_incident


def _iso(dt):
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


# ---------------------------------------------------------------- 2FA


def _enable_mfa(api):
    r = api.post("/api/auth/2fa/setup")
    assert r.status_code == 200
    secret = r.json["secret"]
    assert r.json["otpauth_uri"].startswith("otpauth://totp/")
    r = api.post("/api/auth/2fa/enable", json={"code": totp.now_code(secret)})
    assert r.status_code == 200 and r.json["enabled"] is True
    return secret


def test_mfa_full_flow(client, as_, db):
    op = as_("operator")
    assert op.get("/api/auth/2fa").json == {"enabled": False, "pending": False}
    secret = _enable_mfa(op)
    assert op.get("/api/auth/me").json["mfa_enabled"] is True

    # құпиясөз дұрыс → сессия жоқ, тек аралық токен
    r = client.post("/api/auth/login", json={"email": "operator@test.kz", "password": PASSWORD})
    assert r.status_code == 200 and r.json["mfa_required"] is True
    assert "access_token" not in r.json
    mfa_token = r.json["mfa_token"]
    # аралық токен сессия ретінде жарамайды
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {mfa_token}"}).status_code == 401

    bad = client.post("/api/auth/login/2fa", json={"mfa_token": mfa_token, "code": "000000"})
    assert bad.status_code == 400 and bad.json["error"]["code"] == "invalid_code"

    # enable кезінде қолданылған кодты қайта қолдануға болмайды → келесі қадамның коды
    step = db.scalar("SELECT last_step AS s FROM user_mfa")
    code = totp.code_at(secret, step + 1)
    import app.totp as t
    orig = t.current_step
    t.current_step = lambda now=None: step + 1
    try:
        ok = client.post("/api/auth/login/2fa", json={"mfa_token": mfa_token, "code": code})
        assert ok.status_code == 200 and ok.json["user"]["role"] == "operator"
        # аралық токен бір рет қана
        again = client.post("/api/auth/login/2fa", json={"mfa_token": mfa_token, "code": code})
        assert again.status_code == 401
    finally:
        t.current_step = orig
    actions = {r["action"] for r in db.query("SELECT action FROM audit_logs")}
    assert {"mfa_enabled", "login_mfa_required", "login_mfa_failed", "login_success"} <= actions


def test_mfa_disable_requires_password_and_code(as_, db):
    adm = as_("admin")
    secret = _enable_mfa(adm)
    step = db.scalar("SELECT last_step AS s FROM user_mfa")
    import app.totp as t
    orig = t.current_step
    t.current_step = lambda now=None: step + 1
    try:
        code = totp.code_at(secret, step + 1)
        r = adm.post("/api/auth/2fa/disable", json={"password": "wrong-pass1", "code": code})
        assert r.status_code == 400 and r.json["error"]["code"] == "wrong_password"
        r = adm.post("/api/auth/2fa/disable", json={"password": PASSWORD, "code": code})
        assert r.status_code == 200 and r.json["enabled"] is False
    finally:
        t.current_step = orig
    assert db.scalar("SELECT COUNT(*) AS c FROM user_mfa") == 0


def test_mfa_enable_validations(as_):
    c = as_("citizen")
    assert c.post("/api/auth/2fa/enable", json={"code": "123456"}).json["error"]["code"] == "mfa_not_setup"
    c.post("/api/auth/2fa/setup")
    assert c.post("/api/auth/2fa/enable", json={"code": "12ab56"}).status_code == 422
    assert c.post("/api/auth/2fa/disable", json={"password": PASSWORD, "code": "123456"}).json["error"]["code"] \
        == "mfa_not_enabled"
    assert c.get("/api/auth/2fa").json == {"enabled": False, "pending": True}


# ---------------------------------------------------------------- құпиясөзді қалпына келтіру


def _last_reset_token(db):
    body = db.one("SELECT body FROM email_outbox WHERE kind = 'password_reset' ORDER BY id DESC LIMIT 1")["body"]
    return re.search(r"token=([A-Za-z0-9_\-]+)", body).group(1)


def test_password_reset_flow(client, users, db):
    r = client.post("/api/auth/password/forgot", json={"email": "citizen@test.kz"})
    assert r.status_code == 200 and r.json["ok"]
    unknown = client.post("/api/auth/password/forgot", json={"email": "nobody@test.kz"})
    assert unknown.json == r.json  # тіркелген/тіркелмеген email-ді ажыратуға болмайды
    assert db.scalar("SELECT COUNT(*) AS c FROM email_outbox WHERE kind = 'password_reset'") == 1
    token = _last_reset_token(db)
    # токен дерекқорда тек хеш түрінде сақталады
    assert not db.one("SELECT id FROM password_resets WHERE token_hash = ?", (token,))

    weak = client.post("/api/auth/password/reset", json={"token": token, "new_password": "short"})
    assert weak.status_code == 422
    ok = client.post("/api/auth/password/reset", json={"token": token, "new_password": "NewPass2026"})
    assert ok.status_code == 200
    reuse = client.post("/api/auth/password/reset", json={"token": token, "new_password": "Other2026x"})
    assert reuse.status_code == 400 and reuse.json["error"]["code"] == "invalid_reset_token"

    assert client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD}).status_code == 401
    login(client, "citizen@test.kz", "NewPass2026")


def test_password_reset_token_expires(client, users, db):
    client.post("/api/auth/password/forgot", json={"email": "citizen@test.kz"})
    token = _last_reset_token(db)
    db.execute("UPDATE password_resets SET expires_at = ?", (_iso(datetime.now(timezone.utc) - timedelta(minutes=1)),))
    r = client.post("/api/auth/password/reset", json={"token": token, "new_password": "NewPass2026"})
    assert r.status_code == 400


def test_new_reset_request_invalidates_previous(client, users, db):
    client.post("/api/auth/password/forgot", json={"email": "citizen@test.kz"})
    first = _last_reset_token(db)
    client.post("/api/auth/password/forgot", json={"email": "citizen@test.kz"})
    r = client.post("/api/auth/password/reset", json={"token": first, "new_password": "NewPass2026"})
    assert r.status_code == 400


# ---------------------------------------------------------------- email-хабарламалар


def test_status_change_emails_citizen(as_, users, db):
    inc = new_incident(as_("citizen"))
    op = as_("operator")
    op.patch(f"/api/incidents/{inc['id']}/status", json={"status": "accepted"})
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    mails = db.query("SELECT to_email, subject, body, status FROM email_outbox WHERE kind = 'incident_status' ORDER BY id")
    assert len(mails) == 2
    assert all(m["to_email"] == "citizen@test.kz" and m["status"] == "logged" for m in mails)
    assert f"№{inc['number']}" in mails[1]["subject"] and "патруль тағайындалды" in mails[1]["body"].lower()

    outbox = as_("admin").get("/api/admin/emails?kind=incident_status")
    assert outbox.status_code == 200 and outbox.json["meta"]["total"] == 2 and outbox.json["smtp_configured"] is False
    assert as_("operator").get("/api/admin/emails").status_code == 403


# ---------------------------------------------------------------- патруль қозғалысы


def test_patrol_moves_towards_incident(as_, users, db):
    inc = new_incident(as_("citizen"), lat=43.27, lng=76.96)
    op, pt = as_("operator"), as_("patrol")
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    pt.patch(f"/api/incidents/{inc['id']}/status", json={"status": "en_route"})

    # жолға шыққанына 30 секунд болды деп есептейміз
    db.execute("UPDATE incident_events SET created_at = ? WHERE status = 'en_route'",
               (_iso(datetime.now(timezone.utc) - timedelta(seconds=30)),))
    db.execute("UPDATE patrols SET updated_at = ? WHERE id = ?",
               (_iso(datetime.now(timezone.utc) - timedelta(minutes=5)), users["patrol_unit"]))
    p = next(x for x in op.get("/api/patrols").json["items"] if x["id"] == users["patrol_unit"])
    assert p["moving"] is True and p["incident_id"] == inc["id"]
    assert 43.25 < p["lat"] < 43.27 and p["eta_seconds"] > 0
    assert (p["target_lat"], p["target_lng"]) == (43.27, 76.96)

    card = as_("citizen").get(f"/api/incidents/{inc['id']}").json
    assert card["patrol_moving"] is True and 43.25 < card["patrol_lat"] < 43.27

    # оқиға орнына келгенде — патрульдің орны оқиға координатасы
    pt.patch(f"/api/incidents/{inc['id']}/status", json={"status": "on_scene"})
    row = db.one("SELECT lat, lng FROM patrols WHERE id = ?", (users["patrol_unit"],))
    assert (row["lat"], row["lng"]) == (43.27, 76.96)


def test_real_gps_overrides_simulation(as_, users, db):
    inc = new_incident(as_("citizen"), lat=43.27, lng=76.96)
    as_("operator").post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    pt = as_("patrol")
    pt.patch(f"/api/incidents/{inc['id']}/status", json={"status": "en_route"})
    db.execute("UPDATE incident_events SET created_at = ? WHERE status = 'en_route'",
               (_iso(datetime.now(timezone.utc) - timedelta(seconds=30)),))
    pt.patch("/api/patrols/me/location", json={"lat": 43.261, "lng": 76.951})
    p = next(x for x in as_("operator").get("/api/patrols").json["items"] if x["id"] == users["patrol_unit"])
    assert p["gps"] is True and (p["lat"], p["lng"]) == (43.261, 76.951)


# ---------------------------------------------------------------- жауап уақыты және жылу картасы


def _incident_with_timeline(db, users, minutes: dict, priority="high", district="Алмалы", lat=43.25):
    created = datetime.now(timezone.utc) - timedelta(hours=3)
    iid = db.insert("incidents", {
        "citizen_id": users["citizen"], "type_id": 1, "address": "Тест", "district": district, "lat": lat,
        "lng": 76.9, "description": "тест", "status": "resolved", "priority": priority,
        "patrol_id": users["patrol_unit"], "created_at": _iso(created), "updated_at": utcnow()})
    for status, m in minutes.items():
        db.insert("incident_events", {"incident_id": iid, "status": status, "note": None, "actor_id": None,
                                      "created_at": _iso(created + timedelta(minutes=m))})
    return iid


def test_response_times_report(as_, users, db):
    _incident_with_timeline(db, users, {"accepted": 1, "assigned": 2, "en_route": 3, "on_scene": 8, "resolved": 30})
    _incident_with_timeline(db, users, {"accepted": 2, "assigned": 4, "en_route": 5, "on_scene": 20, "resolved": 50},
                            priority="low", district="Медеу")
    r = as_("operator").get("/api/stats/response-times")
    assert r.status_code == 200
    stages = {s["key"]: s for s in r.json["stages"]}
    assert stages["accept"]["avg"] == 1.5 and stages["arrive"]["avg"] == 14.0
    assert stages["arrive"]["median"] == 14.0 and stages["arrive"]["max"] == 20.0
    assert r.json["within_target_pct"] == 50.0
    assert {h["range"]: h["count"] for h in r.json["histogram"]}["5–10"] == 1
    assert [d["name"] for d in r.json["by_district"]] == ["Алмалы", "Медеу"]
    assert r.json["by_patrol"][0]["name"] == "Патруль №1"
    assert as_("citizen").get("/api/stats/response-times").status_code == 403


def test_response_times_empty_period(as_):
    r = as_("admin").get("/api/stats/response-times?date_from=2020-01-01&date_to=2020-01-31")
    assert r.status_code == 200 and r.json["within_target_pct"] is None
    assert all(s["avg"] is None for s in r.json["stages"])


def test_heatmap_points(as_, users, db):
    _incident_with_timeline(db, users, {}, priority="critical")
    _incident_with_timeline(db, users, {}, priority="low", lat=43.3)
    r = as_("operator").get("/api/stats/heatmap")
    assert r.status_code == 200 and r.json["count"] == 2
    weights = sorted(p[2] for p in r.json["points"])
    assert weights == [0.4, 1.0]
    assert as_("operator").get("/api/stats/heatmap?type_id=x").status_code == 400
    assert as_("operator").get("/api/stats/heatmap?type_id=99").json["count"] == 0
    assert as_("patrol").get("/api/stats/heatmap").status_code == 403


# ---------------------------------------------------------------- ортақ демо-аккаунттарды қорғау


def test_shared_demo_accounts_are_locked(app, client, db):
    from tests.conftest import make_user

    app.config["SEED_DEMO"] = True
    make_user(db, "operator@qamqor.kz", "operator", "Демо оператор")
    api = login(client, "operator@qamqor.kz")
    assert api.get("/api/auth/me").json["demo_locked"] is True
    assert api.post("/api/auth/2fa/setup").json["error"]["code"] == "demo_account"
    r = api.patch("/api/auth/me", json={"current_password": PASSWORD, "new_password": "Hacked2026"})
    assert r.status_code == 403
    r = client.post("/api/auth/password/forgot", json={"email": "operator@qamqor.kz"})
    assert r.status_code == 200
    assert db.scalar("SELECT COUNT(*) AS c FROM password_resets") == 0


def test_email_log_grouped(as_, db):
    for i in range(3):
        db.execute("INSERT INTO email_outbox (to_email, subject, body, kind, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                   ("same@test.kz", "№10001 өтініш: мәртебе өзгерді", f"хат {i}", "incident_status", "logged",
                    f"2026-12-01T10:0{i}:00Z"))
    db.execute("INSERT INTO email_outbox (to_email, subject, body, kind, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
               ("other@test.kz", "№10002 өтініш: мәртебе өзгерді", "бөлек", "incident_status", "logged",
                "2026-12-01T11:00:00Z"))
    admin = as_("admin")
    flat = admin.get("/api/admin/emails").json
    assert flat["meta"]["total"] == 4
    res = admin.get("/api/admin/emails?group=1").json
    assert res["grouped"] is True and res["meta"]["total"] == 2
    same = next(r for r in res["items"] if r["to_email"] == "same@test.kz")
    assert same["count"] == 3 and [m["body"] for m in same["letters"]] == ["хат 2", "хат 1", "хат 0"]
    assert same["first_at"] < same["created_at"] and same["status"] == "logged"
    assert res["items"][0]["to_email"] == "other@test.kz"  # соңғы хат бірінші
