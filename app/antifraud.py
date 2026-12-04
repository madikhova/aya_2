"""Киберқауіпсіздік: жалған және үйлестірілген хабарламаларды анықтау.

Қауіп моделі: шабуылдаушылар (мысалы, банк терминалдарына шабуыл кезінде) қаланың әр жерінен жалған
шақырулар жіберіп, патрульдерді нақты оқиғадан алшақтатуға немесе ресурсты таусуға тырысады.

Принцип: 102 жүйесі шұғыл хабарламаны ЕШҚАШАН тастамайды. Күдікті өтініш қабылданады, бірақ оған тәуекел
бағасы (0–100) мен себептері қосылады, ал оператор патрульді жібермес бұрын оны тексереді.

Белгілер (әрқайсысы балл қосады):
  • жаңа аккаунт (1 сағаттан жас / 1 тәуліктен жас), телефоны көрсетілмеген;
  • пайдаланушының бұрынғы жалған хабарламалары (оператор растаған);
  • бір пайдаланушыдан қысқа уақытта бірнеше өтініш;
  • бір желіден (IP) бірнеше түрлі аккаунт — бот-желі белгісі;
  • әртүрлі аккаунттардан бірдей мәтін;
  • бір түрдегі шақырулардың қала бойынша кенеттен көбеюі, көбі жаңа аккаунттардан;
  • бұғатталған желі, мәтіндегі сілтемелер.
IP-адрес дерекқорда ашық түрде емес, тұзды хеш түрінде сақталады (жеке деректерді қорғау).
"""
import hashlib
import ipaddress
import json
import logging
import math
import re
import threading
import urllib.request
from datetime import datetime, timedelta, timezone

from flask import current_app

from .db import get_db, utcnow

FMT = "%Y-%m-%dT%H:%M:%SZ"
LEVELS = ((60, "high"), (30, "medium"), (0, "low"))
LEVEL_KK = {"high": "Күдікті", "medium": "Тексеру қажет", "low": "Қалыпты"}
CAMPAIGN_MIN = 3          # науқан деп санау үшін кемінде 3 өтініш
CAMPAIGN_WINDOW_MIN = 60


def _ago(minutes: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(minutes=minutes)).strftime(FMT)


def ip_hash(ip: str) -> str:
    key = current_app.config["SECRET_KEY"]
    return hashlib.sha256(f"{key}|ip|{ip}".encode()).hexdigest()[:16]


def text_fingerprint(text: str) -> str:
    """Мәтіннің «саусақ ізі»: сөздер ретін, тыныс белгілерін, регистрді елемейді."""
    words = sorted({w for w in re.findall(r"\w+", (text or "").lower()) if len(w) >= 3})[:14]
    return hashlib.sha256(" ".join(words).encode()).hexdigest()[:12] if len(words) >= 3 else ""


log = logging.getLogger("qamqor.security")
KZ_TIMEZONES = {"Asia/Almaty", "Asia/Aqtobe", "Asia/Aqtau", "Asia/Atyrau", "Asia/Oral", "Asia/Qostanay",
                "Asia/Qyzylorda", "Asia/Astana"}
# 2024 жылдан бері бүкіл Қазақстан UTC+5. Windows/Android көбіне қазақстандық құрылғыға «көрші» атауды
# қояды (Asia/Tashkent, Asia/Yekaterinburg...), сондықтан атауға емес, ығысуға қараймыз.
# UTC+6 — ескі баптаулы құрылғылар (2024 жылға дейінгі Алматы уақыты).
KZ_OFFSETS_MIN = {300, 360}


