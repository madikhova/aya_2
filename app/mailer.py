"""Email жіберу: SMTP (баптаулары болса) + әрқашан `email_outbox` кестесіне жазу.

SMTP баптаулары (орта айнымалылары): SMTP_HOST, SMTP_PORT (587), SMTP_USER, SMTP_PASSWORD,
SMTP_FROM, SMTP_TLS (true). Баптау жоқ болса, хат тек «Хаттар журналына» жазылады —
әкімші оны «Жүйе → Хаттар» бетінен көреді. Хат жіберу сұранысты баяулатпауы үшін бөлек ағында орындалады.
"""
import logging
import os
import smtplib
import threading
from email.message import EmailMessage

from flask import current_app

from .db import get_db, utcnow

log = logging.getLogger("qamqor.mail")


def smtp_configured() -> bool:
    return bool(os.getenv("SMTP_HOST"))


def _send_smtp(to_email: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = os.getenv("SMTP_FROM") or os.getenv("SMTP_USER") or "noreply@qamqor.kz"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)
    host, port = os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT", "587"))
    user, password = os.getenv("SMTP_USER"), os.getenv("SMTP_PASSWORD")
    if port == 465:
        server = smtplib.SMTP_SSL(host, port, timeout=15)
    else:
        server = smtplib.SMTP(host, port, timeout=15)
        if os.getenv("SMTP_TLS", "true").lower() in {"1", "true", "yes", "on"}:
            server.starttls()
    try:
        if user:
            server.login(user, password or "")
        server.send_message(msg)
    finally:
        server.quit()


def send_email(to_email: str, subject: str, body: str, kind: str = "notification") -> int:
    """Хатты журналға жазып, SMTP бапталған болса — фонда жібереді. Журнал жазбасының id-ін қайтарады."""
    db = get_db()
    status = "queued" if smtp_configured() else "logged"
    oid = db.insert("email_outbox", {"to_email": to_email, "subject": subject, "body": body, "kind": kind,
                                     "status": status, "created_at": utcnow()})
    log.info("email %s", status, extra={"mail_to": to_email, "mail_kind": kind, "outbox_id": oid})
    if status == "queued" and not current_app.config.get("TESTING"):
        app = current_app._get_current_object()
        threading.Thread(target=_deliver, args=(app, oid, to_email, subject, body), daemon=True).start()
    return oid


def _deliver(app, oid: int, to_email: str, subject: str, body: str) -> None:
    with app.app_context():
        try:
            _send_smtp(to_email, subject, body)
            get_db().execute("UPDATE email_outbox SET status = 'sent' WHERE id = ?", (oid,))
        except Exception as exc:  # pragma: no cover — сыртқы SMTP сервері
            log.warning("email failed: %s", exc)
            get_db().execute("UPDATE email_outbox SET status = 'failed', error = ? WHERE id = ?", (str(exc)[:300], oid))
        finally:
            from .db import close_db
            close_db()
