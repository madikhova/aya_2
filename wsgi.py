"""Точка входа WSGI (gunicorn wsgi:app) и локальный запуск (python wsgi.py)."""
import os

from app import create_app

app = create_app()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=os.getenv("FLASK_DEBUG") == "1")
