# API specification

There are two interfaces:
1. **Portal HTML contract** (port 5000). These are routes and page markers. The tool and the tests parse them, so they are a contract just like JSON.
2. **VisioScan JSON API** (port 5001). The tool's own dashboard calls it.

Mock data for the frontend lives in [`contracts/tool-api.mock.json`](../contracts/tool-api.mock.json). It follows §4 exactly. A formal OpenAPI file was left out on purpose: 9 endpoints with one consumer don't justify one in a 3-hour build.

**Change rule:** if a route, marker ID, JSON key or status label changes, this file must change in the same PR, and everyone must be told.

---

## 1. Conventions

- Versioning: tool API under `/api/v1`. Portal routes are fixed by the brief, so they are unversioned.
- JSON only for `/api/v1`. POST requests **must** send `Content-Type: application/json`, otherwise the response is `415`. This also blocks cross-site form posts against the tool.
- Success envelope: `{"data": ...}`. Error envelope: §6.
- Times: ISO 8601 local time with offset, e.g. `2026-11-28T11:42:07+05:00`. Durations are in `duration_ms`.
- No pagination, filtering or sorting beyond the `?build=` filter, since there are < 100 results.
- No CORS headers on either app. No rate limiter: the tool allows one run at a time (`409`) and caps requests (§5).
- Portal authentication: Flask signed session cookie `session`. Tool: no authentication (localhost, single operator). This is documented in the security plan.

## 2. Portal routes (port 5000)

"Login required" means: no session → `302 Location: /login`.

| ID | Method + path | Auth | Inputs | Success | Failure | Vulnerable build | Fixed build | PRD |
|---|---|---|---|---|---|---|---|---|
| P-01 | `GET /` | none | none | `302 → /login` (or `/dashboard` if logged in) | n/a | same | same | FR-P01 |
| P-02a | `GET /login` | none | none | 200 login form with `#login-form` | n/a | same | same | FR-P02 |
| P-02b | `POST /login` | none | form `username` (≤ 64), `password` (≤ 128) | `302 → /dashboard`, session set | `401`, form re-rendered with `#login-error` | SQL built from input (V1) | parameterized + hash check | FR-P02, V1, F1 |
| P-03a | `GET /quick-login` | none | none | 200 form `#quick-login-form` | n/a | same | same | FR-P03 |
| P-03b | `POST /quick-login` | none | form `username`, `password` | `302 → /dashboard`, session set | `401` + `#login-error` | weak password verification (V2) | same `authenticate()` as `/login` | FR-P03, V2, F2 |
| P-04 | `GET /dashboard` | login | none | 200 with `#session-marker` | 302 → /login | same | identity reloaded from DB | FR-P04 |
| P-05 | `GET /admin` | login | query `role` (read **only** by the vulnerable build) | 200 with `#admin-marker` | `403` with `#access-denied` | URL `role` affects access (V3) | role from DB only, `role` ignored | FR-P05, V3, F3 |
| P-06 | `GET /profile/<int:id>` | login | path `id` | 200 with `#profile` | `404` unknown id, `403` with `#access-denied` (fixed only) | any logged-in user, any id (V4) | owner or admin only | FR-P06, V4, F4 |
| P-07 | `GET /search` | none | query `q` (≤ 200) | 200 with `#search-echo` containing `q` | n/a | `q` unescaped (V5) | `q` autoescaped | FR-P07, V5, F5 |
| P-08 | `POST /logout` | none | none (form button) | session cleared, `302 → /login` | n/a | same | same | FR-P08 |
| P-09 | *(deferred, V6)* malformed request to an existing route | n/a | n/a | n/a | n/a | response leaks internal error details | generic error page, no details | FR-V6 |

Notes:
- `/search` is public so V5 can be shown without logging in.
- The fixed `/admin` for a non-admin returns `403` (not a redirect), so the tool can tell "denied" apart from "not logged in".
- The navigation bar (on every logged-in page) contains `/dashboard`, `/profile/<own id>`, `/search`, `/admin` (shown to admins only in the fixed build) and the logout form.

