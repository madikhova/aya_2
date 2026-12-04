"""Киберқауіпсіздік: жалған хабарламаларды анықтау, науқандар, тексеру, IP бұғаттау, құрылғы мен GeoIP."""
import json

from app import antifraud

from tests.conftest import login, make_user, new_incident

BROWSER = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36"


def _report(api, text="Көшеде төбелес болып жатыр, тез келіңіздер", ip="10.0.0.1", ua=BROWSER, **extra):
    body = {"type_id": 1, "address": "Абай даңғылы, 10", "district": "Алмалы", "lat": 43.24, "lng": 76.91,
            "description": text, **extra}
    r = api.c.post("/api/incidents", json=body, headers={**api.h, "User-Agent": ua}, environ_base={"REMOTE_ADDR": ip})
    assert r.status_code == 201, r.json
    return r.json


def _bot_accounts(app, db, n):
    apis = []
    for k in range(n):
        make_user(db, f"bot{k}@x.kz", "citizen", f"Бот {k}")
        apis.append(login(app.test_client(), f"bot{k}@x.kz"))
    return apis


def test_parse_ua():
    assert antifraud.parse_ua(BROWSER) == {"type": "Телефон", "os": "Android 14", "browser": "Chrome 124", "is_bot": False}
    win = antifraud.parse_ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 Edg/120.0")
    assert win["type"] == "Компьютер" and win["os"] == "Windows 10/11" and win["browser"] == "Edge 120"
    ios = antifraud.parse_ua("Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) Version/17.2 Mobile/15E148 Safari/604.1")
    assert ios["os"] == "iOS 17.2" and ios["browser"] == "Safari 17"
    bot = antifraud.parse_ua("python-requests/2.31.0")
    assert bot["is_bot"] and bot["browser"] == "python-requests/2.31.0"
    assert antifraud.parse_ua("")["is_bot"]


def test_text_fingerprint_ignores_order_and_case():
    a = antifraud.text_fingerprint("Банк терминалына шабуыл! Тез келіңіздер")
    b = antifraud.text_fingerprint("тез келіңіздер, банк ТЕРМИНАЛЫНА шабуыл")
    assert a and a == b
    assert antifraud.text_fingerprint("ок") == ""


def test_normal_report_is_low_risk(as_, db):
    inc = _report(as_("citizen"), location_source="gps", gps_accuracy=12, client_tz="Asia/Almaty")
    risk = as_("operator").get(f"/api/incidents/{inc['id']}").json["risk"]
    assert risk["level"] == "low"
    client = risk["client"]
    assert client["ip"] == "10.0.0.1" and client["device"]["os"] == "Android 14"
    assert client["location_source"] == "gps" and client["gps_accuracy"] == 12 and client["timezone"] == "Asia/Almaty"
    # азаматқа тәуекел мен IP көрсетілмейді
    assert "risk" not in as_("citizen").get(f"/api/incidents/{inc['id']}").json


def test_coordinated_attack_detected(app, as_, db):
    bots = _bot_accounts(app, db, 3)
    texts = ["Банкоматты қарулы адамдар бұзып жатыр тез келіңіздер",
             "Тез келіңіздер банкоматты қарулы адамдар бұзып жатыр",
             "қарулы адамдар банкоматты бұзып жатыр, тез келіңіздер!"]
    incs = [_report(bots[k], texts[k], ip="203.0.113.9", ua="python-requests/2.31", client_tz="Europe/Amsterdam")
            for k in range(3)]
    op = as_("operator")
    last = op.get(f"/api/incidents/{incs[-1]['id']}").json["risk"]
    codes = {r["code"] for r in last["reasons"]}
    assert {"new_account", "bot_client", "foreign_tz", "shared_ip", "same_text"} <= codes
    assert last["level"] == "high" and last["campaign"].startswith("ip:")

    ov = op.get("/api/security/overview").json
    assert ov["stats"]["high"] >= 1 and ov["stats"]["pending"] >= 2
    camp = ov["campaigns"][0]
    assert camp["n"] == 3 and camp["accounts"] == 3 and camp["kind"] == "ip" and camp["pending"] == 3
    assert {i["id"] for i in camp["incidents"]} == {i["id"] for i in incs}
    listed = op.get("/api/incidents?status=new").json["items"]
    assert all("risk" in i for i in listed)


