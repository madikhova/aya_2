"""Инциденты (обращения): создание, список, статусы, назначение патруля, чат, вложения, оценка."""
import math
import os
import uuid

from flask import Blueprint, current_app, g, jsonify, request, send_from_directory

from ..db import get_db, utcnow
from ..errors import ApiError, bad_request, not_found
from ..listing import Where, like, paginate, parse_list_params
from .. import antifraud
from .. import telegram as tg
from ..mailer import send_email
from ..monitoring import audit
from ..security import client_ip, login_required, roles_required
from ..tracking import apply_movement
from ..validation import (OPEN_STATUSES, PRIORITIES, STATUSES, AssignIn, IncidentCreateIn, MessageIn,
                          PriorityIn, RateIn, StatusIn)

bp = Blueprint("incidents", __name__, url_prefix="/api")

NUMBER_OFFSET = 10000  # отображаемый номер обращения: №10248 = id 248

INCIDENT_SELECT = f"""
SELECT i.id, i.id + {NUMBER_OFFSET} AS number, i.status, i.priority, i.address, i.district, i.lat, i.lng,
       i.description, i.rating, i.feedback, i.created_at, i.updated_at, i.closed_at,
       i.type_id, t.code AS type_code, t.name_kk AS type_name, t.icon AS type_icon,
       i.citizen_id, c.full_name AS citizen_name, c.phone AS citizen_phone,
       i.operator_id, o.full_name AS operator_name,
       i.patrol_id, p.call_sign AS patrol_call_sign, p.district AS patrol_district,
       p.lat AS patrol_lat, p.lng AS patrol_lng,
       (SELECT COUNT(*) FROM messages m WHERE m.incident_id = i.id) AS message_count,
       (SELECT u2.role FROM messages m2 JOIN users u2 ON u2.id = m2.sender_id
         WHERE m2.incident_id = i.id ORDER BY m2.id DESC LIMIT 1) AS last_message_role
"""
INCIDENT_FROM = """
FROM incidents i
JOIN incident_types t ON t.id = i.type_id
JOIN users c ON c.id = i.citizen_id
LEFT JOIN users o ON o.id = i.operator_id
LEFT JOIN patrols p ON p.id = i.patrol_id
"""

PRIORITY_ORDER = "CASE i.priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END"
SORTABLE = {
    "created_at": "i.created_at",
    "updated_at": "i.updated_at",
    "priority": PRIORITY_ORDER,
    "status": "i.status",
    "type": "t.name_kk",
    "number": "i.id",
}

# Переходы статусов по ролям: {роль: {текущий: {допустимые следующие}}}
TRANSITIONS = {
    "operator": {
        "new": {"accepted", "rejected", "resolved"},
        "accepted": {"rejected", "resolved"},
        "assigned": {"resolved", "accepted"},
        "en_route": {"resolved"},
        "on_scene": {"resolved"},
    },
    "patrol": {
        "assigned": {"en_route"},
        "en_route": {"on_scene"},
        "on_scene": {"resolved"},
    },
}
TRANSITIONS["admin"] = TRANSITIONS["operator"]
CLOSED = {"resolved", "rejected", "cancelled"}

