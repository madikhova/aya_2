"""Настройки gunicorn.

Один процесс с потоками: in-memory метрики и rate limiter общие для всех запросов,
поэтому Prometheus видит согласованные счётчики. Для горизонтального масштабирования
лимитер и метрики выносятся в Redis / prometheus multiprocess mode (см. docs/ARCHITECTURE.md).
"""
import os

bind = f"0.0.0.0:{os.getenv('PORT', '8000')}"
workers = int(os.getenv("WEB_CONCURRENCY", "1"))
worker_class = "gthread"
threads = int(os.getenv("GUNICORN_THREADS", "8"))
timeout = 60
graceful_timeout = 20
accesslog = None  # access-лог пишет само приложение в JSON (app/monitoring.py)
errorlog = "-"
loglevel = os.getenv("LOG_LEVEL", "info").lower()
