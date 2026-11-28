# Тестілеу

**Нәтиже:** 118 автотест, барлығы өтеді; `app/` кодының **91,4%** жолы тесттермен қамтылған. Жүктеме тестінде 50 бір мезгілдегі пайдаланушыда қателер **0%**, p95 = **29 мс** (толығырақ — [LOAD_TEST.md](LOAD_TEST.md)).

## Тестілеу деңгейлері

| Деңгей | Құрал | Қайда | Не тексереді |
|---|---|---|---|
| Unit (модульдік) | pytest | `tests/unit/` | валидация және енгізуді тазалау, хештеу, JWT (жалған, мерзімі өткен), rate limiter, LIKE экрандау, CSV қорғауы, қашықтықты есептеу, ORM-модельдер (сұлбаға сәйкестігі, CRUD, белгісіз өрістерден қорғау) |
| Integration (интеграциялық) | pytest + Flask test client, әр тестке жеке уақытша SQLite | `tests/integration/` | API толығымен: тіркелу/кіру/шығу, cookie + CSRF, рөлдер және деректерді оқшаулау, өтініштің өмірлік циклі, рұқсат етілмеген ауысулар, іздеу/сүзгі/сұрыптау/беттеу, SQL-инъекция және XSS әрекеттері, файл жүктеу, админ CRUD, статистика, CSV, метрикалар, қауіпсіздік тақырыптары |
| PostgreSQL-ге қарсы smoke | `scripts/smoke_test.py` | CI: `postgres-smoke-and-load` | gunicorn астында нақты PostgreSQL-дегі сол код: өтініш беруден бағалауға дейінгі толық сценарий, RBAC |
| UI (автоматтандырылған) | Playwright | `scripts/ui_walkthrough.py` | 4 рөлдің барлық беттері компьютерде (1440 px) және телефонда (390 px), JS қателерінің жоқтығы |
| Жүктеме | k6, Python | `loadtest/k6.js`, `loadtest/python_load.py` | жүктеме кезіндегі өнімділік пен тұрақтылық |

## Іске қосу

```bash
pip install -r requirements-dev.txt
pytest                                           # барлық тесттер
pytest tests/unit                                # тек модульдік
pytest -k csrf -v                                # атауы бойынша
pytest --cov=app --cov-report=html               # қамту есебі htmlcov/ ішінде
```

## Кодтың қамтылуы (coverage)

| Модуль | Жолдар | Қамтылған | % |
|---|---|---|---|
| `app/models.py` | 167 | 167 | 100,0 |
| `app/routes/auth.py` | 97 | 95 | 97,9 |
| `app/security.py` | 156 | 152 | 97,4 |
| `app/validation.py` | 165 | 160 | 97,0 |
| `app/config.py` | 31 | 30 | 96,8 |
| `app/listing.py` | 60 | 58 | 96,7 |
| `app/routes/stats.py` | 133 | 124 | 93,2 |
| `app/routes/incidents.py` | 336 | 311 | 92,6 |
| `app/errors.py` | 53 | 49 | 92,5 |
| `app/monitoring.py` | 134 | 117 | 87,3 |
| `app/routes/admin.py` | 188 | 162 | 86,2 |
| `app/db.py` | 77 | 65 | 84,4 |
| `app/routes/patrols.py` | 116 | 90 | 77,6 |
| `app/__init__.py` | 75 | 54 | 72,0 |
| **Барлығы** | **1788** | **1634** | **91,4** |

Өлшенген күні: 28.11.2026. `app/seed.py` (демо-деректер) есепке кірмейді. Қамтылмаған жолдардың көбі — тек PostgreSQL-де орындалатын тармақтар (`db.py`) және CLI командасы (`__init__.py`). CI-да `pytest-cov` ресми есепті `coverage.xml` артефакты ретінде сақтайды.

## Нені тексереді (таңдамалы)

- `test_full_lifecycle` — азамат өтініш береді → оператор қабылдап, патруль тағайындайды → патруль жолға шығып, келіп, жабады → патруль қайта бос → 6 оқиғадан тұратын тарих → баға; қайта бағалауға тыйым.
- `test_cookie_session_requires_csrf_for_writes` — `X-CSRF-Token` болмаса немесе жалған болса, жазуға тыйым (403), дұрыс болса — рұқсат.
- `test_citizens_isolated` — басқа азаматтың өтініші қолжетімсіз (404), тізімде көрінбейді.
- `test_bad_list_params` — `sort=id;DROP TABLE users`, `type_id=1 OR 1=1`, `per_page=1000` және т.б. → 400.
- `test_sql_injection_in_search_is_harmless`, `test_search_wildcards_are_literal`.
- `test_stored_xss_is_sanitized`, `test_upload_rejects_bad_files` (PNG болып көрінетін HTML, .exe).
- `test_logout_revokes_token`, `test_login_rate_limit`, `test_jwt_tampered_rejected`.
- `test_two_roles_in_one_browser`, `test_csrf_token_is_bound_to_role_session` — бір браузердегі рөлдердің сессиялары тәуелсіз.
- `test_camera_view_access_is_audited` — камераларға рөл бойынша қатынау және аудитке жазу.

## Жүктеме тестілеуі

Сценарий, нәтижелер және қорытынды — [LOAD_TEST.md](LOAD_TEST.md).

| Профиль | Жүктеме | Команда |
|---|---|---|
| smoke | 5 VU, 20 с | `PROFILE=smoke k6 run loadtest/k6.js` |
| load (әдепкі) | 0 → 20 → 50 VU, 2 мин | `k6 run loadtest/k6.js` |
| stress | 200 VU-ға дейін, 3 мин | `PROFILE=stress k6 run loadtest/k6.js` |

Табалдырықтар: қателер < 1%, p95 < 500 мс, p99 < 1500 мс, өтініштер тізімінің p95 < 400 мс, сәтті тексерулер > 99%.

CI-да `load` профилі gunicorn + PostgreSQL-ге қарсы іске қосылады, нәтижесі — `k6-summary.json` артефакты.