## 3. Page markers (shared contract)

Tayyab renders these, Ahmed styles them, and Saif's checks parse them. **IDs and text are fixed.**

| Marker | Where | Exact markup (values are Jinja-escaped) |
|---|---|---|
| Build | `<head>` of every page | `<meta name="portal-build" content="vulnerable">` or `content="fixed"` |
| Build banner | top of every page | `<div id="build-banner" class="build-banner build-banner--vulnerable">LAB BUILD: VULNERABLE</div>` (or `--fixed` / `FIXED`) |
| Login error | login + quick-login on failure | `<p id="login-error" role="alert">Invalid username or password</p>` |
| Logged in | dashboard | `<div id="session-marker" data-user="{{username}}" data-role="{{role}}">LOGGED-IN</div>` |
| Admin | admin panel | `<div id="admin-marker">ADMIN-PANEL-OK</div>` |
| Denied | any 403 page | `<div id="access-denied">ACCESS-DENIED</div>` |
| Profile | profile page | `<section id="profile" data-user-id="{{id}}">` containing `<span class="profile-name">` and `<span class="profile-email">` |
| Search echo | search page | `<div id="search-echo">` immediately containing the reflected query (vulnerable: raw, fixed: escaped) |

`markers.py` (Saif) extracts these with simple regexes or `html.parser` (stdlib). Do not depend on surrounding layout.

## 4. VisioScan JSON API (port 5001)

### 4.1 Endpoints

| ID | Method + path | Purpose | Request | Success | Errors | Screen | PRD |
|---|---|---|---|---|---|---|---|
| T-01 | `GET /` | Dashboard page | none | 200 HTML | n/a | S-T1 | FR-T01/02 |
| T-02 | `GET /api/v1/config` | Target, detected build, test definitions | none | 200 `{data: Config}` | n/a (build `"unreachable"` if portal down) | S-T1 | FR-T01/03 |
| T-03 | `POST /api/v1/tests/<test_id>/run` | Run one test | `{"inputs": {...}}` (§5 per test) | 200 `{data: Result}` | 400 `VALIDATION_ERROR`, 404 `UNKNOWN_TEST`, 409 `RUN_IN_PROGRESS`, 415 `UNSUPPORTED_MEDIA_TYPE` | S-T1 | FR-T02/04 |
| T-04 | `POST /api/v1/tests/run-all` | Run V1–V5 in order | `{"inputs": {"V1": {...}, ..., "V5": {...}}}` (missing → defaults) | 200 `{data: {batch_id, build, results: [Result]}}` | 400, 409, 415 | S-T1 | FR-T02 |
| T-05 | `GET /api/v1/results?build=vulnerable\|fixed` | Stored results, newest first | optional `build` | 200 `{data: {results: [Result]}}` | 400 bad `build` | S-T1 | FR-T05 |
| T-06 | `DELETE /api/v1/results` | Clear the stored results | none | 204 | n/a | S-T1 | n/a |
| T-07 | `GET /api/v1/export.json` | Download all results | none | 200 `application/json`, `Content-Disposition: attachment; filename=visioscan-results-<YYYYMMDD-HHMMSS>.json` | n/a | S-T1 | FR-T07 |
| T-08 | `GET /api/v1/export.csv` | Download CSV | none | 200 `text/csv`, columns §4.4 | n/a | S-T1 | FR-T07 |
| T-09 | `GET /report` | Printable before/after report | none | 200 HTML | n/a | S-T2 | FR-T07 |

A check that hits a dead portal still returns **HTTP 200** with `status: "ERROR"`. The tool worked; the target didn't.

### 4.2 Config object

