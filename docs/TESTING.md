# Тестілеу

**Нәтиже:** 175 автотест, барлығы өтеді. Төмендегі қамту кестесі v2.1 нұсқасында (150 тест) өлшенген — `app/` кодының **91,9%**; жаңа киберқауіпсіздік модуліне 18 интеграциялық тест қосылды. Production ортасындағы k6 жүктеме тестінде (gunicorn + PostgreSQL, 50 пайдаланушы, 18 092 сұрау) қателер **0%**, p95 = **66,1 мс** (толығырақ — [LOAD_TEST.md](LOAD_TEST.md)).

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
| `app/models.py` | 149 | 149 | 100,0 |
| `app/totp.py` | 36 | 36 | 100,0 |
| `app/listing.py` | 48 | 47 | 97,9 |
| `app/tracking.py` | 42 | 41 | 97,6 |
| `app/security.py` | 145 | 141 | 97,2 |
| `app/config.py` | 33 | 32 | 97,0 |
| `app/validation.py` | 166 | 161 | 97,0 |
| `app/routes/auth.py` | 194 | 186 | 95,9 |
| `app/routes/stats.py` | 150 | 142 | 94,7 |
| `app/monitoring.py` | 106 | 100 | 94,3 |
| `app/routes/telegram.py` | 114 | 105 | 92,1 |
| `app/mailer.py` | 46 | 42 | 91,3 |
| `app/errors.py` | 45 | 41 | 91,1 |
| `app/routes/incidents.py` | 292 | 264 | 90,4 |
| `app/routes/admin.py` | 155 | 136 | 87,7 |
| `app/db.py` | 75 | 64 | 85,3 |
| `app/telegram.py` | 67 | 53 | 79,1 |
| `app/routes/patrols.py` | 101 | 77 | 76,2 |
| `app/__init__.py` | 67 | 50 | 74,6 |
| **Барлығы** | **2031** | **1867** | **91,9** |

Өлшенген күні: 02.12.2026. `app/seed.py` (демо-деректер) есепке кірмейді. Қамтылмаған жолдардың көбі — тек PostgreSQL-де орындалатын тармақтар (`db.py`) және CLI командасы (`__init__.py`). CI-да `pytest-cov` ресми есепті `coverage.xml` артефакты ретінде сақтайды.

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
- `test_totp_matches_rfc6238_vectors` — 2FA кодтары RFC 6238 стандартының ресми мысалдарымен сәйкес; `test_totp_verify_window_and_replay` — бір кодты екі рет қолдануға болмайды.
- `test_mfa_full_flow` — 2FA қосылған аккаунт: құпиясөзден кейін тек аралық токен беріледі, ол сессия ретінде жарамайды, қате код қабылданбайды, аралық токен бір рет қана қолданылады.
- `test_password_reset_flow` — тіркелген/тіркелмеген email-ге жауап бірдей, токен дерекқорда тек хеш түрінде, бір рет қолданылады; `test_password_reset_token_expires`.
- `test_shared_demo_accounts_are_locked` — ортақ демо-аккаунттардың құпиясөзі мен 2FA-сын өзгертуге болмайды.
- `test_patrol_moves_towards_incident`, `test_real_gps_overrides_simulation` — патрульдің оқиға орнына қарай қозғалысы және нақты GPS-тің басымдығы.
- `test_response_times_report`, `test_heatmap_points` — жауап беру уақыты есебі (орташа, медиана, норматив) және жылу картасының нүктелері.
- `test_link_flow`, `test_webhook_requires_secret`, `test_notifications` — Telegram: бір реттік сілтемемен байланыстыру, webhook құпиясыз қабылданбайды, азаматқа/операторға/патрульге хабарламалар (Telegram API жалған).
- `tests/integration/test_security_antifraud.py` (17 тест) — бот-клиент пен шетелдік уақыт белдеуі тәуекелді арттырады; браузерден, тәжірибелі аккаунттан келген өтініш «төмен»; бір IP-ден 3 аккаунт → `ip:` науқаны; әртүрлі IP-ден бірдей мәтін → `text:` науқаны; бір түрдің кенеттен көбеюі → `surge:`; бұғатталған IP → +50, бірақ өтініш **қабылданады**; «Жалған хабарлама» шешімі өтінішті жабады және патрульді босатады, келесі өтініштерге +30; тәуекел мен IP деректерін азамат пен патруль **көрмейді** (тек operator/admin); модельдеу 6 жалған өтініш жасап, науқанды көрсетеді және тазаланады; бір Wi-Fi-дан екі адамның өтініші «төмен» болып қалады; Cloudflare/ішкі IP жазылып қалған ескі өтініштердің бағасы түзетіледі; шолу әдепкі бойынша тек тексеруді күтетіндерді көрсетеді.
- `tests/integration/test_account_guard.py` (6 тест) — 5 қате құпиясөзден кейін (email, IP) бұғатталады (`423`), дұрыс құпиясөз де қабылданбайды, ал басқа IP-ден иесі кіре алады; жоқ email-ге жауап бірдей (аккаунттың бар-жоғы ашылмайды); сәтті кіру санағышты нөлдейді; жаңа құрылғы ескертуі (бірінші кіруде — жоқ); сессиялар тізімі, біреуін / басқасының бәрін шығару, шығарылған токен 401; құпиясөз ауысқанда басқа құрылғылар шығарылады.
- `test_status_change_emails_citizen`, `test_outbox_queued_and_delivered` — мәртебе өзгергенде азаматқа хат, SMTP арқылы жіберу (жалған сервермен).

## Жүктеме тестілеуі

Сценарий, нәтижелер және қорытынды — [LOAD_TEST.md](LOAD_TEST.md).

| Профиль | Жүктеме | Команда |
|---|---|---|
| smoke | 5 VU, 20 с | `PROFILE=smoke k6 run loadtest/k6.js` |
| load (әдепкі) | 0 → 20 → 50 VU, 2 мин | `k6 run loadtest/k6.js` |
| stress | 200 VU-ға дейін, 3 мин | `PROFILE=stress k6 run loadtest/k6.js` |

Табалдырықтар: қателер < 1%, p95 < 500 мс, p99 < 1500 мс, өтініштер тізімінің p95 < 400 мс, сәтті тексерулер > 99%.

CI-да `load` профилі gunicorn + PostgreSQL-ге қарсы іске қосылады, нәтижесі — `k6-summary.json` артефакты.
