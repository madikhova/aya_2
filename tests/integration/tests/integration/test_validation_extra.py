"""Деректерді тексеру (валидация): қате деректер қабылданбайды, түсінікті қате қайтарылады."""
from tests.conftest import PASSWORD


def test_register_rejects_short_password(client):
    """Тым қысқа құпиясөзбен тіркелуге болмайды."""
    r = client.post("/api/auth/register", json={"full_name": "Тест Адам", "email": "new1@test.kz",
                                                "password": "123", "phone": "+77010000001"})
    assert r.status_code == 422  # 422 — «деректер дұрыс емес»


def test_register_rejects_bad_email(client):
    """Email дұрыс форматта болмаса, тіркелу қабылданбайды."""
    r = client.post("/api/auth/register", json={"full_name": "Тест Адам", "email": "bu-email-emes",
                                                "password": "Test12345", "phone": "+77010000002"})
    assert r.status_code == 422


def test_login_with_wrong_password(client, users):
    """Қате құпиясөзбен кіруге болмайды (401)."""
    r = client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD + "x"})
    assert r.status_code == 401


def test_incident_without_address_is_rejected(as_):
    """Мекенжайсыз өтініш қабылданбайды."""
    r = as_("citizen").post("/api/incidents", json={"type_id": 1, "description": "Көшеде төбелес болып жатыр"})
    assert r.status_code == 422
