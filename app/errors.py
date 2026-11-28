"""Единый формат ошибок API: {"error": {"code", "message", "details"}}."""
import logging

from flask import Flask, jsonify, request
from pydantic import ValidationError
from werkzeug.exceptions import HTTPException

log = logging.getLogger("qamqor.errors")


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.details = details


def not_found(what: str = "Нысан") -> ApiError:
    return ApiError(404, "not_found", f"{what} табылмады")


def forbidden(msg: str = "Бұл әрекетке рұқсат жоқ") -> ApiError:
    return ApiError(403, "forbidden", msg)


def bad_request(msg: str, details=None) -> ApiError:
    return ApiError(400, "bad_request", msg, details)


def _payload(code, message, details=None):
    body = {"error": {"code": code, "message": message}}
    if details is not None:
        body["error"]["details"] = details
    return body


def pydantic_details(exc: ValidationError) -> list[dict]:
    out = []
    for e in exc.errors():
        field = ".".join(str(p) for p in e["loc"]) or "body"
        msg = e.get("msg", "")
        if msg.startswith("Value error, "):
            msg = msg[len("Value error, "):]
        out.append({"field": field, "message": msg})
    return out


def register_error_handlers(app: Flask):
    @app.errorhandler(ApiError)
    def _api_error(e: ApiError):
        return jsonify(_payload(e.code, e.message, e.details)), e.status

    @app.errorhandler(ValidationError)
    def _validation(e: ValidationError):
        return jsonify(_payload("validation_error", "Деректер дұрыс толтырылмаған", pydantic_details(e))), 422

    @app.errorhandler(HTTPException)
    def _http(e: HTTPException):
        if not request.path.startswith("/api/"):
            return e
        messages = {
            404: "Ресурс табылмады",
            405: "Әдіске рұқсат жоқ",
            413: "Файл тым үлкен",
        }
        return jsonify(_payload(e.name.lower().replace(" ", "_"), messages.get(e.code, e.description))), e.code

    @app.errorhandler(Exception)
    def _unhandled(e: Exception):
        log.exception("unhandled_error", extra={"path": request.path})
        return jsonify(_payload("internal_error", "Сервердің ішкі қатесі. Кейінірек қайталаңыз.")), 500
