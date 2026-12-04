"""Логирование (JSON в stdout + файл с ротацией), трассировка запросов, метрики Prometheus, аудит."""
import json
import logging
import os
import sys
import threading
import time
import uuid
from collections import defaultdict
from logging.handlers import RotatingFileHandler

from flask import Flask, g, request

START_TIME = time.time()
log = logging.getLogger("qamqor.request")


class JsonFormatter(logging.Formatter):
    RESERVED = set(logging.LogRecord("", 0, "", 0, "", (), None).__dict__) | {"message", "asctime"}

    def format(self, record: logging.LogRecord) -> str:
        data = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S"),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        for k, v in record.__dict__.items():
            if k not in self.RESERVED and not k.startswith("_"):
                data[k] = v
        if record.exc_info:
            data["exc"] = self.formatException(record.exc_info)
        return json.dumps(data, ensure_ascii=False, default=str)


def setup_logging(app: Flask):
    root = logging.getLogger("qamqor")
    root.setLevel(app.config["LOG_LEVEL"])
    root.handlers.clear()
    fmt = JsonFormatter()
    stream = logging.StreamHandler(sys.stdout)
    stream.setFormatter(fmt)
    root.addHandler(stream)
    if not app.config["TESTING"]:
        os.makedirs(app.config["LOG_DIR"], exist_ok=True)
        fh = RotatingFileHandler(os.path.join(app.config["LOG_DIR"], "app.log"),
                                 maxBytes=5 * 1024 * 1024, backupCount=5, encoding="utf-8")
        fh.setFormatter(fmt)
        root.addHandler(fh)
    else:
        root.setLevel("WARNING")
    root.propagate = False


class Metrics:
    """Минимальный сборщик метрик в формате Prometheus (без внешних зависимостей)."""

    BUCKETS = (0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5)

    def __init__(self):
        self.lock = threading.Lock()
        self.requests = defaultdict(int)  # (method, endpoint, status) -> count
        self.latency_sum = defaultdict(float)
        self.latency_count = defaultdict(int)
        self.latency_buckets = defaultdict(lambda: [0] * len(self.BUCKETS))
        self.events = defaultdict(int)  # бизнес-события: login_failed, incident_created ...

    def observe(self, method, endpoint, status, seconds):
        with self.lock:
            self.requests[(method, endpoint, status)] += 1
            self.latency_sum[endpoint] += seconds
            self.latency_count[endpoint] += 1
            b = self.latency_buckets[endpoint]
            for i, edge in enumerate(self.BUCKETS):
                if seconds <= edge:
                    b[i] += 1

    def inc(self, event: str):
        with self.lock:
            self.events[event] += 1

    def render(self, extra_gauges: dict[str, dict] | None = None) -> str:
        lines = [
            "# HELP qamqor_uptime_seconds Process uptime",
            "# TYPE qamqor_uptime_seconds gauge",
            f"qamqor_uptime_seconds {time.time() - START_TIME:.0f}",
            "# HELP qamqor_http_requests_total HTTP requests",
            "# TYPE qamqor_http_requests_total counter",
        ]
        with self.lock:
            for (m, e, s), c in sorted(self.requests.items()):
                lines.append(f'qamqor_http_requests_total{{method="{m}",endpoint="{e}",status="{s}"}} {c}')
            lines += ["# HELP qamqor_http_request_duration_seconds Request latency",
                      "# TYPE qamqor_http_request_duration_seconds histogram"]
            for e in sorted(self.latency_count):
                for edge, cnt in zip(self.BUCKETS, self.latency_buckets[e], strict=True):
                    lines.append(f'qamqor_http_request_duration_seconds_bucket{{endpoint="{e}",le="{edge}"}} {cnt}')
                lines.append(f'qamqor_http_request_duration_seconds_bucket{{endpoint="{e}",le="+Inf"}} {self.latency_count[e]}')
                lines.append(f'qamqor_http_request_duration_seconds_sum{{endpoint="{e}"}} {self.latency_sum[e]:.4f}')
                lines.append(f'qamqor_http_request_duration_seconds_count{{endpoint="{e}"}} {self.latency_count[e]}')
            lines += ["# HELP qamqor_events_total Business events", "# TYPE qamqor_events_total counter"]
            for ev, c in sorted(self.events.items()):
                lines.append(f'qamqor_events_total{{event="{ev}"}} {c}')
        for name, series in (extra_gauges or {}).items():
            lines += [f"# TYPE {name} gauge"]
            for label, val in series.items():
                lines.append(f'{name}{{status="{label}"}} {val}')
        return "\n".join(lines) + "\n"

    def snapshot(self) -> dict:
        with self.lock:
            total = sum(self.requests.values())
            errors = sum(c for (_, _, s), c in self.requests.items() if s >= 500)
            client_err = sum(c for (_, _, s), c in self.requests.items() if 400 <= s < 500)
            lat_sum = sum(self.latency_sum.values())
            lat_cnt = sum(self.latency_count.values())
            return {
                "uptime_seconds": int(time.time() - START_TIME),
                "requests_total": total,
                "errors_5xx": errors,
                "errors_4xx": client_err,
                "avg_latency_ms": round(lat_sum / lat_cnt * 1000, 2) if lat_cnt else 0,
                "events": dict(self.events),
            }


metrics = Metrics()


def init_request_tracing(app: Flask):
    @app.before_request
    def _start():
        g.request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:16]
        g.t0 = time.perf_counter()

    @app.after_request
    def _finish(response):
        dt = time.perf_counter() - g.get("t0", time.perf_counter())
        endpoint = request.url_rule.rule if request.url_rule else "unmatched"
        response.headers["X-Request-ID"] = g.get("request_id", "")
        if request.path.startswith("/api/"):
            metrics.observe(request.method, endpoint, response.status_code, dt)
            user = g.get("user")
            level = logging.WARNING if response.status_code >= 500 else logging.INFO
            log.log(level, "request", extra={
                "request_id": g.get("request_id"), "method": request.method, "path": request.path,
                "status": response.status_code, "duration_ms": round(dt * 1000, 1),
                "user_id": user["id"] if user else None, "ip": request.remote_addr,
            })
        return response


def audit(action: str, entity: str | None = None, entity_id: int | None = None, details: str | None = None,
          user_id: int | None = None) -> int:
    """Записывает действие пользователя в журнал аудита (audit_logs) и добавляет звено в хеш-цепочку."""
    from .audit_chain import append
    from .db import get_db, utcnow
    from .security import client_ip

    user = g.get("user")
    row = {
        "user_id": user_id if user_id is not None else (user["id"] if user else None),
        "action": action, "entity": entity, "entity_id": entity_id,
        "details": (details or "")[:500], "ip": client_ip(), "created_at": utcnow(),
    }
    db = get_db()
    row["id"] = db.insert("audit_logs", row)
    append(db, row)
    metrics.inc(action)
    return row["id"]