def is_kz_timezone(tz: str) -> bool:
    if tz in KZ_TIMEZONES:
        return True
    try:
        from zoneinfo import ZoneInfo

        offset = datetime.now(ZoneInfo(tz)).utcoffset()
    except Exception:  # белгісіз атау немесе жүйеде tz дерекқоры жоқ
        return False
    return offset is not None and int(offset.total_seconds() // 60) in KZ_OFFSETS_MIN

BOT_UA = re.compile(r"python|curl|wget|httpie|postman|insomnia|go-http|java/|okhttp|axios|node-fetch|scrapy|"
                    r"headless|phantom|selenium|puppeteer|playwright|bot\b|spider|crawl", re.I)


# ---------------------------------------------------------------- құрылғыны анықтау (User-Agent)


def parse_ua(ua: str) -> dict:
    """User-Agent жолынан құрылғы түрін, ОЖ мен браузерді анықтау (сыртқы кітапханасыз)."""
    ua = ua or ""
    if not ua or BOT_UA.search(ua):
        name = (re.match(r"[\w.\-]+(/[\d.]+)?", ua) or [None])[0] if ua else "белгісіз"
        return {"type": "Скрипт / бот", "os": "—", "browser": name or "белгісіз", "is_bot": True}
    os_name = "Белгісіз ОЖ"
    for pattern, label in ((r"Android ([\d.]+)", "Android {}"), (r"iPhone OS ([\d_]+)", "iOS {}"),
                           (r"iPad.*OS ([\d_]+)", "iPadOS {}"), (r"Windows NT 10", "Windows 10/11"),
                           (r"Windows NT ([\d.]+)", "Windows NT {}"), (r"Mac OS X ([\d_]+)", "macOS {}"),
                           (r"CrOS", "ChromeOS"), (r"Linux", "Linux")):
        if m := re.search(pattern, ua):
            os_name = label.format(*(g.replace("_", ".") for g in m.groups()))
            break
    browser = "Белгісіз браузер"
    for pattern, label in ((r"YaBrowser/(\d+)", "Яндекс.Браузер {}"), (r"Edg/(\d+)", "Edge {}"),
                           (r"OPR/(\d+)", "Opera {}"), (r"SamsungBrowser/(\d+)", "Samsung Internet {}"),
                           (r"Firefox/(\d+)", "Firefox {}"), (r"Chrome/(\d+)", "Chrome {}"),
                           (r"Version/(\d+).*Safari", "Safari {}")):
        if m := re.search(pattern, ua):
            browser = label.format(*m.groups())
            break
    kind = "Планшет" if re.search(r"iPad|Tablet", ua) else "Телефон" if re.search(r"Mobile|Android|iPhone", ua) else "Компьютер"
    return {"type": kind, "os": os_name, "browser": browser, "is_bot": False}


# ---------------------------------------------------------------- IP бойынша орын (GeoIP)


def _km(lat1, lng1, lat2, lng2) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lng2 - lng1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(a))


def is_public_ip(ip: str) -> bool:
    try:
        return ipaddress.ip_address(ip).is_global
    except ValueError:
        return False


def geoip_lookup(ip: str) -> dict | None:
    """ipwho.is арқылы IP-дің шамамен орны (тесттерде ауыстырылады)."""
    req = urllib.request.Request(f"https://ipwho.is/{ip}?fields=success,country,country_code,city,latitude,longitude,"
                                 f"connection", headers={"User-Agent": "QAMQOR/2.0"})
    with urllib.request.urlopen(req, timeout=6) as resp:  # noqa: S310 — тек https://ipwho.is
        data = json.loads(resp.read().decode())
    if not data.get("success"):
        return None
    return {"country": data.get("country"), "country_code": data.get("country_code"), "city": data.get("city"),
            "lat": data.get("latitude"), "lng": data.get("longitude"),
            "isp": (data.get("connection") or {}).get("isp") or (data.get("connection") or {}).get("org")}


