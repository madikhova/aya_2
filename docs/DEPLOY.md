# Орнату және деплой

## 1. Талаптар

- Python 3.11+ (3.12 ұсынылады)
- Контейнерлер үшін: `docker compose` бар Docker 24+ (Windows-та — Docker Desktop)
- Жүктеме тесті үшін: [k6](https://k6.io/docs/get-started/installation/) немесе Docker

## 2. Жергілікті әзірлеу

```bash
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python wsgi.py                       # http://localhost:5000, SQLite + демо-деректер
```

Windows-та `python` орнына `py` командасын қолданыңыз.

Орта айнымалылары shell-де беріледі (қосымша `.env` файлын өзі оқымайды — оны `docker compose` қолданады):

```bash
export SECRET_KEY=$(python -c "import secrets;print(secrets.token_hex(32))")
export DATABASE_URL=postgresql://qamqor:pass@localhost:5432/qamqor   # PostgreSQL керек болса
FLASK_DEBUG=1 python wsgi.py
```

Әкімшіні қолмен қосу:

```bash
flask --app wsgi create-admin admin@example.kz "Аты Жөні"     # құпиясөзді өзі сұрайды
```

### Орта айнымалылары

| Айнымалы | Әдепкі мәні | Мақсаты |
|---|---|---|
| `APP_ENV` | `development` | `production` болса, `SECRET_KEY` міндетті және cookie тек HTTPS арқылы |
| `SECRET_KEY` | іске қосқанда кездейсоқ | JWT қолтаңбасы. **Production-да міндетті**, ≥ 32 таңба |
| `DATABASE_URL` | `sqlite:///instance/qamqor.db` | `postgresql://...` немесе `postgres://...` |
| `COOKIE_SECURE` | production-да `true` | cookie-ді тек HTTPS арқылы беру |
| `SEED_DEMO` | `true` | бос дерекқорды демо-деректермен толтыру |
| `JWT_TTL_MINUTES` | `480` | сессия ұзақтығы (минут) |
| `MAX_UPLOAD_MB` | `10` | файлдың ең үлкен көлемі |
| `LOGIN_RATE_LIMIT` | `10` | бір IP-ден минутына кіру әрекеттерінің саны |
| `UPLOAD_DIR`, `LOG_DIR` | `instance/uploads`, `logs` | файлдар мен логтар папкалары |
| `LOG_LEVEL` | `INFO` | логтау деңгейі |
| `METRICS_TOKEN` | — | берілсе, `/api/metrics` үшін `Authorization: Bearer <token>` керек |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | — | іске қосқанда әкімші жоқ болса, оны құру |
| `EMERGENCY_PHONE` | `+77021472239` | «102» батырмасы қоңырау шалатын нөмір (демо) |
| `WHATSAPP_PHONE` | = `EMERGENCY_PHONE` | «WhatsApp» батырмаларының нөмірі |
| `WEB_CONCURRENCY`, `GUNICORN_THREADS` | `1`, `8` | gunicorn процестері мен ағындары |
| `SMTP_HOST`, `SMTP_PORT` | —, `587` | email жіберу (құпиясөзді қалпына келтіру, мәртебе хабарламалары). Берілмесе, хаттар тек «Хаттар журналына» жазылады |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | — | SMTP логин/құпиясөз және жіберуші. Gmail үшін: `smtp.gmail.com`, 587, «App password» |
| `TELEGRAM_BOT_TOKEN` | — | Telegram-бот токені (@BotFather береді). Құпия: кодқа және скриншотқа түспеуі керек. Берілмесе, бот функциялары өшірулі |
| `TELEGRAM_BOT_USERNAME` | — | боттың username-і, `@`-сыз (мысалы `qamqor_102_bot`) |
| `PUBLIC_URL` | `RENDER_EXTERNAL_URL` | webhook адресі үшін сайттың сыртқы адресі; Render-де өздігінен беріледі |
| `SMTP_TLS` | `true` | 587-портта STARTTLS; 465-порт болса SSL автоматты қолданылады |

Дерекқор сұлбасы іске қосқанда автоматты түрде құрылады (`CREATE TABLE IF NOT EXISTS`).

**Дерекқор.** Жергілікті ортада бұл `instance/qamqor.db` файлы (SQLite). Оны [DB Browser for SQLite](https://sqlitebrowser.org/) бағдарламасымен немесе VS Code-тағы SQLite Viewer кеңейтімімен ашып, қорғауда кестелерді көрсетуге болады. Docker-де және Render-де PostgreSQL қолданылады. Демо-деректерді қайта құру үшін серверді тоқтатып, `instance/qamqor.db` файлын өшіріңіз — келесі іске қосқанда дерекқор қайта құрылады.

## 3. Docker Compose

```bash
cp .env.example .env     # SECRET_KEY, POSTGRES_PASSWORD, GRAFANA_PASSWORD мәндерін міндетті түрде өзгертіңіз
docker compose up -d --build
docker compose ps        # app күйі healthy болуы керек
docker compose logs -f app
```

Windows-та `cp` орнына `copy` жазыңыз және алдымен Docker Desktop-ты іске қосыңыз.

| Сервис | Адрес | Мақсаты |
|---|---|---|
| app | http://localhost:8000 | қосымша (gunicorn) |
| db | — | PostgreSQL 16, `pgdata` томы |
| prometheus | http://localhost:9090 | әр 15 с сайын метрикалар жинау, ескертулер |
| grafana | http://localhost:3000 | «QAMQOR 2.0 — мониторинг» дашборды |

`.env` ішінде `METRICS_TOKEN` өзгертсеңіз, `monitoring/prometheus.yml` ішіндегі `credentials` мәнін де өзгертіңіз.

Тоқтату: `docker compose down` (деректер томдарда сақталады). Толық тазалау: `docker compose down -v`.

## 4. Render-ге деплой (ұсынылады)

1. Репозиторийді GitHub-қа жүктеңіз.
2. Render → **New → Blueprint** → репозиторийді таңдаңыз. Render `render.yaml` файлын оқып, мыналарды құрады:
   - `Dockerfile` негізіндегі `qamqor` веб-сервисі, health-check: `/api/health`;
   - тегін PostgreSQL `qamqor-db` дерекқоры, оның қосылу жолы `DATABASE_URL` айнымалысына жазылады;
   - кездейсоқ `SECRET_KEY` және `METRICS_TOKEN`.
3. Алғашқы деплойдың аяқталуын күтіп, `https://<атауы>.onrender.com` ашыңыз.
4. Автоматты деплой: `render.yaml` ішінде `autoDeploy: true`, яғни `main` тармағына әр push-тан кейін Render сайтты өзі жаңартады.
   Қосымша (міндетті емес): деплойды тек CI жасыл болғаннан кейін бастау үшін `autoDeploy: false` қойып, GitHub-қа мыналарды қосыңыз:
   - Render → сервис → **Settings → Deploy Hook** → URL-ді көшіріңіз;
   - GitHub → **Settings → Secrets and variables → Actions**: `RENDER_DEPLOY_HOOK_URL` құпиясы = хук URL-і; `APP_URL` айнымалысы = `https://<атауы>.onrender.com`.
5. Қорғаудан кейін `SEED_DEMO=false` қойып, әкімшіні `ADMIN_EMAIL`/`ADMIN_PASSWORD` арқылы құрыңыз.

Render тегін жоспарының ерекшеліктері: сервис 15 минут сұраусыз тұрса ұйықтап қалады (алғашқы сұрау ~30–60 с), диск уақытша — жүктелген файлдар қайта деплойда жоғалады (тұрақты сақтау үшін Render Disk немесе S3), тегін дерекқор 30 күннен кейін өшіріледі.

### Баламалар

- **Heroku:** `Procfile` бар. `heroku create`, `heroku addons:create heroku-postgresql`, `heroku config:set SECRET_KEY=... APP_ENV=production`, `git push heroku main`.
- **Кез келген VPS / AWS EC2 / Azure VM:** `docker compose up -d` + HTTPS үшін 8000 порттың алдына Nginx/Caddy. Образды CI `ghcr.io/<owner>/qamqor:latest` адресіне жариялайды.

## 5. Бұлттағы деплойды мониторингтеу

Render-де Prometheus-ты қатар іске қосу мүмкін емес, сондықтан екі нұсқа бар:

1. **Жергілікті Prometheus бұлттан метрика жинайды.** `monitoring/prometheus.yml` ішіндегі `qamqor-render` job-ының түсініктемесін алып тастап, доменді және Render-дегі `METRICS_TOKEN` мәнін жазыңыз, содан кейін `docker compose up -d prometheus grafana` іске қосыңыз.
2. **Grafana Cloud (тегін).** Стек құрып, `https://<атауы>.onrender.com/api/metrics` адресімен және Bearer-токенмен «Prometheus metrics endpoint» интеграциясын қосыңыз, содан кейін `monitoring/grafana/dashboards/qamqor.json` дашбордын импорттаңыз.

Логтар — Render → сервис → **Logs** (JSON жолдары, `request_id` бойынша сүзгі). Сырттан қолжетімділікті тексеру — UptimeRobot арқылы `/api/health`.

## 6. CI/CD (GitHub Actions)

`.github/workflows/ci.yml`:

```mermaid
flowchart LR
  push[push / PR] --> lint[Lint<br/>ruff + JS]
  push --> test[pytest<br/>coverage]
  test --> pg[PostgreSQL smoke<br/>+ k6 жүктеме]
  push --> sec[Security<br/>Bandit + pip-audit + Trivy]
  lint --> docker[Docker build<br/>GHCR-ға push]
  test --> docker
  sec --> docker
  docker --> deploy[Render-ге деплой<br/>тек main]
  pg --> deploy
  deploy --> health[/api/health тексеру]
```

Әр іске қосудың артефактілері: `coverage.xml`, `junit.xml`, `k6-summary.json`, `app.log`, `security-reports` (`bandit-report.txt`, `pip-audit.txt`, `trivy-report.txt`).

**Security** job: Bandit — Python кодындағы қауіпті үлгілер (HIGH табылса, pipeline тоқтайды); pip-audit — `requirements.txt` тәуелділіктеріндегі белгілі CVE; Trivy — Docker образындағы ОЖ пакеттері мен кітапханалардың CRITICAL/HIGH осалдықтары. pip-audit пен Trivy нәтижесі job summary-ге жазылады. `.github/dependabot.yml` апта сайын pip, GitHub Actions және Docker тәуелділіктерін тексеріп, жаңарту PR-ын ашады.


## Клиенттің нақты IP-і

Render трафикті Cloudflare арқылы өткізеді, сондықтан `X-Forwarded-For` тізімінде клиенттен басқа Cloudflare мен Render прокси адрестері де болады. Render-де (`RENDER` айнымалысы бар) қосымша клиенттің IP-ін `CF-Connecting-IP` тақырыбынан алады — оны Cloudflare өзі жазады, клиент жалғандай алмайды. Басқа платформада `CLIENT_IP_HEADER` айнымалысымен өзгертуге болады (бос болса — `X-Forwarded-For`-дағы оң жақтағы ішкі емес адрес). Тексеру: әкімші → **Жүйе мониторингі** → «Клиент IP-ін анықтау».

## Telegram-ботты қосу

1. Telegram-да **@BotFather** ботын ашып, `/newbot` командасын жіберіңіз.
2. Боттың атын (мысалы, `QAMQOR 2.0`) және username-ін (соңы `bot` болуы керек, мысалы `qamqor_102_bot`) енгізіңіз.
3. BotFather берген токенді көшіріңіз. Оны ешкімге жібермеңіз және GitHub-қа салмаңыз.
4. Render → **qamqor** → **Environment** → **Add Environment Variable**: `TELEGRAM_BOT_TOKEN` = токен, `TELEGRAM_BOT_USERNAME` = username (`@`-сыз) → **Save, rebuild, and deploy**.
5. Сайт қайта іске қосылғанда webhook (`/api/telegram/webhook`) өзі тіркеледі. Құпия кілті `SECRET_KEY`-ден шығарылады, Telegram оны `X-Telegram-Bot-Api-Secret-Token` тақырыбымен жібереді — басқа ешкім ботқа жалған жаңарту жібере алмайды.
6. Сайтта **Профиль → Telegram-бот → Telegram-ды қосу** басып, ботта **Start** басыңыз.
