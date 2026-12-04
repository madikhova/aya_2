# QAMQOR 2.0 архитектурасы

## Жалпы сұлба

```mermaid
flowchart LR
  subgraph Клиенттер
    C[Азамат<br/>телефон/ДК]
    O[102 Оператор]
    P[Патруль<br/>телефон]
    A[Әкімші]
  end
  C & O & P & A -->|HTTPS, SPA + REST JSON| W[Flask + gunicorn]
  W --> DB[(PostgreSQL)]
  W --> FS[[Тіркелген файлдар]]
  W -->|stdout JSON-логтар| L[Платформа логтары]
  PR[Prometheus] -->|/api/metrics| W
  G[Grafana] --> PR
  W -.->|браузердегі карта тайлдары| OSM[OpenStreetMap]
```

Бір қосымша SPA-ны да (`/`, `/static/*`), REST API-ді де (`/api/*`) береді. Фронтенд пен бэкенд тек API арқылы байланысады, сондықтан мобильді қосымша да Bearer-токенмен сол API-ді қолдана алады.

### Бэкенд қабаттары

```
routes/*.py      HTTP: сұрауды талдау, рөлді тексеру, валидацияны шақыру, жауап құру
validation.py    pydantic-схемалар: типтер, ауқымдар, форматтар, жолдарды тазалау, артық өрістерге тыйым
listing.py       беттеу, ақ тізім бойынша сұрыптау, WHERE құру
security.py      құпиясөздер, JWT, CSRF, рөлдер, rate limit, қауіпсіздік тақырыптары
db.py            сұлба және деректерге қатынау: SQLite ↔ PostgreSQL, тек параметрленген сұраулар
models.py        ORM-модельдер (мәндер)
monitoring.py    JSON-логтар, request id, метрикалар, аудит
```

**ORM-модельдер (`app/models.py`).** Әр кесте типтелген өрістері бар класс-мәнмен сипатталған: `User`, `IncidentType`, `Patrol`, `Incident`, `IncidentEvent`, `Message`, `Attachment`, `Camera`, `AuditLog`. `Model` базалық класы Data Mapper үлгісін іске асырады: `get`, `find`, `first`, `count`, `save` (INSERT немесе UPDATE), `update`, `delete`, `to_dict`. Баған атаулары тек класс сипаттамасынан алынады (белгісіз өріс → қате), мәндер параметр ретінде беріледі. Анықтамалықтардың (оқиға түрлері, камералар) CRUD операциялары модельдер арқылы жұмыс істейді; `test_models_match_schema` тесті әр модельдің өрістері кесте бағандарымен сәйкес екенін тексереді.

Тізімдерге арналған күрделі сұраулар (бірнеше кестенің JOIN-ы, іздеу, хабарлама санағыштары) `routes/` ішінде жеке параметрленген сұраулар ретінде жазылған — тізім беті бір сұраумен толық қайтарылады, N+1 мәселесі жоқ. `Database` қабаты (`db.py`) SQLite пен PostgreSQL айырмашылықтарын жасырады.

## Дерекқор сұлбасы

```mermaid
erDiagram
  users ||--o{ incidents : "береді (citizen_id)"
  users ||--o{ incidents : "өңдейді (operator_id)"
  users ||--o| patrols : "бекітілген (user_id)"
  incident_types ||--o{ incidents : type_id
  patrols ||--o{ incidents : patrol_id
  incidents ||--o{ incident_events : тарих
  incidents ||--o{ messages : чат
  incidents ||--o{ attachments : файлдар
  users ||--o{ messages : sender_id
  users ||--o{ attachments : uploader_id
  users ||--o{ audit_logs : user_id
  users ||--o| user_mfa : "2FA кілті"
  users ||--o{ password_resets : "қалпына келтіру"
  users ||--o| user_telegram : "Telegram чаты"
  incidents ||--o| incident_risk : "тәуекел бағасы"
  users ||--o{ user_sessions : "сессиялар"
  users ||--o{ known_devices : "құрылғылар"
  audit_logs ||--|| audit_chain : "хеш-тізбек звеносы"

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
  user_mfa {
    int user_id PK
    text secret
    int enabled
    int last_step
  }
  password_resets {
    int id PK
    int user_id FK
    text token_hash UK
    text expires_at
    text used_at
  }
  user_telegram {
    int user_id PK
    text chat_id UK
    text tg_username
  }
  telegram_links {
    text code_hash PK
    int user_id FK
    text expires_at
  }
  incident_risk {
    int incident_id PK
    int score
    text level
    text reasons
    text ip_hash
    text text_fp
    text ip
    text device
    text geo
    text campaign
    text verdict
  }
  user_sessions {
    text jti PK
    int user_id FK
    text ip
    text device
    text last_seen_at
    text revoked_at
  }
  known_devices {
    int user_id PK
    text fingerprint PK
    text label
  }
  login_failures {
    int id PK
    text email_hash
    text ip_hash
    text created_at
  }
  audit_chain {
    int seq PK
    int log_id UK
    text prev_hash
    text hash
  }
  blocked_ips {
    text ip_hash PK
    text reason
    int created_by
  }
  email_outbox {
    int id PK
    text to_email
    text subject
    text kind
    text status
  }
```

