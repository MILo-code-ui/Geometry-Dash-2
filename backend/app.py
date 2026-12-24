"""NEON DASH administrator authentication API.

Run behind HTTPS. Never expose this service directly without a production WSGI
server, HTTPS termination, and persistent rate-limit storage.
"""
from __future__ import annotations

import hmac
import os
import secrets
import smtplib
import time
from email.message import EmailMessage
from functools import wraps

from flask import Flask, jsonify, request
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.security import check_password_hash

app = Flask(__name__)
limiter = Limiter(get_remote_address, app=app, default_limits=[], storage_uri=os.getenv("RATE_LIMIT_STORAGE_URI", "memory://"))

FRONTEND_ORIGIN = os.environ["FRONTEND_ORIGIN"].rstrip("/")
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "Nguyen Long")
ADMIN_EMAIL = os.environ["ADMIN_EMAIL"]
ADMIN_PASSWORD_HASH = os.environ["ADMIN_PASSWORD_HASH"]
SESSION_TTL = 8 * 60 * 60
CODE_TTL = 5 * 60
challenges: dict[str, dict] = {}
sessions: dict[str, float] = {}


def response(payload, status=200):
    res = jsonify(payload)
    res.headers["Cache-Control"] = "no-store"
    return res, status


@app.after_request
def cors(res):
    origin = request.headers.get("Origin")
    if origin == FRONTEND_ORIGIN:
        res.headers["Access-Control-Allow-Origin"] = FRONTEND_ORIGIN
        res.headers["Access-Control-Allow-Credentials"] = "true"
        res.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
        res.headers["Access-Control-Allow-Methods"] = "POST, GET, OPTIONS"
        res.headers["Vary"] = "Origin"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["X-Frame-Options"] = "DENY"
    res.headers["Referrer-Policy"] = "no-referrer"
    return res


@app.before_request
def restrict_origin():
    if request.method == "OPTIONS":
        return ("", 204)
    if request.path.startswith("/api/") and request.headers.get("Origin") != FRONTEND_ORIGIN:
        return response({"error": "Origin not allowed."}, 403)


def send_code(code: str):
    msg = EmailMessage()
    msg["Subject"] = "NEON DASH administrator verification code"
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = ADMIN_EMAIL
    msg.set_content(f"Your NEON DASH administrator verification code is {code}. It expires in 5 minutes. If you did not request it, ignore this email.")
    with smtplib.SMTP(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "587")), timeout=15) as smtp:
        smtp.starttls()
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        smtp.send_message(msg)


@app.post("/api/admin/request-code")
@limiter.limit("5 per 15 minutes")
def request_code():
    body = request.get_json(silent=True) or {}
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    if not hmac.compare_digest(username.casefold(), ADMIN_USERNAME.casefold()):
        return response({"error": "Invalid administrator credentials."}, 401)
    try:
        valid = check_password_hash(ADMIN_PASSWORD_HASH, password)
    except (ValueError, TypeError):
        valid = False
    if not valid:
        return response({"error": "Invalid administrator credentials."}, 401)

    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge_id = secrets.token_urlsafe(32)
    challenges[challenge_id] = {"digest": __import__("hashlib").sha256(code.encode()).hexdigest(),
                                "expires": time.time() + CODE_TTL, "attempts": 0}
    try:
        send_code(code)
    except Exception:
        challenges.pop(challenge_id, None)
        app.logger.exception("Unable to send administrator verification email")
        return response({"error": "Email delivery failed. Try again later."}, 503)
    return response({"challengeId": challenge_id, "expiresIn": CODE_TTL})


@app.post("/api/admin/verify-code")
@limiter.limit("10 per 15 minutes")
def verify_code():
    body = request.get_json(silent=True) or {}
    challenge_id = str(body.get("challengeId", ""))
    code = str(body.get("code", ""))
    item = challenges.get(challenge_id)
    if not item or time.time() > item["expires"] or item["attempts"] >= 5:
        challenges.pop(challenge_id, None)
        return response({"error": "Code expired or unavailable. Request a new code."}, 401)
    item["attempts"] += 1
    digest = __import__("hashlib").sha256(code.encode()).hexdigest()
    if len(code) != 6 or not hmac.compare_digest(digest, item["digest"]):
        return response({"error": "Incorrect verification code."}, 401)
    challenges.pop(challenge_id, None)
    token = secrets.token_urlsafe(48)
    sessions[token] = time.time() + SESSION_TTL
    return response({"token": token, "expiresIn": SESSION_TTL})


def require_admin(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        token = auth[7:] if auth.startswith("Bearer ") else ""
        expiry = sessions.get(token)
        if not expiry or time.time() > expiry:
            sessions.pop(token, None)
            return response({"error": "Administrator session expired."}, 401)
        return fn(*args, **kwargs)
    return wrapped


@app.get("/api/admin/me")
@require_admin
def admin_me():
    return response({"authenticated": True, "username": ADMIN_USERNAME})


@app.post("/api/admin/logout")
@require_admin
def admin_logout():
    token = request.headers.get("Authorization", "")[7:]
    sessions.pop(token, None)
    return response({"ok": True})


@app.get("/health")
def health():
    return response({"ok": True, "service": "neondash-admin-auth"})


if __name__ == "__main__":
    # Development only. Production must use gunicorn/another WSGI server + HTTPS.
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "8000")), debug=False)
