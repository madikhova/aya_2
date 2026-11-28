# REST API — QAMQOR 2.0

Базовый путь: `/api`. Формат — JSON (UTF-8), кроме загрузки файлов (`multipart/form-data`) и CSV-экспорта.

## Аутентификация

Поддерживаются два способа:

| Способ | Для кого | Как |
|---|---|---|
| **Cookie** | браузер (SPA) | после входа сервер ставит `qamqor_access` (HttpOnly, SameSite=Lax) и `qamqor_csrf`. Для POST/PATCH/DELETE нужен заголовок `X-CSRF-Token` со значением `qamqor_csrf` |
| **Bearer** | мобильные клиенты, скрипты, тесты | `Authorization: Bearer <access_token>` из ответа `/auth/login`. CSRF не нужен |

Токен — JWT (HS256), срок жизни `JWT_TTL_MINUTES` (по умолчанию 8 ч). Выход вносит `jti` токена в чёрный список.

**Несколько ролей в одном браузере.** Для каждой роли сервер ставит свои cookie: `qamqor_access_<role>` (HttpOnly) и `qamqor_csrf_<role>`, а также `qamqor_role` — роль последнего входа. Вкладка сообщает свою роль заголовком `X-Session-Role: operator` (значение `none` — «без сессии»). Поэтому вкладки гражданина, оператора и патруля в одном браузере работают одновременно, а выход в одной не завершает другие. CSRF-токен привязан к JWT конкретной роли.

## Формат ошибок

```json
{ "error": { "code": "validation_error", "message": "Деректер дұрыс толтырылмаған",
             "details": [ { "field": "email", "message": "Электрондық пошта форматы қате" } ] } }
```

| Код HTTP | `code` | Когда |
|---|---|---|
| 400 | `bad_request` | неверные параметры запроса (сортировка, страница, дата) |
| 401 | `unauthorized`, `invalid_token`, `token_expired`, `token_revoked`, `invalid_credentials` | нет или недействительна сессия |
| 403 | `forbidden`, `csrf_failed`, `account_disabled` | нет прав / CSRF / заблокирован |
| 404 | `not_found` | нет объекта **или** он чужой (факт существования не раскрывается) |
| 409 | `invalid_transition`, `patrol_busy`, `email_taken`, `duplicate`, `in_use`, `already_rated` | конфликт состояния |
| 413 | `request_entity_too_large` | файл больше `MAX_UPLOAD_MB` |
| 415 | `unsupported_file` | тип файла запрещён или содержимое не совпадает с расширением |
| 422 | `validation_error` | тело запроса не прошло валидацию (`details` — по полям) |
| 429 | `too_many_requests`, `too_many_open` | лимит попыток входа / 5 открытых обращений у гражданина |
| 500 | `internal_error` | внутренняя ошибка (детали только в логах) |

Каждый ответ содержит `X-Request-ID` — по нему запрос находится в логах.

## Списки: поиск, фильтры, сортировка, пагинация

Общие параметры для списков: `page` (≥1), `per_page` (1–100), `sort`, `order` (`asc`|`desc`), `q` (поиск).
Ответ:

```json
{ "items": [ ... ],
  "meta": { "page": 2, "per_page": 20, "total": 64, "pages": 4, "sort": "created_at", "order": "desc" } }
```

`sort` принимает только перечисленные для эндпоинта поля, иначе 400.

---

## Auth

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| POST | `/auth/register` | все | регистрация гражданина. Тело: `full_name`, `email`, `password`, `phone?`. → 201 `{user, access_token, csrf_token}` |
| POST | `/auth/login` | все | `email`, `password` → 200 `{user, access_token, csrf_token}`. Лимит `LOGIN_RATE_LIMIT`/мин на IP |
| POST | `/auth/logout` | авторизованные | отзывает токен, очищает cookie |
| GET | `/auth/me` | авторизованные | текущий пользователь (+ `patrol` для роли patrol) |
| PATCH | `/auth/me` | авторизованные | `full_name?`, `phone?`, `current_password` + `new_password` для смены пароля |

