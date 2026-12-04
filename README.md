# QAMQOR 2.0

**Қауіпсіз қоғам – бірлескен жауапкершілік.**

🌐 **Тірі сайт:** https://qamqor-2c5u.onrender.com (Render, Docker + PostgreSQL) · демо-құпиясөз `Qamqor2026`

QAMQOR 2.0 — азаматтар полицияға оқиға туралы хабарлайтын веб-жүйе. Азамат өтініш береді, 102 операторы шақыруды қабылдап, патрульге жібереді, патруль тапсырманы орындап, оқиға орнынан есеп береді. Әкімші анықтамалықтарды, пайдаланушыларды басқарады және жүйенің жұмысын бақылайды.

| Рөл | Мүмкіндіктері |
|---|---|
| **Азамат** | тіркелу; құпиясөзді email арқылы қалпына келтіру; оқиға орнын картада белгілеп, фото/видео/аудио тіркеп өтініш беру; «102» қоңырауы және дайын мәтінмен WhatsApp; мәртебені бақылау (патрульдің картадағы қозғалысы және келу уақыты); мәртебе өзгергенде браузер мен email-хабарлама; оператормен чат; өтінішті қайтарып алу; қызметті бағалау |
| **102 Оператор** | шақырулар тізімі (іздеу, сүзгі, сұрыптау, беттеу, дыбыстық сигнал); шақырулар мен патрульдер картасы; қабылдау/бас тарту; ең жақын бос патрульді тағайындау; басымдық; азаматпен чат, қоңырау, WhatsApp; тікелей эфирдегі камералар (рұқсат тексеріледі); статистика, жауап беру уақыты бойынша есеп, оқиғалардың жылу картасы және CSV-есеп; екі факторлы кіру (2FA) |
| **Патруль** | өз тапсырмалары (жаңа тапсырма бірден хабарланады); «жолда → оқиға орнында → аяқталды» мәртебелері; навигация (Google Maps / 2GIS); оқиға орнынан материал жүктеу; геолокацияны жіберу; камералар |
| **Әкімші** | оператордың барлық мүмкіндіктері, сонымен қатар пайдаланушылар мен рөлдер, патрульдер, оқиға түрлері, камералар, аудит журналы, жүйе мониторингі, хаттар журналы |

## Жаңа мүмкіндіктер (v2.1)

- **Үш тіл:** интерфейс қазақша, орысша және ағылшынша (жоғарғы жолақтағы ҚАЗ / РУС / ENG ауыстырғышы) — `static/js/i18n.js`.
- **Хабарламалар:** өтініш мәртебесі өзгергенде азаматқа браузер хабарламасы мен email; операторға жаңа шақыру, патрульге жаңа тапсырма туралы хабарлама — `app/mailer.py`.
- **Патрульдің қозғалысы:** «Жолға шықтым» басылғаннан кейін патруль картада оқиға орнына қарай жылжиды, келу уақыты (ETA) көрсетіледі; құрылғы GPS жіберсе, нақты орны қолданылады — `app/tracking.py`.
- **Екі факторлы аутентификация (2FA):** Google/Microsoft Authenticator кодтары (TOTP, RFC 6238) — `app/totp.py`.
- **Құпиясөзді қалпына келтіру:** email-ге бір реттік сілтеме (30 минут, дерекқорда тек хеші сақталады).
- **Жауап беру уақыты бойынша есеп:** кезеңдер (қабылдау → тағайындау → жолға шығу → келу → жабылу), медиана, 90-перцентиль, 15 минуттық норматив, аудандар/басымдық/патрульдер бойынша.
- **Жылу картасы:** оқиғалар жиі болатын аймақтар картада қызылмен көрсетіледі.
- **Киберқауіпсіздік (жалған хабарламаларға қарсы):** әр өтінішке 0–100 тәуекел бағасы қойылады — бот/скрипт клиенті, шетелдік IP/VPN (GeoIP), Қазақстаннан тыс уақыт белдеуі, жаңа аккаунт, бір желіден 3+ аккаунт, 3+ аккаунттан бірдей мәтін (бір үйдің Wi-Fi-ы немесе мобильді оператордың ортақ IP-і қалыпты саналады), бір түрдегі шақырулардың кенеттен көбеюі, бұрынғы жалған хабарламалар. Үйлестірілген шабуыл (мысалы, «банк терминалына шабуыл» туралы әр ауданнан жалған хабарламалар) **науқан** ретінде топталып, операторға қызыл баннермен көрсетіледі. Оператор өтініштің құрылғысын, IP-адресін, IP бойынша орнын, браузерін, уақыт белдеуін, орын көзін (GPS/карта) көреді және «Шынайы» / «Жалған хабарлама» деп белгілейді; әкімші желіні бұғаттай алады және шабуылды модельдей алады. Шұғыл хабарлама ешқашан жойылмайды — тек тексеруге белгіленеді — `app/antifraud.py`, `app/routes/security.py`, `static/js/views/security.js`.
- **Аккаунтты бұзудан қорғау:** бір email-ге бір IP-ден 5 рет қате құпиясөз → осы желіден 15 минутқа бұғаттау (`423`) және иесіне Telegram/email ескерту; жаңа құрылғыдан кірсе — «Бұл сіз бе?» ескертуі; профильде **Белсенді сессиялар** (құрылғы, IP, соңғы белсенділік) және «Басқа құрылғылардан шығу»; құпиясөз ауысқанда басқа құрылғылар автоматты шығарылады — `app/account_guard.py`.
- **Telegram-бот:** азаматқа мәртебе өзгерісі, операторға жаңа шақыру, патрульге жаңа тапсырма (Google Maps маршрутымен) Telegram-ға келеді; ботта `/status`, `/stop` командалары. Аккаунт профильден бір реттік сілтемемен қосылады — `app/telegram.py`, `app/routes/telegram.py`.

