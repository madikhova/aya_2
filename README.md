# QAMQOR 2.0

**Қауіпсіз қоғам – бірлескен жауапкершілік.** Веб-система, через которую граждане сообщают в полицию о происшествиях, оператор 102 принимает и распределяет вызовы, патрули получают задания и отчитываются с места, а администратор управляет справочниками, пользователями и следит за состоянием системы.

| Роль | Что может |
|---|---|
| **Азамат** (гражданин) | регистрация, подача обращения с геоточкой и фото/видео/аудио, звонок «102» и WhatsApp с готовым текстом, отслеживание статуса, чат с оператором, отзыв обращения, оценка работы |
| **102 Оператор** | лента вызовов с поиском, фильтрами, сортировкой и пагинацией и звуковым сигналом; карта вызовов и патрулей; приём/отклонение; назначение ближайшего свободного патруля; приоритет; чат и звонок/WhatsApp гражданину; камеры в режиме live с контролем доступа; статистика и выгрузка CSV |
| **Патруль** | свои задания с мгновенным уведомлением, статусы «жолда → оқиға орнында → аяқталды», навигация (Google Maps/2GIS), загрузка материалов с места, передача геопозиции, камеры |
| **Әкімші** (администратор) | всё, что у оператора, плюс пользователи и роли, патрули, типы происшествий, камеры, журнал аудита, мониторинг системы |

## Стек

- **Backend:** Python 3.12, Flask 3, pydantic 2 (валидация), PyJWT, werkzeug scrypt (хеширование паролей)
- **БД:** PostgreSQL 16 (production / docker-compose), SQLite (разработка и тесты); единый слой доступа `app/db.py`
- **Frontend:** SPA на чистом JavaScript (ES-модули, без сборки), Leaflet + OpenStreetMap, собственные SVG-графики; адаптивная вёрстка (боковое меню на десктопе, нижняя навигация на телефоне)
- **DevOps:** Docker, docker-compose, GitHub Actions (lint → тесты → PostgreSQL smoke + k6 → образ в GHCR → деплой на Render), Prometheus + Grafana, k6

## Быстрый старт (локально, 2 минуты)

```bash
git clone <repo> qamqor && cd qamqor
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python wsgi.py                                          # http://localhost:5000
```

При первом запуске создаётся SQLite-база `instance/qamqor.db` с демо-данными (64 обращения за 30 дней, 4 патруля, 6 камер). Чтобы пересоздать демо-данные, остановите сервер и удалите этот файл.

Каждую роль можно открыть **в отдельной вкладке одного браузера** (гражданин, оператор и патруль работают одновременно). Если вкладка открылась под уже вошедшей ролью — кнопка «Басқа рөлмен кіру».

Кнопки «102» и «WhatsApp» ведут на номер из переменной `EMERGENCY_PHONE` (по умолчанию демо-номер `+77021472239`).

**Демо-аккаунты** (пароль у всех `Qamqor2026`, на странице входа есть кнопки быстрого заполнения):

| Роль | Email |
|---|---|
| Азамат | `citizen@qamqor.kz`, `nurlan@example.kz` |
| 102 Оператор | `operator@qamqor.kz` |
| Патруль | `patrol12@qamqor.kz` (Патруль №12 — свободен в демо-данных), `patrol3@`, `patrol7@`, `patrol9@qamqor.kz` |
| Әкімші | `admin@qamqor.kz` |

## Запуск в Docker (приложение + PostgreSQL + Prometheus + Grafana)

```bash
cp .env.example .env          # поменяйте SECRET_KEY и пароли
docker compose up -d --build
```

- приложение — http://localhost:8000
- Prometheus — http://localhost:9090 (правила алертов: `monitoring/alerts.yml`)
- Grafana — http://localhost:3000 (`admin` / `GRAFANA_PASSWORD`), дашборд «QAMQOR 2.0 — мониторинг» подключается автоматически

## Тесты

```bash
pytest                                  # 118 тестов: unit + integration
pytest --cov=app --cov-report=term      # с покрытием
python scripts/smoke_test.py http://localhost:5000   # смоук против запущенного сервера
k6 run loadtest/k6.js                   # нагрузочный тест (PROFILE=smoke|load|stress)
```

