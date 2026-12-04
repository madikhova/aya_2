"""Админ-панель: пользователи, справочник типов происшествий, камеры, журнал аудита, состояние системы."""
from flask import Blueprint, current_app, g, jsonify, request

from ..db import get_db, utcnow
from ..errors import ApiError, bad_request, not_found
from ..listing import Where, like, paginate, parse_list_params
from ..models import Camera, Incident, IncidentType
from ..monitoring import audit, metrics
from ..security import ROLES, client_ip, hash_password, roles_required
from ..validation import (CameraIn, CameraUpdateIn, IncidentTypeIn, IncidentTypeUpdateIn, UserCreateIn,
                          UserUpdateIn)
from .auth import PUBLIC_USER_FIELDS, user_search_text

bp = Blueprint("admin", __name__, url_prefix="/api")


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise bad_request("JSON денесі күтілді")
    return data


# ---------------------------------------------------------------- пользователи

USER_SORT = {"created_at": "created_at", "full_name": "full_name", "email": "email", "role": "role",
             "last_login_at": "last_login_at"}


@bp.get("/admin/users")
@roles_required("admin")
def list_users():
    lp = parse_list_params(USER_SORT, "created_at")
    where = Where()
    if q := request.args.get("q", "").strip():
        where.add("search_text LIKE ? ESCAPE '\\'", like(q))
    if role := request.args.get("role"):
        if role not in ROLES:
            raise bad_request("Рөл қате")
        where.add("role = ?", role)
    if (active := request.args.get("is_active")) in ("0", "1"):
        where.add("is_active = ?", int(active))
    return jsonify(paginate(get_db(), f"SELECT {PUBLIC_USER_FIELDS}", "FROM users", where, lp))


@bp.post("/admin/users")
@roles_required("admin")
def create_user():
    data = UserCreateIn.model_validate(_json())
    db = get_db()
    if db.one("SELECT id FROM users WHERE email = ?", (data.email,)):
        raise ApiError(409, "email_taken", "Бұл email бұрын тіркелген",
                       [{"field": "email", "message": "Бұл email бұрын тіркелген"}])
    uid = db.insert("users", {
        "full_name": data.full_name, "email": data.email, "phone": data.phone,
        "password_hash": hash_password(data.password), "role": data.role, "is_active": 1,
        "search_text": user_search_text(data.full_name, data.email, data.phone), "created_at": utcnow(),
    })
    audit("user_created", "user", uid, data.role)
    return jsonify(db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (uid,))), 201


@bp.patch("/admin/users/<int:user_id>")
@roles_required("admin")
def update_user(user_id):
    data = UserUpdateIn.model_validate(_json())
    db = get_db()
    user = db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (user_id,))
    if not user:
        raise not_found("Пайдаланушы")
    changes = data.model_dump(exclude_unset=True)
    if user_id == g.user["id"] and (changes.get("role", "admin") != "admin" or changes.get("is_active") is False):
        raise ApiError(409, "self_lockout", "Өз рөліңізді өзгертуге немесе өзіңізді бұғаттауға болмайды")
    if "is_active" in changes:
        changes["is_active"] = int(changes["is_active"])
    if changes:
        merged = {**user, **changes}
        changes["search_text"] = user_search_text(merged["full_name"], merged["email"], merged.get("phone"))
        db.update("users", user_id, changes)
        audit("user_updated", "user", user_id, ",".join(k for k in changes if k != "search_text"))
    return jsonify(db.one(f"SELECT {PUBLIC_USER_FIELDS} FROM users WHERE id = ?", (user_id,)))


# ---------------------------------------------------------------- типы происшествий (контент)


@bp.post("/admin/incident-types")
@roles_required("admin")
def create_type():
    data = IncidentTypeIn.model_validate(_json())
    db = get_db()
    if IncidentType.first(db, code=data.code):
        raise ApiError(409, "duplicate", "Мұндай код бар")
    itype = IncidentType(**{**data.model_dump(), "is_active": int(data.is_active)}).save(db)
    audit("type_created", "incident_type", itype.id, itype.code)
    return jsonify(itype.to_dict()), 201


