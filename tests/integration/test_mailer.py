"""Email жіберу: SMTP-ді жалған сервермен тексеру."""
from app import mailer


class FakeSMTP:
    sent = []

    def __init__(self, host, port, timeout=None):
        self.host, self.port, self.tls, self.user = host, port, False, None

    def starttls(self):
        self.tls = True

    def login(self, user, password):
        self.user = user

    def send_message(self, msg):
        FakeSMTP.sent.append((self, msg))

    def quit(self):
        pass


def test_send_smtp_with_starttls(monkeypatch):
    FakeSMTP.sent.clear()
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.kz")
    monkeypatch.setenv("SMTP_USER", "bot@example.kz")
    monkeypatch.setenv("SMTP_PASSWORD", "x")
    mailer._send_smtp("user@example.kz", "Тақырып", "Мәтін")
    server, msg = FakeSMTP.sent[0]
    assert server.tls and server.user == "bot@example.kz" and server.port == 587
    assert msg["To"] == "user@example.kz" and msg["From"] == "bot@example.kz" and msg["Subject"] == "Тақырып"


def test_send_smtp_ssl_port(monkeypatch):
    FakeSMTP.sent.clear()
    monkeypatch.setattr(mailer.smtplib, "SMTP_SSL", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.kz")
    monkeypatch.setenv("SMTP_PORT", "465")
    monkeypatch.delenv("SMTP_USER", raising=False)
    mailer._send_smtp("user@example.kz", "S", "B")
    server, msg = FakeSMTP.sent[0]
    assert server.port == 465 and server.user is None and msg["From"] == "noreply@qamqor.kz"


def test_outbox_queued_and_delivered(app, db, monkeypatch):
    FakeSMTP.sent.clear()
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.kz")
    with app.app_context():
        assert mailer.smtp_configured()
        oid = mailer.send_email("a@b.kz", "S", "B", kind="test")
    assert db.one("SELECT status FROM email_outbox WHERE id = ?", (oid,))["status"] == "queued"
    mailer._deliver(app, oid, "a@b.kz", "S", "B")  # фондық ағынның өзі
    assert db.one("SELECT status FROM email_outbox WHERE id = ?", (oid,))["status"] == "sent"
    assert len(FakeSMTP.sent) == 1
