"""Интеграционные тесты: регистрация, вход, выход, профиль, cookie + CSRF, rate limit."""
from tests.conftest import PASSWORD, login

REG = {"full_name": "Жаңа Азамат", "email": "new@test.kz", "password": "Qamqor2026", "phone": "8 701 000 00 00"}


def test_register_creates_citizen_and_sets_cookies(client):
    r = client.post("/api/auth/register", json=REG)
    assert r.status_code == 201
    assert r.json["user"]["role"] == "citizen"
    assert r.json["user"]["phone"] == "+77010000000"
    assert "password_hash" not in r.json["user"]
    cookies = r.headers.getlist("Set-Cookie")
    access = next(c for c in cookies if c.startswith("qamqor_access_citizen="))
    assert "HttpOnly" in access and "SameSite=Lax" in access


def test_register_duplicate_email(client):
    client.post("/api/auth/register", json=REG)
    r = client.post("/api/auth/register", json={**REG, "email": "NEW@test.kz"})
    assert r.status_code == 409 and r.json["error"]["code"] == "email_taken"


def test_register_validation_errors_listed(client):
    r = client.post("/api/auth/register", json={"full_name": "A", "email": "bad", "password": "123"})
    assert r.status_code == 422
    fields = {d["field"] for d in r.json["error"]["details"]}
    assert {"full_name", "email", "password"} <= fields


def test_register_cannot_set_role(client):
    r = client.post("/api/auth/register", json={**REG, "role": "admin"})
    assert r.status_code == 422


def test_register_requires_json(client):
    r = client.post("/api/auth/register", data="x", content_type="text/plain")
    assert r.status_code == 400


def test_login_success_and_me(client, users):
    api = login(client, "operator@test.kz")
    r = api.get("/api/auth/me")
    assert r.status_code == 200 and r.json["user"]["role"] == "operator"


def test_login_wrong_password_same_message(client, users):
    a = client.post("/api/auth/login", json={"email": "operator@test.kz", "password": "wrong"})
    b = client.post("/api/auth/login", json={"email": "nobody@test.kz", "password": "wrong"})
    assert a.status_code == b.status_code == 401
    assert a.json["error"]["message"] == b.json["error"]["message"]


def test_login_blocked_user(client, db, users):
    db.execute("UPDATE users SET is_active = 0 WHERE id = ?", (users["citizen"],))
    r = client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD})
    assert r.status_code == 403


def test_logout_revokes_token(client, users):
    api = login(client, "citizen@test.kz")
    assert api.post("/api/auth/logout").status_code == 200
    r = api.get("/api/auth/me")
    assert r.status_code == 401 and r.json["error"]["code"] == "token_revoked"


def test_protected_requires_auth(client):
    assert client.get("/api/incidents").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_invalid_bearer(client):
    r = client.get("/api/auth/me", headers={"Authorization": "Bearer abc.def.ghi"})
    assert r.status_code == 401


def test_cookie_session_requires_csrf_for_writes(client, users):
    r = client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD})
    csrf = r.json["csrf_token"]
    body = {"type_id": 1, "address": "Абай 10", "description": "Тексеру сипаттамасы"}
    # cookie прикладывается автоматически, но без заголовка запрос отклоняется
    no_csrf = client.post("/api/incidents", json=body)
    assert no_csrf.status_code == 403 and no_csrf.json["error"]["code"] == "csrf_failed"
    wrong = client.post("/api/incidents", json=body, headers={"X-CSRF-Token": "forged"})
    assert wrong.status_code == 403
    ok = client.post("/api/incidents", json=body, headers={"X-CSRF-Token": csrf})
    assert ok.status_code == 201
    # GET через cookie работает без CSRF
    assert client.get("/api/incidents").status_code == 200


def test_login_rate_limit(app, client, users):
    app.config["LOGIN_RATE_LIMIT"] = 3
    for _ in range(3):
        client.post("/api/auth/login", json={"email": "x@test.kz", "password": "bad"})
    r = client.post("/api/auth/login", json={"email": "operator@test.kz", "password": PASSWORD})
    assert r.status_code == 429


def test_update_profile_and_password(client, users):
    api = login(client, "citizen@test.kz")
    r = api.patch("/api/auth/me", json={"full_name": "Жаңартылған Аты", "phone": "+77019998877"})
    assert r.status_code == 200 and r.json["user"]["full_name"] == "Жаңартылған Аты"
    bad = api.patch("/api/auth/me", json={"current_password": "wrong", "new_password": "NewPass123"})
    assert bad.status_code == 400
    ok = api.patch("/api/auth/me", json={"current_password": PASSWORD, "new_password": "NewPass123"})
    assert ok.status_code == 200
    assert client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": "NewPass123"}).status_code == 200


def test_failed_login_is_audited(client, db, users):
    client.post("/api/auth/login", json={"email": "operator@test.kz", "password": "bad"})
    row = db.one("SELECT * FROM audit_logs WHERE action = 'login_failed'")
    assert row and row["user_id"] == users["operator"]


def test_two_roles_in_one_browser(client, users):
    """Вкладка оператора и вкладка гражданина в одном браузере не мешают друг другу."""
    client.post("/api/auth/login", json={"email": "operator@test.kz", "password": PASSWORD})
    client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD})
    assert client.get("/api/auth/me", headers={"X-Session-Role": "operator"}).json["user"]["role"] == "operator"
    assert client.get("/api/auth/me", headers={"X-Session-Role": "citizen"}).json["user"]["role"] == "citizen"
    # без заголовка используется последний вход
    assert client.get("/api/auth/me").json["user"]["role"] == "citizen"
    # выход гражданина не завершает сессию оператора
    csrf = client.get_cookie("qamqor_csrf_citizen").value
    client.post("/api/auth/logout", headers={"X-Session-Role": "citizen", "X-CSRF-Token": csrf})
    assert client.get("/api/auth/me", headers={"X-Session-Role": "citizen"}).status_code == 401
    assert client.get("/api/auth/me", headers={"X-Session-Role": "operator"}).status_code == 200


def test_csrf_token_is_bound_to_role_session(client, users):
    client.post("/api/auth/login", json={"email": "operator@test.kz", "password": PASSWORD})
    client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD})
    citizen_csrf = client.get_cookie("qamqor_csrf_citizen").value
    r = client.patch("/api/incidents/1/priority", json={"priority": "low"},
                     headers={"X-Session-Role": "operator", "X-CSRF-Token": citizen_csrf})
    assert r.status_code == 403 and r.json["error"]["code"] == "csrf_failed"


def test_unknown_session_role_ignored(client, users):
    client.post("/api/auth/login", json={"email": "citizen@test.kz", "password": PASSWORD})
    assert client.get("/api/auth/me", headers={"X-Session-Role": "superuser"}).json["user"]["role"] == "citizen"
