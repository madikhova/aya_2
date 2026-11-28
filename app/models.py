"""ORM-модели (сущности) QAMQOR 2.0.

Лёгкий собственный ORM по шаблону Data Mapper поверх app/db.py:
каждая таблица описана классом-сущностью с типизированными полями, объект
загружается из строки БД (`get`, `find`, `all`), сохраняется (`save` — INSERT или UPDATE)
и удаляется (`delete`). Имена колонок берутся только из описания класса, значения
всегда передаются параметрами — поэтому слой безопасен от SQL-инъекций.

Пример:
    cam = Camera(code="A-61", address="Абай 10", lat=43.24, lng=76.91)
    cam.save(db)                       # INSERT ... RETURNING id
    cam.address = "Абай 12"; cam.save(db)   # UPDATE
    Camera.find(db, is_active=1)       # SELECT ... WHERE is_active = ?
"""
from dataclasses import asdict, dataclass, field, fields
from typing import ClassVar, Optional, TypeVar

from .db import Database

T = TypeVar("T", bound="Model")


@dataclass(kw_only=True)
class Model:
    __table__: ClassVar[str] = ""
    id: Optional[int] = None

    # ---------------------------------------------------------------- метаданные

    @classmethod
    def columns(cls) -> list[str]:
        return [f.name for f in fields(cls)]

    @classmethod
    def from_row(cls: type[T], row: dict | None) -> T | None:
        if row is None:
            return None
        cols = set(cls.columns())
        return cls(**{k: v for k, v in row.items() if k in cols})

    def to_dict(self) -> dict:
        return asdict(self)

    # ---------------------------------------------------------------- чтение

    @classmethod
    def get(cls: type[T], db: Database, pk: int) -> T | None:
        return cls.from_row(db.one(f"SELECT * FROM {cls.__table__} WHERE id = ?", (pk,)))

    @classmethod
    def _where(cls, filters: dict) -> tuple[str, list]:
        unknown = set(filters) - set(cls.columns())
        if unknown:
            raise AttributeError(f"{cls.__name__}: неизвестные поля {unknown}")
        if not filters:
            return "", []
        return " WHERE " + " AND ".join(f"{k} = ?" for k in filters), list(filters.values())

    @classmethod
    def find(cls: type[T], db: Database, order_by: str = "id", **filters) -> list[T]:
        if order_by.lstrip("-") not in cls.columns():
            raise AttributeError(f"{cls.__name__}: нельзя сортировать по {order_by}")
        direction = "DESC" if order_by.startswith("-") else "ASC"
        where, params = cls._where(filters)
        rows = db.query(f"SELECT * FROM {cls.__table__}{where} ORDER BY {order_by.lstrip('-')} {direction}", params)
        return [cls.from_row(r) for r in rows]

    @classmethod
    def first(cls: type[T], db: Database, **filters) -> T | None:
        where, params = cls._where(filters)
        return cls.from_row(db.one(f"SELECT * FROM {cls.__table__}{where} LIMIT 1", params))

    @classmethod
    def count(cls, db: Database, **filters) -> int:
        where, params = cls._where(filters)
        return db.scalar(f"SELECT COUNT(*) AS c FROM {cls.__table__}{where}", params)

    # ---------------------------------------------------------------- запись

    def save(self, db: Database) -> "Model":
        data = {k: v for k, v in self.to_dict().items() if k != "id"}
        if self.id is None:
            self.id = db.insert(self.__table__, data)
        else:
            db.update(self.__table__, self.id, data)
        return self

    def update(self, db: Database, **changes) -> "Model":
        unknown = set(changes) - set(self.columns())
        if unknown:
            raise AttributeError(f"{type(self).__name__}: неизвестные поля {unknown}")
        for k, v in changes.items():
            setattr(self, k, v)
        if changes:
            db.update(self.__table__, self.id, changes)
        return self

    def delete(self, db: Database) -> None:
        db.execute(f"DELETE FROM {self.__table__} WHERE id = ?", (self.id,))


# ---------------------------------------------------------------- сущности


@dataclass(kw_only=True)
class User(Model):
    __table__: ClassVar[str] = "users"
    full_name: str
    email: str
    phone: Optional[str] = None
    password_hash: str = field(repr=False)
    role: str = "citizen"
    is_active: int = 1
    search_text: Optional[str] = None
    created_at: str
    last_login_at: Optional[str] = None

    def public(self) -> dict:
        d = self.to_dict()
        d.pop("password_hash")
        d.pop("search_text")
        return d


@dataclass(kw_only=True)
class IncidentType(Model):
    __table__: ClassVar[str] = "incident_types"
    code: str
    name_kk: str
    name_ru: str
    icon: str = "alert"
    default_priority: str = "medium"
    is_active: int = 1


@dataclass(kw_only=True)
class Patrol(Model):
    __table__: ClassVar[str] = "patrols"
    call_sign: str
    district: str
    user_id: Optional[int] = None
    status: str = "free"
    lat: Optional[float] = None
    lng: Optional[float] = None
    updated_at: str


@dataclass(kw_only=True)
class Incident(Model):
    __table__: ClassVar[str] = "incidents"
    citizen_id: int
    type_id: int
    address: str
    district: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    description: str
    status: str = "new"
    priority: str = "medium"
    operator_id: Optional[int] = None
    patrol_id: Optional[int] = None
    rating: Optional[int] = None
    feedback: Optional[str] = None
    search_text: Optional[str] = None
    created_at: str
    updated_at: str
    closed_at: Optional[str] = None


@dataclass(kw_only=True)
class IncidentEvent(Model):
    __table__: ClassVar[str] = "incident_events"
    incident_id: int
    status: str
    note: Optional[str] = None
    actor_id: Optional[int] = None
    created_at: str


@dataclass(kw_only=True)
class Message(Model):
    __table__: ClassVar[str] = "messages"
    incident_id: int
    sender_id: int
    body: str
    created_at: str


@dataclass(kw_only=True)
class Attachment(Model):
    __table__: ClassVar[str] = "attachments"
    incident_id: int
    uploader_id: int
    original_name: str
    stored_name: str
    mime: str
    size: int
    kind: str
    note: Optional[str] = None
    created_at: str


@dataclass(kw_only=True)
class Camera(Model):
    __table__: ClassVar[str] = "cameras"
    code: str
    address: str
    lat: float
    lng: float
    stream_url: Optional[str] = None
    is_active: int = 1


@dataclass(kw_only=True)
class AuditLog(Model):
    __table__: ClassVar[str] = "audit_logs"
    user_id: Optional[int] = None
    action: str
    entity: Optional[str] = None
    entity_id: Optional[int] = None
    details: Optional[str] = None
    ip: Optional[str] = None
    created_at: str


ALL_MODELS = (User, IncidentType, Patrol, Incident, IncidentEvent, Message, Attachment, Camera, AuditLog)
