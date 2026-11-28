# Frontend integration

Templates and static files for the two Orbitline portal builds and the VisioScan tool. Each Flask app
finds them as described in the [project blueprint](../docs/PROJECT_BLUEPRINT.md#21-template-and-static-path-resolution):

| App | Templates | Static (served at) |
|---|---|---|
| Vulnerable portal (:5000) | `templates/portal_vulnerable/` | `static/portal/` (`/portal/…`) |
| Fixed portal (:5000) | `templates/portal_fixed/` (identical copy) | `static/portal/` (`/portal/…`) |
| VisioScan (:5001) | `templates/tool/` | `static/tool/` (`/tool/…`) |

Always link static files with `url_for('static', filename=...)`. There's no inline JS or CSS (CSP `default-src 'self'`).

## Orbitline portal

**Rule:** templates never decide access or escaping. The routes do that, and the templates show what they get.
In the vulnerable build that is what makes V3, V4 and V5 visible. Don't add role, ownership or `forceescape`
checks around route data.

Context (from the routes and the context processor):

| Template | Variables |
|---|---|
| every page | `build` (`"vulnerable"`/`"fixed"`), `user` (row with `id, username, role, display_name`, or `None`; no `email`) |
| `login.html`, `quick_login.html` | `error` (bool, `True` on a 401) |
| `profile.html` | `profile` (`id, display_name, email`) |
| `search.html` | `q` (`Markup` in the vulnerable build, plain `str` in the fixed build) |
| `error.html` | `code` (403/404/500), `message` |

**Contract markers** ([API_SPECIFICATION §3](../docs/API_SPECIFICATION.md#3-page-markers-shared-contract)). IDs and
text are fixed, because the tool and the tests parse them:
`<meta name="portal-build">`, `#build-banner`, `#login-form`, `#quick-login-form` (posts to `/quick-login`),
`#login-error`, `#session-marker` (`data-user`, `data-role`), `#admin-marker`, `#access-denied` (every 403),
`#profile` (`data-user-id`, `.profile-name`, `.profile-email`), `#search-echo`.

After editing a portal template, copy `templates/portal_vulnerable/` to `templates/portal_fixed/` so the two stay
identical (the builds differ only in backend code).

## VisioScan

- `index.html` (`/`, context `target`):
  - **Run security tests.** `tool.js` loads `GET /api/v1/config` and builds one form per test from `fields`.
  - **Run Vn** posts `{"inputs": {...}}` to `/api/v1/tests/<id>/run`. **Run all tests** posts
    `{"inputs": {"V1": {...}, ...}}` to `/api/v1/tests/run-all`.
  - Results, errors and field messages are written with `textContent` only.
  - A blank V1/V5 input in Run All gives that test INCONCLUSIVE (decision Q-E).
- **Results dashboard.** `GET /api/v1/results` (newest first): filters, summary downloads, the server exports
  `/api/v1/export.json` and `/api/v1/export.csv`, and **Clear saved results** (`DELETE /api/v1/results`).
- `report.html` (`/report`, context `target`, `generated_at`, `results` newest first): the latest result per test
  and build, side by side, with masked inputs, observed, evidence, note and regression. Has a print layout.
- Develop without a backend with [the shared fixture](../contracts/tool-api.mock.json).
