# Архитектура QAMQOR 2.0

## Общая схема

```mermaid
flowchart LR
  subgraph Клиенты
    C[Азамат<br/>телефон/ПК]
    O[Оператор 102]
    P[Патруль<br/>телефон]
    A[Әкімші]
  end
  C & O & P & A -->|HTTPS, SPA + REST JSON| W[Flask + gunicorn]
  W --> DB[(PostgreSQL)]
  W --> FS[[Файлы вложений]]
  W -->|stdout JSON-логи| L[Логи платформы]
  PR[Prometheus] -->|/api/metrics| W
  G[Grafana] --> PR
  W -.->|тайлы карты в браузере| OSM[OpenStreetMap]
```

Одно приложение отдаёт и SPA (`/`, `/static/*`), и REST API (`/api/*`). Фронтенд и бэкенд общаются только через API, поэтому мобильное приложение может использовать тот же API с Bearer-токеном.

### Слои бэкенда

```
routes/*.py      HTTP: разбор запроса, проверка роли, вызов валидации, формирование ответа
validation.py    pydantic-схемы: типы, диапазоны, форматы, очистка строк, запрет лишних полей
listing.py       пагинация, сортировка по белому списку, построение WHERE
security.py      пароли, JWT, CSRF, роли, rate limit, заголовки безопасности
db.py            схема и доступ к данным: SQLite ↔ PostgreSQL, только параметризованные запросы
monitoring.py    JSON-логи, request id, метрики, аудит
```

**ORM-модели (`app/models.py`).** Каждая таблица описана классом-сущностью (`User`, `IncidentType`, `Patrol`, `Incident`, `IncidentEvent`, `Message`, `Attachment`, `Camera`, `AuditLog`) с типизированными полями. Базовый класс `Model` реализует шаблон Data Mapper: `get`, `find`, `first`, `count`, `save` (INSERT или UPDATE), `update`, `delete`, `to_dict`. Имена колонок берутся только из описания класса (неизвестное поле → исключение), значения — параметрами. CRUD справочников (типы происшествий, камеры) работает через модели; тест `test_models_match_schema` проверяет, что поля каждой модели совпадают с колонками таблицы.

Сложные выборки списков (JOIN нескольких таблиц, поиск, счётчики сообщений) написаны отдельными параметризованными запросами в `routes/` — так один запрос отдаёт страницу списка целиком, без проблемы N+1. Слой `Database` (`db.py`) скрывает различия SQLite и PostgreSQL.

## Схема базы данных

```mermaid
erDiagram
  users ||--o{ incidents : "подаёт (citizen_id)"
  users ||--o{ incidents : "обрабатывает (operator_id)"
  users ||--o| patrols : "закреплён (user_id)"
  incident_types ||--o{ incidents : type_id
  patrols ||--o{ incidents : patrol_id
  incidents ||--o{ incident_events : история
  incidents ||--o{ messages : чат
  incidents ||--o{ attachments : файлы
  users ||--o{ messages : sender_id
  users ||--o{ attachments : uploader_id
  users ||--o{ audit_logs : user_id

  users {
    int id PK
    text full_name
    text email UK
    text phone
    text password_hash
    text role
    int is_active
    text search_text
    text created_at
    text last_login_at
  }
  incident_types {
    int id PK
    text code UK
    text name_kk
    text name_ru
    text icon
    text default_priority
    int is_active
  }
  patrols {
    int id PK
    text call_sign UK
    text district
    int user_id FK
    text status
    float lat
    float lng
    text updated_at
  }
  incidents {
    int id PK
    int citizen_id FK
    int type_id FK
    text address
    text district
    float lat
    float lng
    text description
    text status
    text priority
    int operator_id FK
    int patrol_id FK
    int rating
    text feedback
    text search_text
    text created_at
    text updated_at
    text closed_at
  }
  incident_events {
    int id PK
    int incident_id FK
    text status
    text note
    int actor_id FK
    text created_at
  }
  messages {
    int id PK
    int incident_id FK
    int sender_id FK
    text body
    text created_at
  }
  attachments {
    int id PK
    int incident_id FK
    int uploader_id FK
    text original_name
    text stored_name
    text mime
    int size
    text kind
    text note
    text created_at
  }
  cameras {
    int id PK
    text code UK
    text address
    float lat
    float lng
    text stream_url
    int is_active
  }
  audit_logs {
    int id PK
    int user_id
    text action
    text entity
    int entity_id
    text details
    text ip
    text created_at
  }
  revoked_tokens {
    text jti PK
    text expires_at
  }
```

Решения:
- **Время** хранится строкой ISO-8601 UTC (`2026-11-27T09:10:00Z`) — сортируется лексикографически и одинаково ведёт себя в обеих СУБД.
- **`search_text`** — денормализованная строка в нижнем регистре (номер, адрес, описание, тип, ФИО, телефон). Поиск по ней работает с кириллицей и казахскими буквами одинаково в SQLite и PostgreSQL и обходится одним `LIKE` без JOIN-ов.
- **Индексы**: `incidents(status)`, `incidents(created_at)`, `incidents(citizen_id)`, `incident_events(incident_id)`, `messages(incident_id)`, `audit_logs(created_at)` + уникальные индексы на email, коды и позывные.
- **История статусов** — отдельная таблица `incident_events`: по ней строится таймлайн для гражданина и считается среднее время прибытия.

## Жизненный цикл обращения

