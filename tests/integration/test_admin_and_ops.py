"""Интеграционные тесты: админ-панель, патрули, статистика, мониторинг, заголовки безопасности."""
import pytest

from tests.conftest import new_incident


@pytest.mark.parametrize("role", ["citizen", "operator", "patrol"])
def test_admin_endpoints_forbidden_for_non_admin(as_, role):
    api = as_(role)
    for url in ("/api/admin/users", "/api/admin/audit-logs", "/api/admin/system"):
        assert api.get(url).status_code == 403


def test_admin_user_management(as_, users):
    adm = as_("admin")
    r = adm.post("/api/admin/users", json={"full_name": "Жаңа Оператор", "email": "op2@test.kz",
                                           "password": "Qamqor2026", "role": "operator"})
    assert r.status_code == 201 and r.json["role"] == "operator"
    uid = r.json["id"]
    assert adm.patch(f"/api/admin/users/{uid}", json={"is_active": False}).json["is_active"] == 0
    # сам себя заблокировать/понизить нельзя
    assert adm.patch(f"/api/admin/users/{users['admin']}", json={"role": "citizen"}).status_code == 409
    # поиск, фильтр, сортировка
    lst = adm.get("/api/admin/users", query_string={"q": "оператор", "sort": "full_name", "order": "asc"}).json
    assert lst["meta"]["total"] == 2
    assert adm.get("/api/admin/users?role=patrol").json["meta"]["total"] == 1
    assert adm.get("/api/admin/users?is_active=0").json["meta"]["total"] == 1


def test_role_change_takes_effect(client, as_, users):
    as_("admin").patch(f"/api/admin/users/{users['citizen']}", json={"role": "operator"})
    from tests.conftest import login
    assert login(client, "citizen@test.kz").get("/api/stats/summary").status_code == 200


def test_incident_types_crud(as_):
    adm = as_("admin")
    r = adm.post("/api/admin/incident-types", json={"code": "fire", "name_kk": "Өрт", "name_ru": "Пожар",
                                                    "icon": "alert", "default_priority": "critical"})
    assert r.status_code == 201
    tid = r.json["id"]
    assert adm.post("/api/admin/incident-types", json={"code": "fire", "name_kk": "x1", "name_ru": "x1"}).status_code == 409
    adm.patch(f"/api/admin/incident-types/{tid}", json={"is_active": False})
    public = as_("citizen").get("/api/incident-types").json["items"]
    assert all(t["code"] != "fire" for t in public)
    assert adm.delete(f"/api/admin/incident-types/{tid}").status_code == 204
    # тип, использованный в обращениях, удалить нельзя
    new_incident(as_("citizen"))
    assert adm.delete("/api/admin/incident-types/1").status_code == 409


def test_patrols_crud_and_distance(as_, users):
    adm, op = as_("admin"), as_("operator")
    r = adm.post("/api/patrols", json={"call_sign": "Патруль №99", "district": "Түрксіб", "lat": 43.29, "lng": 76.95})
    assert r.status_code == 201
    assert adm.post("/api/patrols", json={"call_sign": "Патруль №99", "district": "Түрксіб"}).status_code == 409
    bad = adm.post("/api/patrols", json={"call_sign": "Патруль №98", "district": "Алмалы", "user_id": users["citizen"]})
    assert bad.status_code == 422
    near = op.get("/api/patrols?near_lat=43.25&near_lng=76.94").json["items"]
    assert near[0]["call_sign"] == "Патруль №1" and near[0]["eta_min"] >= 1
    assert op.post("/api/patrols", json={"call_sign": "X1", "district": "Алмалы"}).status_code == 403
    assert adm.delete(f"/api/patrols/{r.json['id']}").status_code == 204


def test_patrol_self_service(as_, users):
    pat = as_("patrol")
    assert pat.patch("/api/patrols/me/location", json={"lat": 43.3, "lng": 76.9}).json["lat"] == 43.3
    assert pat.patch("/api/patrols/me/status", json={"status": "offline"}).json["status"] == "offline"
    # с активным вызовом уйти в offline нельзя
    pat.patch("/api/patrols/me/status", json={"status": "free"})
    inc = new_incident(as_("citizen"))
    as_("operator").post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    assert pat.patch("/api/patrols/me/status", json={"status": "offline"}).status_code == 409
    assert pat.get("/api/incidents").json["meta"]["total"] == 1


