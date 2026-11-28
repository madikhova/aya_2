"""Модульные тесты: схемы валидации и очистка ввода."""
import pytest
from pydantic import ValidationError

from app.security import sanitize_text
from app.validation import (CameraIn, IncidentCreateIn, LoginIn, RateIn, RegisterIn, StatusIn, normalize_phone)


class TestSanitize:
    def test_strips_tags(self):
        assert sanitize_text("<script>alert(1)</script>Сәлем") == "alert(1)Сәлем"

    def test_strips_event_handlers_with_tag(self):
        assert sanitize_text('a<img src=x onerror="alert(1)">b') == "ab"

    def test_removes_control_chars_and_trims(self):
        assert sanitize_text("  мәтін\x00\x07  ") == "мәтін"

    def test_keeps_newlines_and_cyrillic(self):
        assert sanitize_text("Бір\nЕкі") == "Бір\nЕкі"

    def test_none(self):
        assert sanitize_text(None) is None


class TestRegister:
    def valid(self, **kw):
        return {"full_name": "Аягөз Мадихова", "email": "Aya@Mail.KZ", "password": "Qamqor2026", **kw}

    def test_valid_normalizes_email(self):
        assert RegisterIn.model_validate(self.valid()).email == "aya@mail.kz"

    @pytest.mark.parametrize("pw", ["short1", "onlyletters", "12345678"])
    def test_weak_password(self, pw):
        with pytest.raises(ValidationError):
            RegisterIn.model_validate(self.valid(password=pw))

    @pytest.mark.parametrize("email", ["no-at", "a@b", "x@y.", "<a>@b.kz"])
    def test_bad_email(self, email):
        with pytest.raises(ValidationError):
            RegisterIn.model_validate(self.valid(email=email))

    def test_extra_fields_forbidden(self):
        # нельзя самому себе назначить роль при регистрации
        with pytest.raises(ValidationError):
            RegisterIn.model_validate(self.valid(role="admin"))

    def test_password_not_sanitized(self):
        assert RegisterIn.model_validate(self.valid(password="<Qamqor1>")).password == "<Qamqor1>"

    def test_name_only_tags_rejected(self):
        with pytest.raises(ValidationError):
            RegisterIn.model_validate(self.valid(full_name="<b></b>"))


class TestPhone:
    @pytest.mark.parametrize("raw,expected", [("+7 701 123 45 67", "+77011234567"), ("87011234567", "+77011234567"),
                                              ("77011234567", "+77011234567"), ("", None)])
    def test_normalize(self, raw, expected):
        assert normalize_phone(raw) == expected

    def test_invalid(self):
        with pytest.raises(ValueError):
            normalize_phone("12345")


class TestIncident:
    def test_valid(self):
        m = IncidentCreateIn.model_validate({"type_id": 1, "address": "Абай 10", "description": "Ұрлық болды",
                                             "lat": 43.2, "lng": 76.9, "district": "Медеу"})
        assert m.district == "Медеу"

    @pytest.mark.parametrize("field,value", [("lat", 91), ("lng", -181), ("type_id", 0), ("description", "аз"),
                                             ("district", "Астана")])
    def test_invalid(self, field, value):
        data = {"type_id": 1, "address": "Абай 10", "description": "Ұрлық болды", field: value}
        with pytest.raises(ValidationError):
            IncidentCreateIn.model_validate(data)

    def test_xss_in_description_sanitized(self):
        m = IncidentCreateIn.model_validate({"type_id": 1, "address": "Абай 10",
                                             "description": "Көмек<script>x()</script> керек"})
        assert "<" not in m.description


def test_status_literal():
    with pytest.raises(ValidationError):
        StatusIn.model_validate({"status": "deleted"})


@pytest.mark.parametrize("r", [0, 6])
def test_rating_range(r):
    with pytest.raises(ValidationError):
        RateIn.model_validate({"rating": r})


def test_login_lowercases_email():
    assert LoginIn.model_validate({"email": "OPERATOR@QAMQOR.KZ", "password": "x"}).email == "operator@qamqor.kz"


def test_camera_url_scheme():
    with pytest.raises(ValidationError):
        CameraIn.model_validate({"code": "A1", "address": "Абай", "lat": 43, "lng": 76, "stream_url": "javascript:alert(1)"})
