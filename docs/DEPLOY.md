# Установка и развёртывание

## 1. Требования

- Python 3.11+ (рекомендуется 3.12)
- Для контейнеров: Docker 24+ с `docker compose`
- Для нагрузочного теста: [k6](https://k6.io/docs/get-started/installation/) или Docker

## 2. Локальная разработка

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python wsgi.py                       # http://localhost:5000, SQLite + демо-данные
```

Переменные окружения задаются в shell (файл `.env` приложение само не читает — его использует `docker compose`):

```bash
export SECRET_KEY=$(python -c "import secrets;print(secrets.token_hex(32))")
export DATABASE_URL=postgresql://qamqor:pass@localhost:5432/qamqor   # если нужен PostgreSQL
FLASK_DEBUG=1 python wsgi.py
```

Создать администратора вручную:

```bash
flask --app wsgi create-admin admin@example.kz "Аты Жөні"     # пароль спросит интерактивно
```

### Переменные окружения

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `APP_ENV` | `development` | `production` включает обязательный `SECRET_KEY` и `Secure`-cookie |
| `SECRET_KEY` | случайный при старте | подпись JWT. **В production обязателен**, ≥ 32 символов |
| `DATABASE_URL` | `sqlite:///instance/qamqor.db` | `postgresql://...` или `postgres://...` |
| `COOKIE_SECURE` | `true` в production | ставить cookie только по HTTPS |
| `SEED_DEMO` | `true` | заполнить пустую БД демо-данными |
| `JWT_TTL_MINUTES` | `480` | срок жизни сессии |
| `MAX_UPLOAD_MB` | `10` | максимальный размер файла |
| `LOGIN_RATE_LIMIT` | `10` | попыток входа в минуту с одного IP |
| `UPLOAD_DIR`, `LOG_DIR` | `instance/uploads`, `logs` | каталоги файлов и логов |
| `LOG_LEVEL` | `INFO` | уровень логирования |
| `METRICS_TOKEN` | — | если задан, `/api/metrics` требует `Authorization: Bearer <token>` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | — | создать администратора при старте, если его нет |
| `EMERGENCY_PHONE` | `+77021472239` | номер, на который звонит кнопка «102» (демо) |
| `WHATSAPP_PHONE` | = `EMERGENCY_PHONE` | номер для кнопок «WhatsApp» |
| `WEB_CONCURRENCY`, `GUNICORN_THREADS` | `1`, `8` | процессы и потоки gunicorn |

Схема БД создаётся автоматически при старте (`CREATE TABLE IF NOT EXISTS`).

**База данных.** Локально это файл `instance/qamqor.db` (SQLite) — его можно открыть программой [DB Browser for SQLite](https://sqlitebrowser.org/) и показать таблицы на защите. В Docker и на Render используется PostgreSQL. Чтобы пересоздать демо-данные, остановите сервер и удалите `instance/qamqor.db` — при следующем запуске база создастся заново.

## 3. Docker Compose

```bash
cp .env.example .env     # обязательно смените SECRET_KEY, POSTGRES_PASSWORD, GRAFANA_PASSWORD
docker compose up -d --build
docker compose ps        # app должен быть healthy
docker compose logs -f app
```

| Сервис | Адрес | Назначение |
|---|---|---|
| app | http://localhost:8000 | приложение (gunicorn) |
| db | — | PostgreSQL 16, том `pgdata` |
| prometheus | http://localhost:9090 | сбор метрик каждые 15 с, алерты |
| grafana | http://localhost:3000 | дашборд «QAMQOR 2.0 — мониторинг» |

Если меняете `METRICS_TOKEN` в `.env`, поменяйте `credentials` в `monitoring/prometheus.yml`.

Остановить: `docker compose down` (данные сохраняются в томах), полностью очистить: `docker compose down -v`.

## 4. Деплой на Render (рекомендуется)

1. Залейте репозиторий на GitHub.
2. Render → **New → Blueprint** → выберите репозиторий. Render прочитает `render.yaml` и создаст:
   - веб-сервис `qamqor` из `Dockerfile` с health-check `/api/health`;
   - бесплатную базу PostgreSQL `qamqor-db`, её строка подключения попадёт в `DATABASE_URL`;
   - случайные `SECRET_KEY` и `METRICS_TOKEN`.
3. Дождитесь первого деплоя и откройте `https://<имя>.onrender.com`.
4. Подключите автодеплой из CI:
   - Render → сервис → **Settings → Deploy Hook** → скопируйте URL;
   - GitHub → **Settings → Secrets and variables → Actions**:
     - секрет `RENDER_DEPLOY_HOOK_URL` = URL хука;
     - переменная `APP_URL` = `https://<имя>.onrender.com`.
   Теперь каждый пуш в `main` → тесты → сборка образа → деплой → проверка `/api/health`.
5. После защиты проекта поставьте `SEED_DEMO=false` и создайте администратора через `ADMIN_EMAIL`/`ADMIN_PASSWORD`.

Особенности бесплатного плана Render: сервис засыпает после 15 минут без запросов (первый запрос ~30–60 с), диск эфемерный — загруженные файлы пропадают при передеплое (для постоянного хранения — Render Disk или S3), бесплатная БД удаляется через 30 дней.

### Альтернативы

- **Heroku:** `Procfile` уже есть. `heroku create`, `heroku addons:create heroku-postgresql`, `heroku config:set SECRET_KEY=... APP_ENV=production`, `git push heroku main`.
- **Любой VPS / AWS EC2 / Azure VM:** `docker compose up -d` + Nginx/Caddy перед портом 8000 для HTTPS. Образ также публикуется CI в `ghcr.io/<owner>/qamqor:latest`.

## 5. Мониторинг облачного деплоя

Render не даёт поднять Prometheus рядом, поэтому есть два варианта:

1. **Локальный Prometheus скрейпит облако.** В `monitoring/prometheus.yml` раскомментируйте job `qamqor-render`, укажите домен и `METRICS_TOKEN` из Render, запустите `docker compose up -d prometheus grafana`.
2. **Grafana Cloud (бесплатно).** Создайте стек, добавьте интеграцию «Prometheus metrics endpoint» с адресом `https://<имя>.onrender.com/api/metrics` и Bearer-токеном, импортируйте `monitoring/grafana/dashboards/qamqor.json`.

Логи — Render → сервис → **Logs** (JSON-строки, фильтр по `request_id`). Внешняя проверка доступности — UptimeRobot на `/api/health`.

## 6. CI/CD (GitHub Actions)

`.github/workflows/ci.yml`:

```mermaid
flowchart LR
  push[push / PR] --> lint[Lint<br/>ruff + JS]
  push --> test[pytest<br/>coverage]
  test --> pg[PostgreSQL smoke<br/>+ k6 load]
  lint --> docker[Docker build<br/>push в GHCR]
  test --> docker
  docker --> deploy[Deploy на Render<br/>только main]
  pg --> deploy
  deploy --> health[Проверка /api/health]
```

Артефакты прогона: `coverage.xml`, `junit.xml`, `k6-summary.json`, `app.log`.
