# REST API — QAMQOR 2.0

Базалық жол: `/api`. Формат — JSON (UTF-8), файл жүктеу (`multipart/form-data`) мен CSV-экспорттан басқасы.

## Аутентификация

Екі тәсіл қолдау табады:

| Тәсіл | Кімге | Қалай |
|---|---|---|
| **Cookie** | браузер (SPA) | кіргеннен кейін сервер `qamqor_access_<role>` (HttpOnly, SameSite=Lax) және `qamqor_csrf_<role>` cookie-лерін қояды. POST/PATCH/DELETE үшін мәні CSRF-cookie-ге тең `X-CSRF-Token` тақырыбы керек |
| **Bearer** | мобильді клиенттер, скрипттер, тесттер | `/auth/login` жауабындағы `Authorization: Bearer <access_token>`. CSRF керек емес |

Токен — JWT (HS256), ұзақтығы `JWT_TTL_MINUTES` (әдепкі 8 сағ). Шыққанда токеннің `jti` мәні қара тізімге енгізіледі.

**Бір браузерде бірнеше рөл.** Сервер әр рөлге жеке cookie қояды: `qamqor_access_<role>` (HttpOnly) және `qamqor_csrf_<role>`, сондай-ақ `qamqor_role` — соңғы кірген рөл. Қойынды өз рөлін `X-Session-Role: operator` тақырыбымен хабарлайды (`none` мәні — «сессиясыз»). Сондықтан азамат, оператор және патруль қойындылары бір браузерде қатар жұмыс істейді, ал біреуінен шығу басқаларын аяқтамайды. CSRF-токен нақты рөлдің JWT-іне байланған.

## Қателер форматы

```json
{ "error": { "code": "validation_error", "message": "Деректер дұрыс толтырылмаған",
             "details": [ { "field": "email", "message": "Электрондық пошта форматы қате" } ] } }
```

| HTTP коды | `code` | Қашан |
|---|---|---|
| 400 | `bad_request` | сұрау параметрлері қате (сұрыптау, бет, күн) |
| 401 | `unauthorized`, `invalid_token`, `token_expired`, `token_revoked`, `invalid_credentials` | сессия жоқ немесе жарамсыз |
| 403 | `forbidden`, `csrf_failed`, `account_disabled` | құқық жоқ / CSRF / бұғатталған |
| 404 | `not_found` | нысан жоқ **немесе** бөтен (бар екені ашылмайды) |
| 409 | `invalid_transition`, `patrol_busy`, `email_taken`, `duplicate`, `in_use`, `already_rated` | күй қайшылығы |
| 413 | `request_entity_too_large` | файл `MAX_UPLOAD_MB`-тан үлкен |
| 415 | `unsupported_file` | файл түріне тыйым салынған немесе мазмұны кеңейтімге сәйкес емес |
| 422 | `validation_error` | сұрау денесі валидациядан өтпеді (`details` — өрістер бойынша) |
| 429 | `too_many_requests`, `too_many_open` | кіру әрекеттерінің шегі / азаматта 5 ашық өтініш |
| 500 | `internal_error` | ішкі қате (толығы тек логтарда) |

Әр жауапта `X-Request-ID` бар — ол арқылы сұрауды логтардан табуға болады.

## Тізімдер: іздеу, сүзгі, сұрыптау, беттеу

Тізімдердің ортақ параметрлері: `page` (≥1), `per_page` (1–100), `sort`, `order` (`asc`|`desc`), `q` (іздеу).
Жауап:

```json
{ "items": [ ... ],
  "meta": { "page": 2, "per_page": 20, "total": 64, "pages": 4, "sort": "created_at", "order": "desc" } }
```

`sort` тек эндпоинт үшін көрсетілген өрістерді қабылдайды, әйтпесе 400.

---

## Auth