## Технологиялар

- **Backend:** Python 3.12, Flask 3, pydantic 2 (валидация), PyJWT, scrypt (құпиясөздерді хештеу)
- **Дерекқор:** PostgreSQL 16 (production, docker-compose), SQLite (әзірлеу және тесттер); ORM-модельдер — `app/models.py`
- **Frontend:** таза JavaScript-тегі SPA (ES-модульдер, жинаусыз), Leaflet + OpenStreetMap картасы, өз SVG-графиктері; бейімделгіш дизайн (компьютерде бүйір мәзір, телефонда төменгі мәзір)
- **DevOps:** Docker, docker-compose, GitHub Actions (тексеру → тесттер → қауіпсіздік сканері: Bandit, pip-audit, Trivy → PostgreSQL smoke + k6 → GHCR-ға образ → Render-ге деплой), Prometheus + Grafana, k6

## Жылдам іске қосу (жергілікті, 2 минут)

```bash
git clone https://github.com/madikhova/aya_2.git
cd aya_2
pip install -r requirements-dev.txt
python wsgi.py          # Windows: py wsgi.py
```

Браузерде ашыңыз: **http://localhost:5000**

Алғашқы іске қосуда демо-деректері бар `instance/qamqor.db` SQLite дерекқоры құрылады: 30 күндегі 64 өтініш, 4 патруль, 6 камера. Демо-деректерді қайта құру үшін серверді тоқтатып, осы файлды өшіріңіз.

**Демо-аккаунттар** (барлығының құпиясөзі `Qamqor2026`; кіру бетінде жылдам толтыру батырмалары бар):

| Рөл | Email |
|---|---|
| Азамат | `citizen@qamqor.kz`, `nurlan@example.kz` |
| 102 Оператор | `operator@qamqor.kz` |
| Патруль | `patrol12@qamqor.kz` (№12), `patrol3@qamqor.kz` (№3), `patrol7@qamqor.kz` (№7), `patrol9@qamqor.kz` (№9) |
| Әкімші | `admin@qamqor.kz` |

Әр рөлді **бір браузердің жеке қойындысында** ашуға болады — азамат, оператор және патруль бір уақытта жұмыс істейді. Қойынды бұрынғы рөлмен ашылса, «Басқа рөлмен кіру» батырмасын басыңыз.

«102» және «WhatsApp» батырмалары `EMERGENCY_PHONE` айнымалысындағы нөмірге апарады (әдепкі демо-нөмір: `+77021472239`).

