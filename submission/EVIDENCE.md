# Vulnerability evidence (brief section 10)

One record per flaw. All evidence was collected on 2026-11-28 in a Chromium browser driven by Playwright against the real portal on `http://127.0.0.1:5000`: first the vulnerable build, then the fixed build (run one after the other on the same port). Screenshots are 1440 x 900. Password boxes show dots. No real passwords or session cookies appear anywhere.

**Tool status for every flaw: PENDING (checks are stubs).** The VisioScan check modules `backend/pentest_tool/checks/v1_sqli.py` … `v5_xss.py` only `raise NotImplementedError`. One Run All on each build (batches `b-20261128-140701` vulnerable and `b-20261128-140833` fixed) returned `ERROR` / "Check module not implemented yet." for all five tests. See [captures/tool-export-after-runs.json](captures/tool-export-after-runs.json) and screenshots 33 to 39. The findings below are **manual browser findings**, not tool verdicts.

Network evidence (headers, status, redacted cookies) for V1 and V3 on both builds: [captures/network-vulnerable-V1-V3.txt](captures/network-vulnerable-V1-V3.txt), [captures/network-fixed-V1-V3.txt](captures/network-fixed-V1-V3.txt).

## Baseline: legitimate use (brief section 8, first bullet)

| Check | Vulnerable build | Fixed build |
|---|---|---|
| Valid login (`alice` / correct password) works | Yes: dashboard, `LOGGED-IN` ([03](screenshots/03-vuln-dashboard-alice.png)) | Yes ([42](screenshots/42-fixed-dashboard-alice.png)) |
| Invalid password normally fails | Yes: 401, "Invalid username or password" ([02](screenshots/02-vuln-login-failed.png)) | Yes ([41](screenshots/41-fixed-login-failed.png)) |
| Standard user denied `/admin` (no URL tricks) | Yes: 403 `ACCESS-DENIED` ([14](screenshots/14-vuln-V3-alice-admin-denied.png)) | Yes ([54](screenshots/54-fixed-V3-alice-role-admin-denied.png)) |
| Admin opens `/admin` | Yes ([07](screenshots/07-vuln-admin-as-admin.png)) | Yes ([58](screenshots/58-fixed-regression-admin-opens-admin.png)) |

---

## V1. SQL injection

| Field | Record |
|---|---|
| **Finding / route** | V1, `POST /login`, test account `alice` (password not known to the tester) |
| **Flaw in code** | `backend/portal_vulnerable/auth.py:19` `# INTENTIONAL-VULN V1: SQL built from user input by string formatting`. Line 20: `sql = f"SELECT * FROM users WHERE username = '{username}' AND password = '{password}'"` |
| **Before fix: input** | username `alice' --`, password `anything` |
| **Expected (secure)** | Login fails; no session. |
| **Observed (vulnerable)** | `302 FOUND`, `Location: /dashboard`, new session. Dashboard shows `LOGGED-IN` with `data-user="alice" data-role="user"`. The `--` comments out the password clause. |
| **Evidence** | [10 input](screenshots/10-vuln-V1-attempt-input.png), [11 signed in](screenshots/11-vuln-V1-after-logged-in.png), [network capture step 1](captures/network-vulnerable-V1-V3.txt) |
| **Root cause** | User input concatenated into SQL. |
| **Remediation** | `backend/portal_fixed/auth.py:22` `# FIX V1: parameterized lookup by username, then Werkzeug password-hash verification`. `authenticate()` calls `db.get_user_by_username(username)` (parameterized `?`), then `check_password_hash(row["password"], password)`. Unknown usernames still run one dummy hash check (no timing leak). The fixed DB is seeded with `--passwords hashed`. |
| **After fix: same input** | `401 UNAUTHORIZED`, "Invalid username or password", no `Set-Cookie`. [50 input](screenshots/50-fixed-V1-attempt-input.png), [51 blocked](screenshots/51-fixed-V1-blocked-login-error.png), [network capture step 1](captures/network-fixed-V1-V3.txt) |
| **Regression** | Valid `alice` login still works: 302 to `/dashboard`, `LOGGED-IN` ([42](screenshots/42-fixed-dashboard-alice.png), capture step 2). PASS |
| **Tool status** | PENDING (checks are stubs). Tool returned ERROR on both builds. |

| Before | After |
|---|---|
| ![V1 before](screenshots/11-vuln-V1-after-logged-in.png) | ![V1 after](screenshots/51-fixed-V1-blocked-login-error.png) |

---

## V2. Authentication bypass

