"""Патрули: список для оператора (с расстоянием до вызова), CRUD для админа, статус/геопозиция для патруля."""
from flask import Blueprint, g, jsonify, request

from ..db import get_db, utcnow
from ..errors import ApiError, bad_request, not_found
from ..listing import Where, like, paginate, parse_list_params
from ..monitoring import audit
from .incidents import haversine_km
from ..security import roles_required
from ..tracking import apply_movement
from ..validation import LocationIn, PatrolIn, PatrolStatusIn, PatrolUpdateIn

bp = Blueprint("patrols", __name__, url_prefix="/api/patrols")

SELECT = ("SELECT p.id, p.call_sign, p.district, p.status, p.lat, p.lng, p.updated_at, p.user_id, "
          "u.full_name AS officer_name, u.email AS officer_email, "
          "(SELECT COUNT(*) FROM incidents i WHERE i.patrol_id = p.id AND i.status IN ('assigned','en_route','on_scene')) AS active_calls")
FROM = "FROM patrols p LEFT JOIN users u ON u.id = p.user_id"
SORTABLE = {"call_sign": "p.call_sign", "district": "p.district", "status": "p.status", "updated_at": "p.updated_at"}


def _json():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise bad_request("JSON денесі күтілді")
    return data


@bp.get("")
@roles_required("operator", "admin")
def list_patrols():
    """?near_lat&near_lng — добавляет distance_km/eta_min и сортирует по близости."""
    lp = parse_list_params(SORTABLE, "call_sign", "asc", default_per_page=50)
    where = Where()
    if status := request.args.get("status"):
        if status not in ("free", "busy", "offline"):
            raise bad_request("Патруль мәртебесі қате")
        where.add("p.status = ?", status)
    if district := request.args.get("district"):
        where.add("p.district = ?", district)
    if q := request.args.get("q", "").strip():
        where.add("LOWER(p.call_sign) LIKE ? ESCAPE '\\'", like(q))
    result = paginate(get_db(), SELECT, FROM, where, lp)
    apply_movement(get_db(), result["items"])

    near_lat, near_lng = request.args.get("near_lat"), request.args.get("near_lng")
    if near_lat and near_lng:
        try:
            lat, lng = float(near_lat), float(near_lng)
        except ValueError:
            raise bad_request("Координаттар қате")
        for p in result["items"]:
            if p["lat"] is not None and p["lng"] is not None:
                d = haversine_km(lat, lng, p["lat"], p["lng"])
                p["distance_km"] = round(d, 1)
                p["eta_min"] = max(1, round(d / 30 * 60))  # средняя скорость по городу ~30 км/ч
            else:
                p["distance_km"] = p["eta_min"] = None
        result["items"].sort(key=lambda p: (p["status"] != "free", p["distance_km"] is None, p["distance_km"] or 0))
    return jsonify(result)


def _check_user(user_id):
    if user_id is None:
        return
    u = get_db().one("SELECT id, role FROM users WHERE id = ?", (user_id,))
    if not u or u["role"] != "patrol":
        raise ApiError(422, "validation_error", "Деректер дұрыс толтырылмаған",
                       [{"field": "user_id", "message": "Пайдаланушы «patrol» рөлінде болуы керек"}])


@bp.post("")
@roles_required("admin")
def create_patrol():
    data = PatrolIn.model_validate(_json())
    db = get_db()
    if db.one("SELECT id FROM patrols WHERE call_sign = ?", (data.call_sign,)):
        raise ApiError(409, "duplicate", "Мұндай шақыру белгісі бар")
    _check_user(data.user_id)
    pid = db.insert("patrols", {**data.model_dump(), "updated_at": utcnow()})
    audit("patrol_created", "patrol", pid, data.call_sign)
    return jsonify(db.one(f"{SELECT} {FROM} WHERE p.id = ?", (pid,))), 201


@bp.patch("/<int:patrol_id>")
@roles_required("admin")
def update_patrol(patrol_id):
    data = PatrolUpdateIn.model_validate(_json())
    db = get_db()
    if not db.one("SELECT id FROM patrols WHERE id = ?", (patrol_id,)):
        raise not_found("Патруль")
    changes = data.model_dump(exclude_unset=True)
    if "call_sign" in changes and db.one("SELECT id FROM patrols WHERE call_sign = ? AND id <> ?",
                                         (changes["call_sign"], patrol_id)):
        raise ApiError(409, "duplicate", "Мұндай шақыру белгісі бар")
    if "user_id" in changes:
        _check_user(changes["user_id"])
    changes["updated_at"] = utcnow()
    db.update("patrols", patrol_id, changes)
    audit("patrol_updated", "patrol", patrol_id, ",".join(changes))
    return jsonify(db.one(f"{SELECT} {FROM} WHERE p.id = ?", (patrol_id,)))


@bp.delete("/<int:patrol_id>")
@roles_required("admin")
def delete_patrol(patrol_id):
    db = get_db()
    if not db.one("SELECT id FROM patrols WHERE id = ?", (patrol_id,)):
        raise not_found("Патруль")
    if db.scalar("SELECT COUNT(*) AS c FROM incidents WHERE patrol_id = ?", (patrol_id,)):
        raise ApiError(409, "in_use", "Патрульдің өтініштер тарихы бар. Оның орнына «offline» мәртебесін қойыңыз.")
    db.execute("DELETE FROM patrols WHERE id = ?", (patrol_id,))
    audit("patrol_deleted", "patrol", patrol_id)
    return "", 204


# ---------------------------------------------------------------- для самого патруля


def _my_patrol():
    p = get_db().one("SELECT * FROM patrols WHERE user_id = ?", (g.user["id"],))
    if not p:
        raise ApiError(404, "no_patrol", "Сіз ешбір патрульге бекітілмегенсіз")
    return p


@bp.patch("/me/location")
@roles_required("patrol")
def my_location():
    data = LocationIn.model_validate(_json())
    p = _my_patrol()
    get_db().update("patrols", p["id"], {"lat": data.lat, "lng": data.lng, "updated_at": utcnow()})
    return jsonify(get_db().one(f"{SELECT} {FROM} WHERE p.id = ?", (p["id"],)))


@bp.patch("/me/status")
@roles_required("patrol")
def my_status():
    data = PatrolStatusIn.model_validate(_json())
    p = _my_patrol()
    active = get_db().scalar("SELECT COUNT(*) AS c FROM incidents WHERE patrol_id = ? "
                             "AND status IN ('assigned','en_route','on_scene')", (p["id"],))
    if active and data.status != "busy":
        raise ApiError(409, "has_active_calls", "Белсенді шақыру аяқталмайынша мәртебені өзгертуге болмайды")
    get_db().update("patrols", p["id"], {"status": data.status, "updated_at": utcnow()})
    audit("patrol_status", "patrol", p["id"], data.status)
    return jsonify(get_db().one(f"{SELECT} {FROM} WHERE p.id = ?", (p["id"],)))
