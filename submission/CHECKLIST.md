# Requirements checklist (against the competition brief)

Source: `Web_Competitiion Security_Competition_3_Hour_Challenge.pdf` (5 pages, 100 marks). Checked on 2026-11-28 against the running apps and the code on branch `tayyab/backend-database` (uncommitted working tree).

Legend: **Done** = built and shown working · **Partial** = some of it works · **Missing** = not done.

## 1. Environment and rules (brief section 3)

| # | Requirement | State | Evidence |
|---|---|---|---|
| E1 | Python 3, Flask, SQLite (`sqlite3`), browser; `requests` for the tool | Done | `requirements.txt`: Flask 3.1.3, Werkzeug 3.1.9, requests 2.34.2 only |
| E2 | Synthetic users and dummy data only | Done | `database/seeds/seed.py:22-24` (admin, alice, bob, `@orbitline.test`) |
| E3 | Target on `127.0.0.1:5000`, tool on `127.0.0.1:5001`, not exposed | Done | `backend/portal_*/app.py` `run(host="127.0.0.1", port=5000)`; `backend/pentest_tool/app.py:390` port 5001 |
| E4 | Test only own portal; no external targets, no harvesting, no destructive or high-volume tests | Done | `backend/pentest_tool/config.py`: fixed `TARGET`, 3 s timeout, 8 requests per test; DB opened read-only |
| E5 | Participants can explain the work; no fabricated findings | Done | All evidence is real ([EVIDENCE.md](EVIDENCE.md)); tool verdicts honestly marked PENDING |

## 2. Task A: vulnerable portal (sections 4 and 5)