def apply_geo(incident_id: int, geo: dict | None) -> None:
    """GeoIP нәтижесін жазып, қажет болса тәуекел бағасын көтереді."""
    if not geo:
        return
    db = get_db()
    row = db.one("SELECT r.score, r.reasons, i.lat, i.lng FROM incident_risk r JOIN incidents i ON i.id = r.incident_id "
                 "WHERE r.incident_id = ?", (incident_id,))
    if not row:
        return
    reasons = json.loads(row["reasons"] or "[]")
    if _is_proxy_org(geo):
        pass  # CDN/прокси адресі — клиенттің орнын білдірмейді, баға көтерілмейді
    elif geo.get("country_code") and geo["country_code"] != "KZ":
        reasons.append({"code": "foreign_ip", "points": 20,
                        "text": f"Өтініш шетелдік желіден келді: {geo.get('country') or geo['country_code']}"})
    elif geo.get("lat") is not None and row["lat"] is not None:
        dist = _km(geo["lat"], geo["lng"], row["lat"], row["lng"])
        if dist > 300:
            reasons.append({"code": "far_ip", "points": 10,
                            "text": f"IP бойынша орны хабарланған жерден ~{round(dist)} км алыс"})
    score = min(100, sum(r["points"] for r in reasons))
    db.execute("UPDATE incident_risk SET geo = ?, reasons = ?, score = ?, level = ? WHERE incident_id = ?",
               (json.dumps(geo, ensure_ascii=False), json.dumps(reasons, ensure_ascii=False), score, level_of(score),
                incident_id))


# Cloudflare IPv4 желілері (https://www.cloudflare.com/ips-v4). Render трафигі Cloudflare арқылы өтеді:
# IP дұрыс анықталмаса, клиенттің орнына Cloudflare шетінің адресі жазылып қалады.
CDN_NETS = [ipaddress.ip_network(n) for n in (
    "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22", "141.101.64.0/18", "108.162.192.0/18",
    "190.93.240.0/20", "188.114.96.0/20", "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
    "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22")]


INTERNAL_NETS = [ipaddress.ip_network(n) for n in (
    "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
    "::1/128", "fc00::/7", "fe80::/10")]


def _is_proxy_org(geo: dict | None) -> bool:
    return bool(geo) and "cloudflare" in (geo.get("org") or "").lower()


def is_proxy_ip(ip: str | None) -> bool:
    """Клиенттің емес, прокси/CDN немесе ішкі желінің адресі ме."""
    try:
        addr = ipaddress.ip_address(ip or "")
    except ValueError:
        return True
    # is_private қолданылмайды: ол құжаттама адрестерін (203.0.113.0/24 — шабуыл демосы) де «жеке» деп санайды
    return any(addr in net for net in (*INTERNAL_NETS, *CDN_NETS))


def schedule_geo(incident_id: int, ip: str) -> None:
    app = current_app._get_current_object()
    if not app.config.get("GEOIP_ENABLED") or not is_public_ip(ip):
        return

    def run():
        with app.app_context():
            try:
                apply_geo(incident_id, geoip_lookup(ip))
            except Exception as exc:  # pragma: no cover — сыртқы желі
                log.warning("geoip failed: %s", exc)
            finally:
                from .db import close_db
                close_db()

    if app.config.get("TESTING"):
        run()
    else:
        threading.Thread(target=run, daemon=True).start()


def level_of(score: int) -> str:
    return next(name for limit, name in LEVELS if score >= limit)


