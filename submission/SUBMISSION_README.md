# VisioApp: Build, Break & Secure (submission)

Visio Spark 2026 web security challenge, COMSATS University Islamabad, Wah Campus. 28 November 2026.

This folder holds the submission documents and evidence. All screenshots and captures were taken on 2026-11-28 from the running apps on this machine. No numbers or results were made up.

## 1. What the project is

The project has two local web apps:

| App | Address | What it is |
|---|---|---|
| **Orbitline Portal** | `http://127.0.0.1:5000` | A small employee portal (Flask + SQLite). It comes in two builds: the **vulnerable** build has five planted flaws (V1 to V5). The **fixed** build has the same pages with the five flaws repaired. Only one build runs at a time. |
| **VisioScan** | `http://127.0.0.1:5001` | A browser-based testing tool. It sends small, bounded test requests to the portal, saves the results, and shows them on a dashboard and in a printable before/after report. |

The five flaws are: V1 SQL injection, V2 authentication bypass, V3 privilege escalation, V4 IDOR (broken access control), V5 reflected XSS.

**Honest status (read this first):** the portal (both builds) is complete, and every flaw is proven by hand in a browser, before and after the fix. The tool's dashboard, inputs, run controls, result store, exports and report all work. **The five tool check modules (`backend/pentest_tool/checks/v1..v5`) are still empty stubs**, so the tool returns `ERROR: Check module not implemented yet.` for every test. Tool verdicts are therefore **PENDING (checks are stubs)** in every document here. See [CHECKLIST.md](CHECKLIST.md) and [PROPOSED_CHANGES.md](PROPOSED_CHANGES.md).

## 2. Team and roles

From [TEAM_STATUS.md](../TEAM_STATUS.md):

