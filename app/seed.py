"""Начальные данные: справочник типов (всегда) и демо-данные (если SEED_DEMO=true и база пустая)."""
import random
from datetime import datetime, timedelta, timezone

from .db import Database, utcnow
from .security import hash_password

INCIDENT_TYPES = [
    ("traffic", "Жол-көлік оқиғасы", "ДТП", "car", "high"),
    ("theft", "Ұрлық", "Кража", "theft", "medium"),
    ("domestic", "Тұрмыстық зорлық", "Бытовое насилие", "home", "critical"),
    ("public_order", "Қоғамдық тәртіп", "Общественный порядок", "shield", "medium"),
    ("cyber", "Кибералаяқтық", "Кибермошенничество", "cyber", "low"),
    ("missing", "Адам жоғалды", "Пропажа человека", "person", "high"),
    ("other", "Басқа", "Другое", "alert", "low"),
]

DEMO_PASSWORD = "Qamqor2026"

DEMO_USERS = [
    ("Әкімші Жүйе", "admin@qamqor.kz", "+77010000001", "admin"),
    ("Д. Ерменова", "operator@qamqor.kz", "+77010000002", "operator"),
    ("А. Сапаров", "patrol12@qamqor.kz", "+77010000012", "patrol"),
    ("Б. Нұрланов", "patrol3@qamqor.kz", "+77010000003", "patrol"),
    ("Е. Қасымов", "patrol7@qamqor.kz", "+77010000007", "patrol"),
    ("Ғ. Омаров", "patrol9@qamqor.kz", "+77010000009", "patrol"),
    ("Аягөз Мадихова", "citizen@qamqor.kz", "+77011234567", "citizen"),
    ("Нұрлан Әбенов", "nurlan@example.kz", "+77017654321", "citizen"),
]

PATROLS = [  # шақыру белгісі, аудан, email, lat, lng
    ("Патруль №12", "Алмалы", "patrol12@qamqor.kz", 43.2551, 76.9126),
    ("Патруль №3", "Медеу", "patrol3@qamqor.kz", 43.2420, 76.9560),
    ("Патруль №7", "Бостандық", "patrol7@qamqor.kz", 43.2210, 76.9050),
    ("Патруль №9", "Әуезов", "patrol9@qamqor.kz", 43.2400, 76.8550),
]

CAMERAS = [
    ("A-57", "Абылай хан даңғ. / Төле би к-сі", 43.2565, 76.9445),
    ("A-58", "Абылай хан даңғ. / Жібек жолы", 43.2610, 76.9440),
    ("A-59", "Абай даңғ. / Сейфуллин", 43.2410, 76.9300),
    ("A-60", "Райымбек даңғ. / Сейфуллин", 43.2700, 76.9330),
    ("B-12", "Әл-Фараби даңғ. / Назарбаев", 43.2185, 76.9280),
    ("B-14", "Төле би / Байзақов", 43.2530, 76.9000),
]

ADDRESSES = [
    ("Абылай хан даңғ., 57", "Алмалы", 43.2558, 76.9450),
    ("Райымбек к-сі, 214", "Жетісу", 43.2690, 76.9010),
    ("Қазыбек би к-сі, 118", "Алмалы", 43.2600, 76.9300),
    ("Панфилов к-сі, 105", "Медеу", 43.2575, 76.9480),
    ("Абай даңғ., 150", "Бостандық", 43.2390, 76.8900),
    ("Сайын к-сі, 81", "Әуезов", 43.2310, 76.8480),
    ("Сүйінбай даңғ., 2", "Түрксіб", 43.2900, 76.9550),
    ("Достық даңғ., 85", "Медеу", 43.2350, 76.9570),
    ("Төле би к-сі, 286", "Әуезов", 43.2500, 76.8600),
    ("Момышұлы к-сі, 14", "Наурызбай", 43.2200, 76.8300),
]

DESCRIPTIONS = {
    "traffic": "Екі көлік соқтығысты, зардап шеккендер бар.",
    "theft": "Дүкеннен телефон ұрланды, күдікті солтүстікке қашты.",
    "domestic": "Көрші пәтерден айқай мен шу естіледі.",
    "public_order": "Аулада бір топ адам төбелесіп жатыр.",
    "cyber": "Банк қызметкері атынан қоңырау шалып, SMS-код сұрады.",
    "missing": "12 жастағы бала мектептен үйге оралмады.",
    "other": "Жол бойында иесіз сөмке қалдырылған.",
}


def ensure_reference_data(db: Database):
    if db.scalar("SELECT COUNT(*) AS c FROM incident_types"):
        return
    for code, kk, ru, icon, prio in INCIDENT_TYPES:
        db.insert("incident_types", {"code": code, "name_kk": kk, "name_ru": ru, "icon": icon,
                                     "default_priority": prio, "is_active": 1})