| Әдіс | Жол | Қатынау | Сипаттама |
|---|---|---|---|
| POST | `/auth/register` | барлығы | азаматты тіркеу. Денесі: `full_name`, `email`, `password`, `phone?` → 201 `{user, access_token, csrf_token}` |
| POST | `/auth/login` | барлығы | `email`, `password` → 200 `{user, access_token, csrf_token}`. IP-ге минутына `LOGIN_RATE_LIMIT` шегі |
| POST | `/auth/logout` | кіргендер | токенді кері қайтарады, cookie-ді тазалайды |
| GET | `/auth/me` | кіргендер | ағымдағы пайдаланушы (patrol рөлі үшін + `patrol`) |
| PATCH | `/auth/me` | кіргендер | `full_name?`, `phone?`, құпиясөзді ауыстыру үшін `current_password` + `new_password` |
| POST | `/auth/login` (2FA) | барлығы | 2FA қосулы болса, сессия берілмейді: `{mfa_required: true, mfa_token}` (5 минуттық аралық токен) |
| POST | `/auth/login/2fa` | барлығы | `mfa_token`, `code` (6 сан) → `{user, access_token, csrf_token}`. Қате код — 400 `invalid_code`; аралық токен бір рет қана жарайды |
| GET | `/auth/2fa` | кіргендер | `{enabled, pending}` |
| POST | `/auth/2fa/setup` | кіргендер | жаңа құпия кілт: `{secret, otpauth_uri}` (base32, TOTP / RFC 6238, SHA1, 6 сан, 30 с) |
| POST | `/auth/2fa/enable` | кіргендер | `code` — қосымшадағы код; дұрыс болса 2FA қосылады |
| POST | `/auth/2fa/disable` | кіргендер | `password`, `code` — екеуі де дұрыс болса өшіріледі |
| POST | `/auth/password/forgot` | барлығы | `email` → әрқашан бірдей жауап (email-дің тіркелгенін ашпайды); тіркелген болса, 30 минуттық сілтеме хатпен жіберіледі. IP-ге минутына 5 сұрау |
| GET | `/telegram/status` | кіргендер | `{configured, bot_username, linked, tg_username}` |
| POST | `/telegram/link` | кіргендер | бір реттік сілтеме `{url: "https://t.me/<bot>?start=<code>", expires_in: 900}`; бот бапталмаса — 503 |
| DELETE | `/telegram/link` | кіргендер | Telegram-ды ажырату |
| POST | `/telegram/webhook` | Telegram | бот жаңартулары; `X-Telegram-Bot-Api-Secret-Token` тақырыбы дұрыс болмаса — 403. Командалар: `/start <code>`, `/status`, `/stop`, `/help` |
| POST | `/auth/password/reset` | барлығы | `token`, `new_password` → құпиясөз өзгереді; токен бір рет қолданылады, дерекқорда тек SHA-256 хеші сақталады |

Ережелер: email — дұрыс формат; құпиясөз — ≥ 8 таңба, әріптер мен сандар; телефон `+7XXXXXXXXXX` түріне келтіріледі. Артық өрістер (мысалы, `role`) 422 кодымен қабылданбайды.

```bash
curl -s -X POST localhost:5000/api/auth/login -H 'Content-Type: application/json' \
     -d '{"email":"operator@qamqor.kz","password":"Qamqor2026"}'
```

## Өтініштер (incidents)

Мәртебелер: `new` → `accepted` → `assigned` → `en_route` → `on_scene` → `resolved`; сондай-ақ `rejected`, `cancelled`.
Басымдықтар: `low`, `medium`, `high`, `critical`. Адамдарға арналған нөмір: `number = id + 10000`.

| Әдіс | Жол | Қатынау | Сипаттама |
|---|---|---|---|
| GET | `/incidents` | барлық рөлдер | тізім. Азамат өзінікін, патруль өзіне тағайындалғанды, оператор/әкімші барлығын көреді |
| GET | `/incidents/counts` | барлық рөлдер | мәртебелер бойынша саны + `all` |
| GET | `/incidents/{id}` | көрінуі бойынша | карточка + `events` (тарих), `attachments`, `allowed_transitions`. Мәртебесі `en_route` болса: `patrol_moving`, `patrol_eta_seconds` және патрульдің ағымдағы `patrol_lat/lng` |
| POST | `/incidents` | citizen, operator, admin | құру. Денесі: `type_id`, `address`, `description`, `district?`, `lat?`, `lng?` → 201 |
| PATCH | `/incidents/{id}/status` | operator, admin, patrol | `status`, `note?`. Рұқсат етілген ауысулар — төменде |
| PATCH | `/incidents/{id}/priority` | operator, admin | `priority` |
| POST | `/incidents/{id}/assign` | operator, admin | `patrol_id` — патруль тағайындау/ауыстыру (патруль `free` болуы керек) |
| POST | `/incidents/{id}/cancel` | citizen | өз өтінішін қайтарып алу (`new`/`accepted`) |
| POST | `/incidents/{id}/rate` | citizen | `rating` 1–5, `feedback?` — тек `resolved`, бір рет |
| GET | `/incidents/{id}/messages?since_id=` | көрінуі бойынша | чат (`since_id`-тен кейінгі 200 хабарламаға дейін) |
| POST | `/incidents/{id}/messages` | көрінуі бойынша | `body` (1–2000) → 201 |
| POST | `/incidents/{id}/attachments` | көрінуі бойынша | `multipart/form-data`: `file`, `note?` → 201 |
| GET | `/attachments/{id}` | өтініштің көрінуі бойынша | файлды жүктеу/қарау |
| GET | `/incidents/{id}/cameras` | operator, admin, patrol | `distance_km` көрсетілген ең жақын 5 белсенді камера |