@bp.patch("/admin/incident-types/<int:type_id>")
@roles_required("admin")
def update_type(type_id):
    data = IncidentTypeUpdateIn.model_validate(_json())
    db = get_db()
    itype = IncidentType.get(db, type_id)
    if not itype:
        raise not_found("Оқиға түрі")
    changes = data.model_dump(exclude_unset=True)
    if "is_active" in changes:
        changes["is_active"] = int(changes["is_active"])
    itype.update(db, **changes)
    audit("type_updated", "incident_type", type_id, ",".join(changes))
    return jsonify(itype.to_dict())


@bp.delete("/admin/incident-types/<int:type_id>")
@roles_required("admin")
def delete_type(type_id):
    db = get_db()
    itype = IncidentType.get(db, type_id)
    if not itype:
        raise not_found("Оқиға түрі")
    if Incident.count(db, type_id=type_id):
        raise ApiError(409, "in_use", "Бұл түр өтініштерде қолданылған. Оны өшірудің орнына белсенді емес етіңіз.")
    itype.delete(db)
    audit("type_deleted", "incident_type", type_id)
    return "", 204


# ---------------------------------------------------------------- камеры видеонаблюдения


@bp.get("/cameras")
@roles_required("operator", "admin", "patrol")
def list_cameras():
    lp = parse_list_params({"code": "code", "address": "address"}, "code", "asc", default_per_page=50)
    where = Where()
    if q := request.args.get("q", "").strip():
        where.add("(LOWER(code) LIKE ? ESCAPE '\\' OR LOWER(address) LIKE ? ESCAPE '\\')", like(q), like(q))
    if g.user["role"] != "admin":
        where.add("is_active = 1")
    return jsonify(paginate(get_db(), "SELECT *", "FROM cameras", where, lp))


@bp.post("/cameras/<int:camera_id>/view")
@roles_required("operator", "admin", "patrol")
def view_camera(camera_id):
    """Выдача доступа к просмотру камеры: проверка роли + запись в журнал аудита."""
    cam = Camera.get(get_db(), camera_id)
    if not cam or (not cam.is_active and g.user["role"] != "admin"):
        raise not_found("Камера")
    audit("camera_viewed", "camera", camera_id, cam.code)
    return jsonify({"camera": cam.to_dict(), "access": "granted", "viewer": g.user["full_name"],
                    "granted_at": utcnow()})


@bp.post("/admin/cameras")
@roles_required("admin")
def create_camera():
    data = CameraIn.model_validate(_json())
    db = get_db()
    if Camera.first(db, code=data.code):
        raise ApiError(409, "duplicate", "Мұндай камера коды бар")
    cam = Camera(**{**data.model_dump(), "is_active": int(data.is_active)}).save(db)
    audit("camera_created", "camera", cam.id, cam.code)
    return jsonify(cam.to_dict()), 201


@bp.patch("/admin/cameras/<int:camera_id>")
@roles_required("admin")
def update_camera(camera_id):
    data = CameraUpdateIn.model_validate(_json())
    db = get_db()
    cam = Camera.get(db, camera_id)
    if not cam:
        raise not_found("Камера")
    changes = data.model_dump(exclude_unset=True)
    if "is_active" in changes:
        changes["is_active"] = int(changes["is_active"])
    cam.update(db, **changes)
    audit("camera_updated", "camera", camera_id, ",".join(changes))
    return jsonify(cam.to_dict())


@bp.delete("/admin/cameras/<int:camera_id>")
@roles_required("admin")
def delete_camera(camera_id):
    db = get_db()
    cam = Camera.get(db, camera_id)
    if not cam:
        raise not_found("Камера")
    cam.delete(db)
    audit("camera_deleted", "camera", camera_id)
    return "", 204


# ---------------------------------------------------------------- аудит и мониторинг


@bp.get("/admin/audit-logs")
@roles_required("admin")
def audit_logs():
    lp = parse_list_params({"created_at": "a.created_at", "action": "a.action"}, "created_at", "desc",
                           default_per_page=50)
    where = Where()
    if action := request.args.get("action"):
        where.add("a.action = ?", action)
    if user_id := request.args.get("user_id"):
        if not user_id.isdigit():
            raise bad_request("user_id бүтін сан болуы керек")
        where.add("a.user_id = ?", int(user_id))
    if q := request.args.get("q", "").strip():
        where.add("(LOWER(a.details) LIKE ? ESCAPE '\\' OR LOWER(u.email) LIKE ? ESCAPE '\\')", like(q), like(q))
    return jsonify(paginate(
        get_db(),
        "SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.ip, a.created_at, a.user_id, "
        "u.full_name AS user_name, u.email AS user_email",
        "FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id", where, lp))