def _ts(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ")


def seed_demo(db: Database):
    if db.scalar("SELECT COUNT(*) AS c FROM users"):
        return
    rnd = random.Random(42)
    pw = hash_password(DEMO_PASSWORD)
    ids = {}
    for name, email, phone, role in DEMO_USERS:
        ids[email] = db.insert("users", {
            "full_name": name, "email": email, "phone": phone, "password_hash": pw, "role": role, "is_active": 1,
            "search_text": f"{name} {email} {phone}".lower(), "created_at": utcnow()})
    patrol_ids = []
    for call, district, email, lat, lng in PATROLS:
        patrol_ids.append(db.insert("patrols", {"call_sign": call, "district": district, "user_id": ids[email],
                                                "status": "free", "lat": lat, "lng": lng, "updated_at": utcnow()}))
    for code, addr, lat, lng in CAMERAS:
        db.insert("cameras", {"code": code, "address": addr, "lat": lat, "lng": lng,
                              "stream_url": None, "is_active": 1})

    types = db.query("SELECT * FROM incident_types")
    citizens = [ids["citizen@qamqor.kz"], ids["nurlan@example.kz"]]
    operator = ids["operator@qamqor.kz"]
    now = datetime.now(timezone.utc).replace(microsecond=0)

    for n in range(64):
        t = rnd.choices(types, weights=[32, 28, 14, 12, 8, 3, 3])[0]
        addr, district, lat, lng = rnd.choice(ADDRESSES)
        created = now - timedelta(days=rnd.randint(0, 29), hours=rnd.randint(0, 23), minutes=rnd.randint(0, 59))
        recent = n >= 58  # последние несколько — активные, «сегодня»
        if recent:
            created = now - timedelta(minutes=5 + (63 - n) * 7)
        status = rnd.choice(["new", "accepted", "assigned", "en_route"]) if recent else \
            rnd.choices(["resolved", "rejected", "cancelled"], weights=[85, 10, 5])[0]
        if n == 63:
            status = "new"
        iid = db.insert("incidents", {
            "citizen_id": rnd.choice(citizens), "type_id": t["id"], "address": addr, "district": district,
            "lat": lat + rnd.uniform(-0.004, 0.004), "lng": lng + rnd.uniform(-0.004, 0.004),
            "description": DESCRIPTIONS[t["code"]], "status": status, "priority": t["default_priority"],
            "operator_id": None if status == "new" else operator, "created_at": _ts(created),
            "updated_at": _ts(created), "search_text": ""})
        events = [("new", "Өтініш қабылданды", created, None)]
        cur = created
        patrol_id = None
        if status != "new" and status != "cancelled":
            cur += timedelta(minutes=rnd.randint(1, 3))
            events.append(("accepted", "102 операторы тексерді", cur, operator))
        if status in ("assigned", "en_route", "resolved"):
            # демо-патруль №12 (кнопка «Патруль» на входе) остаётся свободным для живых вызовов
            patrol_id = rnd.choice(patrol_ids[1:] if recent else patrol_ids)
            cur += timedelta(minutes=rnd.randint(1, 4))
            events.append(("assigned", "Патруль тағайындалды", cur, operator))
        if status in ("en_route", "resolved"):
            cur += timedelta(minutes=1)
            events.append(("en_route", None, cur, None))
        if status == "resolved":
            cur += timedelta(minutes=rnd.randint(4, 15))
            events.append(("on_scene", None, cur, None))
            cur += timedelta(minutes=rnd.randint(10, 60))
            events.append(("resolved", "Оқиға реттелді", cur, None))
        if status == "rejected":
            cur += timedelta(minutes=2)
            events.append(("rejected", "Полиция құзыретіне жатпайды", cur, operator))
        if status == "cancelled":
            cur += timedelta(minutes=2)
            events.append(("cancelled", "Азамат өтінішті қайтарып алды", cur, None))
        for st, note, ts, actor in events:
            db.insert("incident_events", {"incident_id": iid, "status": st, "note": note, "actor_id": actor,
                                          "created_at": _ts(ts)})
        upd = {"updated_at": _ts(cur), "patrol_id": patrol_id}
        if status in ("resolved", "rejected", "cancelled"):
            upd["closed_at"] = _ts(cur)
        if status == "resolved" and rnd.random() < 0.7:
            upd["rating"] = rnd.choices([5, 4, 3], weights=[70, 22, 8])[0]
            upd["feedback"] = "Жылдам келді, қызметкерлер сыпайы болды. Рахмет!" if upd["rating"] == 5 else None
        db.update("incidents", iid, upd)
        if status in ("assigned", "en_route") and patrol_id:
            db.execute("UPDATE patrols SET status = 'busy' WHERE id = ?", (patrol_id,))

    # пример переписки по последнему активному обращению
    last = db.one("SELECT id, citizen_id FROM incidents WHERE status <> 'new' AND closed_at IS NULL ORDER BY id DESC")
    if last:
        for sender, body in ((operator, "Сәлеметсіз бе! Мекенжайды нақтылап жібере аласыз ба?"),
                             (last["citizen_id"], "Иә, дәл Абылай хан даңғылы, 57, көк ғимараттың жанында."),
                             (operator, "Рахмет, патруль жолда. Шамамен 7-10 минутта келеді.")):
            db.insert("messages", {"incident_id": last["id"], "sender_id": sender, "body": body,
                                   "created_at": utcnow()})

    # поисковый индекс
    from .routes.incidents import NUMBER_OFFSET

    for r in db.query("SELECT i.id, i.address, i.description, i.district, t.name_kk, t.name_ru, c.full_name, c.phone "
                      "FROM incidents i JOIN incident_types t ON t.id = i.type_id JOIN users c ON c.id = i.citizen_id"):
        text = " ".join(str(v) for v in (r["id"] + NUMBER_OFFSET, r["address"], r["description"], r["district"],
                                         r["name_kk"], r["name_ru"], r["full_name"], r["phone"]) if v).lower()
        db.execute("UPDATE incidents SET search_text = ? WHERE id = ?", (text, r["id"]))