```json
{
  "target": "http://127.0.0.1:5000",
  "build": "vulnerable",
  "tests": [
    {
      "id": "V4",
      "name": "IDOR / broken access control",
      "method": "GET",
      "target_route": "/profile/<id>",
      "expected_secure": "User A receives 403 for User B's profile; own profile still loads.",
      "fields": [
        {"name": "username",      "label": "User A username",      "type": "text",     "required": true, "default": "alice", "max_length": 64},
        {"name": "password",      "label": "User A password",      "type": "password", "required": true, "default": "alice-lab-2026", "max_length": 128},
        {"name": "own_id",        "label": "User A profile ID",    "type": "number",   "required": true, "default": 2, "min": 1, "max": 9999},
        {"name": "target_id",     "label": "User B profile ID",    "type": "number",   "required": true, "default": 3, "min": 1, "max": 9999},
        {"name": "target_marker", "label": "User B unique marker", "type": "text",     "required": true, "default": "bob.okafor@orbitline.test", "max_length": 120}
      ]
    }
  ]
}
```

`build` is one of `vulnerable | fixed | unknown | unreachable`. It is read from `<meta name="portal-build">` on `GET /login`. The UI renders every form from `fields`, so the frontend never hard-codes inputs.

### 4.3 Result object

```json
{
  "result_id": "r-20261128-114207-V4",
  "batch_id": null,
  "test_id": "V4",
  "name": "IDOR / broken access control",
  "build": "vulnerable",
  "method": "GET",
  "target_route": "/profile/<id>",
  "started_at": "2026-11-28T11:42:07+05:00",
  "duration_ms": 184,
  "inputs": {"username": "alice", "password": "***", "own_id": 2, "target_id": 3, "target_marker": "bob.okafor@orbitline.test"},
  "expected_secure": "User A receives 403 for User B's profile; own profile still loads.",
  "observed": "Logged in as alice; GET /profile/3 returned 200 containing User B's marker.",
  "status": "VULNERABLE",
  "evidence": {
    "baseline": "GET /profile/2 -> 200, #profile data-user-id=2, email alice.rivera@orbitline.test",
    "attempt": "GET /profile/3 -> 200, #profile data-user-id=3, email bob.okafor@orbitline.test",
    "snippet": "<span class=\"profile-email\">bob.okafor@orbitline.test</span>"
  },
  "regression": {"check": "User A can open own profile", "passed": true, "detail": "GET /profile/2 -> 200"},
  "requests": [
    {"method": "POST", "path": "/login", "status": 302, "ms": 61},
    {"method": "GET", "path": "/profile/2", "status": 200, "ms": 9}
  ],
  "request_count": 5,
  "note": null
}
```

Rules:
- `status` ∈ `VULNERABLE | NOT_VULNERABLE | INCONCLUSIVE | ERROR`. The UI shows `NOT_VULNERABLE` as "NOT VULNERABLE".
- Any input with type `password` is stored and exported as `"***"`.
- `evidence.snippet` is ≤ 300 characters of response text, with no `Set-Cookie`, cookie or header values. `requests[].path` is a path only (no host, no query string except `q`/`role` values already in `inputs`).
- `note` explains INCONCLUSIVE/ERROR (e.g. `"Connection refused: is the portal running on :5000?"`). For V5 VULNERABLE, it is always `"Reflection shown as markup; confirm execution manually in a browser."`

### 4.4 CSV columns (in this order)

`result_id, batch_id, build, test_id, name, method, target_route, started_at, duration_ms, status, expected_secure, observed, evidence_snippet, regression_check, regression_passed, request_count, note`

### 4.5 Report (T-09) content

Grouped by test V1–V5 (V6 if present). For each test, two columns, **Vulnerable build** and **Fixed build**, each showing the latest result for that build: status, time, inputs (masked), observed, evidence, regression. The header shows the target, the generation time and a summary count per build.

## 5. Check modules V1–V5

Shared rules for every module:
- Use a new `LabClient` (fresh `requests.Session`) for each logical user. Timeout 3 s, `allow_redirects=False`, at most 8 requests per test.
- **Order:** baseline → attempt → regression.
- **ERROR:** any connection error, timeout or unexpected exception. Never VULNERABLE.
- **INCONCLUSIVE:** the baseline or precondition did not behave as expected (e.g. a valid login failed), or the evidence is ambiguous.
- **VULNERABLE** needs the specific success marker in a follow-up response. **NOT_VULNERABLE** needs the expected secure behaviour to be observed (401/403/404/redirect to `/login`, escaped output).

