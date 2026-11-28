# Backend progress: Tayyab (T1–T6)

What's built, what's left, and the backend design decisions. Specs: [API_SPECIFICATION](docs/API_SPECIFICATION.md), [DATABASE_DESIGN](docs/DATABASE_DESIGN.md), [PRD](docs/PRD.md). Working rules: [CLAUDE.md](CLAUDE.md).

Legend: `[ ]` todo · `[~]` in progress · `[x]` done and smoke-tested

## 1. Status at a glance

| Module | State | Files | Blocks |
|---|---|---|---|
| T1 Database | **Done, verified PASS** | `database/schema.sql`, `database/seeds/seed.py` | T2 |
| T2 Vulnerable portal | **Done, verified PASS** | `backend/portal_vulnerable/*.py` | T5, Saif S4/S5 |
| T3 Tool core | **Done, verified PASS after fixes** | `config.py`, `http_client.py`, `results.py` | Saif S2, T4 |
| T4 Tool API + export | **Done, verified PASS** | `pentest_tool/app.py`, `export.py` | Ahmed A3/A4 |
| T5 Fixed portal | Built, verifier #3 PASS (T5.1–T5.6; T5.7 tags PASS); `portal_fixed` templates now in place (INTEGRATION_PROGRESS I-10); tool Run All verdicts blocked only on Saif's checks | `backend/portal_fixed/` | M5 |
| T6 Integration | `requirements.txt` and `.env.example` exist | root files, merges | M6 |

Already done (scaffold): folder structure, stubs with agreed signatures, `requirements.txt` pinned, `.env.example`, `.gitignore`, mock contract `contracts/tool-api.mock.json`.

## 2. Design decisions (senior backend / AppSec brainstorm)

Status: **proposed**. Items marked ⚠ need a word with the team before the code depends on them.