@bp.get("/admin/emails")
@roles_required("admin")
def email_outbox():
    """Жіберілген хаттар журналы (SMTP бапталмаған болса — хаттар тек осында сақталады)."""
    lp = parse_list_params({"created_at": "m.created_at", "kind": "m.kind"}, "created_at", "desc", default_per_page=20)
    where = Where()
    if kind := request.args.get("kind"):
        where.add("m.kind = ?", kind)
    if q := request.args.get("q", "").strip():
        where.add("(LOWER(m.to_email) LIKE ? ESCAPE '\\' OR LOWER(m.subject) LIKE ? ESCAPE '\\')", like(q), like(q))
    from ..mailer import smtp_configured

    if request.args.get("group") == "1":
        result = _grouped_emails(where, lp)
        result["smtp_configured"] = smtp_configured()
        return jsonify(result)
    result = paginate(get_db(), "SELECT m.id, m.to_email, m.subject, m.body, m.kind, m.status, m.error, m.created_at",
                      "FROM email_outbox m", where, lp)
    result["smtp_configured"] = smtp_configured()
    return jsonify(result)


def _grouped_emails(where: Where, lp) -> dict:
    """Бір адамға бір тақырыппен кеткен хаттарды бір жолға біріктіреді (ішінде — әр хат бөлек)."""
    db = get_db()
    sort_sql = {"created_at": "MAX(m.created_at)", "kind": "MAX(m.kind)"}.get(lp.sort, "MAX(m.created_at)")
    group_sql = f"FROM email_outbox m{where.sql} GROUP BY m.to_email, m.subject"
    total = db.scalar(f"SELECT COUNT(*) AS c FROM (SELECT 1 AS x {group_sql}) g", where.params)
    rows = db.query(
        f"SELECT MAX(m.id) AS id, m.to_email, m.subject, MAX(m.kind) AS kind, COUNT(*) AS count, "
        f"MIN(m.created_at) AS first_at, MAX(m.created_at) AS created_at {group_sql} "
        f"ORDER BY {sort_sql} {lp.order.upper()}, MAX(m.id) DESC LIMIT ? OFFSET ?",
        [*where.params, lp.per_page, lp.offset])
    for r in rows:
        r["letters"] = db.query(
            "SELECT id, body, status, error, created_at FROM email_outbox WHERE to_email = ? AND subject = ? "
            "ORDER BY created_at DESC, id DESC LIMIT 50", (r["to_email"], r["subject"]))
        latest = r["letters"][0] if r["letters"] else {}
        r["status"], r["error"], r["body"] = latest.get("status"), latest.get("error"), latest.get("body")
    pages = (total + lp.per_page - 1) // lp.per_page if total else 0
    return {"items": rows, "meta": {"page": lp.page, "per_page": lp.per_page, "total": total, "pages": pages,
                                    "sort": lp.sort, "order": lp.order}, "grouped": True}


@bp.get("/admin/system")
@roles_required("admin")
def system_status():
    db = get_db()
    counts = {
        "users": db.scalar("SELECT COUNT(*) AS c FROM users"),
        "incidents": db.scalar("SELECT COUNT(*) AS c FROM incidents"),
        "open_incidents": db.scalar("SELECT COUNT(*) AS c FROM incidents WHERE status IN "
                                    "('new','accepted','assigned','en_route','on_scene')"),
        "patrols_free": db.scalar("SELECT COUNT(*) AS c FROM patrols WHERE status = 'free'"),
        "failed_logins_24h": db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'login_failed' "
                                       "AND created_at >= ?", (_hours_ago(24),)),
    }
    return jsonify({"database": "postgresql" if db.is_pg else "sqlite", "counts": counts,
                    "metrics": metrics.snapshot(),
                    # IP анықтау диагностикасы: әкімші прокси тақырыптарын көріп, client_ip дұрыс екенін тексере алады
                    "network": {"client_ip": client_ip(), "remote_addr": request.remote_addr,
                                "trusted_header": current_app.config.get("CLIENT_IP_HEADER") or None,
                                "x_forwarded_for": request.headers.get("X-Forwarded-For"),
                                "cf_connecting_ip": request.headers.get("CF-Connecting-IP")}})


def _hours_ago(h: int) -> str:
    from datetime import datetime, timedelta, timezone

    return (datetime.now(timezone.utc) - timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%SZ")
