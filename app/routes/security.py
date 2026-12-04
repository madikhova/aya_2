"""Киберқауіпсіздік орталығы: күдікті өтініштер, шабуыл науқандары, тексеру, IP бұғаттау, шабуылды модельдеу."""
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from flask import Blueprint, g, jsonify, request
from pydantic import Field

from .. import antifraud, audit_chain
from ..db import get_db, utcnow
from ..errors import ApiError, not_found
from ..monitoring import audit
from ..security import hash_password, roles_required
from ..validation import Clean
from .incidents import OPEN_STATUSES, incident_search_text, load_incident, set_status

bp = Blueprint("security", __name__, url_prefix="/api")


class VerdictIn(Clean):
    verdict: Literal["genuine", "false"]
    note: str | None = Field(default=None, max_length=300)


class BlockIn(Clean):
    incident_id: int = Field(gt=0)
    reason: str | None = Field(default=None, max_length=200)


def _json() -> dict:
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "bad_request", "JSON денесі күтілді")
    return data


def _ago(hours: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M:%SZ")


@bp.get("/security/overview")
@roles_required("operator", "admin")
def overview():
    db = get_db()
    since = _ago(24)
    marks = ",".join("?" * len(OPEN_STATUSES))
    base = "FROM incident_risk r JOIN incidents i ON i.id = r.incident_id WHERE i.created_at >= ?"
    stats = db.one(
        f"SELECT COUNT(*) AS total, SUM(CASE WHEN r.level <> 'low' THEN 1 ELSE 0 END) AS flagged, "
        f"SUM(CASE WHEN r.level = 'high' THEN 1 ELSE 0 END) AS high, "
        f"SUM(CASE WHEN r.verdict = 'false' THEN 1 ELSE 0 END) AS confirmed_false, "
        f"SUM(CASE WHEN r.verdict = 'genuine' THEN 1 ELSE 0 END) AS confirmed_genuine, "
        f"SUM(CASE WHEN r.level <> 'low' AND r.verdict IS NULL AND i.status IN ({marks}) THEN 1 ELSE 0 END) AS pending "
        f"{base}", (*OPEN_STATUSES, since))
    # Әдепкі бойынша тек тексеруді күтетіндер (ашық, шешім жоқ); ?show=all — барлығы
    show_all = request.args.get("show") == "all"
    pending_sql = "" if show_all else f"AND r.verdict IS NULL AND i.status IN ({marks}) "
    pending_args = () if show_all else tuple(OPEN_STATUSES)
    flagged = db.query(
        "SELECT r.*, i.id, i.id + 10000 AS number, i.address, i.district, i.status, i.created_at, "
        "t.name_kk AS type_name, u.full_name AS citizen_name "
        "FROM incident_risk r JOIN incidents i ON i.id = r.incident_id JOIN incident_types t ON t.id = i.type_id "
        f"JOIN users u ON u.id = i.citizen_id WHERE r.level <> 'low' AND i.created_at >= ? {pending_sql}"
        "ORDER BY r.verdict IS NOT NULL, r.score DESC, i.id DESC LIMIT 50", (_ago(72), *pending_args))
    for row in flagged:
        pub = antifraud.public(row)
        for k in ("ip_hash", "text_fp", "user_agent", "ip", "device", "client_tz", "location_source", "gps_accuracy",
                  "geo", "verdict_by", "incident_id"):
            row.pop(k, None)
        row.update(pub)
    return jsonify({
        "period_hours": 24,
        "stats": {k: v or 0 for k, v in stats.items()},
        "blocked_ips": db.scalar("SELECT COUNT(*) AS c FROM blocked_ips"),
        "failed_logins": db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'login_failed' AND created_at >= ?",
                                   (since,)),
        "locked_accounts": db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'account_locked' "
                                     "AND created_at >= ?", (since,)),
        "new_device_logins": db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'login_new_device' "
                                       "AND created_at >= ?", (since,)),
        "recent_account_events": db.query(
            "SELECT a.id, a.action, a.details, a.ip, a.created_at, u.email AS user_email FROM audit_logs a "
            "LEFT JOIN users u ON u.id = a.user_id WHERE a.action IN ('account_locked', 'login_new_device') "
            "ORDER BY a.id DESC LIMIT 10"),
        "campaigns": antifraud.active_campaigns(24),
        "show_all": show_all,
        "flagged": flagged,
    })