def assess(incident_id: int, ip: str, user_agent: str = "", client: dict | None = None,
           geo: dict | None = None) -> dict:
    """Жаңа өтінішті бағалап, нәтижені `incident_risk` кестесіне жазады."""
    db = get_db()
    inc = db.one("SELECT id, citizen_id, type_id, description, created_at FROM incidents WHERE id = ?", (incident_id,))
    user = db.one("SELECT id, role, phone, created_at FROM users WHERE id = ?", (inc["citizen_id"],))
    iph = ip_hash(ip)
    fp = text_fingerprint(inc["description"])
    reasons: list[dict] = []
    campaign = None

    def add(points: int, code: str, text: str):
        reasons.append({"code": code, "points": points, "text": text})

    client = client or {}
    device = parse_ua(user_agent)
    tz = client.get("client_tz")
    staff = user["role"] in ("operator", "admin")
    if not staff:
        if device["is_bot"]:
            add(25, "bot_client", f"Өтініш браузерден емес, автоматты скрипттен жіберілген ({device['browser']})")
        if tz and not is_kz_timezone(tz):
            add(10, "foreign_tz", f"Құрылғының уақыт белдеуі Қазақстаннан тыс: {tz}")
        if user["created_at"] >= _ago(60):
            add(20, "new_account", "Аккаунт 1 сағаттан аз уақыт бұрын тіркелген")
        elif user["created_at"] >= _ago(24 * 60):
            add(10, "young_account", "Аккаунт бүгін тіркелген")
        if not user["phone"]:
            add(5, "no_phone", "Телефон нөмірі көрсетілмеген")

        false_cnt = db.scalar("SELECT COUNT(*) AS c FROM incident_risk r JOIN incidents i ON i.id = r.incident_id "
                              "WHERE i.citizen_id = ? AND r.verdict = 'false'", (user["id"],))
        if false_cnt:
            add(min(60, 30 * false_cnt), "prior_false", f"Бұрын {false_cnt} жалған хабарлама расталған")

        recent_own = db.scalar("SELECT COUNT(*) AS c FROM incidents WHERE citizen_id = ? AND id <> ? AND created_at >= ?",
                               (user["id"], incident_id, _ago(10)))
        if recent_own >= 2:
            add(15, "user_burst", f"10 минутта осы аккаунттан {recent_own + 1} өтініш")

        same_ip = db.one("SELECT COUNT(*) AS n, COUNT(DISTINCT i.citizen_id) AS users FROM incident_risk r "
                         "JOIN incidents i ON i.id = r.incident_id WHERE r.ip_hash = ? AND r.incident_id <> ? "
                         "AND i.created_at >= ? AND i.citizen_id <> ?", (iph, incident_id, _ago(30), user["id"]))
        # Бір отбасы, кеңсе немесе мобильді оператордың ортақ IP-і — қалыпты жағдай; күдікті тек 3+ аккаунт
        if same_ip["users"] >= CAMPAIGN_MIN - 1:
            add(30, "shared_ip", f"Бір желіден (IP) тағы {same_ip['users']} аккаунт {same_ip['n']} өтініш жіберген")
            campaign = f"ip:{iph[:8]}"
        elif same_ip["users"] == 1:
            add(5, "shared_ip_one", "Осы желіден (IP) тағы 1 аккаунт өтініш жіберген")

        if fp:
            same_text = db.scalar("SELECT COUNT(DISTINCT i.citizen_id) AS c FROM incident_risk r "
                                  "JOIN incidents i ON i.id = r.incident_id WHERE r.text_fp = ? AND r.incident_id <> ? "
                                  "AND i.created_at >= ? AND i.citizen_id <> ?",
                                  (fp, incident_id, _ago(CAMPAIGN_WINDOW_MIN), user["id"]))
            # Бір оқиғаны екі адам бірдей сөзбен жазуы мүмкін — науқан тек 3+ аккаунттан
            if same_text >= CAMPAIGN_MIN - 1:
                add(30, "same_text", f"Тағы {same_text} аккаунттан дәл осындай мәтін келген")
                campaign = campaign or f"text:{fp[:8]}"
            elif same_text == 1:
                add(10, "same_text_one", "Тағы 1 аккаунттан дәл осындай мәтін келген")

        burst = db.one("SELECT COUNT(*) AS n, SUM(CASE WHEN u.created_at >= ? THEN 1 ELSE 0 END) AS fresh "
                       "FROM incidents i JOIN users u ON u.id = i.citizen_id "
                       "WHERE i.type_id = ? AND i.created_at >= ? AND i.id <> ?",
                       (_ago(24 * 60), inc["type_id"], _ago(15), incident_id))
        if burst["n"] >= 4 and (burst["fresh"] or 0) * 2 >= burst["n"]:
            add(25, "type_surge", f"15 минутта осы түрдегі {burst['n'] + 1} шақыру, көбі жаңа аккаунттардан")
            campaign = campaign or f"surge:{inc['type_id']}:{inc['created_at'][:13]}"

        if db.one("SELECT ip_hash FROM blocked_ips WHERE ip_hash = ?", (iph,)):
            add(50, "blocked_ip", "Өтініш бұғатталған желіден келді")
        if re.search(r"https?://|www\.|t\.me/", inc["description"] or "", re.I):
            add(10, "link", "Мәтінде сілтеме бар")

    score = min(100, sum(r["points"] for r in reasons))
    row = {"incident_id": incident_id, "score": score, "level": level_of(score),
           "reasons": json.dumps(reasons, ensure_ascii=False), "ip_hash": iph, "text_fp": fp,
           "user_agent": (user_agent or "")[:300], "campaign": campaign, "created_at": utcnow(),
           "ip": ip, "device": json.dumps(device, ensure_ascii=False), "client_tz": tz,
           "location_source": client.get("location_source"), "gps_accuracy": client.get("gps_accuracy")}
    save(row)
    if geo:  # модельдеу үшін дайын мән
        apply_geo(incident_id, geo)
        row = {**row, **db.one("SELECT score, level FROM incident_risk WHERE incident_id = ?", (incident_id,))}
    else:
        schedule_geo(incident_id, ip)
    if campaign:  # науқанның алдыңғы өтініштерін де осы науқанға жатқызу
        kind = campaign.split(":")[0]
        col, val = {"ip": ("ip_hash", iph), "text": ("text_fp", fp)}.get(kind, (None, None))
        if col:
            db.execute(f"UPDATE incident_risk SET campaign = ? WHERE campaign IS NULL AND {col} = ? AND incident_id IN "
                       f"(SELECT id FROM incidents WHERE created_at >= ?)", (campaign, val, _ago(CAMPAIGN_WINDOW_MIN)))
        elif kind == "surge":
            db.execute("UPDATE incident_risk SET campaign = ? WHERE campaign IS NULL AND incident_id IN "
                       "(SELECT id FROM incidents WHERE type_id = ? AND created_at >= ?)",
                       (campaign, inc["type_id"], _ago(15)))
    return row