Правила: email — корректный формат; пароль — ≥ 8 символов, буквы и цифры; телефон нормализуется к `+7XXXXXXXXXX`. Лишние поля (например, `role`) отклоняются с 422.

```bash
curl -s -X POST localhost:5000/api/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"operator@qamqor.kz","password":"Qamqor2026"}'
```

## Обращения (incidents)

Статусы: `new` → `accepted` → `assigned` → `en_route` → `on_scene` → `resolved`; а также `rejected`, `cancelled`.
Приоритеты: `low`, `medium`, `high`, `critical`. Номер для людей: `number = id + 10000`.

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/incidents` | все роли | список. Гражданин видит свои, патруль — назначенные ему, оператор/админ — все |
| GET | `/incidents/counts` | все роли | количество по статусам + `all` |
| GET | `/incidents/{id}` | по видимости | карточка + `events` (история), `attachments`, `allowed_transitions` |
| POST | `/incidents` | citizen, operator, admin | создать. Тело: `type_id`, `address`, `description`, `district?`, `lat?`, `lng?` → 201 |
| PATCH | `/incidents/{id}/status` | operator, admin, patrol | `status`, `note?`. Допустимые переходы — ниже |
| PATCH | `/incidents/{id}/priority` | operator, admin | `priority` |
| POST | `/incidents/{id}/assign` | operator, admin | `patrol_id` — назначить/сменить патруль (патруль должен быть `free`) |
| POST | `/incidents/{id}/cancel` | citizen | отозвать своё обращение (`new`/`accepted`) |
| POST | `/incidents/{id}/rate` | citizen | `rating` 1–5, `feedback?` — только `resolved`, один раз |
| GET | `/incidents/{id}/messages?since_id=` | по видимости | чат (до 200 сообщений после `since_id`) |
| POST | `/incidents/{id}/messages` | по видимости | `body` (1–2000) → 201 |
| POST | `/incidents/{id}/attachments` | по видимости | `multipart/form-data`: `file`, `note?` → 201 |
| GET | `/attachments/{id}` | по видимости обращения | скачать/просмотреть файл |
| GET | `/incidents/{id}/cameras` | operator, admin, patrol | 5 ближайших активных камер с `distance_km` |

В элементах списка и карточке есть `message_count` и `last_message_role` (роль автора последнего сообщения) — по ним интерфейс показывает значок «Жаңа хабарлама», если последним написал гражданин.

**Фильтры `GET /incidents`:** `q` (номер, адрес, описание, тип, ФИО и телефон заявителя), `status` (через запятую, или `open` / `closed`), `type_id`, `priority`, `district`, `patrol_id`, `date_from`, `date_to` (`YYYY-MM-DD`).
**Сортировка:** `created_at` (по умолчанию), `updated_at`, `priority`, `status`, `type`, `number`.

```bash
curl -s "localhost:5000/api/incidents?q=абай&status=open&sort=priority&order=desc&page=1&per_page=20" \
     -H "Authorization: Bearer $TOKEN"
```

**Переходы статусов**

| Роль | Из | В |
|---|---|---|
| operator/admin | `new` | `accepted`, `rejected`, `resolved` |
| operator/admin | `accepted` | `rejected`, `resolved` |
| operator/admin | `assigned` | `accepted` (снять патруль), `resolved` |
| operator/admin | `en_route`, `on_scene` | `resolved` |
| operator/admin | `new`, `accepted`, `assigned` | `assigned` — только через `/assign` |
| patrol | `assigned` → `en_route` → `on_scene` → `resolved` | |
| citizen | `new`, `accepted` | `cancelled` — через `/cancel` |

При закрытии (`resolved`, `rejected`, `cancelled`) ставится `closed_at`, патруль освобождается.

**Файлы:** jpg, jpeg, png, webp, mp4, mov, webm, mp3, m4a, ogg, wav, pdf; до `MAX_UPLOAD_MB` (10 МБ); до 20 файлов на обращение. Содержимое проверяется по сигнатуре, на диске файл сохраняется под случайным именем.

## Патрули

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/patrols` | operator, admin | `q`, `status` (`free`/`busy`/`offline`), `district`; сортировка `call_sign`, `district`, `status`, `updated_at`. С `near_lat`+`near_lng` добавляются `distance_km`, `eta_min`, свободные и ближние идут первыми |
| POST | `/patrols` | admin | `call_sign`, `district`, `user_id?` (пользователь с ролью patrol), `status?`, `lat?`, `lng?` |
| PATCH | `/patrols/{id}` | admin | любые из полей выше |
| DELETE | `/patrols/{id}` | admin | 204; 409 если у патруля есть история обращений |
| PATCH | `/patrols/me/location` | patrol | `lat`, `lng` |
| PATCH | `/patrols/me/status` | patrol | `status`; при активном вызове можно только `busy` |