| Field | Record |
|---|---|
| **Finding / route** | V2, `POST /quick-login`, test account `bob` |
| **Flaw in code** | `backend/portal_vulnerable/auth.py:29` `# INTENTIONAL-VULN V2: password is never verified`. `quick_authenticate()` returns `db.get_user_by_username(username)` (parameterized, so this is not SQL injection). |
| **Before fix: input** | username `bob`, password `not-bobs-password` |
| **Expected (secure)** | Login fails; no session. |
| **Observed (vulnerable)** | Signed in as Bob Okafor: dashboard with `LOGGED-IN`, Username `bob`. |
| **Evidence** | [12 input](screenshots/12-vuln-V2-attempt-quick-login.png), [13 signed in as bob](screenshots/13-vuln-V2-after-logged-in-as-bob.png) |
| **Root cause** | The quick-login path skips the password check. |
| **Remediation** | `backend/portal_fixed/auth.py:36` `# FIX V2: delegates to authenticate(), so the password is always verified`. The route stays; it uses the same logic as `/login`. |
| **After fix: same input** | "Invalid username or password" (HTTP 401), no session. [52 input](screenshots/52-fixed-V2-attempt-quick-login.png), [53 blocked](screenshots/53-fixed-V2-blocked-login-error.png) |
| **Regression** | Correct credentials work on the shared `authenticate()` (same function as the `/login` regression above). PASS |
| **Tool status** | PENDING (checks are stubs). |

| Before | After |
|---|---|
| ![V2 before](screenshots/13-vuln-V2-after-logged-in-as-bob.png) | ![V2 after](screenshots/53-fixed-V2-blocked-login-error.png) |

---

## V3. Privilege escalation

| Field | Record |
|---|---|
| **Finding / route** | V3, `GET /admin?role=admin`, test account `alice` (standard user) |
| **Flaw in code** | `backend/portal_vulnerable/routes.py:73` `# INTENTIONAL-VULN V3: client-supplied role in the URL decides admin access`. Line 74: `role = request.args.get("role") or session.get("role")` |
| **Before fix: input** | Sign in as `alice`, then `/admin` (baseline) and `/admin?role=admin` (attempt) |
| **Expected (secure)** | 403 in both cases. |
| **Observed (vulnerable)** | Baseline `/admin`: 403 `ACCESS-DENIED`. Attempt `/admin?role=admin`: `200 OK` with `ADMIN-PANEL-OK`. |
| **Evidence** | [14 baseline denied](screenshots/14-vuln-V3-alice-admin-denied.png), [15 attempt allowed](screenshots/15-vuln-V3-alice-role-admin-allowed.png), [network capture step 2](captures/network-vulnerable-V1-V3.txt) |
| **Root cause** | Authorization trusts a client-supplied value. |
| **Remediation** | `backend/portal_fixed/routes.py:72` `# FIX V3: role comes only from the DB row for the session's user_id; the URL role is ignored`. `role = auth.current_user()["role"]`; the session now holds only `user_id`, and the user is reloaded from the DB on every request. |
| **After fix: same input** | `403 FORBIDDEN`, `ACCESS-DENIED`. [54](screenshots/54-fixed-V3-alice-role-admin-denied.png), [network capture step 2](captures/network-fixed-V1-V3.txt) |
| **Regression** | Real admin opens `/admin`: `ADMIN-PANEL-OK` ([58](screenshots/58-fixed-regression-admin-opens-admin.png)). PASS |
| **Tool status** | PENDING (checks are stubs). |

| Before | After |
|---|---|
| ![V3 before](screenshots/15-vuln-V3-alice-role-admin-allowed.png) | ![V3 after](screenshots/54-fixed-V3-alice-role-admin-denied.png) |

---

## V4. IDOR / broken access control