## Docker-де іске қосу (қосымша + PostgreSQL + Prometheus + Grafana)

```bash
cp .env.example .env          # SECRET_KEY мен құпиясөздерді өзгертіңіз
docker compose up -d --build
```

- қосымша — http://localhost:8000
- Prometheus — http://localhost:9090 (ескерту ережелері: `monitoring/alerts.yml`)
- Grafana — http://localhost:3000 (`admin` / `GRAFANA_PASSWORD`), «QAMQOR 2.0 — мониторинг» дашборды автоматты түрде қосылады

## Бұлтқа орналастыру (Render)

Сайт Render бұлтында жұмыс істейді: **https://qamqor-2c5u.onrender.com**

- `render.yaml` — Render Blueprint: Docker-контейнердегі веб-сервис (`qamqor`) және басқарылатын PostgreSQL (`qamqor-db`). Екеуі бір аймақта (`oregon`) болуы міндетті, әйтпесе сервис дерекқордың ішкі адресіне қосыла алмайды.
- `SECRET_KEY` пен `METRICS_TOKEN` Render-де автоматты жасалады, `DATABASE_URL` дерекқордан өзі алынады. Құпия мәндер кодта сақталмайды.
- `main` тармағына әр merge-тен кейін Render сайтты өзі жаңартады (`autoDeploy: true`). GitHub Actions-тағы **Deploy to Render** қадамы деплойдан кейін `/api/health` арқылы сайттың тірі екенін тексереді (GitHub → Settings → Secrets and variables → Actions → Variables → `APP_URL`).
- Telegram-ботты қосу үшін Render-де `TELEGRAM_BOT_TOKEN` және `TELEGRAM_BOT_USERNAME` айнымалыларын қосыңыз (бот @BotFather арқылы жасалады); webhook сайт іске қосылғанда өзі тіркеледі.
- Email-хаттарды нақты жіберу үшін Render-де `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` айнымалыларын қосыңыз; әйтпесе хаттар әкімшінің «Хаттар журналына» ғана жазылады.

Қадамдар — [docs/DEPLOY.md](docs/DEPLOY.md).

## Негізгі API адрестері

