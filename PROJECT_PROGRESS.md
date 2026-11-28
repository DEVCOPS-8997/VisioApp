# PROJECT_PROGRESS.md: overall progress against the competition brief

Updated 2026-11-28. Source of truth: `Web_Competitiion Security_Competition_3_Hour_Challenge.pdf` (5 pages, 100 marks) and the team docs in `docs/`. Per-member detail: [TEAM_STATUS.md](TEAM_STATUS.md).

**Where we stand:**
- **Already earnable:** about **55 / 100**.
- **Still open:** most of the remaining 45 marks depend on one missing piece, **the five tool check modules (S2)**, plus the evidence and the ZIP that need those checks.
- **Partial credit:** the brief awards partial credit for independently working components (§12).

Legend: ✅ done and tested · 🟡 partly done · ❌ not done

## 1. Marking rubric (brief §12)

| Area | Marks | What the brief asks | State | Earnable now |
|---|---|---|---|---|
| **Vulnerable portal** | 30 | Login, DB, routes (5); five distinct flaws (5 each) | ✅ All 8 routes, `users.db` with 2 users + 1 admin, seed/reset script. V1–V5 each demonstrated by our E2E tests | **30** |
| **Testing tool** | 30 | Five working modules (4 each); usable UI (4); evidence export (4); local scope + error handling (2) | 🟡 UI, export (JSON/CSV/printable report), fixed target, timeout, no redirects, request cap, error envelope all done. **The five modules are stubs** and return ERROR | **10** (UI 4 + export 4 + scope 2) |
| **Testing and evidence** | 15 | Five reproducible before-fix findings with manual confirmation (3 each) | ❌ No findings recorded. The tool can't produce them until S2 exists. Manual browser confirmation not done yet | **0** |
| **Secure coding and retest** | 20 | Five fixes with blocked tests and legitimate-use checks (4 each) | 🟡 F1–F6 applied and verified by our tests and Saif's 12 fixed-portal tests. Missing: the tool's after-fix runs and evidence, plus fixed-build tests for V1 injection, V3 escalation and V5 markup | **~14** |
| **Submission and explanation** | 5 | Runnable package + README (3); explain own work (2) | 🟡 Apps run. README is out of date, and the ZIP script builds the wrong package | **~1** (+2 at the demo) |
| **Total** | **100** | | | **≈ 55** |

## 2. Requirement checklist

### Environment and rules (§3)
- ✅ Python, Flask, SQLite, requests. No other dependencies (`requirements.txt` = Flask, Werkzeug, requests).
- ✅ Portal on `127.0.0.1:5000`, tool on `127.0.0.1:5001`, loopback only.
- ✅ Synthetic users only (alice, bob, admin with lab passwords).

### Task A: vulnerable portal (§4–§5)
- ✅ `users(id, username, password, role, display_name, email)`, 2 standard users + 1 admin, repeatable seed (`database/seeds/seed.py`).
- ✅ Routes: `/`, `/login`, `/quick-login`, `/dashboard` (identity + role + marker), `/admin` (marker), `/profile/<id>` (name + email), `/search?q=`, `POST /logout`.
- ✅ **V1:** SQL injection on `/login` (`alice' --` logs in).
- ✅ **V2:** `/quick-login` skips the password check.
- ✅ **V3:** `?role=admin` opens `/admin`.
- ✅ **V4:** `/profile/3` readable by alice.
- ✅ **V5:** `/search` reflects `q` raw.
- ✅ V1 and V2 are on separate routes.

