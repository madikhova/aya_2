# QAMQOR 2.0

**Қауіпсіз қоғам – бірлескен жауапкершілік.**

QAMQOR 2.0 — азаматтар полицияға оқиға туралы хабарлайтын веб-жүйе. Азамат өтініш береді, 102 операторы шақыруды қабылдап, патрульге жібереді, патруль тапсырманы орындап, оқиға орнынан есеп береді. Әкімші анықтамалықтарды, пайдаланушыларды басқарады және жүйенің жұмысын бақылайды.

| Рөл | Мүмкіндіктері |
|---|---|
| **Азамат** | тіркелу; оқиға орнын картада белгілеп, фото/видео/аудио тіркеп өтініш беру; «102» қоңырауы және дайын мәтінмен WhatsApp; мәртебені бақылау; оператормен чат; өтінішті қайтарып алу; қызметті бағалау |
| **102 Оператор** | шақырулар тізімі (іздеу, сүзгі, сұрыптау, беттеу, дыбыстық сигнал); шақырулар мен патрульдер картасы; қабылдау/бас тарту; ең жақын бос патрульді тағайындау; басымдық; азаматпен чат, қоңырау, WhatsApp; тікелей эфирдегі камералар (рұқсат тексеріледі); статистика және CSV-есеп |
| **Патруль** | өз тапсырмалары (жаңа тапсырма бірден хабарланады); «жолда → оқиға орнында → аяқталды» мәртебелері; навигация (Google Maps / 2GIS); оқиға орнынан материал жүктеу; геолокацияны жіберу; камералар |
| **Әкімші** | оператордың барлық мүмкіндіктері, сонымен қатар пайдаланушылар мен рөлдер, патрульдер, оқиға түрлері, камералар, аудит журналы, жүйе мониторингі |

## Технологиялар

- **Backend:** Python 3.12, Flask 3, pydantic 2 (валидация), PyJWT, scrypt (құпиясөздерді хештеу)
- **Дерекқор:** PostgreSQL 16 (production, docker-compose), SQLite (әзірлеу және тесттер); ORM-модельдер — `app/models.py`
- **Frontend:** таза JavaScript-тегі SPA (ES-модульдер, жинаусыз), Leaflet + OpenStreetMap картасы, өз SVG-графиктері; бейімделгіш дизайн (компьютерде бүйір мәзір, телефонда төменгі мәзір)
- **DevOps:** Docker, docker-compose, GitHub Actions (тексеру → тесттер → PostgreSQL smoke + k6 → GHCR-ға образ → Render-ге деплой), Prometheus + Grafana, k6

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

## Тесттер

```bash
pytest                                  # 118 тест: unit + integration (қамту 91,4%)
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
│   └── routes/               # REST API: auth, incidents, patrols, admin, stats
├── static/                   # frontend (SPA)
│   ├── index.html, css/app.css, img/logo.svg, img/hero.jpg
│   └── js/  api.js · ui.js · store.js · app.js · views/*.js (cctv.js — бейнебақылау)
├── tests/  unit/ · integration/
├── loadtest/k6.js            # жүктеме тесті
├── monitoring/               # prometheus.yml, alerts.yml, grafana (datasource + dashboard)
├── scripts/smoke_test.py
├── docs/                     # API, архитектура, деплой, пайдаланушы нұсқаулығы, жоспар, тесттер
├── .github/workflows/ci.yml  # CI/CD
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
| [docs/TESTING.md](docs/TESTING.md) | тестілеу стратегиясы, кодтың қамтылуы (91,4%) |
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
| Дерекқор және ORM | 10 кесте, индекстер, сыртқы кілттер — `app/db.py`; ORM-мәндер — `app/models.py` |
| REST API | `/api/...`, JSON, дұрыс кодтар 200/201/204/400/401/403/404/409/413/415/422/429 |
| Валидация және қателер | клиентте: `ui.js` ішіндегі `buildForm`; серверде: pydantic + қателердің бірыңғай форматы |
| Іздеу және сүзгі | өтініштер, пайдаланушылар, патрульдер, камералар, аудит |
| Сұрыптау және беттеу | `app/listing.py`, сұрыптау тек ақ тізім бойынша |
| Логтау және мониторинг | JSON-логтар, дерекқордағы аудит, `/api/metrics`, `/api/health`, Grafana, ескертулер |
| Тесттер | 118 pytest-тест, кодтың 91,4%-ы қамтылған, CI-да PostgreSQL-ге қарсы smoke |
| Қауіпсіздік | scrypt, енгізуді тазалау, параметрленген сұраулар, CSP, CSRF, rate limit, файлдарды қолтаңба бойынша тексеру |
| Деплой | `render.yaml` + CI-дан deploy hook |
| Docker | `Dockerfile`, `docker-compose.yml` |
| CI/CD | `.github/workflows/ci.yml` |
| Жүктеме тесті | `loadtest/k6.js`, `loadtest/python_load.py`; 50 VU: p95 = 28,6 мс, қателер 0% |

## Авторы

Мадихова Аягөз Салауатовна
