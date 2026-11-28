"""Модульные тесты ORM-слоя (app/models.py)."""
import pytest

from app.db import Database, utcnow
from app.models import ALL_MODELS, Camera, Incident, IncidentType, User


@pytest.fixture()
def db(tmp_path):
    d = Database(f"sqlite:///{tmp_path / 'orm.db'}")
    d.init_schema()
    yield d
    d.close()


def test_models_match_schema(db):
    """Поля каждой сущности совпадают с колонками таблицы."""
    for model in ALL_MODELS:
        cols = [r["name"] for r in db.query(f"PRAGMA table_info({model.__table__})")]
        assert set(model.columns()) == set(cols), model.__name__


def test_crud_roundtrip(db):
    cam = Camera(code="A-1", address="Абай 10", lat=43.2, lng=76.9).save(db)
    assert cam.id and Camera.get(db, cam.id).address == "Абай 10"
    cam.update(db, address="Абай 12", is_active=0)
    assert Camera.get(db, cam.id).address == "Абай 12"
    assert Camera.count(db, is_active=0) == 1
    assert [c.code for c in Camera.find(db, order_by="-code")] == ["A-1"]
    cam.delete(db)
    assert Camera.get(db, cam.id) is None


def test_save_existing_updates(db):
    t = IncidentType(code="fire", name_kk="Өрт", name_ru="Пожар").save(db)
    t.name_kk = "Өрт шықты"
    t.save(db)
    assert IncidentType.first(db, code="fire").name_kk == "Өрт шықты"
    assert IncidentType.count(db) == 1


def test_relations_via_foreign_keys(db):
    u = User(full_name="Азамат", email="a@b.kz", password_hash="x", created_at=utcnow()).save(db)
    t = IncidentType(code="theft", name_kk="Ұрлық", name_ru="Кража").save(db)
    now = utcnow()
    inc = Incident(citizen_id=u.id, type_id=t.id, address="Абай 1", description="Тест",
                   created_at=now, updated_at=now).save(db)
    assert Incident.find(db, citizen_id=u.id)[0].id == inc.id
    assert "password_hash" not in u.public()


def test_unknown_fields_rejected(db):
    with pytest.raises(AttributeError):
        Camera.find(db, **{"code; DROP TABLE users": 1})
    with pytest.raises(AttributeError):
        Camera.find(db, order_by="code; DROP TABLE users")
    cam = Camera(code="B", address="x y z", lat=1, lng=1).save(db)
    with pytest.raises(AttributeError):
        cam.update(db, role="admin")
