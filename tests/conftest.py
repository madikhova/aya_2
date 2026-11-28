import os
import sys

import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app  # noqa: E402
from app.config import TestConfig  # noqa: E402
from app.db import Database, utcnow  # noqa: E402
from app.security import hash_password, limiter  # noqa: E402

PASSWORD = "Passw0rd123"


@pytest.fixture()
def app(tmp_path):
    application = create_app(TestConfig, DATABASE_URL=f"sqlite:///{tmp_path / 'test.db'}",
                             UPLOAD_DIR=str(tmp_path / "uploads"), LOG_DIR=str(tmp_path / "logs"))
    limiter.reset()
    yield application


@pytest.fixture()
def db(app):
    d = Database(app.config["DATABASE_URL"])
    yield d
    d.close()


@pytest.fixture()
def client(app):
    return app.test_client()


def make_user(db, email, role="citizen", name="Тест Пайдаланушы", active=1):
    return db.insert("users", {"full_name": name, "email": email, "phone": None, "password_hash": hash_password(PASSWORD),
                               "role": role, "is_active": active, "search_text": f"{name} {email}".lower(),
                               "created_at": utcnow()})


class Api:
    """Клиент с Bearer-токеном конкретного пользователя."""

    def __init__(self, client, token):
        self.c = client
        self.h = {"Authorization": f"Bearer {token}"}

    def get(self, url, **kw):
        return self.c.get(url, headers=self.h, **kw)

    def post(self, url, **kw):
        return self.c.post(url, headers=self.h, **kw)

    def patch(self, url, **kw):
        return self.c.patch(url, headers=self.h, **kw)

    def delete(self, url, **kw):
        return self.c.delete(url, headers=self.h, **kw)


def login(client, email, password=PASSWORD) -> Api:
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.json
    return Api(client, r.json["access_token"])


@pytest.fixture()
def users(db):
    ids = {
        "citizen": make_user(db, "citizen@test.kz", "citizen", "Азамат Бір"),
        "citizen2": make_user(db, "citizen2@test.kz", "citizen", "Азамат Екі"),
        "operator": make_user(db, "operator@test.kz", "operator", "Оператор"),
        "patrol": make_user(db, "patrol@test.kz", "patrol", "Патрульші"),
        "admin": make_user(db, "admin@test.kz", "admin", "Әкімші"),
    }
    ids["patrol_unit"] = db.insert("patrols", {"call_sign": "Патруль №1", "district": "Алмалы", "user_id": ids["patrol"],
                                               "status": "free", "lat": 43.25, "lng": 76.94, "updated_at": utcnow()})
    ids["patrol_unit2"] = db.insert("patrols", {"call_sign": "Патруль №2", "district": "Медеу", "user_id": None,
                                                "status": "free", "lat": 43.30, "lng": 77.00, "updated_at": utcnow()})
    return ids


@pytest.fixture()
def as_(client, users):
    """as_('operator') → авторизованный Api-клиент."""
    emails = {"citizen": "citizen@test.kz", "citizen2": "citizen2@test.kz", "operator": "operator@test.kz",
              "patrol": "patrol@test.kz", "admin": "admin@test.kz"}
    cache = {}

    def _get(role):
        if role not in cache:
            cache[role] = login(client, emails[role])
        return cache[role]

    return _get


def new_incident(api, **overrides):
    body = {"type_id": 1, "address": "Абылай хан даңғ., 57", "description": "Екі көлік соқтығысты",
            "lat": 43.256, "lng": 76.945, "district": "Алмалы", **overrides}
    r = api.post("/api/incidents", json=body)
    assert r.status_code == 201, r.json
    return r.json