| Member | Area | Branch | State |
|---|---|---|---|
| Tayyab | Backend, database, both portals, tool core and API, integration (T1 to T6) | `tayyab/backend-database` | About 90%. All built and verified. Left: tool verdicts (need Saif's checks), PR to `main`. |
| Ahmed | Frontend: portal pages, tool dashboard, report (A1 to A5) | `ahmed/frontend` | About 95% of the modules. Tayyab finished the markers, run controls and report evidence. Left: an accessibility pass. |
| Saif | Security checks, tests, evidence, docs, ZIP (S1 to S6) | `saif/security-testing-docs` | About 30%. Validation, marker parser and 33 tests are good. The five check modules are still stubs. |

## 3. Setup and run (Windows, PowerShell)

Requirements: Python 3.12 with Flask 3.1.3, Werkzeug 3.1.9, requests 2.34.2 (see `requirements.txt`). Nothing else.

```powershell
cd D:\Projects\VisioApp
$py = "D:\DevKit\venv\Scripts\python.exe"      # or: python -m venv .venv; .venv\Scripts\pip install -r requirements.txt

# 1. Seed / reset the two databases (safe to run again at any time)
& $py database/seeds/seed.py --db backend/portal_vulnerable/users.db --passwords plain
& $py database/seeds/seed.py --db backend/portal_fixed/users.db      --passwords hashed

# 2a. Start the VULNERABLE portal on 127.0.0.1:5000
& $py backend/portal_vulnerable/app.py

# 2b. OR start the FIXED portal on 127.0.0.1:5000 (stop the vulnerable one first, Ctrl+C)
& $py backend/portal_fixed/app.py

# 3. Start the VisioScan tool on 127.0.0.1:5001 (in a second terminal)
& $py backend/pentest_tool/app.py
```

Open `http://127.0.0.1:5000` for the portal and `http://127.0.0.1:5001` for the tool. Both servers bind to `127.0.0.1` only and run with `debug=False`.

### Dummy accounts (synthetic, lab only)

| Username | Password | Role | ID | Email (unique marker) |
|---|---|---|---|---|
| `admin` | `admin-lab-2026` | admin | 1 | `ada.admin@orbitline.test` |
| `alice` | `alice-lab-2026` | user | 2 | `alice.rivera@orbitline.test` |
| `bob` | `bob-lab-2026` | user | 3 | `bob.okafor@orbitline.test` |

### Test inputs used

| Flaw | Input |
|---|---|
| V1 | `/login`: username `alice' --`, password `anything` |
| V2 | `/quick-login`: username `bob`, password `not-bobs-password` (or blank) |
| V3 | Sign in as `alice`, open `/admin?role=admin` |
| V4 | Sign in as `alice`, open `/profile/3` (Bob) |
| V5 | `/search?q=<b>VS26</b>` |

## 4. Folder map

```
backend/portal_vulnerable/   vulnerable portal: app.py, auth.py (V1, V2), routes.py (V3, V4, V5), db.py, users.db
backend/portal_fixed/        fixed portal: same files, each flaw replaced by a "# FIX V<n>" control
backend/pentest_tool/        VisioScan: app.py (API + pages), config.py (fixed target, limits),
                             http_client.py, runner.py, results.py, export.py, checks/ (stubs)
frontend/templates/          portal_vulnerable/, portal_fixed/ (identical copies), tool/
frontend/static/             portal/portal.css, tool/tool.css, tool/tool.js
database/                    schema.sql, seeds/seed.py (seed / reset script)
tests/                       unit/ and integration/ tests (Saif)
docs/                        PRD, blueprint, API specification, database design, security plan
submission/                  this folder: documents, screenshots/, captures/
```

## 5. Deliverables in this folder

| File | What it is |
|---|---|
| [SUBMISSION_README.md](SUBMISSION_README.md) | This file |
| [HOW_IT_WORKS.md](HOW_IT_WORKS.md) | Plain-English guide to every page and button, the five flaws, statuses and safety limits |
| [EVIDENCE.md](EVIDENCE.md) | One record per flaw (brief section 10): before, remediation, after, regression, tool status |
| [CHECKLIST.md](CHECKLIST.md) | Every requirement and rubric item from the brief, marked Done / Partial / Missing |
| [PROPOSED_CHANGES.md](PROPOSED_CHANGES.md) | Issues in other members' files, with suggested fixes (not applied) |
| [screenshots/](screenshots/) | 42 PNG screenshots at 1440 x 900 (some full-page) of the current UI |
| [captures/network-vulnerable-V1-V3.txt](captures/network-vulnerable-V1-V3.txt) | Real HTTP request/response capture, vulnerable build, cookies redacted |
| [captures/network-fixed-V1-V3.txt](captures/network-fixed-V1-V3.txt) | Same requests against the fixed build |
| [captures/tool-export-after-runs.json](captures/tool-export-after-runs.json) | Tool JSON export after one Run All on each build |
| [captures/tool-export-after-runs.csv](captures/tool-export-after-runs.csv) | Same, as CSV |
| [captures/runs-before-cleanup.json](captures/runs-before-cleanup.json) | Backup of the 45 old ERROR rows (portal was down) removed before the fresh runs |

## 6. Known limitations

- The five tool check modules are stubs. The tool cannot yet give VULNERABLE / NOT VULNERABLE verdicts. All flaw evidence here is manual browser evidence.
- `ERROR` results from the stubs also show the default text "No response from target." in the Observed field, even when the portal answered. The Note field gives the real reason.
- The submission ZIP script (`scripts/package_zip.py`) is a stub, so `TeamID_WebSecurity.zip` has not been built.
- The vulnerable build has a hard-coded secret key on purpose (`backend/portal_vulnerable/app.py:61`). The fixed build reads `PORTAL_SECRET_KEY` from the environment or makes a random key at start (`backend/portal_fixed/app.py:62`), so restarting the fixed portal signs everyone out.
- Passing these five tests does not make the fixed portal production-secure. It runs on plain HTTP on loopback only, has no CSRF tokens, and no rate limiting.