def test_cameras_crud(as_):
    adm = as_("admin")
    r = adm.post("/api/admin/cameras", json={"code": "Z-1", "address": "Абай 1", "lat": 43.2, "lng": 76.9,
                                             "stream_url": "rtsp://cam.local/1"})
    assert r.status_code == 201
    adm.patch(f"/api/admin/cameras/{r.json['id']}", json={"is_active": False})
    assert as_("operator").get("/api/cameras").json["meta"]["total"] == 0
    assert adm.get("/api/cameras").json["meta"]["total"] == 1
    assert adm.delete(f"/api/admin/cameras/{r.json['id']}").status_code == 204
    assert adm.delete(f"/api/admin/cameras/{r.json['id']}").status_code == 404


def test_audit_log_filters(as_):
    new_incident(as_("citizen"))
    logs = as_("admin").get("/api/admin/audit-logs?action=incident_created").json
    assert logs["meta"]["total"] == 1 and logs["items"][0]["user_email"] == "citizen@test.kz"


def test_stats_summary_and_export(as_, users):
    cit, op = as_("citizen"), as_("operator")
    for t in (1, 1, 2):
        new_incident(cit, type_id=t)
    s = op.get("/api/stats/summary").json
    assert s["total"] == 3 and s["by_type"][0]["count"] == 2 and len(s["by_day"]) == 30
    assert op.get("/api/stats/summary?date_from=2026-02-01&date_to=2026-01-01").status_code == 400
    csv = op.get("/api/stats/export.csv")
    assert csv.status_code == 200 and csv.mimetype == "text/csv"
    text = csv.data.decode("utf-8-sig")
    assert text.splitlines()[0].startswith("№;") and len(text.splitlines()) == 4
    assert cit.get("/api/stats/summary").status_code == 403


def test_health_and_metrics(client, as_):
    assert client.get("/api/health").json["status"] == "ok"
    as_("operator").get("/api/incidents")
    m = client.get("/api/metrics").data.decode()
    assert "qamqor_http_requests_total" in m and 'endpoint="/api/incidents"' in m


def test_metrics_token(client, monkeypatch):
    monkeypatch.setenv("METRICS_TOKEN", "s3cret")
    assert client.get("/api/metrics").status_code == 401
    assert client.get("/api/metrics", headers={"Authorization": "Bearer s3cret"}).status_code == 200


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.headers["X-Frame-Options"] == "DENY"
    assert "default-src 'self'" in r.headers["Content-Security-Policy"]
    assert r.headers["Cache-Control"] == "no-store"
    assert r.headers.get("X-Request-ID")


def test_unknown_api_route_json_404(client):
    r = client.get("/api/does-not-exist")
    assert r.status_code == 404 and r.json["error"]["code"]


def test_index_served(client):
    r = client.get("/")
    assert r.status_code == 200 and b"QAMQOR" in r.data


def test_public_config_has_contact_numbers(client):
    r = client.get("/api/config").json
    assert r["emergency_phone"].startswith("+7") and r["whatsapp_phone"].isdigit()


def test_camera_view_access_is_audited(as_, db):
    cid = db.insert("cameras", {"code": "V-1", "address": "Абай 1", "lat": 43.2, "lng": 76.9, "is_active": 1})
    off = db.insert("cameras", {"code": "V-2", "address": "Абай 2", "lat": 43.2, "lng": 76.9, "is_active": 0})
    r = as_("patrol").post(f"/api/cameras/{cid}/view")
    assert r.status_code == 200 and r.json["access"] == "granted"
    assert as_("citizen").post(f"/api/cameras/{cid}/view").status_code == 403
    assert as_("operator").post(f"/api/cameras/{off}/view").status_code == 404
    assert as_("admin").post(f"/api/cameras/{off}/view").status_code == 200
    log = db.one("SELECT * FROM audit_logs WHERE action = 'camera_viewed' ORDER BY id LIMIT 1")
    assert log["details"] == "V-1"
