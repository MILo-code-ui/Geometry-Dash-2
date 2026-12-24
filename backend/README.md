# NEON DASH admin authentication backend

This is a separate Python API for administrator password + Gmail one-time-code verification. It is **not active on GitHub Pages until deployed** and connected to the frontend.

## Setup

1. Use Python 3.11+ and create a virtual environment.
2. Install: `pip install -r requirements.txt`.
3. Copy `.env.example` to `.env` and set secrets in the hosting provider's secret manager (not in Git).
4. Generate `ADMIN_PASSWORD_HASH` with the command shown in `.env.example`. Choose a new unique password; do not reuse a password shared in a chat.
5. For Gmail SMTP, use a Google App Password where available. Never use your normal Gmail password.
6. Set `FRONTEND_ORIGIN` to the exact published website origin.
7. Deploy behind HTTPS with Gunicorn, e.g. `gunicorn --bind 0.0.0.0:$PORT app:app` from this directory.

## API

- `POST /api/admin/request-code` with `{ "username": "Nguyen Long", "password": "..." }`. On success, sends a six-digit code and returns a challenge ID.
- `POST /api/admin/verify-code` with `{ "challengeId": "...", "code": "......" }`. Returns a short-lived bearer token.
- `GET /api/admin/me` with `Authorization: Bearer <token>`.
- `POST /api/admin/logout` with the same authorization header.
- `GET /health`.

Codes expire after five minutes, are single-use, and allow at most five guesses. Rate limits are enabled. The default in-memory challenge/session/rate-limit stores are suitable only for a single-process prototype; use shared persistent stores and HTTPS for production. Do not run multiple workers with the in-memory stores.

## Important deployment note

The public GitHub Pages frontend and this API are separate services. The frontend must be configured with the deployed API URL and its login UI must call these endpoints before admin access can be enabled. Do not enable any client-side admin bypass. Regular player profiles remain local-only.