Барлық API `/api` астында, JSON форматында. Толық тізім — [docs/API.md](docs/API.md).

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` — тіркелу, кіру, шығу, профиль. 2FA қосулы болса, `POST /api/auth/login/2fa` арқылы код жіберіледі.
- `POST /api/auth/password/forgot`, `POST /api/auth/password/reset` — құпиясөзді email арқылы қалпына келтіру.
- `GET /api/incidents?q=&status=&type_id=&priority=&district=&date_from=&date_to=&sort=&order=&page=&per_page=` — өтініштер: іздеу, сүзгі, сұрыптау және беттеу; `POST /api/incidents` — жаңа өтініш.
- `PATCH /api/incidents/{id}/status`, `POST /api/incidents/{id}/assign` — мәртебе және патрульді тағайындау; `/messages`, `/attachments`, `/rate` — чат, файлдар, баға.
- `GET /api/patrols?near_lat=&near_lng=` — патрульдер, қашықтығы және келу уақыты; `PATCH /api/patrols/me/location` — патрульдің GPS-і.
- `GET /api/stats/summary`, `/api/stats/response-times`, `/api/stats/heatmap`, `/api/stats/export.csv` — статистика, жауап уақыты, жылу картасы, CSV.
- `/api/admin/users`, `/api/admin/incident-types`, `/api/admin/cameras`, `/api/admin/audit-logs`, `/api/admin/emails`, `/api/admin/system` — әкімші API-лері.
- `GET/POST/DELETE /api/telegram/link`, `GET /api/telegram/status` — Telegram-ды қосу/өшіру; `POST /api/telegram/webhook` — бот жаңартулары (құпия тақырыппен).
- `GET /api/security/overview`, `POST /api/incidents/{id}/verdict`, `GET/POST/DELETE /api/security/blocked-ips`, `POST /api/security/simulate[/clear]` — киберқауіпсіздік орталығы: күдікті өтініштер, шабуыл науқандары, тексеру шешімі, IP бұғаттау, шабуылды модельдеу.
- `GET /api/auth/sessions`, `DELETE /api/auth/sessions/{id}`, `POST /api/auth/sessions/revoke-others` — белсенді сессиялар.
- `GET /api/health` — сервер мен дерекқордың күйі; `GET /api/metrics` — Prometheus метрикалары.

Қорғалған API-лер HttpOnly cookie (браузер) немесе `Authorization: Bearer <token>` тақырыбы арқылы жұмыс істейді; cookie-мен өзгертетін сұрауларға `X-CSRF-Token` керек.

## Тесттер

```bash
pytest                                  # 175 тест: unit + integration
pytest --cov=app --cov-report=term      # қамту пайызымен
python scripts/smoke_test.py http://localhost:5000   # іске қосылған серверді тексеру
k6 run loadtest/k6.js                   # жүктеме тесті (PROFILE=smoke|load|stress)
python loadtest/python_load.py http://localhost:5000 50 45   # k6 жоқ болса
```

Толығырақ — [docs/TESTING.md](docs/TESTING.md).

## Жоба құрылымы

```
qamqor/
├── app/                      # backend
│   ├── __init__.py           # қосымша фабрикасы, create-admin CLI командасы
│   ├── config.py             # орта айнымалыларынан баптаулар
│   ├── db.py                 # дерекқор сұлбасы және қатынау қабаты (SQLite / PostgreSQL)
│   ├── models.py             # ORM-модельдер (мәндер) — Data Mapper
│   ├── security.py           # scrypt, JWT, CSRF, рөлдер, rate limit, тақырыптар, енгізуді тазалау
│   ├── validation.py         # барлық кіріс деректердің pydantic-схемалары
│   ├── listing.py            # беттеу, ақ тізім бойынша сұрыптау, іздеу
│   ├── monitoring.py         # JSON-логтар, X-Request-ID, Prometheus метрикалары, аудит
│   ├── errors.py             # қателердің бірыңғай форматы
│   ├── seed.py               # анықтамалықтар және демо-деректер
│   ├── antifraud.py          # жалған хабарламалардың тәуекел бағасы, шабуыл науқандары, GeoIP
│   ├── account_guard.py      # аккаунтты бұғаттау, жаңа құрылғы ескертуі, белсенді сессиялар
│   ├── telegram.py · mailer.py · totp.py · tracking.py
│   └── routes/               # REST API: auth, incidents, patrols, admin, stats, security, telegram
├── static/                   # frontend (SPA)
│   ├── index.html, css/app.css, img/logo.svg, img/hero.jpg
│   └── js/  api.js · ui.js · store.js · app.js · views/*.js (cctv.js — бейнебақылау)
├── tests/  unit/ · integration/
├── loadtest/k6.js            # жүктеме тесті
├── monitoring/               # prometheus.yml, alerts.yml, grafana (datasource + dashboard)
├── scripts/smoke_test.py
├── docs/                     # API, архитектура, деплой, пайдаланушы нұсқаулығы, жоспар, тесттер
├── .github/workflows/ci.yml  # CI/CD (+ security scan)
├── .github/dependabot.yml    # тәуелділіктерді автоматты жаңарту
├── Dockerfile · docker-compose.yml · gunicorn.conf.py · render.yaml · Procfile
└── requirements.txt · requirements-dev.txt · pyproject.toml · .env.example
```

## Құжаттама

| Құжат | Мазмұны |
|---|---|
| [docs/API.md](docs/API.md) | REST API-дің барлық эндпоинттері, параметрлер, жауап кодтары, мысалдар |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | архитектура, дерекқор сұлбасы, өтініштің өмірлік циклі, қауіпсіздік, логтау және мониторинг |
| [docs/DEPLOY.md](docs/DEPLOY.md) | орнату, орта айнымалылары, Render-ге деплой, бұлттағы мониторинг |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | әр рөлге арналған пайдаланушы нұсқаулығы |
| [docs/TESTING.md](docs/TESTING.md) | тестілеу стратегиясы, кодтың қамтылуы |
| [docs/LOAD_TEST.md](docs/LOAD_TEST.md) | жүктеме және стресс-тест нәтижелері |
| [docs/WEEKLY_REPORTS.md](docs/WEEKLY_REPORTS.md) | 15 аптаның есептері |
| [CONTRIBUTING.md](CONTRIBUTING.md) | тармақтар, коммиттер, pull request ережелері |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | мақсаттар, көлем, командадағы рөлдер, апталық жоспар, тармақтау және код стилі |

## Талаптарға сәйкестік

| Талап | Қай жерде орындалған |
|---|---|
| Тіркелу, кіру, шығу | `app/routes/auth.py`, `static/js/views/auth.js`; шыққанда токен кері қайтарылады |
| Рөлдер | 4 рөл, `roles_required` декораторы, деректерді рөл бойынша көру (`scope_where`) |
| Негізгі функционал | өтініштер, мәртебелер, патрульді қашықтық бойынша тағайындау, чат, файлдар, бағалау, карта, камералар |
| Әкімші панелі | `static/js/views/admin.js` — пайдаланушылар, патрульдер, түрлер, камералар, аудит, мониторинг |
| Бейімделгіш интерфейс | `static/css/app.css` (mobile-first, телефонда кестелер карточкаға айналады) |
| Дерекқор және ORM | 20 кесте, индекстер, сыртқы кілттер — `app/db.py`; ORM-мәндер — `app/models.py` |
| REST API | `/api/...`, JSON, дұрыс кодтар 200/201/204/400/401/403/404/409/413/415/422/429 |
| Валидация және қателер | клиентте: `ui.js` ішіндегі `buildForm`; серверде: pydantic + қателердің бірыңғай форматы |
| Іздеу және сүзгі | өтініштер, пайдаланушылар, патрульдер, камералар, аудит |
| Сұрыптау және беттеу | `app/listing.py`, сұрыптау тек ақ тізім бойынша |
| Логтау және мониторинг | JSON-логтар, дерекқордағы аудит, `/api/metrics`, `/api/health`, Grafana, ескертулер |
| Тесттер | 175 pytest-тест (unit + integration), CI-да PostgreSQL-ге қарсы smoke және k6 |
| Қауіпсіздік | scrypt, 2FA (TOTP), құпиясөзді қауіпсіз қалпына келтіру, енгізуді тазалау, параметрленген сұраулар, CSP, CSRF, rate limit, файлдарды қолтаңба бойынша тексеру; жалған/үйлестірілген хабарламаларды анықтау (тәуекел бағасы, шабуыл науқандары, IP бұғаттау); аккаунтты бұғаттау, жаңа құрылғы ескертуі, белсенді сессиялар |
| Деплой | Render: https://qamqor-2c5u.onrender.com, `render.yaml` (Blueprint), `main`-ден автоматты деплой |
| Docker | `Dockerfile`, `docker-compose.yml` |
| CI/CD | `.github/workflows/ci.yml` (lint, тесттер, Bandit + pip-audit + Trivy, PostgreSQL smoke + k6, GHCR, деплой); `.github/dependabot.yml` |
| Жүктеме тесті | `loadtest/k6.js` (CI-да, PostgreSQL): 50 VU, 18 092 сұрау, p95 = 66,1 мс, қателер 0% |

## Маңызды шектеулер

- Бұл — оқу жобасы. «102» және WhatsApp батырмалары демо-нөмірге (`EMERGENCY_PHONE`) апарады, нақты полиция қызметіне қосылмаған. Шұғыл жағдайда **102** нөміріне тікелей қоңырау шалыңыз.
- Бейнебақылау камералары — демонстрацияға арналған модельдеу; нақты қала камераларына қосылмаған.
- Render тегін тарифінде сервис 15 минут сұраусыз тұрса «ұйықтайды» (алғашқы ашылу 30–60 с), тегін дерекқор 30 күннен кейін өшіріледі, жүктелген файлдар қайта деплойда жоғалады.
- Ортақ демо-аккаунттардың (`...@qamqor.kz`) құпиясөзі мен 2FA-сын өзгертуге болмайды; бұл мүмкіндіктерді тексеру үшін жаңа аккаунт тіркеңіз.
- Демо-нұсқада нақты адамдардың жеке деректерін сақтамаңыз.

## Авторы

Мадихова Аягөз Салауатовна