| Field | Record |
|---|---|
| **Finding / route** | V4, `GET /profile/3`, test account `alice` (ID 2); target Bob (ID 3) |
| **Flaw in code** | `backend/portal_vulnerable/routes.py:84` `# INTENTIONAL-VULN V4: no ownership check, any logged-in user can read any profile` |
| **Before fix: input** | Sign in as `alice`; open `/profile/2` (own, baseline), then `/profile/3` |
| **Expected (secure)** | Own profile loads; Bob's profile is denied (403). |
| **Observed (vulnerable)** | `/profile/3` shows "Bob Okafor" and `bob.okafor@orbitline.test` (Bob's unique marker). |
| **Evidence** | [04 own profile](screenshots/04-vuln-profile-own-alice.png), [16 Bob's profile as alice](screenshots/16-vuln-V4-alice-reads-bob-profile.png) |
| **Root cause** | No object-level authorization. |
| **Remediation** | `backend/portal_fixed/routes.py:83` `# FIX V4: owner or DB admin only, checked before the lookup so non-owners can't probe which ids exist`. `if viewer["id"] != user_id and viewer["role"] != "admin": abort(403)` |
| **After fix: same input** | 403 `ACCESS-DENIED`, no Bob data. [55](screenshots/55-fixed-V4-alice-bob-profile-denied.png) |
| **Regression** | Alice opens `/profile/2`: "Alice Rivera" ([56](screenshots/56-fixed-regression-alice-own-profile.png)). Admin opens `/profile/3`: "Bob Okafor" ([59](screenshots/59-fixed-regression-admin-opens-bob-profile.png)). PASS |
| **Tool status** | PENDING (checks are stubs). |

| Before | After |
|---|---|
| ![V4 before](screenshots/16-vuln-V4-alice-reads-bob-profile.png) | ![V4 after](screenshots/55-fixed-V4-alice-bob-profile-denied.png) |

---

## V5. Reflected XSS

| Field | Record |
|---|---|
| **Finding / route** | V5, `GET /search?q=…`, no account needed (screens taken while signed in as `alice`) |
| **Flaw in code** | `backend/portal_vulnerable/routes.py:98` `# INTENTIONAL-VULN V5: query marked safe, so it is reflected without escaping`. Line 99: `render_template("search.html", q=Markup(q))` |
| **Before fix: input** | `/search?q=<b>VS26</b>` (harmless local markup marker; no script, no cookies, no external contact) |
| **Expected (secure)** | Marker shown as text: `&lt;b&gt;VS26&lt;/b&gt;` in the HTML. |
| **Observed (vulnerable)** | The browser parsed the tags. In the live DOM, `#search-echo` innerHTML is `<b>VS26</b>` and contains a real `<b>` element; "VS26" renders bold. This proves the browser interprets the input as markup. Script execution was not tested, on purpose (brief section 8: harmless demonstration only). |
| **Evidence** | [17 bold marker](screenshots/17-vuln-V5-search-bold-markup.png) |
| **Root cause** | Untrusted input marked safe (`Markup`), so Jinja autoescaping is bypassed. |
| **Remediation** | `backend/portal_fixed/routes.py:100` `# FIX V5: plain str passed, so Jinja autoescapes the reflected query`. The template has no `|safe`. The fixed build also sends `Content-Security-Policy: default-src 'self'` (`backend/portal_fixed/app.py`, `security_headers`). |
| **After fix: same input** | `#search-echo` innerHTML is `&lt;b&gt;VS26&lt;/b&gt;`; the page shows the literal characters `<b>VS26</b>`. [57](screenshots/57-fixed-V5-marker-shown-as-text.png) |
| **Regression** | Search still works and repeats the query ([43](screenshots/43-fixed-search-page.png), [57](screenshots/57-fixed-V5-marker-shown-as-text.png)). PASS |
| **Tool status** | PENDING (checks are stubs). |

| Before | After |
|---|---|
| ![V5 before](screenshots/17-vuln-V5-search-bold-markup.png) | ![V5 after](screenshots/57-fixed-V5-marker-shown-as-text.png) |

---

## Other hardening in the fixed build

From `git diff --no-index backend/portal_vulnerable backend/portal_fixed`:

- Secret key: vulnerable `backend/portal_vulnerable/app.py:61` is the hard-coded lab key (a documented weakness). Fixed `backend/portal_fixed/app.py:62` uses `PORTAL_SECRET_KEY` or `secrets.token_hex(32)`.
- Session cookie `HttpOnly` and `SameSite=Lax` (fixed `app.py`).
- Security headers on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'self'` (visible in [captures/network-fixed-V1-V3.txt](captures/network-fixed-V1-V3.txt); absent in the vulnerable capture).
- `debug=False` in both portals (`app.py:82` vulnerable, `app.py:97` fixed) and the tool (`backend/pentest_tool/app.py:390`).
- Session holds only `user_id`; `login_required` clears a stale session whose user no longer exists.

## Summary

| Flaw | Before fix (manual) | After fix (manual) | Regression | Tool |
|---|---|---|---|---|
| V1 | Vulnerable | Blocked | PASS | PENDING (checks are stubs) |
| V2 | Vulnerable | Blocked | PASS | PENDING (checks are stubs) |
| V3 | Vulnerable | Blocked | PASS | PENDING (checks are stubs) |
| V4 | Vulnerable | Blocked | PASS | PENDING (checks are stubs) |
| V5 | Vulnerable (markup interpreted) | Blocked (escaped) | PASS | PENDING (checks are stubs) |

Passing these five checks does not make the fixed portal production-secure.