### Portal (both builds)
- **D1. Per-request SQLite connection** in `g.db`, `row_factory = sqlite3.Row`, closed in `teardown_appcontext`. DB path is `PORTAL_DB` env or `HERE/users.db`.
- **D2. Read-only connection for routes** (`file:...?mode=ro`, `uri=True`). Routes never write, so V1 stays non-destructive even if someone tries stacked or UPDATE payloads. `sqlite3.execute()` already refuses multiple statements. This is defense in depth, and the deliberate flaw is still fully demonstrable.
- **D3. V1 (SQLi):** in `authenticate()`, `f"SELECT * FROM users WHERE username = '{u}' AND password = '{p}'"`. Any `sqlite3.Error` is caught and treated as a failed login (401), so a malformed payload never produces a stack trace. Error disclosure is V6's job, not V1's.
- **D4. V2 (auth bypass):** `/quick-login` looks the username up with a **parameterized** query (so V2 isn't secretly V1) and never verifies the password. A blank or wrong password both get in, matching the check's default (blank).
- **D5. V3 (priv-esc):** the vulnerable session stores `user_id, username, role`. `/admin` uses `request.args.get("role") or session["role"]`.
- **D6. V4 (IDOR):** `@login_required` only, no ownership check. Unknown id → 404 in both builds.
- **D7. V5 (XSS): unescape in Python, not the template.** The vulnerable route passes `Markup(q)`; the template just prints `{{ q }}`. The templates are then identical in both builds, and the fix is one line in `routes.py`. ⚠ Tell Ahmed: `search.html` must **not** use `|safe`.
- **D8. Input limits** enforced in both builds: username ≤ 64, password ≤ 128 (over-length → 401 with login error), `q` truncated to 200.
- **D9. Template context contract**, provided through a `context_processor`. ⚠ Agree this with Ahmed:
  - every page: `build` (`"vulnerable"`/`"fixed"`), `user` (dict `id, username, role, display_name`, or `None`)
  - `login.html` / `quick_login.html`: `error` (bool)
  - `dashboard.html` / `admin.html`: `user`
  - `profile.html`: `profile` (`id, display_name, email`)
  - `search.html`: `q`
  - `error.html`: `code` (403/404/500), `message`. A 403 page must include `#access-denied`.
- **D10. Vulnerable secret key** is hard-coded (`"orbitline-lab-insecure-key"`). It's documented as a known weakness and **not** tagged, because only V1–V5 get the tag.

### Fixed build (T5) extras beyond F1–F6
- `authenticate()`: on an unknown username, run `check_password_hash` against a dummy hash anyway. Equal timing stops username enumeration.
- `session.clear()` before setting `user_id` at login (session-fixation hygiene). The session stores **only** `user_id`; the user row is reloaded on every request.
- Cookie flags `HttpOnly`, `SameSite=Lax`, `SESSION_COOKIE_NAME` kept as `session`, `Secure=False` (documented: no HTTPS on 127.0.0.1).
- Security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'self'`. This is defense in depth for V5. ⚠ CSP blocks inline scripts and styles, so Ahmed must keep CSS/JS in files.
- Generic 500 handler, debug off, `PORTAL_SECRET_KEY` from env with a `secrets.token_hex(32)` fallback.

### Tool (T3/T4)
- **D11. Test definitions live in `config.TEST_DEFS`** (id, name, method, target_route, expected_secure, fields), copied from the mock. `/api/v1/config` serves it, the runner uses it for password masking and defaults, and Saif's `validation.py` can read it. ⚠ Confirm with Saif.
- **D12. Shared request budget per test.** Checks call `new_client()` several times (one per logical user), so the 8-request cap must cover *all* clients in a test. `make_client_factory(budget)` returns the `new_client` passed to `run()`. Once the budget is spent, `LabClient` raises `RequestLimitExceeded` → result `ERROR`.
- **D13. LabClient hardening:**
  - `session.trust_env = False`, so `HTTP(S)_PROXY` env vars are ignored (FR-T01: no proxy).
  - The path must start with `/` and contain no `://`, `\` or leading `//`; the URL is always `TARGET + path`. This is the SSRF guard.
  - `allow_redirects=False`, `timeout=3`, fixed `User-Agent: VisioScan/1.0`.
  - Logs record the method, the path **without its query string**, the status and ms. No bodies, no cookies.
- **D14. The runner owns result metadata**, so checks stay simple. The runner sets `result_id`, `batch_id`, `build`, `started_at`, `duration_ms`, `requests`, `request_count` and masked `inputs`, truncates `evidence.snippet` to 300 chars, and strips any `Set-Cookie`/`Cookie:` text. Any exception from a check → `ERROR` with a short `note`.
- **D15. Build detection:** one `GET /login` per run, reading `<meta name="portal-build">`. It's recorded in `requests[0]`, counts toward the Run All cap, and does **not** count toward the 8 per test. ⚠ The spec says ≤ 41 worst case but `MAX_REQUESTS_PER_RUN = 40`: set it to 41, or drop the per-test detection.
- **D16. `result_id` collisions:** `r-YYYYMMDD-HHMMSS-V4` repeats if a test is re-run within one second. Append `-2`, `-3`, … on collision.
- **D17. Store:** in-memory list behind a `threading.Lock`. Each result is appended to `results/runs.json` with an atomic write (tmp file + `os.replace`). A corrupt or missing file loads as an empty list.
- **D18. API hardening:**
  - Non-blocking `threading.Lock` for the run lock (→ 409).
  - `request.is_json` check (→ 415); the body must be a JSON object (→ 400).
  - **Host-header allowlist** (`127.0.0.1:5001`, `localhost:5001`) to block DNS rebinding against an unauthenticated localhost tool.
  - Headers: `nosniff`, `X-Frame-Options: DENY`, CSP `default-src 'self'`.
  - JSON 404/405/500 handlers for `/api/*`.
- **D19. CSV injection guard:** prefix any cell starting with `= + - @ \t \r` with `'`. Evidence snippets contain participant-controlled text and end up in Excel.

## 3a. Decisions made by Tayyab (2026-11-28)

- **Q-A Input validation:** until Saif's `validation.validate` is implemented, the API uses a temporary basic checker in `pentest_tool/app.py`, built from `config.TEST_DEFS` (unknown keys, required, max_length, int ranges, the V3 `[a-z]+` role, the V5 marker rules). It switches to Saif's automatically once his no longer raises `NotImplementedError`.
- **Q-B Request cap:** `MAX_REQUESTS_PER_RUN = 41` (1 build detection + 5 × 8). Saif updates SECURITY_PLAN §4 ("≤ 40" → "≤ 41").
- **Q-C Fixed portal timing:** T5 starts as soon as the vulnerable portal (T2) passes our own smoke tests **and** the verifier. It does not wait for Saif's scanner.
- **Q-E Run All with blank lab inputs:** a blank V1 `test_username` or V5 `marker` in Run All gives that test INCONCLUSIVE ("Enter a lab test input to run this check.") without running its check; any other bad input is still a 400; single-test runs still require the input.
- **Q-D Trimming:** the input checker trims plain text fields (usernames, `role_value`) but sends password fields and the V1 `test_username` / V5 `marker` lab inputs exactly as typed.
- **Wave 2 started before the wave 1 verdict** (Tayyab asked to deploy more agents). Any wave 1 FAIL is still fixed before T5.

## 3. Open questions for the team

1. ⚠ Ahmed: template context (D9), no `|safe` in `search.html` (D7), no inline JS/CSS (CSP).
2. ⚠ Saif: test definitions in `config.TEST_DEFS` (D11); the runner owns metadata (D14); checks raise or let `requests` exceptions propagate (the runner maps them to ERROR); use `markers.py` for build detection or a small regex in the tool core.
3. ~~Everyone: `MAX_REQUESTS_PER_RUN` 40 vs 41~~ → decided 41 (Q-B); tell Saif to update SECURITY_PLAN.
4. ⚠ Ahmed: tool template context: `index.html` gets `target`; `report.html` gets `target`, `generated_at`, `summary` (`{build: {status: count}}`) and `groups` (a list of `{test_id, name, vulnerable: Result|None, fixed: Result|None}`).
6. ⚠ Saif, doc drift found by verifier #1 (his docs): DATABASE_DESIGN §5 says the fixed build opens read-write (both builds are now read-only, D2); DATABASE_DESIGN §4 says `--db` is required (it's optional, defaulting beside the script); PRD NFR-003/SM-2 and SECURITY_PLAN §4 say ≤ 40 (now 41, Q-B); API_SPEC §4.3 lets logged paths keep `q`/`role` (we strip all query strings).
7. ⚠ Saif: integration tests must import the portals **as packages** (`from backend.portal_vulnerable.app import create_app`, `backend.portal_fixed.app`) so the two builds stay isolated in one process.
9. ⚠ Ahmed: copy `frontend/templates/portal_vulnerable/` → `frontend/templates/portal_fixed/` (the fixed app falls back to it; without it every page raises TemplateNotFound). In the fixed build, show the `/admin` nav link only to admins.
8. ⚠ Ahmed: portal routes live on a Blueprint named `portal`, so in templates use literal paths (`/login`, `/dashboard`) or `url_for('portal.login')`.
5. ⚠ Saif: the exception type `validate()` raises. The API treats any exception with a `fields` dict as `VALIDATION_ERROR`.

### Minor calls made during wave 2 (within the plan; Tayyab can override)
- `Markup` is imported from `markupsafe`. It ships with Flask/Jinja, so it isn't a new dependency.
- The length limits (username ≤ 64, password ≤ 128) also apply to `/quick-login` (same form fields as P-02b).
- Runner: a check returning neither a Result nor a dict → ERROR "Invalid result from check."; extra keys from a check are dropped; with no budget left for detection → build `unknown`; `request_count` always equals `len(requests)`.
- API: extra error codes `NOT_FOUND` (404), `METHOD_NOT_ALLOWED` (405) and `HTTP_ERROR` for unknown `/api/` paths and methods (to add to API_SPEC §6 via Saif); the Run All 400 message is "Invalid input for run-all."; the fallback error texts are "Required.", "Unknown field.", "Must be at most N characters."; CSV `regression_passed` is `true`/`false`; no UTF-8 BOM in the CSV. The mock's unreachable example (`requests: []`, `request_count: 1`) is illustrative only, so Ahmed's UI must not assume they differ.

## 4. Todos

### T1 Database
- [x] **T1.1** `schema.sql`: the `users` DDL exactly as DATABASE_DESIGN §2 (DROP + CREATE, CHECK on role, UNIQUE username and email)
- [x] **T1.2** `seed.py`: argparse `--db` (default `users.db` beside the script, for the ZIP layout) and `--passwords plain|hashed`; find `schema.sql` beside the script or at `../schema.sql`; `executescript(schema)` then a parameterized `executemany` of the 3 rows with explicit IDs; print accounts (no passwords in hashed mode)
- [x] **T1.3** Smoke: seed both DBs and run `SELECT` to show 3 rows; hashed rows start with `scrypt:`; re-running is idempotent

### T2 Vulnerable portal (port 5000)
- [x] **T2.1** `app.py`: `create_app()`, path resolution (BLUEPRINT §2.1), `SECRET_KEY` (D10), `BUILD = "vulnerable"`, context processor (D9), error handlers 403/404/500 → `error.html`, `__main__` runs on `127.0.0.1:5000`
- [x] **T2.2** `db.py`: `get_db()` (read-only, D1/D2), `close_db()`, `query_one(sql, args=())`, `get_user_by_id`, `get_user_by_username` (parameterized)
- [x] **T2.3** `auth.py`: `authenticate()` with **V1** (D3), `quick_authenticate()` with **V2** (D4), `current_user()` from the session, `login_required` (→ 302 `/login`), `login_user(row)` storing `user_id, username, role`
- [x] **T2.4** `routes.py`: P-01 `/`, P-02 `/login`, P-03 `/quick-login`, P-08 `/logout` (POST); failure → 401 + `error=True`
- [x] **T2.5** `routes.py`: P-04 `/dashboard`, P-05 `/admin` with **V3** (D5), P-06 `/profile/<int:id>` with **V4** (D6), P-07 `/search` with **V5** (D7)
- [x] **T2.6** Check that exactly 5 `# INTENTIONAL-VULN V<n>` tags exist, one per flaw
- [x] **T2.7** Smoke (Flask `test_client`, scratch script): the positive paths (FR-E04) and each flaw V1–V5 reproduced by hand

### T3 Tool core
- [x] **T3.1** `config.py`: `TEST_DEFS` for V1–V5 copied from the mock (D11), `RESULTS_DIR`, `ALLOWED_HOSTS`, settle `MAX_REQUESTS_PER_RUN` (D15)
- [x] **T3.2** `http_client.py`: `RequestBudget`, `RequestLimitExceeded`, `LabClient` (D13), `make_client_factory(budget)`, keep `new_client()` for compatibility
- [x] **T3.3** `results.py`: helpers `now_iso()`, `make_result_id()` (D16), `mask_inputs(test_id, inputs)`, `sanitize_snippet()`, `to_dict()`
- [x] **T3.4** `results.py`: `ResultStore` (D17): `add`, `list(build=None)` newest first, `clear`, `latest_by_test_and_build`
- [x] **T3.5** Runner (`run_test(test_id, inputs, store, batch_id=None, build=None, registry=None, run_budget=None)`): build detection (D15), budget, call `REGISTRY[test_id]`, map exceptions to ERROR, fill metadata (D14). Put it in a new `runner.py` (Tayyab-owned). **If build detection returns `unreachable`, skip the checks and return ERROR results straight away**: a refused connection on Windows takes about 2 s, so Run All against a stopped portal would otherwise take about 10 s
- [x] **T3.6** Smoke: with a fake check against the running vulnerable portal, and with the portal **stopped** → `ERROR` + "Connection refused" note, no crash

### T4 Tool API + export (port 5001)
- [x] **T4.1** `app.py`: `create_app()`, path resolution, Host allowlist and security headers (D18), JSON error handlers, `__main__` on `127.0.0.1:5001`
- [x] **T4.2** T-01 `GET /`, T-02 `GET /api/v1/config` (build detected live; `unreachable` if the portal is down)
- [x] **T4.3** T-03 run one, T-04 run-all (defaults for missing inputs, `batch_id`): run lock (409), 415, 404 `UNKNOWN_TEST`, 400 `VALIDATION_ERROR` via `validation.validate`
- [x] **T4.4** T-05 `GET /api/v1/results?build=` (400 `BAD_FILTER`), T-06 `DELETE` → 204
- [x] **T4.5** `export.py`: `to_json_bytes()`, `to_csv_text()` with the API_SPEC §4.4 column order plus the CSV-injection guard (D19), `group_for_report()`; T-07, T-08 with `Content-Disposition`; T-09 `/report`
- [x] **T4.6** Smoke: every endpoint with `curl` or `requests`, including 409 (two concurrent runs), 415, a bad Host header → 400

### T5 Fixed portal (after T2 is green and Saif's checks show 5 × VULNERABLE)
- [x] **T5.1** Copy `backend/portal_vulnerable/` → `backend/portal_fixed/` (Ahmed copies the templates); commit the pure copy first
- [x] **T5.2** F1 + F2: parameterized lookup + `check_password_hash`, dummy-hash timing; `/quick-login` calls `authenticate()`
- [x] **T5.3** F3: session holds only `user_id`; role reloaded from the DB; `role` query param ignored; non-admin → 403
- [x] **T5.4** F4: profile ownership (owner or real admin, else 403)
- [x] **T5.5** F5: `/search` passes the plain `q` (autoescaped); grep confirms no `Markup`/`|safe` on user input
- [x] **T5.6** F6: secret from env, debug off, cookie flags, security headers, generic 500; `BUILD = "fixed"`
- [~] **T5.7** Replace every tag with `# FIX V<n>`; `git diff --no-index` shows only the fixes; tool Run All → 5 × NOT VULNERABLE and all regressions pass

### T6 Integration
- [ ] **T6.1** Merge PRs into `main` at M2, M3, M5, M6 (owners review their files)
- [~] **T6.2** (pipeline verified on both builds with the new frontend: build detected, 5 results, no 500; verdicts wait for Saif's checks; see INTEGRATION_PROGRESS) End-to-end: seed → vulnerable → Run All (5 × VULNERABLE) → swap to fixed → Run All (5 × NOT VULNERABLE); < 10 s, < 40 requests (SM-1, SM-2)
- [~] **T6.3** (`.env.example` + `requirements.txt` checked OK 2026-11-28; `netstat` check at the final run) `.env.example` and `requirements.txt` final check; `netstat` shows only 127.0.0.1
- [ ] **T6.4** (Could) V6 verbose errors with Saif, only if M5 is green before minute 150

## 5. Verification log (independent verifier agent)

| Wave | Todos audited | Verdict | Findings |
|---|---|---|---|
| 1 | T1.1–T1.3, T2.1–T2.2, T3.1–T3.4 | **PASS after fixes** (8/9 PASS; T3.1 FAIL only because the request cap was pending, resolved by decision Q-B) | Should-fix, all fixed and re-tested: (1) the vulnerable and fixed builds shared `db/auth/routes` modules in one process → package-relative imports + `__init__.py`; (2) a `#`/`?` in the DB path silently dropped read-only mode → `Path.as_uri()`, plus `PRAGMA query_only` and ATTACH disabled; (3) `mask_inputs` missed unlisted password keys → mask any key containing "password"; (4) inline `Cookie:` survived the snippet → regex strip. Nits fixed: atomic budget `reserve()` (30 threads → exactly 8), `ResultStore.list()` returns copies |
| 2a | T2.3–T2.7, T3.5–T3.6 | **PASS** (T2 clean, no extra weakness; runner PASS after fixes) | Runner should-fix, all fixed and re-tested: (1) a non-JSON value from a check poisoned the store → values coerced to safe text, and `add()` rolls back on a failed save; (2) a check copying the password leaked it into the stored inputs → masked before the check runs, and the check gets a copy; (3) observed/note/regression/extra evidence weren't sanitized → all capped and sanitized, extra keys dropped. Nits: ERROR without a note → default note; the limit note shows the real limit |
| 3 | T5.1–T5.7, Q-E | PASS: T5.1–T5.6 + T5.7 tags; T5.7 Run All verdicts BLOCKED (Saif checks, Ahmed `portal_fixed` templates); Q-E PASS after fix | Fixed: non-string V5 marker (0/[]/false) now 400, not skipped (`_is_blank`); stale db.py docstring. Cross-team: API_SPEC §5 V5 must accept Jinja quote escaping (`&#39;`/`&#34;`); doc drift (T-04 Q-E skip, SECURITY_PLAN 40→41, F6 headers) |
| 2b | T4.1–T4.6 | **PASS** (E2E: real portal + real runner + tool API) | No blockers. Nits fixed: the CSV guard now also catches leading whitespace/newlines before `=`/`@`; `MAX_CONTENT_LENGTH` = 64 KB (→ 413 JSON); docstring. Accepted: a raw absolute-URI request line can bypass the Host check (browsers never send it, so no DNS-rebinding path); `application/*+json` accepted (still preflighted). Open: Run All with blank V1/V5 inputs → 400 (see Q-E) |

## 6. Progress log

| When | Todo | Note |
|---|---|---|
| 2026-11-28 | n/a | Created CLAUDE.md and this tracker; brainstormed the design decisions D1–D19 |
| 2026-11-28 | T1.1–T1.3 | Schema + seed done. Hashes are `scrypt:32768:8`; a missing schema exits 1 |
| 2026-11-28 | T2.1–T2.2 | Portal app factory, error handlers and context processor; read-only DB verified (an UPDATE raises). Nit: a DB path containing `?`/`#` would break the URI (not an issue here) |
| 2026-11-28 | T5.1–T5.6 | Fixed portal: 5 `# FIX` tags, F6 headers/cookies/env secret, dummy-hash timing (107 vs 116 ms), 403-before-404 on profiles; then the db.py seed hint says `hashed`, and a plain-seeded DB fails closed (401) |
| 2026-11-28 | Q-E + T4 nits | Run All skips blank V1/V5 as INCONCLUSIVE; CSV guard covers leading whitespace; 64 KB body cap |
| 2026-11-28 | T4.1–T4.6 | Tool API + export; 54/54 smoke (fake runner); then Q-D no-trim for passwords/lab inputs, CSV booleans lowercase |
| 2026-11-28 | verifier #1 fixes | 4 should-fix + 2 nits fixed (see §5); V1 still exploitable, malformed input still gives 401 |
| 2026-11-28 | T2.3–T2.7 | auth (V1, V2) + 8 routes (V3–V5); 26/26 smoke; a malformed SQLi gives 401, not 500; GET /logout gives 405 |
| 2026-11-28 | T3.5–T3.6 | runner.py; an unreachable portal → 5 × ERROR in about 2 s; the 8-request cap enforced; metadata owned by the runner |
| 2026-11-28 | T3.1–T3.4 | `TEST_DEFS`, hardened `LabClient` (SSRF guard, no proxy, shared budget), `ResultStore` with atomic writes. `MAX_REQUESTS_PER_RUN = 41` pending the team. Logged paths drop the query string (stricter than API_SPEC §4.3). A refused connection takes about 2 s on Windows, so the T3.5 runner short-circuits |