def test_type_surge_from_new_accounts(app, as_, db):
    bots = _bot_accounts(app, db, 5)
    texts = ["Көлік соқтығысты жолда", "Жаяу адамды машина қақты", "Бағдаршам жанында апат болды",
             "Автобус пен такси соқтығысты", "Көпір үстінде жол апаты"]
    for k, api in enumerate(bots):
        _report(api, texts[k], ip=f"10.1.0.{k}")
    items = as_("operator").get("/api/incidents?per_page=50").json["items"]
    assert any(any(x["code"] == "type_surge" for x in i["risk"]["reasons"]) for i in items)
    assert as_("operator").get("/api/security/overview").json["campaigns"][0]["kind"] == "surge"


def test_verdict_false_closes_and_raises_future_risk(as_, users, db):
    cit, op = as_("citizen"), as_("operator")
    inc = _report(cit)
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    r = op.post(f"/api/incidents/{inc['id']}/verdict", json={"verdict": "false", "note": "Қоңырау шалынды, ешкім жоқ"})
    assert r.status_code == 200 and r.json["incident"]["status"] == "rejected"
    assert r.json["risk"]["verdict"] == "false"
    assert db.one("SELECT status FROM patrols WHERE id = ?", (users["patrol_unit"],))["status"] == "free"
    nxt = _report(cit, "Тағы бір оқиға болды, көмек керек")
    risk = op.get(f"/api/incidents/{nxt['id']}").json["risk"]
    assert any(x["code"] == "prior_false" for x in risk["reasons"])
    assert as_("citizen").post(f"/api/incidents/{nxt['id']}/verdict", json={"verdict": "false"}).status_code == 403
    assert op.post(f"/api/incidents/{nxt['id']}/verdict", json={"verdict": "maybe"}).status_code == 422


def test_genuine_verdict_keeps_incident_open(as_):
    inc = _report(as_("citizen"))
    r = as_("operator").post(f"/api/incidents/{inc['id']}/verdict", json={"verdict": "genuine"})
    assert r.json["incident"]["status"] == "new" and r.json["risk"]["verdict"] == "genuine"


def test_block_ip_flags_but_never_drops_reports(app, as_, db):
    inc = _report(as_("citizen"), ip="10.9.9.9")
    adm = as_("admin")
    assert as_("operator").post("/api/security/blocked-ips", json={"incident_id": inc["id"]}).status_code == 403
    r = adm.post("/api/security/blocked-ips", json={"incident_id": inc["id"], "reason": "тест"})
    assert r.status_code == 201
    ip_h = r.json["ip_hash"]
    assert adm.get("/api/security/blocked-ips").json["items"][0]["reason"] == "тест"
    nxt = _report(as_("citizen"), "Шұғыл оқиға, көмектесіңіздер", ip="10.9.9.9")  # өтініш қабылданады
    risk = as_("operator").get(f"/api/incidents/{nxt['id']}").json["risk"]
    assert any(x["code"] == "blocked_ip" for x in risk["reasons"])
    assert adm.delete(f"/api/security/blocked-ips/{ip_h}").json["blocked"] is False
    assert adm.delete("/api/security/blocked-ips/bad!value").status_code == 400
    assert adm.post("/api/security/blocked-ips", json={"incident_id": 99999}).status_code == 404


