# PRD: VisioApp, Build, Break & Secure

The scope comes from the competition brief (`Web_Competitiion Security_Competition_3_Hour_Challenge.pdf`, Visio Spark 2026, 28 Nov 2026). **If this document and the brief disagree, follow the brief.** Section numbers like "brief §5" point into that PDF.

Related: architecture in [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md), contracts in [API_SPECIFICATION.md](API_SPECIFICATION.md), owners and tests in [TEAM_AND_DEVELOPMENT_PLAN.md](TEAM_AND_DEVELOPMENT_PLAN.md).

---

## 1. Product overview

We ship two local web applications for a 180-minute practical security competition:

| Product | What it is | Port |
|---|---|---|
| **Orbitline Portal** | A small employee portal for the fictional company *Orbitline Ltd*. It ships in two builds: **vulnerable**, with five deliberate flaws (V1–V5), and **fixed**, with the same features and the flaws repaired. | `127.0.0.1:5000` (one build at a time) |
| **VisioScan** | A browser-based testing tool. It runs bounded checks against the portal, decides VULNERABLE / NOT VULNERABLE / INCONCLUSIVE / ERROR from evidence, and exports results. | `127.0.0.1:5001` |

**Problem.** Judges award marks for showing that insecure queries, authentication, authorization and output handling cause real flaws; for proving them with reproducible evidence; and for fixing them without breaking legitimate use.

**Vision.** All 100 rubric marks are reachable. Each flaw can be demonstrated, fixed and retested independently, and a judge can reproduce everything from the ZIP in a few minutes.

## 2. Target users and personas

| Persona | Goal | Needs |
|---|---|---|
| **Judge** (primary) | Score the submission and watch a live demo | Setup in ≤ 3 commands, obvious on-page markers, before/after evidence side by side, a clear README |
| **Team tester** (Saif and the rest of the team) | Run checks and confirm them manually | One Run button per vulnerability, editable inputs, readable evidence, export |
| **Portal "employees"** | Log in, view their own profile, search | Fictional seed accounts `alice`, `bob` (standard users) and `admin` |

## 3. Objectives and success metrics

| Rubric area (brief §12) | Marks | What "done" looks like |
|---|---|---|
| Vulnerable portal | 30 | All 8 routes work. V1–V5 each demonstrable on its own route |
| Testing tool | 30 | 5 working modules, usable dashboard, JSON/CSV/HTML export, fixed target, no crashes |
| Testing and evidence | 15 | 5 before-fix findings, each confirmed manually in a browser. At least one has a DevTools Network capture |
| Secure coding and retest | 20 | 5 fixes. The same checks report NOT VULNERABLE, and every legitimate-use check still passes |
| Submission | 5 | Runnable ZIP and README, and every team member can explain their own part |

Measurable targets:
- **SM-1**: Run All on the vulnerable build shows 5 × VULNERABLE. On the fixed build it shows 5 × NOT VULNERABLE. All regression checks pass on both builds.
- **SM-2**: Run All finishes in < 10 s and sends < 40 HTTP requests.
- **SM-3**: A judge goes from the extracted ZIP to a running portal and tool in ≤ 3 commands.

## 4. Functional requirements

Priority uses MoSCoW: **M**ust, **S**hould, **C**ould, **W**on't.

### 4.1 Portal (both builds unless marked)

| ID | Requirement | Pri | Owner |
|---|---|---|---|
| FR-P01 | `GET /` redirects to `/login` | M | Tayyab |
| FR-P02 | `GET/POST /login`: username/password login. Success creates a session | M | Tayyab |
| FR-P03 | `GET/POST /quick-login`: a separate login route, kept apart from `/login` | M | Tayyab |
| FR-P04 | `GET /dashboard`: shows the signed-in username, role and the logged-in marker. Login required | M | Tayyab / Ahmed (template) |
| FR-P05 | `GET /admin`: a harmless admin panel with the admin marker | M | Tayyab / Ahmed |
| FR-P06 | `GET /profile/<id>`: shows the dummy profile (display name, email) | M | Tayyab / Ahmed |
| FR-P07 | `GET /search?q=`: a search page that reflects the query | M | Tayyab / Ahmed |
| FR-P08 | `POST /logout`: clears the session and redirects to `/login` | M | Tayyab |
| FR-P09 | `users.db` with `users(id, username, password, role, display_name, email)`, 2 standard users and 1 admin, plus a repeatable seed/reset script | M | Tayyab |
| FR-P10 | Every page shows its build (vulnerable / fixed) through a visible banner and a `<meta>` marker | S | Ahmed |

