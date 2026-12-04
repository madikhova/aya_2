"""Конфигурация приложения. Все значения берутся из переменных окружения."""
import os
import secrets

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def _bool(name: str, default: bool) -> bool:
    val = os.getenv(name)
    if val is None:
        return default
    return val.strip().lower() in {"1", "true", "yes", "on"}


def _clean(value: str) -> str:
    """Көшіргенде ілесіп кететін бос орын, тырнақша, «\\» және көрінбейтін таңбаларды алып тастау."""
    value = (value or "").replace("\u200b", "").replace("\ufeff", "")
    return value.strip().strip("\"'`\\ ").strip()


def _telegram_env() -> tuple[str, str]:
    token = _clean(os.getenv("TELEGRAM_BOT_TOKEN", ""))
    username = _clean(os.getenv("TELEGRAM_BOT_USERNAME", ""))
    if ":" not in token and ":" in username:  # мәндер орнын ауыстырып жазылған
        token, username = username, token
    for prefix in ("https://t.me/", "http://t.me/", "t.me/", "@"):
        if username.startswith(prefix):
            username = username[len(prefix):]
    if token.lower().startswith("bot") and ":" in token:
        token = token[3:]
    return token, username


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
    # Render барлық трафикті Cloudflare арқылы өткізеді: Cloudflare клиенттің нақты IP-ін осы тақырыпқа жазады
    # және клиент жіберген мәнді үстінен жазады. X-Forwarded-For-да Cloudflare/Render прокси адрестері де болады.
    CLIENT_IP_HEADER = os.getenv("CLIENT_IP_HEADER", "CF-Connecting-IP" if os.getenv("RENDER") else "")
    LOCKOUT_THRESHOLD = int(os.getenv("LOCKOUT_THRESHOLD", "5"))  # қате құпиясөз → (email, IP) бұғаттау
    LOCKOUT_MINUTES = int(os.getenv("LOCKOUT_MINUTES", "15"))
    SEED_DEMO = _bool("SEED_DEMO", True)
    # Демо-номер «102»: звонок и WhatsApp с сайта идут на этот номер (формат +7XXXXXXXXXX)
    EMERGENCY_PHONE = os.getenv("EMERGENCY_PHONE", "+77021472239")
    WHATSAPP_PHONE = os.getenv("WHATSAPP_PHONE", os.getenv("EMERGENCY_PHONE", "+77021472239"))
    # Telegram-бот: токен @BotFather береді; username — «t.me/<username>» сілтемесі үшін (@-сыз)
    TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME = _telegram_env()
    # сайттың сыртқы адресі (Render оны RENDER_EXTERNAL_URL ретінде өзі береді) — webhook үшін
    PUBLIC_URL = os.getenv("PUBLIC_URL") or os.getenv("RENDER_EXTERNAL_URL", "")
    # IP бойынша шамамен орынды анықтау (ipwho.is, тегін, кілтсіз). Өшіру: GEOIP_ENABLED=false
    GEOIP_ENABLED = os.getenv("GEOIP_ENABLED", "true").lower() in {"1", "true", "yes", "on"}
    TESTING = False


class TestConfig(Config):
    TESTING = True
    ENV = "testing"
    SECRET_KEY = "test-secret-key-for-pytest-only-0123456789"
    SEED_DEMO = False
    COOKIE_SECURE = False
    LOGIN_RATE_LIMIT = 1000
    GEOIP_ENABLED = False
