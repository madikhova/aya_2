"""Прогон интерфейса (Playwright).

    pip install playwright && playwright install chromium
    python scripts/ui_walkthrough.py http://localhost:5000 /tmp/shots

Прогон интерфейса в headless Chrome: логин под каждой ролью, обход страниц, скриншоты, ошибки консоли."""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:5000"
OUT = sys.argv[2] if len(sys.argv) > 2 else "shots"
CHROME = os.getenv("CHROME_PATH")  # необязательно: путь к системному Chrome
os.makedirs(OUT, exist_ok=True)

PAGES = {
    "citizen@qamqor.kz": ["/home", "/report", "/requests", "/profile"],
    "operator@qamqor.kz": ["/ops", "/map", "/stats", "/cameras"],
    "patrol12@qamqor.kz": ["/patrol", "/map"],
    "admin@qamqor.kz": ["/admin/users", "/admin/patrols", "/admin/types", "/admin/cameras", "/admin/audit", "/admin/system"],
}

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"]) if CHROME else p.chromium.launch()
    for viewport, tag in (({"width": 1440, "height": 900}, "d"), ({"width": 390, "height": 844}, "m")):
        for email, pages in PAGES.items():
            ctx = browser.new_context(viewport=viewport, device_scale_factor=1)
            page = ctx.new_page()
            page.on("console", lambda m, e=email: m.type == "error" and "unpkg" not in m.text and "fonts" not in m.text
                    and "ERR_" not in m.text and errors.append(f"{e}: {m.text}"))
            page.on("pageerror", lambda exc, e=email: errors.append(f"{e} PAGEERROR: {exc}"))
            page.goto(BASE + "/#/login")
            page.wait_for_selector("input[type=email]")
            if tag == "d" and email.startswith("citizen"):
                page.screenshot(path=f"{OUT}/{tag}_login.png")
            page.fill("input[type=email]", email)
            page.fill("input[type=password]", "Qamqor2026")
            page.click("button[type=submit]")
            page.wait_for_timeout(900)
            role = email.split("@")[0]
            for path in pages:
                page.goto(BASE + "/#" + path)
                page.wait_for_timeout(900)
                name = f"{tag}_{role}_{path.strip('/').replace('/', '_')}.png"
                page.screenshot(path=f"{OUT}/{name}", full_page=tag == "d")
            # карточка обращения
            first = page.evaluate("fetch('/api/incidents?per_page=1&sort=created_at').then(r=>r.json()).then(j=>j.items[0]&&j.items[0].id)")
            if first:
                page.goto(f"{BASE}/#/incidents/{first}")
                page.wait_for_timeout(1200)
                page.screenshot(path=f"{OUT}/{tag}_{role}_incident.png", full_page=tag == "d")
            ctx.close()
    browser.close()

print("ERRORS:" if errors else "NO CONSOLE ERRORS")
for e in errors:
    print(" ", e)