The exact page markers are fixed in [API_SPECIFICATION.md §3](API_SPECIFICATION.md#3-page-markers-shared-contract).

### 4.2 Deliberate vulnerabilities (vulnerable build only, brief §5)

| ID | Requirement | Pri | Owner |
|---|---|---|---|
| FR-V1 | SQL injection: the normal `/login` builds its SQL from user input. A participant-supplied lab input logs in without a valid credential pair | M | Tayyab |
| FR-V2 | Authentication bypass: `/quick-login` checks the username exists but does not correctly verify the password | M | Tayyab |
| FR-V3 | Privilege escalation: after a normal login, a role value supplied in the URL affects access to `/admin` | M | Tayyab |
| FR-V4 | IDOR: any logged-in user can open any `/profile/<id>`, with no ownership check | M | Tayyab |
| FR-V5 | Reflected XSS: `/search` reflects `q` into the HTML without escaping | M | Tayyab / Ahmed |
| FR-V6 | **Deferred extension**: verbose error disclosure (a harmless malformed request returns internal error details). Start only after milestone M5 is green and before minute 150. See [TEAM plan §5](TEAM_AND_DEVELOPMENT_PLAN.md#5-roadmap-180-minutes) | C | Tayyab + Saif |

V1 and V2 stay on separate routes so each one can be shown and fixed independently.

### 4.3 VisioScan testing tool (brief §6–7)

| ID | Requirement | Pri | Owner |
|---|---|---|---|
| FR-T01 | Displays the fixed target `http://127.0.0.1:5000` read-only. There is no URL input, no external redirect following and no proxy | M | Tayyab |
| FR-T02 | One Run control per test (V1–V5) plus a Run All button | M | Ahmed |
| FR-T03 | Accepts only the inputs each test needs (an allowlist per test) | M | Saif (rules) / Ahmed (form) |
| FR-T04 | Uses GET/POST as needed, a fresh HTTP session per test, a 3 s timeout and no automatic redirects. Errors never crash the tool | M | Tayyab |
| FR-T05 | The results table shows test ID, target route, time, expected secure behaviour, observed result, status and an evidence snippet | M | Ahmed |
| FR-T06 | Status labels are VULNERABLE, NOT VULNERABLE, INCONCLUSIVE and ERROR. HTTP 200, a timeout or a crash on its own is never a finding | M | Saif |
| FR-T07 | Exports JSON, CSV and a printable HTML report. Every run is labelled vulnerable or fixed | M | Tayyab (JSON/CSV) / Ahmed (report) |
| FR-T08 | Each module also runs a legitimate-use (regression) check | M | Saif |
| FR-T09 | Module logic for V1–V5 as specified in [API_SPECIFICATION.md §5](API_SPECIFICATION.md#5-check-modules-v1v5) | M | Saif |

### 4.4 Fixes (fixed build, brief §9)

| ID | Requirement | Pri | Owner |
|---|---|---|---|
| FR-F1 | Parameterized SQLite queries. Look up the user by username, then verify a Werkzeug password hash | M | Tayyab |
| FR-F2 | `/quick-login` uses the same `authenticate()` as `/login` (the route stays, so the check can show it blocked) | M | Tayyab |
| FR-F3 | Identity comes from the session and the role from the database. Any client-supplied role is ignored | M | Tayyab |
| FR-F4 | Every profile request checks authentication plus ownership: allowed for the owner or a real admin, otherwise 403 | M | Tayyab |
| FR-F5 | Autoescaped templates. Never use `|safe`, `Markup()` or `{% autoescape false %}` on user input | M | Tayyab / Ahmed |
| FR-F6 | Secret key read from the environment, debug off, hardened cookie flags | M | Tayyab |

### 4.5 Evidence and submission (brief §8, §10, §13)

| ID | Requirement | Pri | Owner |
|---|---|---|---|
| FR-E01 | One evidence record per vulnerability: finding/route, before fix, remediation, after fix | M | Saif |
| FR-E02 | Manual browser confirmation of all five, and a DevTools Network capture for at least one | M | Saif |
| FR-E03 | V5 execution confirmed manually in a browser using only a harmless local marker | M | Saif |
| FR-E04 | Positive-path check first: valid login works, invalid login fails, a standard user is denied `/admin` | M | Saif |
| FR-S01 | `TeamID_WebSecurity.zip` containing `vulnerable_app/`, `fixed_app/`, `pentest_tool/`, `evidence/`, `requirements.txt`, `README.md` | M | Saif |
| FR-S02 | README covers setup, seed/reset, run commands, dummy accounts, test inputs and known limitations | M | Saif |

## 5. Non-functional requirements

| ID | Requirement | Verified by |
|---|---|---|
| NFR-001 | Every app binds to `127.0.0.1` only, never `0.0.0.0` | Code review and `netstat` |
| NFR-002 | Synthetic data only, using the `.test` email domain and competition-only passwords | Seed review |
| NFR-003 | Bounded traffic: ≤ 8 requests per test, ≤ 40 per Run All, one run at a time | Request counter in each result |
| NFR-004 | 3 s timeout per request. The tool never returns an unhandled 500 | Run with the portal stopped → ERROR status |
| NFR-005 | Works offline: no CDNs, web fonts or external calls | DevTools Network tab |
| NFR-006 | Fixed build: hashed passwords, parameterized SQL, autoescape, debug off, secret key from env | SECURITY_PLAN checklist |
| NFR-007 | The tool shows target responses as text only (`textContent` / Jinja autoescape) | XSS marker appears as text in the tool |
| NFR-008 | Evidence contains no session cookies or real passwords. Password inputs are masked in results | Export review |
| NFR-009 | Only Flask, Werkzeug and requests, all already in the venv. No new dependencies | `requirements.txt` review |
| NFR-010 | Accessible: labelled inputs, status shown in text and not only colour, keyboard operable | Keyboard-only pass |

## 6. User stories

| ID | Story | Acceptance criteria |
|---|---|---|
| US-01 | As a judge, I can set up and run everything quickly | After `pip install -r requirements.txt` and the seed command, both apps start with one command each |
| US-02 | As a judge, I can see each flaw demonstrated | Each V-check shows VULNERABLE on the vulnerable build, with an evidence snippet naming the marker it observed |
| US-03 | As a judge, I can see each fix work without breaking the app | The same input gives NOT VULNERABLE on the fixed build, and the regression check is ✔ |
| US-04 | As a tester, I can run one check with my own lab input | The card has editable allowlisted fields, Run shows a result row in < 3 s, and invalid input shows a field error |
| US-05 | As a tester, I can export before/after evidence | The JSON/CSV downloads and the HTML report group results by test, with Vulnerable and Fixed columns |
| US-06 | As a portal user, I can log in, see my dashboard and profile, search and log out | The positive-path checks in FR-E04 pass on both builds |

## 7. Business rules

- **BR-01**: There are exactly two roles, `user` and `admin`.
- **BR-02**: In the fixed build, only the owner or an admin can view a profile.
- **BR-03**: In the fixed build, the role is always read from the database for the session's `user_id`. It never comes from the request.
- **BR-04**: The vulnerable and fixed builds are never run at the same time, because both use port 5000. The tool stays running throughout.
- **BR-05**: A VULNERABLE verdict needs positive evidence of that test's specific success marker, observed in a follow-up request.

## 8. MoSCoW summary

- **Must**: FR-P01–P09, FR-V1–V5, FR-T01–T09, FR-F1–F6, FR-E01–E04, FR-S01–S02.
- **Should**: FR-P10 build banner, unit tests for the check decision rules, report print styling.
- **Could**: FR-V6 verbose-error extension (deferred).
- **Won't (this event)**: CSRF extension, registration and password reset, deployment/hosting, migration tooling, HTTPS.

## 9. Assumptions and constraints

- **A-1**: Organizers allow teams of three (the brief says "if teams are permitted"). *Confirm at the desk.*
- **A-2**: The Team ID for the ZIP name will be supplied by organizers. Fill it in at packaging time.
- **A-3**: The 180-minute clock is already running, so the documentation is deliberately lean.
- **A-4**: The repo keeps the team's scaffold layout. `scripts/package_zip.py` maps it to the brief's ZIP layout ([PROJECT_BLUEPRINT §3](PROJECT_BLUEPRINT.md#3-zip-mapping)).
- **C-1**: Python 3.12, Flask 3.1, built-in `sqlite3`, `requests`. No frontend framework.
- **C-2**: No external targets, no high-volume or destructive tests, no cookie access in V5.

## 10. Out of scope and future enhancements

Out of scope: real users, production hardening, HTTPS, deployment, CSRF tokens on login/logout, account lockout and rate limiting on login, audit logging, migrations.

Future (after the event): FR-V6 if it was not finished, a CSRF check on a dummy profile-update form, login rate limiting, CSRF protection via Flask-WTF, a security-headers check module (CSP, X-Content-Type-Options), and CI running the unittest suite.