```mermaid
stateDiagram-v2
  [*] --> new: гражданин / оператор создаёт
  new --> accepted: оператор
  new --> rejected: оператор
  new --> cancelled: гражданин
  accepted --> assigned: оператор назначает патруль
  accepted --> rejected
  accepted --> cancelled: гражданин
  assigned --> accepted: снять патруль
  assigned --> en_route: патруль
  en_route --> on_scene: патруль
  on_scene --> resolved: патруль / оператор
  new --> resolved: оператор (решено по телефону)
  accepted --> resolved
  assigned --> resolved
  en_route --> resolved
  resolved --> [*]
  rejected --> [*]
  cancelled --> [*]
```

Переходы заданы таблицей `TRANSITIONS` в `routes/incidents.py`; сервер возвращает в карточке `allowed_transitions`, и интерфейс показывает только допустимые кнопки. Назначение патруля помечает его `busy`, закрытие обращения — снова `free`.

Выбор патруля: оператор получает список, отсортированный так: сначала свободные, затем по расстоянию (формула гаверсинуса) от точки происшествия; ETA считается при средней скорости 30 км/ч.

## Безопасность

| Угроза | Защита |
|---|---|
| Утечка паролей | scrypt с солью (`werkzeug.security`); хеш никогда не возвращается API |
| Подбор пароля | rate limit на вход (10/мин на IP) и регистрацию; одинаковое сообщение для «нет пользователя» и «неверный пароль»; неудачные входы в аудите и метриках, алерт в Prometheus |
| SQL-инъекции | только параметризованные запросы; сортировка — белый список; спецсимволы `LIKE` экранируются; числовые параметры проверяются |
| XSS | (1) сервер вырезает HTML-теги и управляющие символы из всех строк (`sanitize_text`); (2) фронтенд выводит данные только через `textContent`/`createTextNode`, всплывающие окна карты строятся из DOM-узлов; (3) заголовок `Content-Security-Policy` запрещает inline-скрипты |
| CSRF | cookie `SameSite=Lax` + double-submit токен: CSRF-токен зашит в JWT и сравнивается с заголовком `X-CSRF-Token` через `hmac.compare_digest` |
| Кража сессии | JWT в `HttpOnly` cookie (`Secure` в production), отдельная cookie на каждую роль, отзыв при выходе (`revoked_tokens`), срок жизни 8 ч |
| Доступ к камерам | просмотр только для operator/admin/patrol, неактивные камеры — только админу; каждое открытие камеры фиксируется в аудите (`camera_viewed`) |
| Доступ к чужим данным | все выборки обращений проходят через `scope_where` по роли; чужое обращение → 404 |
| Повышение привилегий | при регистрации роль всегда `citizen`, лишние поля запрещены (`extra="forbid"`); админ не может понизить или заблокировать себя |
| Опасные файлы | белый список расширений + проверка сигнатуры содержимого, случайное имя на диске, лимит размера, `nosniff`, неизображения отдаются как attachment |
| CSV-инъекции | ячейки, начинающиеся с `= + - @`, экранируются |
| Clickjacking и др. | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, HSTS за HTTPS |
| Секреты | только из переменных окружения; без `SECRET_KEY` production не стартует; контейнер работает от непривилегированного пользователя |

## Логирование и мониторинг

- **Логи приложения** — JSON в stdout (их собирает Render/Docker) и в `logs/app.log` с ротацией (5 × 5 МБ). Каждая строка запроса содержит `request_id`, метод, путь, статус, длительность, `user_id`, IP. `X-Request-ID` возвращается клиенту, поэтому ошибку пользователя можно найти в логах. Формат совместим с ELK/Loki.
- **Аудит** — таблица `audit_logs`: входы (успешные и нет), выходы, создание и смена статусов обращений, загрузки, изменения пользователей, патрулей, справочников, экспорт отчётов. Просматривается в админ-панели с фильтрами.
- **Метрики** — `/api/metrics` (Prometheus): запросы по эндпоинтам и кодам, гистограмма задержек, бизнес-события, обращения по статусам, аптайм.
- **Health-check** — `/api/health` проверяет БД; используется Docker `HEALTHCHECK`, Render и CI.
- **Grafana** — готовый дашборд (`monitoring/grafana/dashboards/qamqor.json`): RPS, p50/p95/p99, ошибки 5xx, коды ответов, обращения по статусам, бизнес-события.
- **Алерты** (`monitoring/alerts.yml`): сервис недоступен, 5xx > 5%, p95 > 1 с, всплеск неудачных входов, > 20 необработанных обращений.
- **В интерфейсе** — страница «Жүйе мониторингі» для администратора.

## Ограничения и масштабирование

- Метрики и rate limiter хранятся в памяти процесса, поэтому gunicorn запускается одним процессом с 8 потоками. Для нескольких инстансов лимитер переносится в Redis, а метрики — в `prometheus_client` с multiprocess-режимом.
- Вложения хранятся на диске контейнера. На Render free-плане диск эфемерный: для эксплуатации нужен Render Disk или S3-совместимое хранилище.
- Обновления (новые вызовы, чат) приходят опросом каждые 4–15 секунд. Следующий шаг — WebSocket/SSE.
- Видеопотоки камер — демо: каждая камера показывает свой ракурс реального ночного кадра Алматы (`static/img/hero.jpg`) с обработкой «как у CCTV» на `<canvas>`: медленное PTZ-панорамирование, движущиеся огни машин, мигалка патрульной машины, ночной ИК-режим, зерно, помехи, экранная подпись NVR. Если в `stream_url` указан видеофайл (`https://…/*.mp4|webm`), проигрывается настоящее видео (CSP: `media-src 'self' https:`).
- Кнопки «102» и «WhatsApp» ведут на демо-номер из `EMERGENCY_PHONE` / `WHATSAPP_PHONE` (ссылки `tel:` и `wa.me`). Реальная интеграция с колл-центром 102 и WhatsApp Business API не входит в учебный проект.
