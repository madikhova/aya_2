"""Смоук-тест запущенного экземпляра (используется в CI против PostgreSQL и после деплоя).

    python scripts/smoke_test.py http://localhost:8000
Требует демо-данных (SEED_DEMO=true). Выход с кодом 1 при любой ошибке.
"""
import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")
PASSWORD = "Qamqor2026"


def call(method, path, token=None, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=15) as r:  # noqa: S310 — URL задаётся оператором CI
            raw = r.read()
            return r.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


def expect(cond, msg):
    print(("OK   " if cond else "FAIL ") + msg)
    if not cond:
        sys.exit(1)


def main():
    st, body = call("GET", "/api/health")
    expect(st == 200 and body["database"], "health + database")

    st, body = call("POST", "/api/auth/login", body={"email": "nurlan@example.kz", "password": PASSWORD})
    expect(st == 200, "citizen login")
    cit = body["access_token"]
    op = call("POST", "/api/auth/login", body={"email": "operator@qamqor.kz", "password": PASSWORD})[1]["access_token"]
    adm = call("POST", "/api/auth/login", body={"email": "admin@qamqor.kz", "password": PASSWORD})[1]["access_token"]

    st, inc = call("POST", "/api/incidents", cit, {"type_id": 1, "address": "Smoke test, 1", "description": "CI smoke test",
                                                    "lat": 43.25, "lng": 76.94, "district": "Алмалы"})
    expect(st == 201, f"create incident #{inc.get('number')}")
    iid = inc["id"]

    st, lst = call("GET", "/api/incidents?q=smoke&sort=priority&order=desc&per_page=5", op)
    expect(st == 200 and lst["meta"]["total"] >= 1, "search + sort + pagination")

    st, _ = call("PATCH", f"/api/incidents/{iid}/status", op, {"status": "accepted"})
    expect(st == 200, "operator accepts")
    st, patrols = call("GET", "/api/patrols?status=free&near_lat=43.25&near_lng=76.94", op)
    expect(st == 200 and patrols["items"], "free patrols by distance")
    st, _ = call("POST", f"/api/incidents/{iid}/assign", op, {"patrol_id": patrols["items"][0]["id"]})
    expect(st == 200, "assign patrol")
    st, _ = call("POST", f"/api/incidents/{iid}/messages", op, {"body": "smoke"})
    expect(st == 201, "chat message")
    st, _ = call("PATCH", f"/api/incidents/{iid}/status", op, {"status": "resolved", "note": "smoke done"})
    expect(st == 200, "resolve")
    st, _ = call("POST", f"/api/incidents/{iid}/rate", cit, {"rating": 5})
    expect(st == 200, "citizen rates")

    st, stats = call("GET", "/api/stats/summary", op)
    expect(st == 200 and stats["total"] >= 1, "stats summary")
    st, sysinfo = call("GET", "/api/admin/system", adm)
    expect(st == 200, f"admin system (database={sysinfo.get('database')})")
    st, _ = call("GET", "/api/admin/users", op)
    expect(st == 403, "RBAC: operator cannot access admin")

    # v2.1: жауап уақыты, жылу картасы, патруль қозғалысы, хаттар, құпиясөзді қалпына келтіру, 2FA
    st, rt = call("GET", "/api/stats/response-times", op)
    expect(st == 200 and len(rt["stages"]) == 5, "response-times report")
    st, heat = call("GET", "/api/stats/heatmap", op)
    expect(st == 200 and heat["count"] >= 1, "heatmap points")
    st, pats = call("GET", "/api/patrols", op)
    expect(st == 200 and all("moving" in p for p in pats["items"]), "patrol movement fields")
    st, _ = call("POST", "/api/auth/password/forgot", body={"email": "nurlan@example.kz"})
    expect(st == 200, "password forgot")
    st, mails = call("GET", "/api/admin/emails", adm)
    expect(st == 200 and mails["meta"]["total"] >= 1, "email outbox")
    st, mfa = call("GET", "/api/auth/2fa", op)
    expect(st == 200 and mfa["enabled"] is False, "2fa status")
    print("SMOKE TEST PASSED")


if __name__ == "__main__":
    main()