def test_geoip_foreign_and_far(app, as_, db, monkeypatch):
    app.config["GEOIP_ENABLED"] = True
    monkeypatch.setattr(antifraud, "geoip_lookup", lambda ip: {"country": "Германия", "country_code": "DE", "city": "Берлин",
                                                               "lat": 52.5, "lng": 13.4, "isp": "Hetzner"})
    inc = _report(as_("citizen"), ip="8.8.8.8")
    risk = as_("operator").get(f"/api/incidents/{inc['id']}").json["risk"]
    assert risk["client"]["geo"]["city"] == "Берлин"
    assert any(x["code"] == "foreign_ip" for x in risk["reasons"])
    monkeypatch.setattr(antifraud, "geoip_lookup", lambda ip: {"country": "Қазақстан", "country_code": "KZ",
                                                               "city": "Астана", "lat": 51.17, "lng": 71.45, "isp": "KT"})
    inc2 = _report(as_("citizen"), "Басқа оқиға туралы хабар", ip="8.8.4.4")
    risk2 = as_("operator").get(f"/api/incidents/{inc2['id']}").json["risk"]
    assert any(x["code"] == "far_ip" for x in risk2["reasons"])
    # жеке желі (10.x) сыртқа жіберілмейді
    assert not antifraud.is_public_ip("10.0.0.1") and antifraud.is_public_ip("8.8.8.8")


def test_attack_simulation_and_clear(as_, db):
    adm = as_("admin")
    assert as_("operator").post("/api/security/simulate").status_code == 403
    r = adm.post("/api/security/simulate")
    assert r.status_code == 201 and len(r.json["created"]) == 6
    assert r.json["created"][-1]["level"] == "high"
    ov = adm.get("/api/security/overview").json
    assert ov["campaigns"] and ov["campaigns"][0]["districts"] >= 3
    flagged = ov["flagged"][0]
    assert flagged["client"]["geo"]["country_code"] == "NL" and flagged["client"]["device"]["is_bot"]
    assert "ip_hash" not in flagged
    c = adm.post("/api/security/simulate/clear")
    assert c.json["closed"] == 6
    assert db.scalar("SELECT COUNT(*) AS c FROM users WHERE email LIKE '%@sim.qamqor.kz' AND is_active = 1") == 0
    actions = {r["action"] for r in db.query("SELECT action FROM audit_logs")}
    assert {"attack_simulated", "attack_simulation_cleared"} <= actions


def test_staff_reports_not_scored(as_):
    inc = new_incident(as_("operator"))
    assert as_("operator").get(f"/api/incidents/{inc['id']}").json["risk"]["score"] == 0


def test_real_client_ip_behind_render_proxies(app):
    from app.security import client_ip
    cases = [
        ("1.2.3.4, 10.27.241.3", "1.2.3.4"),                      # CDN → Render балансировщигі
        ("6.6.6.6, 5.6.7.8, 10.30.53.220", "5.6.7.8"),            # сол жақтағы жалған мән елеусіз
        ("10.1.1.1", "10.9.9.9"),                                 # бәрі ішкі → remote_addr
    ]
    for header, expected in cases:
        with app.test_request_context("/", headers={"X-Forwarded-For": header},
                                      environ_base={"REMOTE_ADDR": "10.9.9.9"}):
            assert client_ip() == expected


def test_trusted_cloudflare_header_on_render(app):
    """Render-де X-Forwarded-For-ға Cloudflare шетінің адресі де қосылады — CF-Connecting-IP сенімдірек."""
    from app.security import client_ip
    app.config["CLIENT_IP_HEADER"] = "CF-Connecting-IP"
    hdrs = {"X-Forwarded-For": "5.6.7.8, 172.68.10.20, 10.27.241.3", "CF-Connecting-IP": "5.6.7.8"}
    with app.test_request_context("/", headers=hdrs, environ_base={"REMOTE_ADDR": "10.9.9.9"}):
        assert client_ip() == "5.6.7.8"
    with app.test_request_context("/", headers={"X-Forwarded-For": "5.6.7.8, 10.27.241.3"},
                                  environ_base={"REMOTE_ADDR": "10.9.9.9"}):
        assert client_ip() == "5.6.7.8"  # тақырып жоқ болса — X-Forwarded-For


def test_lockout_works_when_proxy_hop_changes(app, client, users):
    """Әр сұрауда Cloudflare шеті әртүрлі болса да, бұғаттау клиенттің IP-і бойынша жұмыс істейді."""
    app.config["CLIENT_IP_HEADER"] = "CF-Connecting-IP"
    codes = []
    for i in range(6):
        r = client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": "wrong"},
                        headers={"CF-Connecting-IP": "5.6.7.8", "X-Forwarded-For": f"5.6.7.8, 172.68.10.{i}, 10.1.1.{i}"})
        codes.append(r.status_code)
    assert codes[-2:] == [423, 423]


