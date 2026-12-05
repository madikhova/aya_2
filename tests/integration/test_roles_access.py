"""Рөлдер бойынша рұқсаттарды тексеру: әр адам тек өзіне рұқсат етілген әрекетті жасай алады."""
from tests.conftest import new_incident


def test_guest_cannot_see_incidents(client):
    """Жүйеге кірмеген адам өтініштер тізімін көре алмайды (401)."""
    assert client.get("/api/incidents").status_code == 401


def test_citizen_cannot_open_admin_pages(as_):
    """Азамат әкімші беттерін аша алмайды (403)."""
    citizen = as_("citizen")
    for url in ("/api/admin/users", "/api/admin/audit-logs", "/api/security/overview"):
        assert citizen.get(url).status_code == 403, url


def test_citizen_cannot_change_status(as_):
    """Азамат өз өтінішінің мәртебесін өзі өзгерте алмайды — оны оператор өзгертеді (403)."""
    citizen = as_("citizen")
    inc = new_incident(citizen)
    r = citizen.patch(f"/api/incidents/{inc['id']}/status", json={"status": "accepted"})
    assert r.status_code == 403


def test_citizen_cannot_see_other_citizens_incident(as_):
    """Бір азамат екінші азаматтың өтінішін аша алмайды (404 — «табылмады»)."""
    inc = new_incident(as_("citizen"))
    assert as_("citizen2").get(f"/api/incidents/{inc['id']}").status_code == 404


def test_patrol_cannot_create_users(as_):
    """Патруль жаңа пайдаланушы қоса алмайды — бұл тек әкімшінің құқығы (403)."""
    r = as_("patrol").post("/api/admin/users", json={"full_name": "Бөтен", "email": "x@test.kz",
                                                      "password": "Test12345", "role": "admin"})
    assert r.status_code == 403