@bp.post("/incidents/<int:incident_id>/verdict")
@roles_required("operator", "admin")
def verdict(incident_id):
    data = VerdictIn.model_validate(_json())
    inc = load_incident(incident_id)
    db = get_db()
    if not db.one("SELECT incident_id FROM incident_risk WHERE incident_id = ?", (incident_id,)):
        antifraud.save({"incident_id": incident_id, "score": 0, "level": "low", "reasons": "[]", "ip_hash": None,
                        "text_fp": None, "user_agent": None, "campaign": None, "created_at": utcnow()})
    db.execute("UPDATE incident_risk SET verdict = ?, verdict_by = ?, verdict_at = ? WHERE incident_id = ?",
               (data.verdict, g.user["id"], utcnow(), incident_id))
    audit("incident_verdict", "incident", incident_id, data.verdict)
    if data.verdict == "false" and inc["status"] in OPEN_STATUSES:
        note = "Жалған хабарлама (киберқауіпсіздік тексерісі)" + (f": {data.note}" if data.note else "")
        set_status(inc, "rejected", note, {"patrol_id": None} if inc["patrol_id"] else None)
    return jsonify({"risk": antifraud.risk_for([incident_id]).get(incident_id), "incident": load_incident(incident_id)})


# ---------------------------------------------------------------- IP бұғаттау


@bp.get("/security/blocked-ips")
@roles_required("admin")
def blocked_ips():
    rows = get_db().query(
        "SELECT b.ip_hash, b.reason, b.created_at, u.full_name AS created_by_name FROM blocked_ips b "
        "LEFT JOIN users u ON u.id = b.created_by ORDER BY b.created_at DESC")
    return jsonify({"items": rows})


@bp.post("/security/blocked-ips")
@roles_required("admin")
def block_ip():
    data = BlockIn.model_validate(_json())
    db = get_db()
    row = db.one("SELECT ip_hash FROM incident_risk WHERE incident_id = ?", (data.incident_id,))
    if not row or not row["ip_hash"]:
        raise not_found("Өтініштің желі деректері")
    if not db.one("SELECT ip_hash FROM blocked_ips WHERE ip_hash = ?", (row["ip_hash"],)):
        db.execute("INSERT INTO blocked_ips (ip_hash, reason, created_by, created_at) VALUES (?, ?, ?, ?)",
                   (row["ip_hash"], data.reason or f"№{data.incident_id + 10000} өтініш бойынша", g.user["id"], utcnow()))
        audit("ip_blocked", "incident", data.incident_id, row["ip_hash"][:8])
    return jsonify({"ip_hash": row["ip_hash"], "blocked": True}), 201


@bp.delete("/security/blocked-ips/<ip>")
@roles_required("admin")
def unblock_ip(ip):
    if not ip.isalnum() or len(ip) > 32:
        raise ApiError(400, "bad_request", "Қате мән")
    get_db().execute("DELETE FROM blocked_ips WHERE ip_hash = ?", (ip,))
    audit("ip_unblocked", "ip", None, ip[:8])
    return jsonify({"blocked": False})


# ---------------------------------------------------------------- шабуылды модельдеу (демонстрация үшін)

SIM_DOMAIN = "sim.qamqor.kz"
SIM_IP = "203.0.113.66"  # RFC 5737 құжаттамаға арналған мекенжай — нақты желі емес
SIM_GEO = {"country": "Нидерланды", "country_code": "NL", "city": "Амстердам", "lat": 52.37, "lng": 4.89,
           "isp": "DigitalOcean (хостинг / VPN)"}
SIM_TEXTS = [
    "Банк терминалына шабуыл! Қарулы адамдар банкоматты бұзып жатыр, тез келіңіздер",
    "Тез келіңіздер! Банкоматты қарулы адамдар бұзып жатыр, банк терминалына шабуыл",
    "Қарулы адамдар банк терминалына шабуыл жасап, банкоматты бұзып жатыр тез келіңіздер",
]
SIM_PLACES = [
    ("Абай даңғылы, 52 — банкомат", "Алмалы", 43.2389, 76.9105),
    ("Әл-Фараби даңғылы, 77 — терминал", "Бостандық", 43.2187, 76.9278),
    ("Райымбек даңғылы, 221 — банкомат", "Жетісу", 43.2631, 76.9056),
    ("Сүйінбай даңғылы, 89 — терминал", "Түрксіб", 43.2905, 76.9531),
    ("Төле би көшесі, 302 — банкомат", "Әуезов", 43.2522, 76.8650),
    ("Достық даңғылы, 180 — терминал", "Медеу", 43.2240, 76.9560),
]