| # | Requirement | State | Evidence |
|---|---|---|---|
| A1 | `users.db` with `users(id, username, password, role, display_name, email)` | Done | `database/schema.sql`, `backend/portal_vulnerable/users.db` |
| A2 | Two standard users and one admin, simple competition passwords | Done | admin / alice / bob ([SUBMISSION_README.md](SUBMISSION_README.md#dummy-accounts-synthetic-lab-only)) |
| A3 | Repeatable seed / reset script | Done | `database/seeds/seed.py --db … --passwords plain\|hashed` |
| A4 | `GET /` login form or redirect | Done | redirects to `/login` or `/dashboard` (`routes.py` P-01) |
| A5 | `GET/POST /login` creates a session | Done | [03](screenshots/03-vuln-dashboard-alice.png) |
| A6 | `GET/POST /quick-login` separate weak path | Done | [12](screenshots/12-vuln-V2-attempt-quick-login.png) |
| A7 | `GET /dashboard` identity, role, logged-in marker | Done | `LOGGED-IN` badge, Username, Account role ([03](screenshots/03-vuln-dashboard-alice.png), [06](screenshots/06-vuln-dashboard-admin.png)) |
| A8 | `GET /admin` harmless panel with admin marker | Done | `ADMIN-PANEL-OK` ([07](screenshots/07-vuln-admin-as-admin.png)) |
| A9 | `GET /profile/<id>` name and email | Done | [04](screenshots/04-vuln-profile-own-alice.png) |
| A10 | `GET /search?q=` reflects the query | Done | [05](screenshots/05-vuln-search-page.png), [17](screenshots/17-vuln-V5-search-bold-markup.png) |
| A11 | `POST /logout` clears session, returns to login | Done | `routes.py` P-08; **Sign out** button on every signed-in page |
| A12 | V1 SQL injection in normal login | Done | `auth.py:19`; [11](screenshots/11-vuln-V1-after-logged-in.png) |
| A13 | V2 quick-login without password check, no SQLi | Done | `auth.py:29`; [13](screenshots/13-vuln-V2-after-logged-in-as-bob.png) |
| A14 | V3 URL role reaches admin panel | Done | `routes.py:73`; [15](screenshots/15-vuln-V3-alice-role-admin-allowed.png) |
| A15 | V4 IDOR on profile by numeric ID | Done | `routes.py:84`; [16](screenshots/16-vuln-V4-alice-reads-bob-profile.png) |
| A16 | V5 reflected XSS, harmless local marker | Done | `routes.py:98`; [17](screenshots/17-vuln-V5-search-bold-markup.png) |
| A17 | V1 and V2 on separate routes | Done | `/login` vs `/quick-login` |

## 3. Task B: testing tool (sections 6 and 7)

| # | Requirement | State | Evidence |
|---|---|---|---|
| B1 | Shows the fixed local target; no arbitrary URL, no external redirects, no proxy | Done | Target `http://127.0.0.1:5000` in the hero and Scope box ([31](screenshots/31-tool-overview-kpis-charts.png)); `config.TARGET`; no redirects followed |
| B2 | Individual Run control per V1–V5, optional Run All | Done | **Run V1** … **Run V5**, **Run all tests** ([33](screenshots/33-tool-run-tests-vulnerable-run.png)) |
| B3 | Only the inputs each check needs | Done | Per-test fields from `config.TEST_DEFS`; server-side validation ([37](screenshots/37-tool-V5-blank-marker-validation-error.png)) |
| B4 | GET/POST, separate sessions, short timeout, no crash on errors, few requests | Done | 3 s timeout, fresh session per test, 8 requests per test, 41 per run, JSON error envelope; portal-down runs saved as ERROR, not crashes ([captures/runs-before-cleanup.json](captures/runs-before-cleanup.json)) |
| B5 | Results show test ID, route, time, expected secure behaviour, observed, status, evidence snippet | Done (fields) | [34](screenshots/34-tool-single-test-result-V1.png), [35](screenshots/35-tool-saved-results-row-expanded.png), [38c](screenshots/38c-tool-report-build-comparison.png). Snippets are empty today because the checks are stubs |
| B6 | Export CSV / JSON or printable HTML report, vulnerable vs fixed | Done | [captures/tool-export-after-runs.json](captures/tool-export-after-runs.json), [.csv](captures/tool-export-after-runs.csv), `/report` with **Print report** ([39](screenshots/39-tool-report-full-page.png)) |
| B7 | V1 module: failed login vs lab input, verify identity on dashboard | **Missing** | `checks/v1_sqli.py` is a stub (Saif, S2) |
| B8 | V2 module: quick-login with invalid/omitted password, fresh session | **Missing** | `checks/v2_auth_bypass.py` stub |
| B9 | V3 module: standard user, normal denial vs changed role, admin marker | **Missing** | `checks/v3_priv_esc.py` stub |
| B10 | V4 module: User A own profile vs User B, unique marker | **Missing** | `checks/v4_idor.py` stub |
| B11 | V5 module: raw reflection vs escaped output | **Missing** | `checks/v5_xss.py` stub |
| B12 | Labels VULNERABLE / NOT VULNERABLE / INCONCLUSIVE / ERROR; timeout or plain 200 never a finding | Done (framework) | `config.STATUSES`; runner turns every exception, timeout and limit into ERROR |

## 4. Test, document, remediate (sections 8 to 10)

| # | Requirement | State | Evidence |
|---|---|---|---|
| T1 | Valid login works, invalid fails, standard user can't reach admin | Done | [EVIDENCE.md baseline](EVIDENCE.md#baseline-legitimate-use-brief-section-8-first-bullet) |
| T2 | Run all five modules on the vulnerable build | Partial | Run All done on both builds; all five ERROR (stubs) ([33](screenshots/33-tool-run-tests-vulnerable-run.png), [38b](screenshots/38b-tool-report-scorecard-table.png)) |
| T3 | Verify findings manually in a browser | Done | V1–V5 before/after screenshots ([EVIDENCE.md](EVIDENCE.md)) |
| T4 | One Network-tab / Burp capture of a real request and response | Done | Browser network capture (Playwright, same data as DevTools): [vulnerable](captures/network-vulnerable-V1-V3.txt), [fixed](captures/network-fixed-V1-V3.txt) |
| T5 | V5 harmless local demonstration only | Done | `<b>VS26</b>`, no script, no cookies, no external calls |
| T6 | V1 fix: parameterized query + hashed password | Done | `portal_fixed/auth.py:22`; [51](screenshots/51-fixed-V1-blocked-login-error.png) |
| T7 | V2 fix: same auth logic as login | Done | `portal_fixed/auth.py:36`; [53](screenshots/53-fixed-V2-blocked-login-error.png) |
| T8 | V3 fix: role from session identity + server data | Done | `portal_fixed/routes.py:72`; [54](screenshots/54-fixed-V3-alice-role-admin-denied.png), [58](screenshots/58-fixed-regression-admin-opens-admin.png) |
| T9 | V4 fix: owner or admin only | Done | `portal_fixed/routes.py:83`; [55](screenshots/55-fixed-V4-alice-bob-profile-denied.png), [56](screenshots/56-fixed-regression-alice-own-profile.png), [59](screenshots/59-fixed-regression-admin-opens-bob-profile.png) |
| T10 | V5 fix: autoescape, no `safe` | Done | `portal_fixed/routes.py:100`; [57](screenshots/57-fixed-V5-marker-shown-as-text.png) |
| T11 | Secret key, debug off, local test credentials | Done | `portal_fixed/app.py:62` (env or random key); `debug=False` everywhere |
| T12 | Fixed build keeps valid functionality | Done | Regression rows in [EVIDENCE.md](EVIDENCE.md) |
| T13 | Evidence record per flaw: finding, before, remediation, after | Done (manual) | [EVIDENCE.md](EVIDENCE.md); tool part PENDING |
| T14 | Don't claim production-secure | Done | Stated in [EVIDENCE.md](EVIDENCE.md) and [SUBMISSION_README.md](SUBMISSION_README.md) |

## 5. Submission (section 13)

| # | Requirement | State | Evidence |
|---|---|---|---|
| S1 | One ZIP `TeamID_WebSecurity.zip` | **Missing** | `scripts/package_zip.py` is a stub (Saif, S6) |
| S2 | ZIP has `vulnerable_app/`, `fixed_app/`, `pentest_tool/`, `evidence/`, `requirements.txt`, `README.md` | **Missing** | Content exists in the repo (`backend/…`, this `submission/` folder as evidence) but is not packaged |
| S3 | README: setup, seed/reset, run commands, dummy accounts, test inputs, known limitations | Partial | All of it is in [SUBMISSION_README.md](SUBMISSION_README.md). The repo's root `README.md` (Saif) is still the old stub text |
| S4 | Portals run one after the other on :5000, tool on :5001 | Done | Done for this evidence run |

## 6. Marking rubric (section 12), honest estimate

| Area | Marks | What we can show | Estimate |
|---|---|---|---|
| Vulnerable portal: login, DB, routes (5) + five flaws (5 each) | 30 | All routes, DB, seed, V1–V5 proven | 30 |
| Testing tool: five modules (4 each) | 20 | Stubs | 0 |
| Testing tool: usable UI (4), evidence export (4), local scope + error handling (2) | 10 | All working | 10 |
| Testing and evidence: five reproducible before-fix findings with manual confirmation (3 each) | 15 | Manual confirmation for all five, with screenshots and a network capture; the tool cannot reproduce them yet | about 8 to 15 (judges may want tool-reproduced findings) |
| Secure coding and retest: five fixes, blocked tests, legit-use checks (4 each) | 20 | All five fixes blocked manually, regressions pass; no tool retest | about 14 to 20 |
| Submission and explanation: package + README (3), explain (2) | 5 | README here; no ZIP yet; explanation at the demo | about 3 |
| **Total** | **100** | | **about 65 to 78** |

## 7. Optional extension (section 14)

| # | Item | State |
|---|---|---|
| O1 | Verbose error / information disclosure check, or CSRF check | Missing (optional, no extra marks). The fixed build does use generic error pages and debug off. |

## 8. Gaps, in priority order

1. Write the five check modules (`backend/pentest_tool/checks/v1..v5`), then re-run Run All on both builds to get real VULNERABLE / NOT VULNERABLE verdicts. Biggest gap (20 marks plus evidence).
2. Build `TeamID_WebSecurity.zip` in the brief's layout.
3. Update the repo's root `README.md` (or ship `submission/SUBMISSION_README.md` as `README.md` in the ZIP).

Details and suggested fixes: [PROPOSED_CHANGES.md](PROPOSED_CHANGES.md).