## Администрирование

| Метод | Путь | Описание |
|---|---|---|
| GET | `/admin/users` | `q`, `role`, `is_active` (0/1); сортировка `created_at`, `full_name`, `email`, `role`, `last_login_at` |
| POST | `/admin/users` | создать пользователя любой роли: `full_name`, `email`, `password`, `role`, `phone?` |
| PATCH | `/admin/users/{id}` | `full_name?`, `phone?`, `role?`, `is_active?`. Себя понизить/заблокировать нельзя (409) |
| POST / PATCH / DELETE | `/admin/incident-types[/{id}]` | справочник типов: `code`, `name_kk`, `name_ru`, `icon`, `default_priority`, `is_active`. Используемый тип не удаляется (409) |
| GET | `/cameras` | operator, admin, patrol. `q`; не-админ видит только активные |
| POST | `/cameras/{id}/view` | operator, admin, patrol: выдача доступа к просмотру. Проверяет роль и активность камеры, пишет `camera_viewed` в аудит, возвращает `{camera, access: "granted", viewer, granted_at}` |
| POST / PATCH / DELETE | `/admin/cameras[/{id}]` | `code`, `address`, `lat`, `lng`, `stream_url?` (http/https/rtsp; ссылка на `.mp4`/`.webm` проигрывается прямо в интерфейсе), `is_active` |
| GET | `/admin/audit-logs` | `action`, `user_id`, `q`; сортировка `created_at`, `action` |
| GET | `/admin/system` | состояние: тип БД, счётчики, метрики процесса |

Все `/admin/*` — только роль `admin`.

## Статистика

| Метод | Путь | Доступ | Описание |
|---|---|---|---|
| GET | `/stats/summary` | operator, admin | `date_from`, `date_to` (по умолчанию последние 30 дней, максимум 1 год), `district`. Возвращает `total`, `by_type`, `by_status`, `by_district`, `by_day`, `avg_response_minutes` (от создания до прибытия), `avg_rating` |
| GET | `/stats/export.csv` | operator, admin | те же фильтры, CSV (`;`, UTF-8 BOM, защита от формульных инъекций) |

## Справочники и служебные

| Метод | Путь | Описание |
|---|---|---|
| GET | `/incident-types` | активные типы (`?all=1` — все) |
| GET | `/districts` | районы Алматы |
| GET | `/config` | `{emergency_phone, whatsapp_phone, emergency_label}` — номер для кнопок «102 қоңырау шалу» и «WhatsApp» (из `EMERGENCY_PHONE` / `WHATSAPP_PHONE`) |
| GET | `/health` | `{"status":"ok","database":true,"uptime_seconds":...}`; 503 при недоступной БД |
| GET | `/metrics` | метрики в формате Prometheus. Если задан `METRICS_TOKEN` — нужен `Authorization: Bearer <METRICS_TOKEN>` |

### Метрики

| Метрика | Тип | Метки |
|---|---|---|
| `qamqor_http_requests_total` | counter | `method`, `endpoint`, `status` |
| `qamqor_http_request_duration_seconds` | histogram | `endpoint` |
| `qamqor_events_total` | counter | `event` (login_failed, incident_created, incident_status, ...) |
| `qamqor_incidents` | gauge | `status` |
| `qamqor_uptime_seconds` | gauge | — |