Тізім элементтерінде және карточкада `message_count` және `last_message_role` (соңғы хабарлама авторының рөлі) бар — соңғы болып азамат жазса, интерфейс «Жаңа хабарлама» белгісін көрсетеді.

**`GET /incidents` сүзгілері:** `q` (нөмір, мекенжай, сипаттама, түрі, өтініш берушінің аты-жөні мен телефоны), `status` (үтір арқылы немесе `open` / `closed`), `type_id`, `priority`, `district`, `patrol_id`, `date_from`, `date_to` (`YYYY-MM-DD`).
**Сұрыптау:** `created_at` (әдепкі), `updated_at`, `priority`, `status`, `type`, `number`.

```bash
curl -s "localhost:5000/api/incidents?q=абай&status=open&sort=priority&order=desc&page=1&per_page=20" \
     -H "Authorization: Bearer $TOKEN"
```

**Мәртебе ауысулары**

| Рөл | Қайдан | Қайда |
|---|---|---|
| operator/admin | `new` | `accepted`, `rejected`, `resolved` |
| operator/admin | `accepted` | `rejected`, `resolved` |
| operator/admin | `assigned` | `accepted` (патрульді алу), `resolved` |
| operator/admin | `en_route`, `on_scene` | `resolved` |
| operator/admin | `new`, `accepted`, `assigned` | `assigned` — тек `/assign` арқылы |
| patrol | `assigned` → `en_route` → `on_scene` → `resolved` | |
| citizen | `new`, `accepted` | `cancelled` — `/cancel` арқылы |

Жабылғанда (`resolved`, `rejected`, `cancelled`) `closed_at` қойылады, патруль босатылады.

**Файлдар:** jpg, jpeg, png, webp, mp4, mov, webm, mp3, m4a, ogg, wav, pdf; `MAX_UPLOAD_MB` (10 МБ) дейін; бір өтінішке 20 файлға дейін. Мазмұны қолтаңба бойынша тексеріледі, дискіде кездейсоқ атаумен сақталады.

## Патрульдер

| Әдіс | Жол | Қатынау | Сипаттама |
|---|---|---|---|
| GET | `/patrols` | operator, admin | `q`, `status` (`free`/`busy`/`offline`), `district`; сұрыптау `call_sign`, `district`, `status`, `updated_at`. `near_lat`+`near_lng` берілсе, `distance_km`, `eta_min` қосылады, бос және жақын экипаждар бірінші тұрады. «Жолда» патрульдер үшін: `moving`, `target_lat/lng`, `eta_seconds`, `route_progress`, `incident_number` (орын жол уақытына қарай есептеледі; құрылғы GPS жіберсе — `gps: true` және нақты координата) |
| POST | `/patrols` | admin | `call_sign`, `district`, `user_id?` (patrol рөліндегі пайдаланушы), `status?`, `lat?`, `lng?` |
| PATCH | `/patrols/{id}` | admin | жоғарыдағы кез келген өрістер |
| DELETE | `/patrols/{id}` | admin | 204; патрульдің өтініштер тарихы болса 409 |
| PATCH | `/patrols/me/location` | patrol | `lat`, `lng` |
| PATCH | `/patrols/me/status` | patrol | `status`; белсенді шақыру болса тек `busy` |

## Әкімшілік

