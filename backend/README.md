# NEON DASH admin authentication API — Back4App Containers

This Flask API is intended for **Back4App Containers**. It is separate from Back4App's standard Parse Cloud Code runtime (which runs JavaScript). Back4App Containers can run a Dockerized Flask app.

## Deploy to Back4App Containers

1. Push this repository to GitHub.
2. In Back4App, create a Container App and connect the repository `MILo-code-ui/Geometry-Dash-2`.
3. Set the build context / Dockerfile path to `backend/Dockerfile` (or set the service root directory to `backend` and use `Dockerfile`).
4. Deploy the container.
5. Add the environment variables below in the container's environment/secrets settings. Do not commit real values.
6. Use the HTTPS service URL Back4App assigns as the API base URL.

## Required environment variables

- `FRONTEND_ORIGIN=https://milo-code-ui.github.io`
- `ADMIN_EMAIL` — administrator mailbox that receives the code.
- `ADMIN_PASSWORD_HASH` — generated password hash; never use a plaintext password.
- `SMTP_HOST=smtp.gmail.com`
- `SMTP_PORT=587`
- `SMTP_USER` — Gmail sender address.
- `SMTP_PASSWORD` — a Google App Password where available, not the normal Gmail password.
- `SMTP_FROM` — sender address (normally same as SMTP_USER).
- `RATE_LIMIT_STORAGE_URI` — use a shared Redis-compatible store for multi-instance production; the in-memory default is only for a single-instance test.

Generate a password hash locally:

```bash
python -c "from werkzeug.security import generate_password_hash; print(generate_password_hash('CHOOSE_A_NEW_PASSWORD'))"
```

Set the resulting hash as `ADMIN_PASSWORD_HASH` in Back4App's secret/environment settings. Choose a new, unique password and never paste it into GitHub or chat.

## Connect the GitHub Pages frontend

After the container is deployed, copy its HTTPS base URL. The frontend reads `window.NEONDASH_ADMIN_API_URL`; set it to that URL in the public site's configuration before the main game script loads. The URL itself is not secret. Do not put passwords, SMTP credentials, or a Parse master key in the frontend.

Until the API URL and server secrets are configured, admin verification remains unavailable by design.

## API

- `POST /api/admin/request-code` — checks username/password and emails a six-digit code.
- `POST /api/admin/verify-code` — verifies a code; codes expire after five minutes and are single-use.
- `GET /api/admin/me` — checks the bearer session.
- `POST /api/admin/logout` — revokes the bearer session.
- `GET /health` — health check.

## Production hardening

The current challenge/session dictionaries and default rate-limit storage are in-memory. They reset on container restart and are not shared between replicas. Before relying on this for production, move challenges and sessions to a shared persistent store, configure a shared rate-limit store, and keep the service to one instance until that is done. Keep HTTPS enabled. Never grant admin privileges based only on frontend state.
