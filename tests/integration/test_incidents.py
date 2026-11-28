"""Интеграционные тесты: жизненный цикл обращения, права доступа, поиск/фильтры/сортировка/пагинация, чат, файлы."""
import io

import pytest

from tests.conftest import new_incident


def test_full_lifecycle(as_, users):
    cit, op, pat = as_("citizen"), as_("operator"), as_("patrol")
    inc = new_incident(cit)
    assert inc["status"] == "new" and inc["priority"] == "high"  # приоритет из типа «ДТП»
    assert inc["number"] == inc["id"] + 10000

    assert op.patch(f"/api/incidents/{inc['id']}/status", json={"status": "accepted"}).status_code == 200
    r = op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    assert r.status_code == 200 and r.json["status"] == "assigned" and r.json["operator_name"] == "Оператор"

    for s in ("en_route", "on_scene", "resolved"):
        r = pat.patch(f"/api/incidents/{inc['id']}/status", json={"status": s})
        assert r.status_code == 200, r.json
    assert r.json["closed_at"]

    # патруль освобождён
    patrol = op.get("/api/patrols").json["items"]
    assert next(p for p in patrol if p["id"] == users["patrol_unit"])["status"] == "free"

    detail = cit.get(f"/api/incidents/{inc['id']}").json
    assert [e["status"] for e in detail["events"]] == ["new", "accepted", "assigned", "en_route", "on_scene", "resolved"]

    r = cit.post(f"/api/incidents/{inc['id']}/rate", json={"rating": 5, "feedback": "Рахмет!"})
    assert r.status_code == 200 and r.json["rating"] == 5
    assert cit.post(f"/api/incidents/{inc['id']}/rate", json={"rating": 4}).status_code == 409


def test_invalid_transitions(as_, users):
    cit, op, pat = as_("citizen"), as_("operator"), as_("patrol")
    inc = new_incident(cit)
    # патруль не может трогать неназначенное обращение (для него оно невидимо)
    assert pat.patch(f"/api/incidents/{inc['id']}/status", json={"status": "en_route"}).status_code == 404
    # оператор не может перепрыгнуть в on_scene
    r = op.patch(f"/api/incidents/{inc['id']}/status", json={"status": "on_scene"})
    assert r.status_code == 409 and r.json["error"]["code"] == "invalid_transition"
    # гражданин не может менять статус
    assert cit.patch(f"/api/incidents/{inc['id']}/status", json={"status": "resolved"}).status_code == 403
    # нельзя оценить незакрытое
    assert cit.post(f"/api/incidents/{inc['id']}/rate", json={"rating": 5}).status_code == 409