Подробно — [docs/TESTING.md](docs/TESTING.md).

## Структура проекта

```
qamqor/
├── app/                      # backend
│   ├── __init__.py           # фабрика приложения, CLI create-admin
│   ├── config.py             # конфигурация из переменных окружения
│   ├── db.py                 # схема БД и слой доступа (SQLite / PostgreSQL)
│   ├── models.py             # ORM-модели (сущности) — Data Mapper
│   ├── security.py           # scrypt, JWT, CSRF, роли, rate limit, заголовки, очистка ввода
│   ├── validation.py         # pydantic-схемы всех входных данных
│   ├── listing.py            # пагинация, сортировка по белому списку, поиск
│   ├── monitoring.py         # JSON-логи, X-Request-ID, метрики Prometheus, аудит
│   ├── errors.py             # единый формат ошибок
│   ├── seed.py               # справочники и демо-данные
│   └── routes/               # REST API: auth, incidents, patrols, admin, stats
├── static/                   # frontend (SPA)
│   ├── index.html, css/app.css, img/logo.svg, img/hero.jpg
│   └── js/  api.js · ui.js · store.js · app.js · views/*.js (cctv.js — видеонаблюдение)
├── tests/  unit/ · integration/
├── loadtest/k6.js            # нагрузочный тест
├── monitoring/               # prometheus.yml, alerts.yml, grafana (datasource + dashboard)
├── scripts/smoke_test.py
├── docs/                     # API, архитектура, деплой, руководство пользователя, план, тесты
├── .github/workflows/ci.yml  # CI/CD
├── Dockerfile · docker-compose.yml · gunicorn.conf.py · render.yaml · Procfile
└── requirements.txt · requirements-dev.txt · pyproject.toml · .env.example
```

## Документация

| Документ | Содержание |
|---|---|
| [docs/API.md](docs/API.md) | все эндпоинты REST API, параметры, коды ответов, примеры |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | архитектура, схема БД, жизненный цикл обращения, безопасность, логирование и мониторинг |
| [docs/DEPLOY.md](docs/DEPLOY.md) | установка, переменные окружения, деплой на Render, мониторинг в облаке |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | руководство пользователя для каждой роли |
| [docs/TESTING.md](docs/TESTING.md) | стратегия тестирования, нагрузочное тестирование |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | цели, объём, роли в команде, план по неделям, ветвление и стиль кода |

## Соответствие требованиям

| Требование | Где реализовано |
|---|---|
| Регистрация, вход, выход | `app/routes/auth.py`, `static/js/views/auth.js`; отзыв токена при выходе |
| Роли | 4 роли, декоратор `roles_required`, видимость данных по роли (`scope_where`) |
| Ключевой функционал | обращения, статусы, назначение патруля по расстоянию, чат, вложения, оценка, карта, камеры |
| Админ-панель | `static/js/views/admin.js` — пользователи, патрули, типы, камеры, аудит, мониторинг |
| Адаптивный UI | `static/css/app.css` (mobile-first, таблицы превращаются в карточки на телефоне) |
| БД и ORM | 10 таблиц, индексы, внешние ключи — `app/db.py`; ORM-сущности — `app/models.py` |
| REST API | `/api/...`, JSON, корректные коды 200/201/204/400/401/403/404/409/413/415/422/429 |
| Валидация и ошибки | клиент: `buildForm` в `ui.js`; сервер: pydantic + единый формат ошибок |
| Поиск и фильтрация | обращения, пользователи, патрули, камеры, аудит |
| Сортировка и пагинация | `app/listing.py`, сортировка только по белому списку |
| Логирование и мониторинг | JSON-логи, аудит в БД, `/api/metrics`, `/api/health`, Grafana, алерты |
| Тесты | 118 pytest-тестов, смоук против PostgreSQL в CI, k6 |
| Безопасность | scrypt, очистка ввода, параметризованные запросы, CSP, CSRF, rate limit, проверка файлов по сигнатуре |
| Деплой | `render.yaml` + deploy hook из CI |
| Docker | `Dockerfile`, `docker-compose.yml` |
| CI/CD | `.github/workflows/ci.yml` |
| Нагрузочное тестирование | `loadtest/k6.js` (smoke / load / stress) |