### Task B: testing tool (§6–§7)
- ✅ Target shown and fixed to `http://127.0.0.1:5000`. No URL input, no redirect following, no proxy.
- ✅ A Run button per test plus Run All.
- 🟡 **Inputs.** Forms are built from config: credentials, test value, role, profile ID, marker. **Bug (Saif's validator):** the V5 marker rejects `<` `>`, but the brief asks for a "markup marker".
- ✅ **HTTP handling.** GET/POST, a fresh session per test, 3 s timeout, at most 8 requests per test, and errors never crash.
- ✅ **Results dashboard fields.** Test ID, route, time, expected secure behaviour, observed result, status, evidence snippet.
- ✅ **Export.** JSON and CSV, plus a printable report with vulnerable and fixed columns.
- ❌ **Modules V1–V5** (compare baseline with attempt, check the dashboard identity, admin marker, other user's marker, raw vs escaped). All five are stubs (Saif, S2).
- ✅ Labels VULNERABLE / NOT VULNERABLE / INCONCLUSIVE / ERROR. A timeout or a plain 200 is never counted as a finding (runner rules).

### Test, document, remediate (§8–§10)
- 🟡 **Legitimate-use checks.** Valid login works, invalid login fails, a standard user is denied admin. Automated in Saif's and our tests, but not yet confirmed manually in a browser.
- ❌ **Run all five modules on the vulnerable build** and confirm manually in a browser. Blocked on S2.
- ❌ **One DevTools Network (or Burp) capture** of a real request and response.
- ❌ **V5 harmless browser demonstration** (manual).
- ✅ **Fixes.**
  - V1: parameterised SQL + Werkzeug hash.
  - V2: shared `authenticate()`.
  - V3: role from DB.
  - V4: owner or admin only.
  - V5: autoescape.
  - Plus: secret key from env, debug off.
- 🟡 **Fixed build keeps working.** Our tests and Saif's 12 fixed-portal tests pass. After-fix tool runs are missing.
- ❌ **Evidence records (§10).** One per flaw: before (input, expected, observed, screenshot), remediation (root cause, file, control), after (same input, regression, screenshot). Every row in `security/evidence/evidence.md` is "Pending".

### Submission (§13)
- ❌ **`TeamID_WebSecurity.zip`** with `vulnerable_app/`, `fixed_app/`, `pentest_tool/`, `evidence/`, `requirements.txt`, `README.md`. The current script builds `<team>_DefensiveReview.zip` with tests only.
- 🟡 **README.** Should cover setup, seed/reset, run commands, dummy accounts, test inputs, known limitations. Setup, seed and accounts are there. The tool section is stale. There are no V1–V5 test inputs and no limitations section.
- ✅ Portals run one at a time on :5000, tool on :5001.

### Optional extension (§14)
- ❌ Not started: verbose-error or CSRF check. Optional, no extra marks.

## 3. Critical path (in order)

1. **S2 check modules V1–V5** (Saif). Unlocks the 20 module marks, the before/after findings and the retest evidence. API_SPEC §5 has the exact baseline → attempt → decision → regression rules, and our runner, `LabClient`, request budget and result store are ready for them.
2. **V5 marker fix** in `validation.py`: allow `<` `>`, keep the banned-word list.
3. **Merge** `saif/security-testing-docs` into `tayyab/backend-database` (tested: no conflicts, 33/33 pass).
4. **Run All on both builds:** vulnerable → 5 × VULNERABLE (M3), fixed → 5 × NOT VULNERABLE (M5). Export JSON/CSV and print the report.
5. **Evidence:** 5 before/after records, screenshots, one DevTools capture, V5 browser demo.
6. **README and ZIP** in the brief's layout. Then the PR to `main`.

## 4. Verification log

| Date | What | Result |
|---|---|---|
| 2026-11-28 | Saif's suite on our branch + his branch (combined copy) | 33/33 pass (needed `PYTHONPATH` until our `results.py` import fix, after which no setup is needed) |
| 2026-11-28 | Our E2E (portals, tool vs real portals), verifier #4 checks, on the combined copy | All pass |
| 2026-11-28 | Saif's `parse_markers` on real pages from both builds | Reads build, login error, session, admin, denied, profile; V1/V3/V4 outcomes correct on both builds |
| 2026-11-28 | Tool API with Saif's `validate()` active | Field errors, unknown keys, `V3.role_value` prefix, 404 for unknown test, password masking, Q-E: all pass. **Fails:** `<b>VS26</b>` marker now rejected (400) |
