"""Аудит журналының хеш-тізбегі: жазбаны жасырын өзгерту немесе өшіру анықталады.

Әр жазба үшін `audit_chain` кестесіне звено қосылады:

    hash_n = HMAC-SHA256(SECRET_KEY, "n | hash_{n-1} | жазбаның барлық өрістері")

* Жазбаның кез келген өрісін өзгертсе → оның хеші сәйкес келмейді («жазба өзгертілген»).
* Жазбаны өшірсе → звено бар, жазба жоқ («жазба өшірілген»).
* Звеноны да өшірсе → келесі звеноның `prev_hash`-і мен реттік нөмірі сәйкес келмейді («тізбек үзілген»).
* Тізбекті айналып жазба қосса → `audit_chain`-де жоқ жаңа жазба («тізбектен тыс жазба»).
* HMAC кілті — SECRET_KEY: дерекқорға ғана қол жеткізген адам тізбекті қайта есептеп «жөндей» алмайды.

Реттік нөмір (`seq`) — PRIMARY KEY: екі процесс бір мезетте жазса, біреуі қайталап көреді,
сондықтан тізбек тармақталмайды.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import logging

from flask import current_app

GENESIS = "0" * 64
FIELDS = ("id", "user_id", "action", "entity", "entity_id", "details", "ip", "created_at")
log = logging.getLogger("qamqor.audit_chain")


def _digest(seq: int, prev_hash: str, row: dict) -> str:
    payload = json.dumps([row.get(f) for f in FIELDS], ensure_ascii=False, separators=(",", ":"))
    key = current_app.config["SECRET_KEY"].encode()
    return hmac.new(key, f"{seq}|{prev_hash}|{payload}".encode(), hashlib.sha256).hexdigest()


def append(db, row: dict) -> None:
    for _ in range(5):
        last = db.one("SELECT seq, hash FROM audit_chain ORDER BY seq DESC LIMIT 1")
        seq = (last["seq"] + 1) if last else 1
        prev = last["hash"] if last else GENESIS
        try:
            db.execute("INSERT INTO audit_chain (seq, log_id, prev_hash, hash) VALUES (?, ?, ?, ?)",
                       (seq, row["id"], prev, _digest(seq, prev, row)))
            return
        except Exception:  # бір мезетте басқа процесс осы seq-ті алды — қайталаймыз
            db.conn.rollback()
    log.error("audit chain append failed for log %s", row["id"])


def verify(db, limit_problems: int = 50) -> dict:
    """Тізбекті басынан аяғына дейін тексереді."""
    rows = db.query(
        "SELECT c.seq, c.log_id, c.prev_hash, c.hash, a.id, a.user_id, a.action, a.entity, a.entity_id, "
        "a.details, a.ip, a.created_at FROM audit_chain c LEFT JOIN audit_logs a ON a.id = c.log_id ORDER BY c.seq")
    problems: list[dict] = []

    def problem(seq, log_id, code, text):
        if len(problems) < limit_problems:
            problems.append({"seq": seq, "log_id": log_id, "code": code, "text": text})

    expected_prev, expected_seq = GENESIS, 1
    for r in rows:
        if r["seq"] != expected_seq or r["prev_hash"] != expected_prev:
            problem(r["seq"], r["log_id"], "chain_broken",
                    f"Тізбек үзілген: №{expected_seq}–№{r['seq'] - 1} звено(лар) өшірілген немесе орны ауысқан")
        if r["id"] is None:
            problem(r["seq"], r["log_id"], "log_deleted", f"Журнал жазбасы #{r['log_id']} өшірілген")
        elif not hmac.compare_digest(_digest(r["seq"], r["prev_hash"], r), r["hash"]):
            problem(r["seq"], r["log_id"], "log_modified", f"Журнал жазбасы #{r['log_id']} өзгертілген")
        expected_prev, expected_seq = r["hash"], r["seq"] + 1

    first_log = rows[0]["log_id"] if rows else None
    legacy = db.scalar("SELECT COUNT(*) AS c FROM audit_logs WHERE id < ?", (first_log,)) if first_log else \
        db.scalar("SELECT COUNT(*) AS c FROM audit_logs")
    if first_log:
        for r in db.query("SELECT a.id FROM audit_logs a LEFT JOIN audit_chain c ON c.log_id = a.id "
                          "WHERE a.id > ? AND c.log_id IS NULL ORDER BY a.id LIMIT ?", (first_log, limit_problems)):
            problem(None, r["id"], "unchained", f"Журнал жазбасы #{r['id']} тізбекті айналып қосылған")
    head = rows[-1] if rows else None
    return {
        "ok": not problems,
        "checked": len(rows),
        "legacy": legacy or 0,  # тізбек енгізілгенге дейінгі ескі жазбалар (қорғалмаған)
        "problems": problems,
        "head": {"seq": head["seq"], "hash": head["hash"][:16], "log_id": head["log_id"]} if head else None,
    }
