# VisioApp frontend

Ahmed maintains the Jinja templates, CSS and browser JavaScript on
`ahmed/frontend`. See [frontend status](STATUS.md) for the current checklist
and verification results.

## What each screen does

- **Orbitline Portal** shows the signed-in user’s account, role, session, and
  build. It provides sign-in, profile, search, admin, and error screens.
  Flask and SQLite supply the account and enforce access.
- **VisioScan** reads stored outcomes from its own Flask API. It shows
  summary cards, an outcomes chart by build, recent activity, and a table
  filtered by build and status. JSON and CSV downloads contain the rows
  currently shown in the table.
- **Remediation report** compares the latest saved results per test for the
  vulnerable and fixed builds. It includes observed behavior, regression
  outcomes, and a print layout. Records with an unknown or unreachable
  build are listed separately.

## Preview from a fresh checkout

Check out `ahmed/frontend` and run `python -m pip install -r requirements.txt`
in your project environment. The app factories in this branch are stubs.
For a visual review, save the following as `preview_frontend.py` in the repo
root and run `python preview_frontend.py`. Open the
[Orbitline dashboard](http://127.0.0.1:5000/) or the
[VisioScan dashboard](http://127.0.0.1:5000/review/).

Orbitline renders a sample account for layout review. Its sign-in, profile
and other navigation routes require the fixed portal backend. The VisioScan
filters, downloads and print view use the committed JSON fixture.

```python
import json
from datetime import datetime
from pathlib import Path

from flask import Flask, jsonify, render_template
from werkzeug.middleware.dispatcher import DispatcherMiddleware
from werkzeug.serving import run_simple

root = Path(__file__).resolve().parent
portal = Flask("portal_preview", template_folder=str(root / "frontend/templates/portal_vulnerable"),
               static_folder=str(root / "frontend/static/portal"))
tool = Flask("tool_preview", template_folder=str(root / "frontend/templates/tool"),
             static_folder=str(root / "frontend/static/tool"))

fixture = json.loads((root / "contracts/tool-api.mock.json").read_text(encoding="utf-8-sig"))
fields = ("test_id", "name", "build", "status", "started_at")
records = [{key: row[key] for key in fields} for row in fixture["results"]["data"]["results"]]
records.sort(key=lambda row: datetime.fromisoformat(row["started_at"]), reverse=True)

@portal.get("/")
@portal.get("/dashboard")
def portal_dashboard():
    user = dict(id=2, username="alice", display_name="Alice Rivera", role="user")
    return render_template("dashboard.html", current_user=user, build="fixed")

@tool.get("/")
def dashboard():
    return render_template("index.html")

@tool.get("/api/v1/results")
def results():
    return jsonify(data={"results": records})

@tool.get("/report")
def report():
    return render_template("report.html", results=records, target="Demo fixture",
                           generated_at=datetime.now().astimezone().isoformat(timespec="seconds"))

if __name__ == "__main__":
    run_simple("127.0.0.1", 5000, DispatcherMiddleware(portal, {"/review": tool}))
```

## Flask integration

The application factories can use the template and static paths described in the
[project blueprint](../docs/PROJECT_BLUEPRINT.md#21-template-and-static-path-resolution).
The portal uses `templates/portal_vulnerable/` and `static/portal/`. VisioScan
uses `templates/tool/` and `static/tool/`. Both use Flask's `static` endpoint.

### Orbitline Portal

- Pass `current_user` (or `user`, as the fixed portal does) as a user row or
  mapping, or `None` for a guest. The templates use `id`, `username`,
  `display_name`, `role`, and optional `email`. Pass the authorized profile
  separately as `profile`, including `id`, `display_name`, and `email`.
- Both sign-in pages submit `username` and `password` to `POST /login`.
  Render the sign-in template with a 401 response and `login_failed=True` on
  rejected credentials. Sign-out submits to `POST /logout`. If the server
  issues a form CSRF token, pass its value as `csrf_token`.
- Pass a validated search query as `q` and render errors with the HTTP status
  and the matching `status_code` or `code` context value. An optional `build` value
  (`vulnerable` or `fixed`) supplies the visible build label.
- Keep authentication, authorization, CSRF validation, and HTTP response
  codes in the server routes. Template visibility is only a display rule.

### VisioScan

- Render `index.html` at `/`. The dashboard makes a same-origin
  `GET /api/v1/results` request and expects `{data: {results: [...]}}` in
  newest-first order. Use
  [the shared fixture](../contracts/tool-api.mock.json) to develop before the
  route is ready.
- The dashboard filters saved results locally and downloads the visible
  summary as JSON or CSV. Each row contains `test_id`, `name`, `build`,
  `status`, and `started_at` as strings. The fixed-check summary uses the
  latest fixed result per test. The outcome chart and recent activity cover all
  saved results.
- Render `report.html` at `/report` with `results` in the same newest-first
  order, plus `target` and `generated_at` (ISO 8601). The report compares the
  latest outcome per test and build and includes a print layout.
