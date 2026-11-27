# VisioApp

Hackathon starter for Flask, SQLite, HTML, CSS, and vanilla JavaScript.

## Run locally

Create a virtual environment, install the dependencies, and start Flask.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m flask --app app run --debug
```

Open http://127.0.0.1:5000/. To configure a session secret, copy
`.env.example` to `.env` and fill in `SECRET_KEY`.

## Find your workspace

- Each team member has a Flask blueprint and a service module under `modules/`.
- Shared HTML lives in `templates/`. CSS, JavaScript, and assets live in `static/`.
- Use `database.get_db()` within a Flask application context. The SQLite file
  is created in `instance/` when the first connection opens.
- Record shared decisions in [API contract](docs/API_CONTRACT.md) and
  [database schema](docs/DATABASE_SCHEMA.md).
