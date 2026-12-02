"""Конфигурация приложения. Все значения берутся из переменных окружения."""
import os
import secrets

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def _bool(name: str, default: bool) -> bool:
    val = os.getenv(name)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


class Config:
    ENV = os.getenv("APP_ENV", "development")
    # В production SECRET_KEY обязателен (см. create_app)
    SECRET_KEY = os.getenv("SECRET_KEY") or secrets.token_hex(32)
    DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{os.path.join(BASE_DIR, 'instance', 'qamqor.db')}")
    UPLOAD_DIR = os.getenv("UPLOAD_DIR", os.path.join(BASE_DIR, "instance", "uploads"))
    LOG_DIR = os.getenv("LOG_DIR", os.path.join(BASE_DIR, "logs"))
    LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO")

    JWT_TTL_MINUTES = int(os.getenv("JWT_TTL_MINUTES", "480"))
    COOKIE_SECURE = _bool("COOKIE_SECURE", ENV == "production")

    MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "10"))
    LOGIN_RATE_LIMIT = int(os.getenv("LOGIN_RATE_LIMIT", "10"))  # попыток в минуту с одного IP
    SEED_DEMO = _bool("SEED_DEMO", True)
    # Демо-номер «102»: звонок и WhatsApp с сайта идут на этот номер (формат +7XXXXXXXXXX)
    EMERGENCY_PHONE = os.getenv("EMERGENCY_PHONE", "+77021472239")
    WHATSAPP_PHONE = os.getenv("WHATSAPP_PHONE", os.getenv("EMERGENCY_PHONE", "+77021472239"))
    # Telegram-бот: токен @BotFather береді; username — «t.me/<username>» сілтемесі үшін (@-сыз)
    TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_BOT_USERNAME = os.getenv("TELEGRAM_BOT_USERNAME", "").lstrip("@")
    # сайттың сыртқы адресі (Render оны RENDER_EXTERNAL_URL ретінде өзі береді) — webhook үшін
    PUBLIC_URL = os.getenv("PUBLIC_URL") or os.getenv("RENDER_EXTERNAL_URL", "")
    TESTING = False


class TestConfig(Config):
    TESTING = True
    ENV = "testing"
    SECRET_KEY = "test-secret-key-for-pytest-only-0123456789"
    SEED_DEMO = False
    COOKIE_SECURE = False
    LOGIN_RATE_LIMIT = 1000