def test_busy_patrol_cannot_be_assigned(as_, users):
    cit, op = as_("citizen"), as_("operator")
    a, b = new_incident(cit), new_incident(cit)
    assert op.post(f"/api/incidents/{a['id']}/assign", json={"patrol_id": users["patrol_unit"]}).status_code == 200
    r = op.post(f"/api/incidents/{b['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    assert r.status_code == 409 and r.json["error"]["code"] == "patrol_busy"


def test_reassign_frees_previous_patrol(as_, users):
    cit, op = as_("citizen"), as_("operator")
    inc = new_incident(cit)
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit"]})
    op.post(f"/api/incidents/{inc['id']}/assign", json={"patrol_id": users["patrol_unit2"]})
    st = {p["id"]: p["status"] for p in op.get("/api/patrols").json["items"]}
    assert st[users["patrol_unit"]] == "free" and st[users["patrol_unit2"]] == "busy"


def test_citizen_cancel(as_):
    cit = as_("citizen")
    inc = new_incident(cit)
    r = cit.post(f"/api/incidents/{inc['id']}/cancel")
    assert r.status_code == 200 and r.json["status"] == "cancelled"
    assert cit.post(f"/api/incidents/{inc['id']}/cancel").status_code == 409


def test_citizens_isolated(as_):
    a, b = as_("citizen"), as_("citizen2")
    inc = new_incident(a)
    assert b.get(f"/api/incidents/{inc['id']}").status_code == 404
    assert b.get("/api/incidents").json["meta"]["total"] == 0
    assert b.post(f"/api/incidents/{inc['id']}/messages", json={"body": "hi"}).status_code == 404


def test_open_incident_limit(as_):
    cit = as_("citizen")
    for _ in range(5):
        new_incident(cit)
    r = cit.post("/api/incidents", json={"type_id": 1, "address": "Абай 1", "description": "алтыншы өтініш"})
    assert r.status_code == 429


def test_unknown_type_rejected(as_):
    r = as_("citizen").post("/api/incidents", json={"type_id": 999, "address": "Абай 1", "description": "сипаттама"})
    assert r.status_code == 422 and r.json["error"]["details"][0]["field"] == "type_id"


def test_stored_xss_is_sanitized(as_):
    inc = new_incident(as_("citizen"), description='Көмек <img src=x onerror="alert(1)"> керек',
                       address="<b>Абай</b> 5")
    assert "<" not in inc["description"] and inc["address"] == "Абай 5"


# ---------------------------------------------------------------- поиск, фильтры, сортировка, пагинация


@pytest.fixture()
def many(as_):
    cit, cit2 = as_("citizen"), as_("citizen2")
    created = []
    for i, (api, t, addr) in enumerate([(cit, 1, "Абай даңғ., 1"), (cit, 2, "Төле би, 2"), (cit2, 1, "Сейфуллин, 3"),
                                        (cit2, 3, "Абай даңғ., 4"), (cit2, 5, "Достық, 5")]):
        created.append(new_incident(api, type_id=t, address=addr, description=f"Оқиға нөмір {i}"))
    return created


def test_pagination_meta(as_, many):
    r = as_("operator").get("/api/incidents?per_page=2&page=2").json
    assert r["meta"] == {"page": 2, "per_page": 2, "total": 5, "pages": 3, "sort": "created_at", "order": "desc"}
    assert len(r["items"]) == 2


def test_search_cyrillic_case_insensitive(as_, many):
    r = as_("operator").get("/api/incidents", query_string={"q": "АБАЙ"}).json
    assert r["meta"]["total"] == 2


def test_search_by_number(as_, many):
    num = many[2]["number"]
    r = as_("operator").get("/api/incidents", query_string={"q": str(num)}).json
    assert [i["id"] for i in r["items"]] == [many[2]["id"]]


def test_search_wildcards_are_literal(as_, many):
    assert as_("operator").get("/api/incidents", query_string={"q": "%"}).json["meta"]["total"] == 0


def test_filters(as_, many):
    op = as_("operator")
    assert op.get("/api/incidents?type_id=1").json["meta"]["total"] == 2
    assert op.get("/api/incidents?priority=critical").json["meta"]["total"] == 1  # тип 3 — critical
    assert op.get("/api/incidents?status=new,accepted").json["meta"]["total"] == 5
    assert op.get("/api/incidents?status=closed").json["meta"]["total"] == 0
    assert op.get("/api/incidents?district=Алмалы").json["meta"]["total"] == 5


def test_sort_by_priority(as_, many):
    items = as_("operator").get("/api/incidents?sort=priority&order=desc").json["items"]
    assert items[0]["priority"] == "critical" and items[-1]["priority"] == "low"
    asc = as_("operator").get("/api/incidents?sort=number&order=asc").json["items"]
    assert [i["id"] for i in asc] == sorted(i["id"] for i in asc)


@pytest.mark.parametrize("qs", ["sort=id;DROP TABLE users", "order=sideways", "page=0", "per_page=1000",
                                "status=hacked", "date_from=2026/01/01", "type_id=1 OR 1=1"])
def test_bad_list_params(as_, many, qs):
    r = as_("operator").get(f"/api/incidents?{qs}")
    assert r.status_code == 400


def test_sql_injection_in_search_is_harmless(as_, many, db):
    r = as_("operator").get("/api/incidents", query_string={"q": "' OR 1=1 --"})
    assert r.status_code == 200 and r.json["meta"]["total"] == 0
    assert db.scalar("SELECT COUNT(*) AS c FROM users") > 0


def test_counts(as_, many):
    c = as_("operator").get("/api/incidents/counts").json
    assert c["all"] == 5 and c["new"] == 5
    assert as_("citizen").get("/api/incidents/counts").json["all"] == 2


# ---------------------------------------------------------------- чат и вложения


def test_chat(as_):
    cit, op = as_("citizen"), as_("operator")
    inc = new_incident(cit)
    m1 = op.post(f"/api/incidents/{inc['id']}/messages", json={"body": "Мекенжайды нақтылаңыз"}).json
    cit.post(f"/api/incidents/{inc['id']}/messages", json={"body": "<i>Абай</i> 57"})
    all_msgs = cit.get(f"/api/incidents/{inc['id']}/messages").json["items"]
    assert [m["body"] for m in all_msgs] == ["Мекенжайды нақтылаңыз", "Абай 57"]
    newer = cit.get(f"/api/incidents/{inc['id']}/messages?since_id={m1['id']}").json["items"]
    assert len(newer) == 1
    assert cit.post(f"/api/incidents/{inc['id']}/messages", json={"body": ""}).status_code == 422


PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


def test_upload_and_download(as_):
    cit, op = as_("citizen"), as_("operator")
    inc = new_incident(cit)
    r = cit.post(f"/api/incidents/{inc['id']}/attachments",
                 data={"file": (io.BytesIO(PNG), "../../etc/photo.png"), "note": "<b>көлік</b>"},
                 content_type="multipart/form-data")
    assert r.status_code == 201 and r.json["kind"] == "photo" and r.json["note"] == "көлік"
    dl = op.get(f"/api/attachments/{r.json['id']}")
    assert dl.status_code == 200 and dl.data == PNG and dl.mimetype == "image/png"
    assert as_("citizen2").get(f"/api/attachments/{r.json['id']}").status_code == 404


@pytest.mark.parametrize("name,content", [("evil.html", b"<script>"), ("fake.png", b"<script>alert(1)</script>"),
                                          ("run.exe", b"MZ\x90\x00")])
def test_upload_rejects_bad_files(as_, name, content):
    cit = as_("citizen")
    inc = new_incident(cit)
    r = cit.post(f"/api/incidents/{inc['id']}/attachments", data={"file": (io.BytesIO(content), name)},
                 content_type="multipart/form-data")
    assert r.status_code == 415


def test_nearby_cameras(as_, db):
    db.insert("cameras", {"code": "FAR", "address": "Алыс", "lat": 43.40, "lng": 77.10, "is_active": 1})
    db.insert("cameras", {"code": "NEAR", "address": "Жақын", "lat": 43.2565, "lng": 76.9450, "is_active": 1})
    inc = new_incident(as_("citizen"))
    items = as_("operator").get(f"/api/incidents/{inc['id']}/cameras").json["items"]
    assert items[0]["code"] == "NEAR"
    assert as_("citizen").get(f"/api/incidents/{inc['id']}/cameras").status_code == 403
