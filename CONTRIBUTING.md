# Жобаға үлес қосу ережелері

## Тармақтар

| Тармақ | Мақсаты | Кім біріктіреді |
|---|---|---|
| `main` | production нұсқасы, Render-ге автоматты деплой | тек `develop`-тан pull request арқылы |
| `develop` | ағымдағы жұмыс | `feature/*`, `fix/*`, `docs/*` тармақтарынан pull request арқылы |
| `feature/<атауы>` | жаңа мүмкіндік | — |
| `fix/<атауы>` | қатені түзету | — |
| `docs/<атауы>` | құжаттама | — |

## Жұмыс тәртібі (бір тапсырма = бір тармақ = бір pull request)

```powershell
git checkout develop
git pull
git checkout -b feature/patrol-crew-select
# ... кодты өзгерту ...
pytest
ruff check .
git add -A
git commit -m "feat: кіру бетінде патруль экипажын таңдау"
git push -u origin feature/patrol-crew-select
```

Содан кейін GitHub-та **Compare & pull request** батырмасын басып, `develop` тармағына pull request ашыңыз. CI жасыл болғаннан кейін **Merge pull request** басыңыз.

Релиз: `develop` → `main` бағытында pull request ашып, біріктіріңіз. Render сайтты автоматты түрде жаңартады.

## Коммит хабарламалары (Conventional Commits)

| Префикс | Қашан |
|---|---|
| `feat:` | жаңа мүмкіндік |
| `fix:` | қатені түзету |
| `test:` | тесттер |
| `docs:` | құжаттама |
| `ci:` | CI/CD, Docker |
| `refactor:` | мінез-құлқын өзгертпей кодты жақсарту |
| `style:` | тек дизайн/форматтау |

## Біріктіру алдында тексеру

- [ ] `pytest` — барлық тесттер өтеді
- [ ] `ruff check .` — ескертулер жоқ
- [ ] жаңа API эндпоинтіне тест жазылған және `docs/API.md` жаңартылған
- [ ] интерфейс компьютерде де, телефонда да тексерілген
- [ ] құпия деректер (`.env`, құпиясөздер) коммитке кірмеген

## Код стилі

- Python — PEP 8, `ruff` (баптаулары `pyproject.toml` ішінде), жол ұзындығы 140.
- JavaScript — ES-модульдер, `const`/`let`, пайдаланушы деректері үшін `innerHTML` қолданылмайды.
- Интерфейс мәтіндері — қазақ тілінде.