| Әдіс | Жол | Сипаттама |
|---|---|---|
| GET | `/admin/users` | `q`, `role`, `is_active` (0/1); сұрыптау `created_at`, `full_name`, `email`, `role`, `last_login_at` |
| POST | `/admin/users` | кез келген рөлдегі пайдаланушыны құру: `full_name`, `email`, `password`, `role`, `phone?` |
| PATCH | `/admin/users/{id}` | `full_name?`, `phone?`, `role?`, `is_active?`. Өзін төмендетуге/бұғаттауға болмайды (409) |
| POST / PATCH / DELETE | `/admin/incident-types[/{id}]` | түрлер анықтамалығы: `code`, `name_kk`, `name_ru`, `icon`, `default_priority`, `is_active`. Қолданылған түр өшірілмейді (409) |
| GET | `/cameras` | operator, admin, patrol. `q`; әкімші емес тек белсенді камераларды көреді |
| POST | `/cameras/{id}/view` | operator, admin, patrol: қарауға рұқсат беру. Рөл мен камераның белсенділігін тексеріп, аудитке `camera_viewed` жазады, `{camera, access: "granted", viewer, granted_at}` қайтарады |
| POST / PATCH / DELETE | `/admin/cameras[/{id}]` | `code`, `address`, `lat`, `lng`, `stream_url?` (http/https/rtsp; `.mp4`/`.webm` сілтемесі интерфейсте ойнатылады), `is_active` |
| GET | `/admin/audit-logs` | `action`, `user_id`, `q`; сұрыптау `created_at`, `action` |
| GET | `/admin/system` | күй: ДҚ түрі, санағыштар, процесс метрикалары |
| GET | `/admin/emails` | хаттар журналы: `kind` (`incident_status`/`password_reset`), `q`; сұрыптау `created_at`, `kind`; жауапта `smtp_configured` |

Барлық `/admin/*` — тек `admin` рөлі.

## Сессиялар және аккаунт қорғауы

`POST /auth/login`: бір email-ге бір IP-ден 15 минутта 5 рет қате құпиясөз → `423 account_locked` (осы желіден 15 минут; иесіне Telegram/email ескерту). Жоқ email-дер де дәл солай есептеледі. Шектеулер: `LOCKOUT_THRESHOLD`, `LOCKOUT_MINUTES`.

| Әдіс | Жол | Сипаттама |
|---|---|---|
| GET | `/auth/sessions` | белсенді сессиялар: `{items: [{id, role, ip, device, created_at, last_seen_at, expires_at, current}]}` (`id` — jti-дің алғашқы 12 таңбасы) |
| DELETE | `/auth/sessions/{id}` | сессияны жабу (токен кері қайтарылады); ағымдағы сессия — 409 |
| POST | `/auth/sessions/revoke-others` | ағымдағыдан басқасының бәрін жабу → `{revoked}` |

Құпиясөз ауысқанда (`PATCH /auth/me`) басқа сессиялар, құпиясөз қалпына келтірілгенде — барлық сессиялар жабылады.

## Киберқауіпсіздік

Өтініштер тізімі мен карточкасында `operator`/`admin` үшін қосымша `risk` өрісі қайтарылады (азамат пен патрульге берілмейді):

```json
"risk": {"score": 80, "level": "high", "level_label": "Күдікті",
  "reasons": [{"code": "bot_client", "points": 25, "text": "..."}],
  "campaign": "ip:3f9a...", "verdict": null,
  "client": {"ip": "203.0.113.66", "device": "Скрипт / бот · —", "user_agent": "python-requests/2.31.0",
             "timezone": "Europe/Amsterdam", "location_source": null, "gps_accuracy": null,
             "geo": {"country": "Нидерланды", "country_code": "NL", "city": "Амстердам", "org": "DigitalOcean"}}}
```

Деңгейлер: `low` < 30, `medium` 30–59, `high` ≥ 60. `POST /incidents` денесіне міндетті емес `location_source` (`gps`/`map`), `gps_accuracy` (м), `client_tz` (IANA) өрістерін жіберуге болады.