Шешімдер:
- **Уақыт** ISO-8601 UTC жолы ретінде сақталады (`2026-11-27T09:10:00Z`) — лексикографиялық сұрыпталады және екі ДҚБЖ-да бірдей жұмыс істейді.
- **`search_text`** — кіші әріптегі денормализацияланған жол (нөмір, мекенжай, сипаттама, түрі, аты-жөні, телефон). Ол бойынша іздеу кириллицамен және қазақ әріптерімен SQLite-та да, PostgreSQL-де де бірдей жұмыс істейді және JOIN-сыз бір `LIKE`-пен орындалады.
- **Индекстер**: `incidents(status)`, `incidents(created_at)`, `incidents(citizen_id)`, `incident_events(incident_id)`, `messages(incident_id)`, `audit_logs(created_at)` + email, кодтар және шақыру белгілеріне бірегей индекстер.
- **Мәртебе тарихы** — жеке `incident_events` кестесі: ол бойынша азаматқа арналған уақыт сызығы құрылады және орташа келу уақыты есептеледі.

## Өтініштің өмірлік циклі

```mermaid
stateDiagram-v2
  [*] --> new: азамат / оператор құрады
  new --> accepted: оператор
  new --> rejected: оператор
  new --> cancelled: азамат
  accepted --> assigned: оператор патруль тағайындайды
  accepted --> rejected
  accepted --> cancelled: азамат
  assigned --> accepted: патрульді алу
  assigned --> en_route: патруль
  en_route --> on_scene: патруль
  on_scene --> resolved: патруль / оператор
  new --> resolved: оператор (телефонмен шешілді)
  accepted --> resolved
  assigned --> resolved
  en_route --> resolved
  resolved --> [*]
  rejected --> [*]
  cancelled --> [*]
```

Ауысулар `routes/incidents.py` ішіндегі `TRANSITIONS` кестесінде берілген; сервер карточкада `allowed_transitions` қайтарады, ал интерфейс тек рұқсат етілген батырмаларды көрсетеді. Патрульді тағайындау оны `busy` етеді, өтінішті жабу — қайтадан `free`.

Патрульді таңдау: оператор алатын тізім алдымен бос экипаждар, содан кейін оқиға орнына дейінгі қашықтық (гаверсинус формуласы) бойынша сұрыпталады; келу уақыты орташа 30 км/сағ жылдамдықпен есептеледі.

## Қауіпсіздік

