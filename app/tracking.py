"""Патрульдің оқиға орнына қарай қозғалысы.

Патруль «Жолға шықтым» басқанда, оның картадағы орны оқиға орнына қарай біртіндеп жылжиды.
Егер патрульдің құрылғысы шынайы GPS жіберсе (`/api/patrols/me/location`), сол координата қолданылады;
әйтпесе орын жол уақытына қарай есептеледі (демонстрация үшін 1–4 минут).
"""
import math
from datetime import datetime, timezone

FMT = "%Y-%m-%dT%H:%M:%SZ"
SPEED_KMH = 40.0
MIN_TRIP_S, MAX_TRIP_S = 60, 240


def _ts(value: str) -> datetime:
    return datetime.strptime(value, FMT)


def _km(lat1, lng1, lat2, lng2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371.0 * math.asin(math.sqrt(a))


def trip_seconds(distance_km: float) -> int:
    return int(min(MAX_TRIP_S, max(MIN_TRIP_S, distance_km / SPEED_KMH * 3600)))


def route_state(start_lat, start_lng, start_at: str, target_lat, target_lng, now: datetime) -> dict:
    distance = _km(start_lat, start_lng, target_lat, target_lng)
    total = trip_seconds(distance)
    elapsed = max(0.0, (now - _ts(start_at)).total_seconds())
    progress = min(1.0, elapsed / total)
    # «ease-in-out»: көлік орнынан баяу қозғалып, жеткенде тежеледі
    eased = progress * progress * (3 - 2 * progress)
    return {
        "lat": round(start_lat + (target_lat - start_lat) * eased, 6),
        "lng": round(start_lng + (target_lng - start_lng) * eased, 6),
        "moving": progress < 1.0,
        "route_progress": round(progress, 3),
        "eta_seconds": int(max(0, total - elapsed)),
        "target_lat": target_lat,
        "target_lng": target_lng,
        "trip_seconds": total,
        "remaining_km": round(distance * (1 - eased), 2),
    }


def active_trips(db, patrol_ids: list[int]) -> dict[int, dict]:
    """{patrol_id: {incident, en_route_at}} — «Жолда» мәртебесіндегі шақырулар."""
    if not patrol_ids:
        return {}
    marks = ", ".join("?" for _ in patrol_ids)
    rows = db.query(
        f"SELECT i.id, i.id + 10000 AS number, i.patrol_id, i.lat, i.lng, "
        f"(SELECT MAX(e.created_at) FROM incident_events e WHERE e.incident_id = i.id AND e.status = 'en_route') "
        f"AS en_route_at FROM incidents i WHERE i.status = 'en_route' AND i.patrol_id IN ({marks})",
        patrol_ids)
    return {r["patrol_id"]: r for r in rows if r["lat"] is not None and r["en_route_at"]}


def apply_movement(db, patrols: list[dict], now: datetime | None = None) -> list[dict]:
    """Патрульдер тізіміне есептелген ағымдағы орынды қосады (орнында өзгертеді)."""
    now = now or datetime.now(timezone.utc).replace(tzinfo=None)
    trips = active_trips(db, [p["id"] for p in patrols if p.get("lat") is not None])
    for p in patrols:
        trip = trips.get(p["id"])
        p["moving"] = False
        if not trip:
            continue
        p["incident_id"], p["incident_number"] = trip["id"], trip["number"]
        # құрылғы жолға шыққаннан кейін GPS жіберген болса — шынайы орын
        if p.get("updated_at") and p["updated_at"] > trip["en_route_at"]:
            p["target_lat"], p["target_lng"] = trip["lat"], trip["lng"]
            p["gps"] = True
            continue
        p.update(route_state(p["lat"], p["lng"], trip["en_route_at"], trip["lat"], trip["lng"], now))
    return patrols