RISK_COLUMNS = ("incident_id", "score", "level", "reasons", "ip_hash", "text_fp", "user_agent", "campaign",
                "created_at", "ip", "device", "client_tz", "location_source", "gps_accuracy")


def save(row: dict) -> None:
    get_db().execute(
        f"INSERT INTO incident_risk ({', '.join(RISK_COLUMNS)}) VALUES ({', '.join('?' * len(RISK_COLUMNS))})",
        tuple(row.get(c) for c in RISK_COLUMNS))


def public(row: dict | None) -> dict | None:
    """Қызметкерге (оператор, әкімші) көрсетілетін түрі. IP-хеш шығарылмайды."""
    if not row:
        return None
    return {"score": row["score"], "level": row["level"], "level_label": LEVEL_KK[row["level"]],
            "reasons": json.loads(row["reasons"] or "[]"), "campaign": row["campaign"],
            "verdict": row.get("verdict"), "verdict_at": row.get("verdict_at"),
            "client": {"ip": row.get("ip"), "device": json.loads(row["device"]) if row.get("device") else None,
                       "user_agent": row.get("user_agent"), "timezone": row.get("client_tz"),
                       "location_source": row.get("location_source"), "gps_accuracy": row.get("gps_accuracy"),
                       "geo": json.loads(row["geo"]) if row.get("geo") else None}}


def risk_for(ids: list[int]) -> dict[int, dict]:
    if not ids:
        return {}
    marks = ",".join("?" * len(ids))
    rows = get_db().query(f"SELECT * FROM incident_risk WHERE incident_id IN ({marks})", ids)
    return {r["incident_id"]: public(r) for r in rows}