| Әдіс | Жол | Рөл | Сипаттама |
|---|---|---|---|
| GET | `/security/overview` | operator, admin | 24 сағаттағы санағыштар (оның ішінде `locked_accounts`, `new_device_logins`, `recent_account_events`), бұғатталған желілер, сәтсіз кірулер, белсенді науқандар (`campaigns`), 72 сағаттағы күдікті өтініштер (`flagged`; әдепкі — тек тексеруді күтетіндер, `?show=all` — барлығы) |
| POST | `/incidents/{id}/verdict` | operator, admin | `{verdict: "genuine"\|"false", note?}`. `false` — өтініш «Қабылданбады» болып жабылады, патруль босатылады, аудитке жазылады |
| GET | `/security/blocked-ips` | admin | бұғатталған желілер (тек хеш) |
| POST | `/security/blocked-ips` | admin | `{incident_id, reason?}` — сол өтініштің IP-ін бұғаттау |
| DELETE | `/security/blocked-ips/{hash}` | admin | бұғаттауды алу |
| POST | `/security/simulate` | admin | демо-шабуыл: 3 бот-аккаунттан 6 «банк терминалына шабуыл» өтініші (IP 203.0.113.66 — RFC 5737 құжаттама адресі) |
| POST | `/security/simulate/clear` | admin | модельдеу деректерін өшіру |
| POST | `/security/repair` | admin | IP орнына прокси/Cloudflare немесе ішкі адрес жазылып қалған өтініштердің бағасын түзету → `{fixed}` (іске қосылғанда автоматты түрде де орындалады) |
| GET | `/security/audit-chain` | admin | аудит журналының хеш-тізбегін тексеру: `{ok, checked, legacy, problems: [{seq, log_id, code, text}], head, demo_tampered}`; `code`: `log_modified`, `log_deleted`, `chain_broken`, `unchained` |
| POST | `/security/simulate/tamper` | admin | демо: арнайы журнал жазбасын құрып, оны тікелей SQL-мен өзгерту |
| POST | `/security/simulate/tamper/restore` | admin | демо-жазбаны бастапқы күйіне қайтару |

## Статистика

| Әдіс | Жол | Қатынау | Сипаттама |
|---|---|---|---|
| GET | `/stats/summary` | operator, admin | `date_from`, `date_to` (әдепкі соңғы 30 күн, ең көбі 1 жыл), `district`. Қайтарады: `total`, `by_type`, `by_status`, `by_district`, `by_day`, `avg_response_minutes` (құрылғаннан келгенге дейін), `avg_rating` |
| GET | `/stats/export.csv` | operator, admin | сол сүзгілер, CSV (`;`, UTF-8 BOM, формула-инъекциялардан қорғау) |
| GET | `/stats/response-times` | operator, admin | сол сүзгілер. `stages` (accept/dispatch/depart/arrive/resolve: `avg`, `median`, `p90`, `min`, `max`, `count` — минут), `target_minutes` (15), `within_target_pct`, `histogram`, `by_priority`, `by_district`, `by_patrol` |
| GET | `/stats/heatmap` | operator, admin | сол сүзгілер + `type_id?`. `{count, points: [[lat, lng, салмақ]]}`; салмақ басымдыққа қарай 0.4–1.0 |

## Анықтамалықтар және қызметтік эндпоинттер

| Әдіс | Жол | Сипаттама |
|---|---|---|
| GET | `/incident-types` | белсенді түрлер (`?all=1` — барлығы) |
| GET | `/districts` | Алматы аудандары |
| GET | `/config` | `{emergency_phone, whatsapp_phone, emergency_label}` — «102 қоңырау шалу» және «WhatsApp» батырмаларының нөмірі (`EMERGENCY_PHONE` / `WHATSAPP_PHONE`) |
| GET | `/health` | `{"status":"ok","database":true,"uptime_seconds":...}`; ДҚ қолжетімсіз болса 503 |
| GET | `/metrics` | Prometheus форматындағы метрикалар. `METRICS_TOKEN` берілсе — `Authorization: Bearer <METRICS_TOKEN>` керек |

### Метрикалар

| Метрика | Түрі | Белгілер |
|---|---|---|
| `qamqor_http_requests_total` | counter | `method`, `endpoint`, `status` |
| `qamqor_http_request_duration_seconds` | histogram | `endpoint` |
| `qamqor_events_total` | counter | `event` (login_failed, incident_created, incident_status, ...) |
| `qamqor_incidents` | gauge | `status` |
| `qamqor_uptime_seconds` | gauge | — |
