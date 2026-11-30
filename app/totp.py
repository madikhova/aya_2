"""TOTP (RFC 6238) — екі факторлы аутентификация кодтары.

Google Authenticator, Microsoft Authenticator, Aegis және т.б. қосымшалармен үйлесімді:
HMAC-SHA1, 6 сан, 30 секундтық қадам. Сыртқы кітапхана қажет емес — тек стандартты hmac/hashlib.
"""
import base64
import hashlib
import hmac
import secrets
import struct
import time
from urllib.parse import quote

STEP = 30
DIGITS = 6
WINDOW = 1  # сағаттың ±30 с ауытқуына рұқсат


def generate_secret() -> str:
    """160 биттік кездейсоқ кілт, base32 (RFC 4648) түрінде, «=» толтырусыз."""
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def _key(secret: str) -> bytes:
    s = secret.strip().replace(" ", "").upper()
    return base64.b32decode(s + "=" * (-len(s) % 8))


def code_at(secret: str, step: int) -> str:
    digest = hmac.new(_key(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    value = struct.unpack(">I", digest[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(value % 10 ** DIGITS).zfill(DIGITS)


def current_step(now: float | None = None) -> int:
    return int((time.time() if now is None else now) // STEP)


def now_code(secret: str, now: float | None = None) -> str:
    return code_at(secret, current_step(now))


def verify(secret: str, code: str, last_step: int = 0, now: float | None = None) -> int | None:
    """Код дұрыс болса — оның қадам нөмірін қайтарады, әйтпесе None.

    `last_step` — соңғы қолданылған қадам: бір кодты екінші рет қолдануға болмайды (replay-ден қорғау).
    """
    code = (code or "").strip().replace(" ", "")
    if len(code) != DIGITS or not code.isdigit():
        return None
    step = current_step(now)
    for s in range(step - WINDOW, step + WINDOW + 1):
        if s > last_step and hmac.compare_digest(code_at(secret, s), code):
            return s
    return None


def provisioning_uri(secret: str, account: str, issuer: str = "QAMQOR 2.0") -> str:
    """otpauth:// сілтемесі — телефонда басқанда аутентификатор қосымшасы ашылады."""
    label = quote(f"{issuer}:{account}")
    return (f"otpauth://totp/{label}?secret={secret}&issuer={quote(issuer)}"
            f"&algorithm=SHA1&digits={DIGITS}&period={STEP}")