def test_neighbour_timezone_with_kz_offset_is_not_foreign():
    """Қазақстандық құрылғыда жиі Asia/Tashkent немесе Asia/Yekaterinburg тұрады (UTC+5) — бұл күдікті емес."""
    for tz in ("Asia/Almaty", "Asia/Tashkent", "Asia/Yekaterinburg", "Asia/Bishkek"):
        assert antifraud.is_kz_timezone(tz), tz
    for tz in ("Europe/Amsterdam", "America/New_York", "Жоқ/Белдеу"):
        assert not antifraud.is_kz_timezone(tz), tz


def test_family_sharing_one_wifi_is_not_suspicious(as_, db):
    """Екі адам бір үйдің Wi-Fi-ынан (бір IP) өтініш берсе — қалыпты; күдікті тек 3+ аккаунт."""
    db.execute("UPDATE users SET created_at = '2025-01-01T00:00:00Z', phone = '+77010000000' WHERE role = 'citizen'")
    a = _report(as_("citizen"), "Көрші пәтерде айқай-шу, ұрыс болып жатыр", ip="95.56.1.1", client_tz="Asia/Almaty")
    b = _report(as_("citizen2"), "Подъезд алдында машина апатқа ұшырады", ip="95.56.1.1", client_tz="Asia/Tashkent")
    op = as_("operator")
    for inc in (a, b):
        risk = op.get(f"/api/incidents/{inc['id']}").json["risk"]
        assert risk["level"] == "low" and risk["campaign"] is None, risk


def test_repair_records_with_proxy_ip(app, as_, db):
    """Түзетуге дейін IP орнына Cloudflare/ішкі адрес жазылған өтініштер қайта бағаланады."""
    inc = _report(as_("citizen"), ip="10.27.241.3")
    reasons = [{"code": "shared_ip", "points": 30, "text": "x"}, {"code": "foreign_ip", "points": 20, "text": "x"},
               {"code": "foreign_tz", "points": 10, "text": "x"}, {"code": "no_phone", "points": 5, "text": "x"}]
    db.execute("UPDATE incident_risk SET ip = '172.71.146.177', client_tz = 'Asia/Tashkent', reasons = ?, score = 65, "
               "level = 'high', campaign = 'ip:abc', geo = ? WHERE incident_id = ?",
               (json.dumps(reasons), json.dumps({"country_code": "US", "org": "Cloudflare, Inc."}), inc["id"]))
    r = as_("admin").post("/api/security/repair")
    assert r.status_code == 200 and r.json["fixed"] == 1
    row = db.one("SELECT score, level, campaign, ip_hash, geo, reasons FROM incident_risk WHERE incident_id = ?", (inc["id"],))
    assert row["score"] == 5 and row["level"] == "low" and row["campaign"] is None and row["geo"] is None
    assert row["ip_hash"] == f"proxy-{inc['id']}" and [x["code"] for x in json.loads(row["reasons"])] == ["no_phone"]
    assert antifraud.is_proxy_ip("172.71.146.177") and antifraud.is_proxy_ip("10.0.0.1")
    assert not antifraud.is_proxy_ip("95.56.1.1")
    assert not antifraud.is_proxy_ip("203.0.113.66")  # шабуыл демосының адресі — прокси емес


def test_overview_lists_only_pending_by_default(as_, db):
    sim = as_("admin").post("/api/security/simulate").json
    admin = as_("admin")
    first = sim["created"][0]["id"]
    admin.post(f"/api/incidents/{first}/verdict", json={"verdict": "false"})
    pending = admin.get("/api/security/overview").json["flagged"]
    everything = admin.get("/api/security/overview?show=all").json["flagged"]
    assert first not in {f["id"] for f in pending} and first in {f["id"] for f in everything}
    assert len(everything) == len(pending) + 1
