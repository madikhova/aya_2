"""Статистика и отчёты (оператор, админ) + справочники и служебные эндпоинты."""
import csv
import io
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, Response, jsonify, request

from ..db import get_db
from ..errors import bad_request
from ..listing import Where
from ..monitoring import audit, metrics
from ..security import roles_required
from ..validation import DISTRICTS, STATUSES
from .incidents import NUMBER_OFFSET

bp = Blueprint("stats", __name__, url_prefix="/api")


def _date(name: str, default: date) -> date:
    raw = request.args.get(name)
    if not raw:
        return default
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise bad_request(f"{name} форматы YYYY-MM-DD болуы керек")


def _filters() -> tuple[Where, date, date]:
    today = datetime.now(timezone.utc).date()
    d_to = _date("date_to", today)
    d_from = _date("date_from", d_to - timedelta(days=29))
    if d_from > d_to:
        raise bad_request("date_from date_to-дан кейін болмауы керек")
    if (d_to - d_from).days > 366:
        raise bad_request("Кезең 1 жылдан аспауы керек")
    where = Where()
    where.add("i.created_at >= ?", f"{d_from.isoformat()}T00:00:00Z")
    where.add("i.created_at <= ?", f"{d_to.isoformat()}T23:59:59Z")
    if district := request.args.get("district"):
        if district not in DISTRICTS:
            raise bad_request("Аудан қате")
        where.add("i.district = ?", district)
    return where, d_from, d_to


@bp.get("/stats/summary")
@roles_required("operator", "admin")
def summary():
    where, d_from, d_to = _filters()
    db = get_db()
    total = db.scalar(f"SELECT COUNT(*) AS c FROM incidents i{where.sql}", where.params)
    by_type = db.query(
        f"SELECT t.id, t.code, t.name_kk AS name, COUNT(i.id) AS count FROM incidents i "
        f"JOIN incident_types t ON t.id = i.type_id{where.sql} GROUP BY t.id, t.code, t.name_kk ORDER BY count DESC",
        where.params)
    by_status = {s: 0 for s in STATUSES}
    for r in db.query(f"SELECT i.status, COUNT(*) AS c FROM incidents i{where.sql} GROUP BY i.status", where.params):
        by_status[r["status"]] = r["c"]
    by_district = db.query(
        f"SELECT COALESCE(i.district, '—') AS district, COUNT(*) AS count FROM incidents i{where.sql} "
        f"GROUP BY COALESCE(i.district, '—') ORDER BY count DESC", where.params)

    # динамика по дням (заполняем пропуски нулями)
    day_rows = db.query(f"SELECT SUBSTR(i.created_at, 1, 10) AS day, COUNT(*) AS c FROM incidents i{where.sql} "
                        f"GROUP BY SUBSTR(i.created_at, 1, 10)", where.params)
    per_day = {r["day"]: r["c"] for r in day_rows}
    by_day = []
    d = d_from
    while d <= d_to:
        by_day.append({"date": d.isoformat(), "count": per_day.get(d.isoformat(), 0)})
        d += timedelta(days=1)

    # среднее время реагирования: от создания до прибытия патруля (on_scene)
    rows = db.query(
        f"SELECT i.created_at, MIN(e.created_at) AS arrived FROM incidents i JOIN incident_events e "
        f"ON e.incident_id = i.id AND e.status = 'on_scene'{where.sql} GROUP BY i.id, i.created_at", where.params)
    fmt = "%Y-%m-%dT%H:%M:%SZ"
    deltas = [(datetime.strptime(r["arrived"], fmt) - datetime.strptime(r["created_at"], fmt)).total_seconds() / 60
              for r in rows if r["arrived"]]
    avg_rating = db.scalar(f"SELECT AVG(i.rating) AS a FROM incidents i{where.sql} AND i.rating IS NOT NULL",
                           where.params)
    return jsonify({
        "period": {"from": d_from.isoformat(), "to": d_to.isoformat()},
        "total": total,
        "by_type": by_type,
        "by_status": by_status,
        "by_district": by_district,
        "by_day": by_day,
        "avg_response_minutes": round(sum(deltas) / len(deltas), 1) if deltas else None,
        "avg_rating": round(float(avg_rating), 2) if avg_rating is not None else None,
    })


def _csv_safe(value) -> str:
    """Защита от CSV/формульных инъекций при открытии отчёта в Excel."""
    s = "" if value is None else str(value)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


@bp.get("/stats/export.csv")
@roles_required("operator", "admin")
def export_csv():
    where, d_from, d_to = _filters()
    rows = get_db().query(
        f"SELECT i.id + {NUMBER_OFFSET} AS number, i.created_at, t.name_kk AS type, i.status, i.priority, "
        f"i.district, i.address, p.call_sign AS patrol, i.rating, i.closed_at FROM incidents i "
        f"JOIN incident_types t ON t.id = i.type_id LEFT JOIN patrols p ON p.id = i.patrol_id{where.sql} "
        f"ORDER BY i.created_at DESC LIMIT 10000", where.params)
    buf = io.StringIO()
    buf.write("﻿")  # BOM, чтобы Excel корректно открыл кириллицу
    writer = csv.writer(buf, delimiter=";")
    header = ["№", "Құрылған", "Түрі", "Мәртебе", "Басымдық", "Аудан", "Мекенжай", "Патруль", "Баға", "Жабылған"]
    writer.writerow(header)
    for r in rows:
        writer.writerow([_csv_safe(v) for v in r.values()])
    audit("report_exported", details=f"{d_from}..{d_to}, {len(rows)} rows")
    return Response(buf.getvalue(), mimetype="text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="qamqor_{d_from}_{d_to}.csv"'})


# ---------------------------------------------------------------- справочники и служебное


@bp.get("/incident-types")
def incident_types():
    include_all = request.args.get("all") == "1"
    sql = "SELECT * FROM incident_types" + ("" if include_all else " WHERE is_active = 1") + " ORDER BY id"
    return jsonify({"items": get_db().query(sql)})


@bp.get("/config")
def public_config():
    """Публичные настройки для интерфейса: номер экстренной связи и WhatsApp."""
    from flask import current_app

    cfg = current_app.config
    digits = "".join(ch for ch in cfg["WHATSAPP_PHONE"] if ch.isdigit())
    return jsonify({"emergency_phone": cfg["EMERGENCY_PHONE"], "whatsapp_phone": digits,
                    "emergency_label": "102"})


@bp.get("/districts")
def districts():
    return jsonify({"items": list(DISTRICTS)})


@bp.get("/health")
def health():
    """Liveness/readiness-проба для платформы деплоя и внешнего мониторинга (UptimeRobot и т.п.)."""
    try:
        get_db().scalar("SELECT 1 AS ok")
        db_ok = True
    except Exception:  # pragma: no cover
        db_ok = False
    body = {"status": "ok" if db_ok else "degraded", "database": db_ok,
            "uptime_seconds": metrics.snapshot()["uptime_seconds"]}
    return jsonify(body), 200 if db_ok else 503


@bp.get("/metrics")
def prometheus_metrics():
    """Метрики в формате Prometheus. В production доступ закрывается токеном METRICS_TOKEN."""
    import os

    token = os.getenv("METRICS_TOKEN")
    if token and request.headers.get("Authorization") != f"Bearer {token}":
        return Response("unauthorized\n", status=401, mimetype="text/plain")
    rows = get_db().query("SELECT status, COUNT(*) AS c FROM incidents GROUP BY status")
    gauges = {"qamqor_incidents": {r["status"]: r["c"] for r in rows}}
    return Response(metrics.render(gauges), mimetype="text/plain; version=0.0.4")
