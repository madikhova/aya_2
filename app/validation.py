"""Схемы валидации входных данных (pydantic). Все строки предварительно очищаются sanitize_text."""
import re
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .security import ROLES, sanitize_text

STATUSES = ("new", "accepted", "assigned", "en_route", "on_scene", "resolved", "rejected", "cancelled")
OPEN_STATUSES = ("new", "accepted", "assigned", "en_route", "on_scene")
PRIORITIES = ("low", "medium", "high", "critical")
PATROL_STATUSES = ("free", "busy", "offline")
DISTRICTS = ("Алмалы", "Әуезов", "Бостандық", "Медеу", "Жетісу", "Түрксіб", "Наурызбай", "Алатау")

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PHONE_RE = re.compile(r"^\+7\d{10}$")

Status = Literal["new", "accepted", "assigned", "en_route", "on_scene", "resolved", "rejected", "cancelled"]
Priority = Literal["low", "medium", "high", "critical"]
Role = Literal["citizen", "operator", "patrol", "admin"]
PatrolStatus = Literal["free", "busy", "offline"]

RAW_FIELDS = {"password", "current_password", "new_password"}

assert set(ROLES) == {"citizen", "operator", "patrol", "admin"}


class Clean(BaseModel):
    """Базовая модель: запрещает лишние поля и очищает все строки."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    @model_validator(mode="before")
    @classmethod
    def _sanitize(cls, data):
        if isinstance(data, dict):
            # Пароли не очищаем: они не выводятся, а изменение изменило бы сам пароль
            return {k: sanitize_text(v) if isinstance(v, str) and k not in RAW_FIELDS else v
                    for k, v in data.items()}
        return data


def normalize_phone(v: Optional[str]) -> Optional[str]:
    if v is None or v == "":
        return None
    digits = re.sub(r"[^\d+]", "", v)
    if digits.startswith("8") and len(digits) == 11:
        digits = "+7" + digits[1:]
    if digits.startswith("7") and len(digits) == 11:
        digits = "+" + digits
    if not PHONE_RE.match(digits):
        raise ValueError("Телефон нөмірі +7XXXXXXXXXX форматында болуы керек")
    return digits


def check_email(v: str) -> str:
    v = v.lower()
    if not EMAIL_RE.match(v) or len(v) > 254:
        raise ValueError("Электрондық пошта форматы қате")
    return v


def check_password(v: str) -> str:
    if len(v) < 8:
        raise ValueError("Құпиясөз кемінде 8 таңбадан тұруы керек")
    if not re.search(r"[A-Za-zА-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]", v) or not re.search(r"\d", v):
        raise ValueError("Құпиясөзде әріп пен сан болуы керек")
    return v


# ---------------------------------------------------------------- auth


class RegisterIn(Clean):
    full_name: str = Field(min_length=3, max_length=120)
    email: str = Field(max_length=254)
    phone: Optional[str] = None
    password: str = Field(max_length=128)

    _email = field_validator("email")(check_email)
    _phone = field_validator("phone")(normalize_phone)
    _password = field_validator("password")(check_password)


class LoginIn(Clean):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _lower(cls, v):
        return v.lower()


class ProfileUpdateIn(Clean):
    full_name: Optional[str] = Field(default=None, min_length=3, max_length=120)
    phone: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = Field(default=None, max_length=128)

    _phone = field_validator("phone")(normalize_phone)

    @field_validator("new_password")
    @classmethod
    def _np(cls, v):
        return check_password(v) if v else v


class MfaCodeIn(Clean):
    code: str = Field(min_length=6, max_length=8, pattern=r"^\d{6}$")


class MfaLoginIn(Clean):
    mfa_token: str = Field(min_length=10, max_length=2000)
    code: str = Field(min_length=6, max_length=8, pattern=r"^\d{6}$")


class MfaDisableIn(Clean):
    password: str = Field(min_length=1, max_length=128)
    code: str = Field(min_length=6, max_length=8, pattern=r"^\d{6}$")


class ForgotPasswordIn(Clean):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def _lower(cls, v):
        return v.lower()


class ResetPasswordIn(Clean):
    token: str = Field(min_length=20, max_length=200, pattern=r"^[A-Za-z0-9_\-]+$")
    new_password: str = Field(max_length=128)

    _np = field_validator("new_password")(check_password)


# ---------------------------------------------------------------- инциденты


class IncidentCreateIn(Clean):
    type_id: int = Field(gt=0)
    address: str = Field(min_length=3, max_length=255)
    district: Optional[str] = None
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    description: str = Field(min_length=5, max_length=2000)
    # құрылғы туралы қосымша мәлімет (киберқауіпсіздік тексерісі үшін, міндетті емес)
    location_source: Optional[Literal["gps", "map"]] = None
    gps_accuracy: Optional[float] = Field(default=None, ge=0, le=100000)
    client_tz: Optional[str] = Field(default=None, max_length=64, pattern=r"^[A-Za-z_]+(/[A-Za-z0-9_+\-]+){0,2}$")

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v and v not in DISTRICTS:
            raise ValueError("Аудан тізімде жоқ")
        return v or None


class StatusIn(Clean):
    status: Status
    note: Optional[str] = Field(default=None, max_length=500)


class PriorityIn(Clean):
    priority: Priority


class AssignIn(Clean):
    patrol_id: int = Field(gt=0)


class RateIn(Clean):
    rating: int = Field(ge=1, le=5)
    feedback: Optional[str] = Field(default=None, max_length=1000)


class MessageIn(Clean):
    body: str = Field(min_length=1, max_length=2000)


# ---------------------------------------------------------------- патрули / камеры / типы


class PatrolIn(Clean):
    call_sign: str = Field(min_length=2, max_length=40)
    district: str
    user_id: Optional[int] = None
    status: PatrolStatus = "free"
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v not in DISTRICTS:
            raise ValueError("Аудан тізімде жоқ")
        return v


class PatrolUpdateIn(Clean):
    call_sign: Optional[str] = Field(default=None, min_length=2, max_length=40)
    district: Optional[str] = None
    user_id: Optional[int] = None
    status: Optional[PatrolStatus] = None
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("district")
    @classmethod
    def _district(cls, v):
        if v is not None and v not in DISTRICTS:
            raise ValueError("Аудан тізімде жоқ")
        return v


class LocationIn(Clean):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class PatrolStatusIn(Clean):
    status: PatrolStatus


class IncidentTypeIn(Clean):
    code: str = Field(min_length=2, max_length=40, pattern=r"^[a-z0-9_]+$")
    name_kk: str = Field(min_length=2, max_length=80)
    name_ru: str = Field(min_length=2, max_length=80)
    icon: str = Field(default="alert", max_length=30, pattern=r"^[a-z_]+$")
    default_priority: Priority = "medium"
    is_active: bool = True


class IncidentTypeUpdateIn(Clean):
    name_kk: Optional[str] = Field(default=None, min_length=2, max_length=80)
    name_ru: Optional[str] = Field(default=None, min_length=2, max_length=80)
    icon: Optional[str] = Field(default=None, max_length=30, pattern=r"^[a-z_]+$")
    default_priority: Optional[Priority] = None
    is_active: Optional[bool] = None


class CameraIn(Clean):
    code: str = Field(min_length=2, max_length=40)
    address: str = Field(min_length=3, max_length=255)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    stream_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https?|rtsp)://\S+$")
    is_active: bool = True


class CameraUpdateIn(Clean):
    address: Optional[str] = Field(default=None, min_length=3, max_length=255)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    stream_url: Optional[str] = Field(default=None, max_length=500, pattern=r"^(https?|rtsp)://\S+$")
    is_active: Optional[bool] = None


# ---------------------------------------------------------------- админ: пользователи


class UserCreateIn(RegisterIn):
    role: Role = "citizen"


class UserUpdateIn(Clean):
    full_name: Optional[str] = Field(default=None, min_length=3, max_length=120)
    phone: Optional[str] = None
    role: Optional[Role] = None
    is_active: Optional[bool] = None

    _phone = field_validator("phone")(normalize_phone)
