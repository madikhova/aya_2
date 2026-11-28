"""Python-дағы жүктеме тесті: k6 сценарийінің көшірмесі (k6 орнатылмаған жағдайда).

    py loadtest/python_load.py http://localhost:5000 20 45

Аргументтер: сервер адресі, виртуалды пайдаланушылар (VU) саны, ұзақтығы (секунд).
Серверді демо-деректермен және LOGIN_RATE_LIMIT=1000 етіп іске қосыңыз.
"""
import json
import random
import statistics
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5000").rstrip("/")
QUERIES = ["", "абай", "көлік", "100", "достық"]
SORTS = ["created_at", "priority", "status", "type"]
OK_CODES = (200, 201, 429)  # 429 — 5 ашық өтініш шегі, бизнес-ереже, қате емес


def call(method, path, token=None, body=None):
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method,
                                     headers={"Content-Type": "application/json"})
    if token:
        request.add_header("Authorization", "Bearer " + token)
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=20) as resp:  # noqa: S310 — адресті тестілеуші береді
            raw, code = resp.read(), resp.status
    except urllib.error.HTTPError as err:
        raw, code = err.read(), err.code
    except OSError:
        raw, code = None, 0
    return code, raw, (time.perf_counter() - started) * 1000


def login(email):
    _, raw, _ = call("POST", "/api/auth/login", body={"email": email, "password": "Qamqor2026"})
    return json.loads(raw)["access_token"]


def percentile(values, p):
    return values[min(len(values) - 1, int(len(values) * p))]


def run(vus, seconds):
    operator, citizen = login("operator@qamqor.kz"), login("nurlan@example.kz")
    latencies, list_latencies, codes = [], [], {}
    lock = threading.Lock()
    stop_at = time.time() + seconds

    def record(code, ms, is_list=False):
        with lock:
            latencies.append(ms)
            codes[code] = codes.get(code, 0) + 1
            if is_list:
                list_latencies.append(ms)

    def virtual_user():
        rnd = random.Random()  # noqa: S311 — тест деректері үшін, криптография емес
        while time.time() < stop_at:
            record(*call("GET", "/api/health")[::2])
            record(*call("GET", "/api/incident-types")[::2])
            query = urllib.parse.quote(rnd.choice(QUERIES))
            path = f"/api/incidents?q={query}&sort={rnd.choice(SORTS)}&page={rnd.randint(1, 3)}&per_page=20"
            code, raw, ms = call("GET", path, operator)
            record(code, ms, is_list=True)
            record(*call("GET", "/api/incidents/counts", operator)[::2])
            record(*call("GET", "/api/patrols?near_lat=43.25&near_lng=76.94", operator)[::2])
            try:
                items = json.loads(raw)["items"]
            except (TypeError, ValueError, KeyError):
                items = []
            if items:
                incident_id = items[0]["id"]
                record(*call("GET", f"/api/incidents/{incident_id}", operator)[::2])
                record(*call("GET", f"/api/incidents/{incident_id}/messages", operator)[::2])
            if rnd.random() < 0.2:
                record(*call("GET", "/api/stats/summary", operator)[::2])
            if rnd.random() < 0.1:
                body = {"type_id": 2, "address": "Жүктеме тесті, 1", "description": "Жүктеме тесті"}
                code, raw, ms = call("POST", "/api/incidents", citizen, body)
                record(code, ms)
                if code == 201:
                    call("POST", f"/api/incidents/{json.loads(raw)['id']}/cancel", citizen)
            time.sleep(0.5 + rnd.random())

    threads = [threading.Thread(target=virtual_user) for _ in range(vus)]
    started = time.time()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    duration = time.time() - started
    latencies.sort()
    list_latencies.sort()
    failed = sum(n for code, n in codes.items() if code not in OK_CODES)
    return {
        "vus": vus, "duration_s": round(duration), "requests": len(latencies),
        "rps": round(len(latencies) / duration, 1), "avg_ms": round(statistics.mean(latencies), 1),
        "p50_ms": round(percentile(latencies, 0.50), 1), "p95_ms": round(percentile(latencies, 0.95), 1),
        "p99_ms": round(percentile(latencies, 0.99), 1), "max_ms": round(latencies[-1], 1),
        "list_p95_ms": round(percentile(list_latencies, 0.95), 1),
        "errors_pct": round(100 * failed / len(latencies), 2), "codes": codes,
    }


if __name__ == "__main__":
    users = int(sys.argv[2]) if len(sys.argv) > 2 else 20
    secs = int(sys.argv[3]) if len(sys.argv) > 3 else 45
    print(json.dumps(run(users, secs), ensure_ascii=False, indent=2))