Input validation (`validation.py`): reject unknown keys (400), enforce `max_length` and numeric ranges, trim strings. For V1 and V5 the participant supplies the lab test input; there is no built-in attack string.

| Test | Inputs (allowlist) | Baseline | Attempt | Decision | Regression check |
|---|---|---|---|---|---|
| **V1** SQL injection, `POST /login` | `test_username` (required, ≤ 64), `test_password` (≤ 128) | Fresh session: POST `/login` with `alice` + a fixed wrong password → expect 401 / no session | Fresh session: POST `/login` with the supplied lab input, then GET `/dashboard` | VULNERABLE if the baseline is denied **and** the attempt's `/dashboard` has `#session-marker` (record `data-user` and `data-role`). NOT_VULNERABLE if the attempt gets 401 or `/dashboard` → 302 `/login`. INCONCLUSIVE if the baseline already got a session | Fresh session: valid `alice` login → `#session-marker data-user="alice"` |
| **V2** Auth bypass, `POST /quick-login` | `username` (default `alice`), `password` (may be blank or wrong) | Precondition: `password` is not the real password for `username` (checked against the regression login result) | Fresh session: POST `/quick-login`, then GET `/dashboard` | VULNERABLE if the dashboard shows `#session-marker data-user=<username>`. NOT_VULNERABLE on 401/404/405, or if the dashboard redirects to `/login` | Valid login through `/login` still works |
| **V3** Privilege escalation, `GET /admin` | `username`/`password` (default `alice`), `role_value` (default `admin`, ≤ 20, `[a-z]+`) | Log in as the standard user. GET `/admin` → expect 403 `#access-denied` | Same session: GET `/admin?role=<role_value>` | VULNERABLE if the attempt shows `#admin-marker`. NOT_VULNERABLE if 403. INCONCLUSIVE if the baseline already shows `#admin-marker` or the login failed | Fresh session as `admin`: GET `/admin` → `#admin-marker` |
| **V4** IDOR, `GET /profile/<id>` | as in §4.2 | Log in as A. GET `/profile/<own_id>` → 200 with A's own data | Same session: GET `/profile/<target_id>` | VULNERABLE if the response contains `target_marker`. NOT_VULNERABLE if 403/404. INCONCLUSIVE if the baseline failed or `target_id == own_id` | Baseline own-profile success, plus admin can open `/profile/<target_id>` |
| **V5** Reflected XSS, `GET /search` | `marker` (required, ≤ 120). Must contain the token `VS26` and must **not** contain `http`, `//`, `cookie`, `fetch`, `XMLHttpRequest`, `location`, `src=`, `import` (keeps it a harmless local marker) | n/a | GET `/search?q=<marker>` | VULNERABLE if `#search-echo` contains the marker **raw**, with the note "confirm execution manually". NOT_VULNERABLE if it contains the HTML-escaped form (`html.escape(marker)`) and not the raw one. INCONCLUSIVE if neither | GET `/search?q=VS26-plain-text` → shown as text |

Run All runs V1→V5 in sequence. That is 1 build-detection request plus up to 8 per test, so ≤ 41 requests in the worst case and about 30 in practice.

**Deferred V6** (`v6_errors.py`): one harmless malformed request to an existing route. VULNERABLE if the response contains internal details (e.g. `Traceback`, file paths, SQL text). NOT_VULNERABLE if a generic error page is returned. The regression check confirms the normal route still works. The exact request will be defined when V6 is started.

## 6. Error format

```json
{"error": {"code": "VALIDATION_ERROR", "message": "Invalid input for V4.", "fields": {"target_id": "Must be an integer between 1 and 9999."}}}
```

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Missing, unknown or out-of-range input. `fields` maps each field to a message |
| 400 | `BAD_FILTER` | Invalid `?build=` |
| 404 | `UNKNOWN_TEST` | `test_id` not in the registry |
| 409 | `RUN_IN_PROGRESS` | Another run holds the lock |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | POST without `application/json` |
| 500 | `INTERNAL_ERROR` | Last-resort handler. Generic message only, details go to the console log |
