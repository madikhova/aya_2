"""Фабрика приложения QAMQOR 2.0."""
import logging
import os

import click
from flask import Flask, send_from_directory
from werkzeug.middleware.proxy_fix import ProxyFix

from .config import BASE_DIR, Config
from .db import Database, close_db
from .errors import register_error_handlers
from .monitoring import init_request_tracing, setup_logging
from .security import apply_security_headers, hash_password

STATIC_DIR = os.path.join(BASE_DIR, "static")


def create_app(config_object=Config, **overrides) -> Flask:
    app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="/static")
    app.config.from_object(config_object)
    app.config.update(overrides)
    app.config["MAX_CONTENT_LENGTH"] = app.config["MAX_UPLOAD_MB"] * 1024 * 1024
    app.json.ensure_ascii = False

    if app.config["ENV"] == "production" and not os.getenv("SECRET_KEY"):
        raise RuntimeError("SECRET_KEY must be set in production")

    # корректные IP/схема за обратным прокси (Render, Heroku, Nginx)
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    setup_logging(app)
    init_request_tracing(app)
    register_error_handlers(app)
    app.after_request(apply_security_headers)
    app.teardown_appcontext(close_db)

    from .routes import admin, auth, incidents, patrols, security, stats, telegram

    for module in (auth, incidents, patrols, admin, stats, telegram, security):
        app.register_blueprint(module.bp)

    init_database(app)
    with app.app_context():  # IP қате анықталған кездегі (прокси адресі) ескі бағаларды түзету
        try:
            from .antifraud import repair_proxy_records

            if n := repair_proxy_records():
                logging.getLogger("qamqor").info("risk_records_repaired", extra={"count": n})
        except Exception:  # pragma: no cover - іске қосуды тоқтатпау керек
            logging.getLogger("qamqor").exception("risk repair failed")
    register_cli(app)

    from .telegram import setup_webhook

    setup_webhook(app)

    @app.get("/")
    def index():
        return send_from_directory(STATIC_DIR, "index.html")

    logging.getLogger("qamqor").info("app_started", extra={"env": app.config["ENV"]})
    return app


def init_database(app: Flask):
    from .seed import ensure_reference_data, seed_demo

    db = Database(app.config["DATABASE_URL"])
    try:
        db.init_schema()
        ensure_reference_data(db)
        if app.config["SEED_DEMO"]:
            seed_demo(db)
        bootstrap_admin(db)
    finally:
        db.close()


def bootstrap_admin(db: Database):
    """Создаёт администратора из ADMIN_EMAIL/ADMIN_PASSWORD, если такого пользователя ещё нет."""
    email, password = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
    if not email or not password:
        return
    from .db import utcnow

    email = email.lower()
    if db.one("SELECT id FROM users WHERE email = ?", (email,)):
        return
    db.insert("users", {"full_name": "Әкімші", "email": email, "phone": None,
                        "password_hash": hash_password(password), "role": "admin", "is_active": 1,
                        "search_text": email, "created_at": utcnow()})


def register_cli(app: Flask):
    @app.cli.command("create-admin")
    @click.argument("email")
    @click.argument("full_name")
    @click.password_option()
    def create_admin(email, full_name, password):
        """Создать администратора: flask --app wsgi create-admin EMAIL "ФИО" """
        from .db import utcnow
        from .validation import check_password

        check_password(password)
        db = Database(app.config["DATABASE_URL"])
        try:
            if db.one("SELECT id FROM users WHERE email = ?", (email.lower(),)):
                raise click.ClickException("Пайдаланушы бар")
            db.insert("users", {"full_name": full_name, "email": email.lower(), "phone": None,
                                "password_hash": hash_password(password), "role": "admin", "is_active": 1,
                                "search_text": f"{full_name} {email}".lower(), "created_at": utcnow()})
            click.echo("Әкімші құрылды")
        finally:
            db.close()
