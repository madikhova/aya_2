# ---- QAMQOR 2.0: production-образ ----
FROM python:3.13-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    APP_ENV=production \
    PORT=8000

WORKDIR /app

# зависимости ставим отдельным слоем — пересборка кода не перекачивает пакеты
COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app
COPY static ./static
COPY wsgi.py gunicorn.conf.py ./

# непривилегированный пользователь
RUN useradd --create-home --uid 1000 qamqor \
    && mkdir -p /app/instance/uploads /app/logs \
    && chown -R qamqor:qamqor /app
USER qamqor

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/api/health', timeout=4)"

CMD ["gunicorn", "-c", "gunicorn.conf.py", "wsgi:app"]