| Қауіп | Қорғау |
|---|---|
| Құпиясөздердің жылыстауы | тұзы бар scrypt (`werkzeug.security`); хеш ешқашан API арқылы қайтарылмайды |
| Құпиясөзді іріктеу | кіру мен тіркелуге rate limit (IP-ге минутына 10); «пайдаланушы жоқ» пен «құпиясөз қате» үшін бірдей хабарлама; сәтсіз кірулер аудитте және метрикаларда, Prometheus-та ескерту |
| SQL-инъекциялар | тек параметрленген сұраулар; сұрыптау — ақ тізім; `LIKE` арнайы таңбалары экрандалады; сандық параметрлер тексеріледі |
| XSS | (1) сервер барлық жолдардан HTML-тегтер мен басқару таңбаларын алып тастайды (`sanitize_text`); (2) фронтенд деректерді тек `textContent`/`createTextNode` арқылы шығарады, карта терезелері DOM-түйіндерден құрылады; (3) `Content-Security-Policy` тақырыбы inline-скриптерге тыйым салады |
| CSRF | `SameSite=Lax` cookie + double-submit токен: CSRF-токен JWT ішіне жазылған және `X-CSRF-Token` тақырыбымен `hmac.compare_digest` арқылы салыстырылады |
| Құпиясөздің жылыстауы (2FA) | TOTP (RFC 6238): кіру екі қадамды — құпиясөзден кейін тек 5 минуттық аралық токен беріледі, ол сессия ретінде жарамайды; кодты қайта қолдануға болмайды (`last_step`); 2FA-ны өшіру үшін құпиясөз + код керек |
| Құпиясөзді қалпына келтіру | 256 биттік кездейсоқ токен, дерекқорда тек SHA-256 хеші; 30 минут, бір рет; жаңа сұрау ескісін жарамсыз етеді; жауап email-дің тіркелгенін ашпайды; rate limit; ортақ демо-аккаунттар қорғалған |
| Сессияны ұрлау | JWT `HttpOnly` cookie-де (production-да `Secure`), әр рөлге жеке cookie, шыққанда кері қайтару (`revoked_tokens`), ұзақтығы 8 сағ |
| Камераларға қатынау | қарау тек operator/admin/patrol үшін, белсенді емес камералар — тек әкімшіге; әр ашылу аудитке жазылады (`camera_viewed`) |
| Бөтен деректерге қатынау | өтініштердің барлық сұраулары рөл бойынша `scope_where` арқылы өтеді; бөтен өтініш → 404 |
| Құқықтарды арттыру | тіркелгенде рөл әрқашан `citizen`, артық өрістерге тыйым (`extra="forbid"`); әкімші өз рөлін төмендете немесе өзін бұғаттай алмайды |
| Қауіпті файлдар | кеңейтімдердің ақ тізімі + мазмұн қолтаңбасын тексеру, дискіде кездейсоқ атау, көлем шегі, `nosniff`, суреттен басқа файлдар attachment ретінде беріледі |
| CSV-инъекциялар | `= + - @` таңбаларынан басталатын ұяшықтар экрандалады |
| Clickjacking және т.б. | `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, HTTPS-те HSTS |
| Жалған / үйлестірілген хабарламалар (патрульді алдау) | `app/antifraud.py`: әр азамат өтінішіне 0–100 тәуекел бағасы (бот User-Agent, шетелдік IP/хостинг — GeoIP, Қазақстаннан тыс уақыт белдеуі, жаңа аккаунт, телефонсыз, бұрынғы жалған хабарламалар, жиі жіберу, бұғатталған желі, сілтеме). Науқандар: бір IP-ден ≥3 аккаунт (`ip:`), әртүрлі аккаунттан бірдей мәтін — сөздер жиынының SHA-256 саусақ ізі (`text:`), 15 минутта бір түрдің кенеттен көбеюі (`surge:`). Өтініш **ешқашан жойылмайды** — оператор тексеріп шешім қабылдайды; «жалған» шешімі аудитке жазылады. IP тұзды хешпен салыстырылады, ал тергеу үшін ашық IP тек operator/admin-ге көрінеді |
| Құпиясөзді іріктеу / credential stuffing | IP-ге rate limit + (email, IP) бойынша 5 қате → 15 мин бұғаттау (`423`); бұғаттау кезінде құпиясөз тексерілмейді. Жұп бойынша болғандықтан шабуылдаушы бөтен аккаунтты бәріне бұғаттай алмайды (DoS); жоқ email-дер де бірдей есептеледі. Иесіне Telegram/email ескерту, аудитте `account_locked` |
| Ұрланған сессия / бөтен құрылғы | жаңа құрылғыдан кіру ескертуі (ОЖ мен браузер нұсқасынсыз саусақ ізі); `user_sessions` — сессиялар тізімі және кез келгенін жабу (`revoked_tokens`); құпиясөз ауысқанда басқа сессиялар жабылады |
| Аудит журналын жасырын өзгерту (ізді жою) | `audit_chain`: `hash_n = HMAC-SHA256(SECRET_KEY, n ‖ hash_{n-1} ‖ жазба)`. Өзгерту, өшіру, звеноны өшіру, тізбектен тыс жазба анықталады; кілтсіз тізбекті қайта есептеу мүмкін емес; `seq` PRIMARY KEY болғандықтан параллель жазуда тізбек тармақталмайды. Шектеуі: соңғы жазбаларды звеносымен бірге кесіп тастау тек тізбек басының (`head`) сақталған мәнімен салыстырғанда анықталады |
| Жалған дабыл (адал азаматты «күдікті» деу) | ортақ IP (отбасы, кеңсе, мобильді CGNAT) мен бірдей мәтін тек 3+ аккаунттан науқан саналады, 1 аккаунт — әлсіз белгі (+5/+10); уақыт белдеуі атауымен емес, ығысуымен (UTC+5/+6) тексеріледі; Cloudflare/ішкі IP бойынша GeoIP есепке алынбайды; шешім әрқашан адамда |
| Осал тәуелділіктер мен образ | CI: Bandit (HIGH — pipeline тоқтайды), pip-audit (CVE), Trivy (образ, CRITICAL/HIGH); Dependabot апта сайын жаңарту PR-ын ашады |
| Құпия деректер | тек орта айнымалыларынан; `SECRET_KEY` болмаса production іске қосылмайды; контейнер артықшылықсыз пайдаланушымен жұмыс істейді |

## Логтау және мониторинг

- **Қосымша логтары** — stdout-қа JSON (оларды Render/Docker жинайды) және ротациясы бар `logs/app.log` (5 × 5 МБ). Әр сұрау жолында `request_id`, әдіс, жол, мәртебе, ұзақтық, `user_id`, IP бар. `X-Request-ID` клиентке қайтарылады, сондықтан пайдаланушының қатесін логтардан табуға болады. Формат ELK/Loki-мен үйлесімді.
- **Аудит** — `audit_logs` кестесі: кірулер (сәтті және сәтсіз), шығулар, өтініштерді құру және мәртебесін өзгерту, жүктеулер, пайдаланушылар, патрульдер, анықтамалықтар өзгерістері, есеп экспорты, камераны қарау, 2FA қосу/өшіру, 2FA кодының қатесі, құпиясөзді қалпына келтіру. Әкімші панелінде сүзгілермен қаралады.
- **Метрикалар** — `/api/metrics` (Prometheus): эндпоинттер мен кодтар бойынша сұраулар, кідіріс гистограммасы, бизнес-оқиғалар, мәртебелер бойынша өтініштер, жұмыс уақыты.
- **Health-check** — `/api/health` дерекқорды тексереді; оны Docker `HEALTHCHECK`, Render және CI қолданады.
- **Grafana** — дайын дашборд (`monitoring/grafana/dashboards/qamqor.json`): RPS, p50/p95/p99, 5xx қателері, жауап кодтары, мәртебелер бойынша өтініштер, бизнес-оқиғалар.
- **Ескертулер** (`monitoring/alerts.yml`): сервис қолжетімсіз, 5xx > 5%, p95 > 1 с, сәтсіз кірулердің күрт өсуі, өңделмеген өтініштер > 20.
- **Интерфейсте** — әкімшіге арналған «Жүйе мониторингі» беті.

## Шектеулер және масштабтау

- Метрикалар мен rate limiter процесс жадында сақталады, сондықтан gunicorn 8 ағыны бар бір процеспен іске қосылады. Бірнеше инстанс үшін лимитер Redis-ке, метрикалар multiprocess режиміндегі `prometheus_client`-ке ауыстырылады.
- Тіркелген файлдар контейнер дискісінде сақталады. Render тегін жоспарында диск уақытша: тұрақты пайдалану үшін Render Disk немесе S3-үйлесімді қойма керек.
- Жаңартулар (жаңа шақырулар, чат) әр 4–10 секунд сайын сұрау арқылы келеді. Келесі қадам — WebSocket/SSE.
- Камералардың бейне ағындары — демо: әр камера Алматының нақты түнгі кадрының (`static/img/hero.jpg`) өз ракурсын `<canvas>` арқылы «CCTV сияқты» өңдеп көрсетеді: баяу PTZ-бұрылу, қозғалатын көлік оттары, патруль көлігінің маяғы, түнгі ИҚ-режим, дән, кедергілер, NVR экрандық жазуы. `stream_url` ішінде бейнефайл (`https://…/*.mp4|webm`) көрсетілсе, нақты бейне ойнатылады (CSP: `media-src 'self' https:`).
- «102» және «WhatsApp» батырмалары `EMERGENCY_PHONE` / `WHATSAPP_PHONE` ішіндегі демо-нөмірге апарады (`tel:` және `wa.me` сілтемелері). 102 колл-орталығымен және WhatsApp Business API-мен нақты интеграция оқу жобасына кірмейді.