ALLOWED_UPLOADS = {
    # расширение: (mime, вид, сигнатура-проверка)
    "jpg": ("image/jpeg", "photo", lambda b: b.startswith(b"\xff\xd8\xff")),
    "jpeg": ("image/jpeg", "photo", lambda b: b.startswith(b"\xff\xd8\xff")),
    "png": ("image/png", "photo", lambda b: b.startswith(b"\x89PNG\r\n\x1a\n")),
    "webp": ("image/webp", "photo", lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP"),
    "mp4": ("video/mp4", "video", lambda b: b[4:8] == b"ftyp"),
    "mov": ("video/quicktime", "video", lambda b: b[4:8] in (b"ftyp", b"moov", b"wide", b"mdat")),
    "webm": ("video/webm", "video", lambda b: b.startswith(b"\x1a\x45\xdf\xa3")),
    "mp3": ("audio/mpeg", "audio", lambda b: b.startswith((b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"))),
    "m4a": ("audio/mp4", "audio", lambda b: b[4:8] == b"ftyp"),
    "ogg": ("audio/ogg", "audio", lambda b: b.startswith(b"OggS")),
    "wav": ("audio/wav", "audio", lambda b: b[:4] == b"RIFF" and b[8:12] == b"WAVE"),
    "pdf": ("application/pdf", "document", lambda b: b.startswith(b"%PDF-")),
}
MAX_ATTACHMENTS = 20


# ---------------------------------------------------------------- helpers


def incident_search_text(db, incident_id: int) -> str:
    row = db.one(f"SELECT i.id + {NUMBER_OFFSET} AS number, i.address, i.description, i.district, "
                 "t.name_kk, t.name_ru, c.full_name, c.phone FROM incidents i "
                 "JOIN incident_types t ON t.id = i.type_id JOIN users c ON c.id = i.citizen_id WHERE i.id = ?",
                 (incident_id,))
    return " ".join(str(v) for v in row.values() if v).lower()


def patrol_of_current_user():
    if g.user["role"] != "patrol":
        return None
    return get_db().one("SELECT * FROM patrols WHERE user_id = ?", (g.user["id"],))


def scope_where(where: Where):
    """Ограничивает выборку тем, что разрешено видеть текущей роли."""
    role = g.user["role"]
    if role == "citizen":
        where.add("i.citizen_id = ?", g.user["id"])
    elif role == "patrol":
        patrol = patrol_of_current_user()
        where.add("i.patrol_id = ?", patrol["id"] if patrol else -1)


def load_incident(incident_id: int) -> dict:
    where = Where()
    where.add("i.id = ?", incident_id)
    scope_where(where)
    db = get_db()
    row = db.one(f"{INCIDENT_SELECT} {INCIDENT_FROM}{where.sql}", where.params)
    if not row:
        # 404 и для чужих обращений — не раскрываем факт существования
        raise not_found("Өтініш")
    row["patrol_moving"] = False
    if row["status"] == "en_route" and row["patrol_id"] and row["patrol_lat"] is not None:
        p = db.one("SELECT id, lat, lng, updated_at FROM patrols WHERE id = ?", (row["patrol_id"],))
        apply_movement(db, [p])
        row["patrol_lat"], row["patrol_lng"] = p["lat"], p["lng"]
        row["patrol_moving"] = p["moving"]
        row["patrol_eta_seconds"] = p.get("eta_seconds")
    return row


PRIORITY_KK = {"low": "Төмен", "medium": "Орташа", "high": "Жоғары", "critical": "Шұғыл"}

# Азаматқа email-хабарлама: мәртебе өзгергенде
STATUS_EMAIL = {
    "accepted": "Өтінішіңіз 102 операторымен қабылданды.",
    "assigned": "Өтінішіңізге патруль тағайындалды.",
    "en_route": "Патруль оқиға орнына жолға шықты.",
    "on_scene": "Патруль оқиға орнына келді.",
    "resolved": "Өтінішіңіз бойынша жұмыс аяқталды. Қызмет сапасын бағалауыңызды сұраймыз.",
    "rejected": "Өтінішіңіз қабылданбады. Толығырақ ақпаратты өтініш бетінен көріңіз.",
}


def notify_citizen(incident: dict, new_status: str, note: str | None = None):
    text = STATUS_EMAIL.get(new_status)
    if not text:
        return
    try:
        citizen = get_db().one("SELECT email, full_name FROM users WHERE id = ?", (incident["citizen_id"],))
        number = incident["id"] + NUMBER_OFFSET
        link = f"{request.host_url.rstrip('/')}/#/incidents/{incident['id']}"
        body = (f"Сәлеметсіз бе, {citizen['full_name']}!\n\n№{number} өтініш: {text}\n"
                + (f"Түсініктеме: {note}\n" if note else "")
                + f"\nӨтінішті бақылау: {link}\n\nQAMQOR 2.0 · 102")
        send_email(citizen["email"], f"QAMQOR 2.0 · №{number} өтініш: мәртебе өзгерді", body, kind="incident_status")
        icon = {"en_route": "🚓", "on_scene": "📍", "resolved": "✅", "rejected": "❌"}.get(new_status, "🔔")
        tg.notify_user(incident["citizen_id"],
                       f"{icon} <b>№{number} өтініш</b>\n{text}" + (f"\n<i>{tg.esc(note)}</i>" if note else ""),
                       link, "Өтінішті ашу")
    except Exception:  # pragma: no cover — хабарлама жіберілмесе де, мәртебе өзгеруі тиіс
        current_app.logger.exception("notify_citizen failed")


def add_event(incident_id: int, status: str, note: str | None = None):
    get_db().insert("incident_events", {"incident_id": incident_id, "status": status, "note": note,
                                        "actor_id": g.user["id"], "created_at": utcnow()})


def set_status(incident: dict, new_status: str, note: str | None = None, extra: dict | None = None):
    db = get_db()
    now = utcnow()
    changes = {"status": new_status, "updated_at": now, **(extra or {})}
    if new_status in CLOSED:
        changes["closed_at"] = now
        if incident["patrol_id"]:
            db.execute("UPDATE patrols SET status = 'free', updated_at = ? WHERE id = ?", (now, incident["patrol_id"]))
    if g.user["role"] in ("operator", "admin") and not incident["operator_id"]:
        changes["operator_id"] = g.user["id"]
    db.update("incidents", incident["id"], changes)
    add_event(incident["id"], new_status, note)
    audit("incident_status", "incident", incident["id"], f"{incident['status']}->{new_status}")
    notify_citizen(incident, new_status, note)


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise bad_request("JSON денесі күтілді")
    return data


def haversine_km(lat1, lng1, lat2, lng2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# ---------------------------------------------------------------- список и карточка


@bp.get("/incidents")
@login_required
def list_incidents():
    lp = parse_list_params(SORTABLE, "created_at")
    where = Where()
    scope_where(where)
    args = request.args

    if q := args.get("q", "").strip():
        if len(q) > 100:
            raise bad_request("Іздеу сөзі тым ұзын")
        where.add("i.search_text LIKE ? ESCAPE '\\'", like(q))
    if status := args.get("status"):
        statuses = [s for s in status.split(",") if s]
        if status == "open":
            statuses = list(OPEN_STATUSES)
        elif status == "closed":
            statuses = list(CLOSED)
        bad = [s for s in statuses if s not in STATUSES]
        if bad:
            raise bad_request(f"Белгісіз мәртебе: {', '.join(bad)}")
        where.add(f"i.status IN ({','.join('?' * len(statuses))})", *statuses)
    if priority := args.get("priority"):
        if priority not in PRIORITIES:
            raise bad_request("Басымдық қате")
        where.add("i.priority = ?", priority)
    if type_id := args.get("type_id"):
        if not type_id.isdigit():
            raise bad_request("type_id бүтін сан болуы керек")
        where.add("i.type_id = ?", int(type_id))
    if district := args.get("district"):
        where.add("i.district = ?", district)
    if patrol_id := args.get("patrol_id"):
        if not patrol_id.isdigit():
            raise bad_request("patrol_id бүтін сан болуы керек")
        where.add("i.patrol_id = ?", int(patrol_id))
    for key, op, suffix in (("date_from", ">=", "T00:00:00Z"), ("date_to", "<=", "T23:59:59Z")):
        if val := args.get(key):
            if len(val) != 10 or val[4] != "-" or val[7] != "-" or not val.replace("-", "").isdigit():
                raise bad_request(f"{key} форматы YYYY-MM-DD болуы керек")
            where.add(f"i.created_at {op} ?", val + suffix)

    result = paginate(get_db(), INCIDENT_SELECT, INCIDENT_FROM, where, lp)
    if g.user["role"] in ("operator", "admin"):
        risks = antifraud.risk_for([i["id"] for i in result["items"]])
        for item in result["items"]:
            item["risk"] = risks.get(item["id"])
    return jsonify(result)


@bp.get("/incidents/counts")
@login_required
def incident_counts():
    """Количество обращений по статусам (для вкладок «Барлығы / Жаңа / Жолда / Аяқталды»)."""
    where = Where()
    scope_where(where)
    rows = get_db().query(f"SELECT i.status, COUNT(*) AS c FROM incidents i{where.sql} GROUP BY i.status",
                          where.params)
    counts = {s: 0 for s in STATUSES}
    counts.update({r["status"]: r["c"] for r in rows})
    counts["all"] = sum(r["c"] for r in rows)
    return jsonify(counts)


@bp.get("/incidents/<int:incident_id>")
@login_required
def get_incident(incident_id):
    inc = load_incident(incident_id)
    db = get_db()
    if g.user["role"] in ("operator", "admin"):
        inc["risk"] = antifraud.risk_for([incident_id]).get(incident_id)
    inc["events"] = db.query(
        "SELECT e.id, e.status, e.note, e.created_at, u.full_name AS actor_name, u.role AS actor_role "
        "FROM incident_events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.incident_id = ? ORDER BY e.id",
        (incident_id,))
    inc["attachments"] = db.query(
        "SELECT a.id, a.original_name, a.mime, a.size, a.kind, a.note, a.created_at, u.full_name AS uploader_name, "
        "u.role AS uploader_role FROM attachments a JOIN users u ON u.id = a.uploader_id "
        "WHERE a.incident_id = ? ORDER BY a.id", (incident_id,))
    inc["allowed_transitions"] = sorted(TRANSITIONS.get(g.user["role"], {}).get(inc["status"], set()))
    return jsonify(inc)


@bp.post("/incidents")
@roles_required("citizen", "operator", "admin")
def create_incident():
    data = IncidentCreateIn.model_validate(_json())
    db = get_db()
    itype = db.one("SELECT * FROM incident_types WHERE id = ? AND is_active = 1", (data.type_id,))
    if not itype:
        raise ApiError(422, "validation_error", "Деректер дұрыс толтырылмаған",
                       [{"field": "type_id", "message": "Оқиға түрі табылмады"}])
    # защита от спама: не более 5 открытых обращений у гражданина
    if g.user["role"] == "citizen":
        open_cnt = db.scalar(
            f"SELECT COUNT(*) AS c FROM incidents WHERE citizen_id = ? AND status IN ({','.join('?' * len(OPEN_STATUSES))})",
            (g.user["id"], *OPEN_STATUSES))
        if open_cnt >= 5:
            raise ApiError(429, "too_many_open", "Сізде 5 ашық өтініш бар. Олар өңделгенше күтіңіз.")
    now = utcnow()
    iid = db.insert("incidents", {
        "citizen_id": g.user["id"], "type_id": data.type_id, "address": data.address, "district": data.district,
        "lat": data.lat, "lng": data.lng, "description": data.description, "status": "new",
        "priority": itype["default_priority"], "created_at": now, "updated_at": now,
        "operator_id": g.user["id"] if g.user["role"] == "operator" else None,
    })
    db.execute("UPDATE incidents SET search_text = ? WHERE id = ?", (incident_search_text(db, iid), iid))
    add_event(iid, "new", "Өтініш қабылданды")
    audit("incident_created", "incident", iid, itype["code"])
    risk = antifraud.assess(iid, client_ip(), request.headers.get("User-Agent", ""),
                            {"client_tz": data.client_tz, "location_source": data.location_source,
                             "gps_accuracy": data.gps_accuracy})
    if risk["level"] != "low":
        audit("incident_flagged", "incident", iid, f"{risk['level']}:{risk['score']}")
    try:
        warn = {"high": "⚠️ <b>КҮДІКТІ</b> — патруль жібермес бұрын тексеріңіз\n",
                "medium": "🔎 Тексеру ұсынылады\n"}.get(risk["level"], "")
        tg.notify_role("operator", f"🆕 <b>Жаңа шақыру №{iid + NUMBER_OFFSET}</b>\n{warn}{tg.esc(itype['name_kk'])}\n"
                                   f"📍 {tg.esc(data.address)}",
                       f"{request.host_url.rstrip('/')}/#/incidents/{iid}")
    except Exception:  # pragma: no cover
        current_app.logger.exception("telegram notify failed")
    return jsonify(load_incident(iid)), 201


# ---------------------------------------------------------------- статусы и назначение


@bp.patch("/incidents/<int:incident_id>/status")
@roles_required("operator", "admin", "patrol")
def change_status(incident_id):
    data = StatusIn.model_validate(_json())
    inc = load_incident(incident_id)
    allowed = TRANSITIONS[g.user["role"]].get(inc["status"], set())
    if data.status not in allowed:
        raise ApiError(409, "invalid_transition",
                       f"«{inc['status']}» мәртебесінен «{data.status}» мәртебесіне өту мүмкін емес")
    extra = {}
    if data.status == "accepted" and inc["status"] == "assigned":
        # оператор снимает патруль с вызова
        get_db().execute("UPDATE patrols SET status = 'free', updated_at = ? WHERE id = ?", (utcnow(), inc["patrol_id"]))
        extra["patrol_id"] = None
    if data.status == "on_scene" and inc["patrol_id"] and inc["lat"] is not None:
        # патруль оқиға орнына жетті — оның орны оқиға координатасына ауысады
        get_db().execute("UPDATE patrols SET lat = ?, lng = ?, updated_at = ? WHERE id = ?",
                         (inc["lat"], inc["lng"], utcnow(), inc["patrol_id"]))
    set_status(inc, data.status, data.note, extra)
    return jsonify(load_incident(incident_id))


@bp.patch("/incidents/<int:incident_id>/priority")
@roles_required("operator", "admin")
def change_priority(incident_id):
    data = PriorityIn.model_validate(_json())
    inc = load_incident(incident_id)
    get_db().update("incidents", incident_id, {"priority": data.priority, "updated_at": utcnow()})
    audit("incident_priority", "incident", incident_id, f"{inc['priority']}->{data.priority}")
    return jsonify(load_incident(incident_id))


@bp.post("/incidents/<int:incident_id>/assign")
@roles_required("operator", "admin")
def assign_patrol(incident_id):
    data = AssignIn.model_validate(_json())
    inc = load_incident(incident_id)
    if inc["status"] not in ("new", "accepted", "assigned"):
        raise ApiError(409, "invalid_transition", "Бұл кезеңде патруль тағайындау мүмкін емес")
    db = get_db()
    patrol = db.one("SELECT * FROM patrols WHERE id = ?", (data.patrol_id,))
    if not patrol:
        raise not_found("Патруль")
    if patrol["status"] != "free" and patrol["id"] != inc["patrol_id"]:
        raise ApiError(409, "patrol_busy", f"{patrol['call_sign']} патрулі бос емес")
    now = utcnow()
    if inc["patrol_id"] and inc["patrol_id"] != patrol["id"]:
        db.execute("UPDATE patrols SET status = 'free', updated_at = ? WHERE id = ?", (now, inc["patrol_id"]))
    db.execute("UPDATE patrols SET status = 'busy', updated_at = ? WHERE id = ?", (now, patrol["id"]))
    set_status(inc, "assigned", f"{patrol['call_sign']} тағайындалды", {"patrol_id": patrol["id"]})
    try:
        maps = (f"\n🗺 https://www.google.com/maps/dir/?api=1&destination={inc['lat']},{inc['lng']}"
                if inc["lat"] is not None else "")
        tg.notify_user(patrol["user_id"],
                       f"🚨 <b>Жаңа тапсырма №{inc['number']}</b>\n{tg.esc(inc['type_name'])} · "
                       f"{PRIORITY_KK.get(inc['priority'], inc['priority'])}\n📍 {tg.esc(inc['address'])}{maps}",
                       f"{request.host_url.rstrip('/')}/#/incidents/{incident_id}", "Тапсырманы ашу")
    except Exception:  # pragma: no cover
        current_app.logger.exception("telegram notify failed")
    return jsonify(load_incident(incident_id))


@bp.post("/incidents/<int:incident_id>/cancel")
@roles_required("citizen")
def cancel_incident(incident_id):
    inc = load_incident(incident_id)
    if inc["status"] not in ("new", "accepted"):
        raise ApiError(409, "invalid_transition", "Өтініш өңделуде, оны енді тоқтату мүмкін емес")
    set_status(inc, "cancelled", "Азамат өтінішті қайтарып алды")
    return jsonify(load_incident(incident_id))


@bp.post("/incidents/<int:incident_id>/rate")
@roles_required("citizen")
def rate_incident(incident_id):
    data = RateIn.model_validate(_json())
    inc = load_incident(incident_id)
    if inc["status"] != "resolved":
        raise ApiError(409, "not_resolved", "Тек аяқталған өтінішті бағалауға болады")
    if inc["rating"]:
        raise ApiError(409, "already_rated", "Өтініш бұрын бағаланған")
    get_db().update("incidents", incident_id, {"rating": data.rating, "feedback": data.feedback})
    audit("incident_rated", "incident", incident_id, str(data.rating))
    return jsonify(load_incident(incident_id))


# ---------------------------------------------------------------- чат


@bp.get("/incidents/<int:incident_id>/messages")
@login_required
def list_messages(incident_id):
    load_incident(incident_id)
    since = request.args.get("since_id", "0")
    if not since.isdigit():
        raise bad_request("since_id бүтін сан болуы керек")
    rows = get_db().query(
        "SELECT m.id, m.body, m.created_at, m.sender_id, u.full_name AS sender_name, u.role AS sender_role "
        "FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.incident_id = ? AND m.id > ? ORDER BY m.id LIMIT 200",
        (incident_id, int(since)))
    return jsonify({"items": rows})


@bp.post("/incidents/<int:incident_id>/messages")
@login_required
def post_message(incident_id):
    data = MessageIn.model_validate(_json())
    inc = load_incident(incident_id)
    if inc["status"] in CLOSED and g.user["role"] == "citizen":
        raise ApiError(409, "closed", "Өтініш жабылған, хабарлама жіберу мүмкін емес")
    db = get_db()
    mid = db.insert("messages", {"incident_id": incident_id, "sender_id": g.user["id"], "body": data.body,
                                 "created_at": utcnow()})
    db.execute("UPDATE incidents SET updated_at = ? WHERE id = ?", (utcnow(), incident_id))
    msg = db.one("SELECT m.id, m.body, m.created_at, m.sender_id, u.full_name AS sender_name, u.role AS sender_role "
                 "FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?", (mid,))
    return jsonify(msg), 201


# ---------------------------------------------------------------- вложения


@bp.post("/incidents/<int:incident_id>/attachments")
@login_required
def upload_attachment(incident_id):
    inc = load_incident(incident_id)
    if inc["status"] in CLOSED and g.user["role"] == "citizen":
        raise ApiError(409, "closed", "Өтініш жабылған")
    file = request.files.get("file")
    if not file or not file.filename:
        raise bad_request("Файл таңдалмаған")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_UPLOADS:
        raise ApiError(415, "unsupported_file", "Файл түріне рұқсат жоқ (фото, видео, аудио, PDF)")
    mime, kind, check = ALLOWED_UPLOADS[ext]
    head = file.stream.read(16)
    file.stream.seek(0)
    if not check(head):
        raise ApiError(415, "unsupported_file", "Файл мазмұны кеңейтуге сәйкес емес")
    db = get_db()
    if db.scalar("SELECT COUNT(*) AS c FROM attachments WHERE incident_id = ?", (incident_id,)) >= MAX_ATTACHMENTS:
        raise ApiError(409, "too_many_files", f"Бір өтінішке {MAX_ATTACHMENTS} файлдан артық жүктеуге болмайды")

    stored = f"{uuid.uuid4().hex}.{ext}"  # имя на диске не зависит от пользовательского ввода
    os.makedirs(current_app.config["UPLOAD_DIR"], exist_ok=True)
    path = os.path.join(current_app.config["UPLOAD_DIR"], stored)
    file.save(path)
    size = os.path.getsize(path)
    from ..security import sanitize_text

    original = (sanitize_text(file.filename) or f"file.{ext}")[:120]
    note = sanitize_text(request.form.get("note", ""))[:500] or None
    aid = db.insert("attachments", {
        "incident_id": incident_id, "uploader_id": g.user["id"], "original_name": original, "stored_name": stored,
        "mime": mime, "size": size, "kind": kind, "note": note, "created_at": utcnow(),
    })
    audit("attachment_uploaded", "incident", incident_id, original)
    row = db.one("SELECT id, original_name, mime, size, kind, note, created_at FROM attachments WHERE id = ?", (aid,))
    return jsonify(row), 201


@bp.get("/attachments/<int:attachment_id>")
@login_required
def download_attachment(attachment_id):
    db = get_db()
    att = db.one("SELECT * FROM attachments WHERE id = ?", (attachment_id,))
    if not att:
        raise not_found("Файл")
    load_incident(att["incident_id"])  # проверка доступа к обращению
    inline = att["kind"] in ("photo", "video", "audio")
    resp = send_from_directory(current_app.config["UPLOAD_DIR"], att["stored_name"], mimetype=att["mime"],
                               as_attachment=not inline, download_name=att["original_name"])
    resp.headers["Cache-Control"] = "private, max-age=3600"
    return resp


# ---------------------------------------------------------------- камеры рядом


@bp.get("/incidents/<int:incident_id>/cameras")
@roles_required("operator", "admin", "patrol")
def nearby_cameras(incident_id):
    inc = load_incident(incident_id)
    if inc["lat"] is None or inc["lng"] is None:
        return jsonify({"items": []})
    cams = get_db().query("SELECT * FROM cameras WHERE is_active = 1")
    for c in cams:
        c["distance_km"] = round(haversine_km(inc["lat"], inc["lng"], c["lat"], c["lng"]), 2)
    cams.sort(key=lambda c: c["distance_km"])
    return jsonify({"items": cams[:5]})