@bp.post("/security/simulate")
@roles_required("admin")
def simulate_attack():
    """Үйлестірілген жалған хабарламалар толқынын модельдеу: 3 жаңа аккаунт, бір желі, ұқсас мәтін, 6 мекенжай."""
    db = get_db()
    itype = db.one("SELECT id FROM incident_types WHERE code = 'public_order'") or db.one(
        "SELECT id FROM incident_types ORDER BY id LIMIT 1")
    tag = secrets.token_hex(3)
    users = []
    for n in range(3):
        users.append(db.insert("users", {
            "full_name": f"Бот-аккаунт {tag}-{n + 1}", "email": f"bot-{tag}-{n + 1}@{SIM_DOMAIN}", "phone": None,
            "password_hash": hash_password(secrets.token_urlsafe(16)), "role": "citizen", "is_active": 1,
            "created_at": utcnow()}))
    created = []
    for k, (address, district, lat, lng) in enumerate(SIM_PLACES):
        now = utcnow()
        iid = db.insert("incidents", {
            "citizen_id": users[k % 3], "type_id": itype["id"], "address": address, "district": district, "lat": lat,
            "lng": lng, "description": SIM_TEXTS[k % 3], "status": "new", "priority": "critical",
            "created_at": now, "updated_at": now})
        db.execute("UPDATE incidents SET search_text = ? WHERE id = ?", (incident_search_text(db, iid), iid))
        db.insert("incident_events", {"incident_id": iid, "status": "new", "note": "Өтініш қабылданды",
                                      "actor_id": users[k % 3], "created_at": now})
        risk = antifraud.assess(iid, SIM_IP, "python-requests/2.31.0", {"client_tz": "Europe/Amsterdam"},
                                geo=SIM_GEO)
        created.append({"id": iid, "number": iid + 10000, "score": risk["score"], "level": risk["level"]})
    audit("attack_simulated", "security", None, f"{len(created)} өтініш")
    return jsonify({"created": created}), 201


@bp.post("/security/simulate/clear")
@roles_required("admin")
def clear_simulation():
    """Модельдеудің ашық өтініштерін «Жалған хабарлама» деп жабу және бот-аккаунттарды бұғаттау."""
    db = get_db()
    marks = ",".join("?" * len(OPEN_STATUSES))
    rows = db.query(f"SELECT i.id FROM incidents i JOIN users u ON u.id = i.citizen_id WHERE u.email LIKE ? "
                    f"AND i.status IN ({marks})", (f"%@{SIM_DOMAIN}", *OPEN_STATUSES))
    for r in rows:
        inc = load_incident(r["id"])
        db.execute("UPDATE incident_risk SET verdict = 'false', verdict_by = ?, verdict_at = ? WHERE incident_id = ?",
                   (g.user["id"], utcnow(), r["id"]))
        set_status(inc, "rejected", "Жалған хабарлама (шабуыл модельдеуі)", {"patrol_id": None} if inc["patrol_id"] else None)
    db.execute("UPDATE users SET is_active = 0 WHERE email LIKE ?", (f"%@{SIM_DOMAIN}",))
    audit("attack_simulation_cleared", "security", None, f"{len(rows)} өтініш")
    return jsonify({"closed": len(rows)})


# ---------------------------------------------------------------- аудит журналының тұтастығы

TAMPER_ORIGINAL = "Демо: оператор №10001 өтінішті «Қабылданбады» деп жапты"
TAMPER_FORGED = "Демо: оператор №10001 өтінішті «Аяқталды» деп жапты"


@bp.get("/security/audit-chain")
@roles_required("admin")
def audit_chain_verify():
    result = audit_chain.verify(get_db())
    result["demo_tampered"] = bool(get_db().scalar(
        "SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'tamper_demo' AND details = ?", (TAMPER_FORGED,)))
    return jsonify(result)


@bp.post("/security/simulate/tamper")
@roles_required("admin")
def simulate_tamper():
    """Демо: қаскүнем дерекқорға кіріп, журналдағы жазбаны «түзетті» деп модельдеу.

    Нақты жазбалар өзгертілмейді — арнайы демо-жазба құрылып, кейін тікелей SQL-мен өзгертіледі
    (қосымша кодын айналып өтетін шабуыл осылай көрінеді).
    """
    db = get_db()
    log_id = audit("tamper_demo", "audit", None, details=TAMPER_ORIGINAL)
    db.execute("UPDATE audit_logs SET details = ? WHERE id = ?", (TAMPER_FORGED, log_id))
    return jsonify({"ok": True, "log_id": log_id})


@bp.post("/security/simulate/tamper/restore")
@roles_required("admin")
def restore_tamper():
    n = get_db().execute("UPDATE audit_logs SET details = ? WHERE action = 'tamper_demo' AND details = ?",
                         (TAMPER_ORIGINAL, TAMPER_FORGED))
    return jsonify({"ok": True, "restored": n})


@bp.post("/security/repair")
@roles_required("admin")
def repair_scores():
    """Прокси адресі жазылып қалған (IP қате анықталған) өтініштердің бағасын түзету."""
    n = antifraud.repair_proxy_records()
    audit("risk_repaired", "security", None, details=str(n))
    return jsonify({"ok": True, "fixed": n})
