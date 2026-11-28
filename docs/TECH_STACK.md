# Tech stack

The brief fixes most of the stack (Python / Flask / SQLite, `requests` recommended, no frontend framework). Versions below are the ones **already installed in `D:\DevKit\venv`**, checked on 28 Nov 2026. No web research was done for this document, because the clock was running. **Nobody adds or upgrades a dependency without team agreement.**

## 1. Selected stack

| Layer | Choice | Version | Purpose | Why |
|---|---|---|---|---|
| Language | Python | 3.12.3 | All three apps | Required by the brief, already installed |
| Web framework | Flask | 3.1.3 | Portal (×2) and tool | Required. Built-in signed cookie sessions and Jinja autoescape are exactly the controls V2/V3/V5 are about |
| WSGI/utilities | Werkzeug | 3.1.9 (comes with Flask) | Dev server, `generate_password_hash` / `check_password_hash` | The brief names Werkzeug hashing for the V1 fix. Its default is scrypt |
| Templates | Jinja2 | 3.1.6 (comes with Flask) | All HTML | Autoescape is on by default for `.html`, which is the V5 fix |
| Database | SQLite via `sqlite3` (stdlib) | bundled | `users.db` per portal build | Required. Raw SQL makes the V1 flaw and fix visible |
| HTTP client | requests | 2.34.2 | Tool → portal | Recommended by the brief. `Session`, `timeout` and `allow_redirects=False` cover FR-T04 |
| Frontend | HTML5 + CSS custom properties + vanilla JS (`fetch`) | n/a | Portal pages, tool dashboard | The brief says no framework is needed, and the event is offline |
| Fonts/icons | System font stacks, Unicode symbols | n/a | UI | Offline. No CDN |
| Tests | `unittest` (stdlib) + Flask `test_client()` | bundled | Unit and integration tests | pytest is **not installed** and we add no dependencies. `python -m unittest discover -s tests -v` |
| Manual inspection | Browser DevTools (Network tab) | n/a | Required capture (brief §8) | Already available. Burp is optional and skipped |
| Results storage (tool) | JSON file `backend/pentest_tool/results/runs.json` | n/a | Keeps results across tool restarts | Avoids a second DB schema for ≤ 100 records |

`requirements.txt` (pinned to the installed versions):

```
Flask==3.1.3
Werkzeug==3.1.9
requests==2.34.2
```

## 2. Considered and rejected

| Option | Rejected because |
|---|---|
| Flask-SQLAlchemy (installed) | The brief says `sqlite3`. An ORM parameterizes for us, which hides the very flaw V1 must show and the fix it must explain |
| Flask-Login (installed) | Session and role handling are what V2/V3 test. Hand-written `current_user()` keeps the flaw and fix explicit and easy to explain to judges |
| Flask-WTF / CSRF (installed) | CSRF is out of scope. Tokens on login would complicate the tool's request sequences. Listed as future work |
| flask-cors (installed) | Not needed: the tool UI calls its own origin. Adding CORS would widen the tool's attack surface |
| Flask-Migrate | One table, reset by a script. Migrations add nothing |
| React / Vite starters | The brief does not need them, and they add an extra build step and server |
| pytest | Not installed. unittest is enough for ~20 tests |
| httpx / aiohttp | `requests` is recommended by the brief. Concurrency is not wanted (bounded traffic) |
| Gunicorn / waitress / Docker | Localhost dev servers only. Nothing is deployed |

## 3. Compatibility and limitations

- Flask 3.1 needs Python ≥ 3.9 and Werkzeug ≥ 3.1. The installed set is consistent.
- The Werkzeug dev server is single-host. That's fine for 127.0.0.1, but do **not** pass `host="0.0.0.0"`.
- Werkzeug's scrypt hashing takes about 50–100 ms per check. That's fine for login, but tests should not loop over it.
- The `sqlite3` connection is opened per request (`g.db`) and closed in `teardown_appcontext`. This avoids threading errors with the dev server.
- Limitation: no HTTPS, so the `Secure` cookie flag cannot be set on `http://127.0.0.1`. Documented in [SECURITY_PLAN §6](SECURITY_PLAN.md#6-known-limitations).