def active_campaigns(hours: int = 24) -> list[dict]:
    db = get_db()
    rows = db.query(
        "SELECT r.campaign, COUNT(*) AS n, MIN(i.created_at) AS first_at, MAX(i.created_at) AS last_at, "
        "MAX(r.score) AS max_score, COUNT(DISTINCT i.citizen_id) AS accounts, COUNT(DISTINCT i.district) AS districts, "
        "SUM(CASE WHEN r.verdict IS NULL AND i.status IN ('new','accepted','assigned','en_route','on_scene') "
        "THEN 1 ELSE 0 END) AS pending "
        "FROM incident_risk r JOIN incidents i ON i.id = r.incident_id "
        "WHERE r.campaign IS NOT NULL AND i.created_at >= ? GROUP BY r.campaign ORDER BY MAX(i.created_at) DESC",
        (_ago(hours * 60),))
    out = []
    for r in rows:
        if r["n"] < CAMPAIGN_MIN:
            continue
        kind = r["campaign"].split(":")[0]
        incidents = db.query(
            "SELECT i.id, i.id + 10000 AS number, i.address, i.district, i.status, r.score, r.verdict "
            "FROM incident_risk r JOIN incidents i ON i.id = r.incident_id WHERE r.campaign = ? ORDER BY i.id",
            (r["campaign"],))
        out.append({**r, "kind": kind, "title": {
            "ip": "Бір желіден бірнеше аккаунт", "text": "Әртүрлі аккаунттардан бірдей мәтін",
            "surge": "Бір түрдегі шақырулардың кенеттен көбеюі"}.get(kind, kind), "incidents": incidents})
    return out


IP_REASON_CODES = {"shared_ip", "shared_ip_one", "foreign_ip", "far_ip", "blocked_ip"}


def repair_proxy_records(hours: int = 24 * 7) -> int:
    """IP қате анықталған (Cloudflare/ішкі адрес) өтініштердің бағасын түзету.

    Мұндай жазбаларда IP-ге негізделген белгілер (ортақ желі, шетелдік IP, бұғатталған желі) мағынасыз —
    олар алынып тасталады, IP «белгісіз» деп белгіленеді (басқа өтініштермен салыстырылмайды),
    уақыт белдеуі жаңа ереже бойынша қайта тексеріледі. Оператор шешім қабылдаған жазбалар өзгермейді.
    """
    db = get_db()
    rows = db.query("SELECT r.incident_id, r.reasons, r.ip, r.geo, r.client_tz, r.campaign FROM incident_risk r "
                    "JOIN incidents i ON i.id = r.incident_id WHERE r.verdict IS NULL AND i.created_at >= ?",
                    (_ago(hours * 60),))
    fixed = 0
    for r in rows:
        geo = json.loads(r["geo"]) if r["geo"] else None
        reasons = json.loads(r["reasons"] or "[]")
        proxy = is_proxy_ip(r["ip"]) or _is_proxy_org(geo)
        keep = [x for x in reasons if not (proxy and x["code"] in IP_REASON_CODES)
                and not (x["code"] == "foreign_tz" and r["client_tz"] and is_kz_timezone(r["client_tz"]))]
        if keep == reasons and not proxy:
            continue
        score = min(100, sum(x["points"] for x in keep))
        campaign = None if proxy and (r["campaign"] or "").startswith("ip:") else r["campaign"]
        changes = [json.dumps(keep, ensure_ascii=False), score, level_of(score), campaign]
        sql = "UPDATE incident_risk SET reasons = ?, score = ?, level = ?, campaign = ?"
        if proxy:
            sql += ", ip_hash = ?, geo = NULL"
            changes.append(f"proxy-{r['incident_id']}")
        db.execute(sql + " WHERE incident_id = ?", (*changes, r["incident_id"]))
        fixed += 1
    return fixed
