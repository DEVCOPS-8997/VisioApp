# AGENT.md: status snapshot of Tayyab's backend modules (for resuming after compaction)

Snapshot: 2026-11-28. Branch `tayyab/backend-database`. Pushed: f7090d0 (backend) + 4dad2d5 (data files). **Uncommitted:** the integration wave (Ahmed's frontend checked out from `origin/ahmed/frontend` and completed, `/report` `results` context, docs).
Read in this order to resume: this file → [CLAUDE.md](CLAUDE.md) (rules, workflow) → [INTEGRATION_PROGRESS.md](INTEGRATION_PROGRESS.md) (current wave) → [BACKEND_PROGRESS.md](BACKEND_PROGRESS.md) (todos, decisions D1–D19, Q-A…Q-E, verification log).

## 1. Module status

| Module | Todos | Built | Verified | Notes |
|---|---|---|---|---|
| T1 Database | T1.1–T1.3 | ✅ | ✅ PASS (verifier #1) | `database/schema.sql`, `database/seeds/seed.py` (`--db`, `--passwords plain\|hashed`) |
| T2 Vulnerable portal | T2.1–T2.7 | ✅ | ✅ PASS (verifiers #1 + #2) | `backend/portal_vulnerable/{__init__,app,db,auth,routes}.py`; exactly 5 `# INTENTIONAL-VULN` tags (auth.py V1, V2; routes.py V3, V4, V5) |
| T3 Tool core | T3.1–T3.6 | ✅ | ✅ PASS after fixes | `config.py`, `http_client.py`, `results.py`, `runner.py` |
| T4 Tool API + export | T4.1–T4.6 | ✅ | ✅ PASS (verifier #2, E2E against a live portal) | `pentest_tool/app.py`, `export.py`; 54/54 own smoke checks against a fake runner |
| T5 Fixed portal | T5.1–T5.7 | ✅ (41/41 smoke) | ✅ PASS (verifier #3); T5.7 Run All verdicts blocked on Saif's checks | Copy to `backend/portal_fixed/` + F1–F6, tags → `# FIX V<n>`; templates now in `frontend/templates/portal_fixed/` |
| T6 Integration | T6.1–T6.4 | 🟡 | E2E pipeline PASS on both builds | Frontend completed (INTEGRATION_PROGRESS I-1…I-16); verdicts wait for Saif; PR to `main` pending |
| Ahmed's frontend A1–A5 | I-1…I-11 | ✅ (completed by us) | verifier #4 | All §3 markers, V2–V5 visible/blocked correctly, scan controls, report inputs/evidence |

## 2. Agents in flight at snapshot time

1. **Integration wave PUSHED** as a0d6102 on `origin/tayyab/backend-database` (2026-11-28, at Tayyab's request, before verifier #4 finished).
2. **Verifier #4 DONE:** 14/14 PASS. Its should-fix items and nits are applied and re-tested (INTEGRATION_PROGRESS §4). Pushed as 18531a3.
3. **Saif's branch verified (2026-11-28)**, see [TEAM_STATUS.md](TEAM_STATUS.md) and [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md):
   - Combined copy at `D:\Projects\VisioApp-verify` (git worktree, our HEAD + `origin/saif/security-testing-docs` merged, not committed). His suite passes 33/33.
   - `results.py` now uses the `if __package__:` import (uncommitted), so no `PYTHONPATH` is needed.
   - Found:
     - V5 marker rule rejects `<b>VS26</b>` (the brief needs a markup marker).
     - S2 checks are still stubs.
     - S4 has no vulnerable-build attack tests.
     - The ZIP script builds the wrong package.
   - Combined-copy scripts: `scratchpad\combined\`.
4. Scratch E2E scripts: `scratchpad\e2e_portals.py` (36 checks, both builds) and `scratchpad\e2e_tool.py` (starts real portals on :5000, temp store). `serve_tool.py` runs the tool with a throwaway store.

## 3. Fixes applied after verification (all re-tested)

- **Verifier #1:**
  - Portal builds isolated (`if __package__:` relative imports + `__init__.py`).
  - DB read-only via `Path.as_uri()?mode=ro` + `PRAGMA query_only` + ATTACH limit 0.
  - `mask_inputs` masks any key containing "password".
  - Inline `Cookie:` stripped.
  - Atomic `RequestBudget.reserve()` (`record()` still counts, for run-budget charging; the client uses `log_reserved()`).
  - `ResultStore.list()` returns deep copies.
- **Verifier #2 (runner):**
  - Inputs are masked **before** the check runs, and the check gets a copy.
  - Every check value is coerced to safe, capped text (observed/note/regression ≤ 500, evidence ≤ 300, extra evidence keys dropped, bytes/sets made safe).
  - `ResultStore.add` rolls back on a failed save.
  - An ERROR without a note gets a default note.
  - The limit note shows the real limit.
  - `sanitize_snippet(text, limit=300)`.
- **Decision Q-D:** passwords and the V1 `test_username` / V5 `marker` are not trimmed; CSV booleans are `true`/`false`.

## 4. Decisions by Tayyab (full text in BACKEND_PROGRESS §3a)

- **Q-A:** a temporary validator in `pentest_tool/app.py` until Saif's `validation.py` is ready (auto-switch).
- **Q-B:** `MAX_REQUESTS_PER_RUN = 41`.
- **Q-C:** T5 starts after the vulnerable portal passes the verifier (no wait for Saif's checks).
- **Q-D:** don't trim passwords or lab test inputs.
- **Q-E:** Run All with a blank V1/V5 input → that test INCONCLUSIVE, the rest run.

## 5. Waiting on teammates (BACKEND_PROGRESS §3)

- **Ahmed: RESOLVED by us on 2026-11-28 (see INTEGRATION_PROGRESS).** Original review of `origin/ahmed/frontend` @ 820295f: styling, a11y and the results view are good, BUT none of the API_SPEC §3 markers are present (meta, banner, login-error, session/admin/access-denied/profile/search-echo, form IDs); `admin.html`/`profile.html` re-check role/ownership and `search.html` uses `forceescape`, which hides V3/V4/V5 in the vulnerable build; `quick_login.html` posts to `/login`; the tool index has no config forms or Run/Run All; `report.html` expects `results` (we pass `summary`/`groups`, so add `results=store.list()` on our side); there's no `portal_fixed/` copy. Saif: his remote branch = main (nothing pushed).
  - Template context (D9 + the tool's `index`/`report` variables).
  - No `|safe` in `search.html`; no inline JS/CSS (CSP).
  - Literal paths or `url_for('portal.*')`.
  - Copy the templates to `frontend/templates/portal_fixed/`.
- **Saif:**
  - `config.TEST_DEFS` as the field source.
  - The runner owns metadata.
  - The `validate()` exception type (needs a `fields` attr).
  - Tests import the portals as packages.
  - Doc drift: DATABASE_DESIGN §4/§5, the ≤ 40 → 41 cap, API_SPEC §4.3 query strings, the new API error codes `NOT_FOUND`/`METHOD_NOT_ALLOWED`/`HTTP_ERROR`.
- Saif's checks (`checks/v1..v5`) are still stubs → real VULNERABLE/NOT_VULNERABLE verdicts are blocked on him; until then Run All gives 5 × ERROR "Check module not implemented yet."

## 6. Next steps (in order)

1. DONE: verifier #3 PASS, findings fixed, pushed to `origin/tayyab/backend-database`. Tell Saif: V5 check must accept Jinja's `&#39;`/`&#34;` escaping.
2. Ahmed must copy the templates to `frontend/templates/portal_fixed/` before the fixed portal can render.
3. Ask Tayyab before committing (CLAUDE.md: commit only when asked). Suggested: commit wave 1+2, then the T5 copy and fixes.
4. T6: open a PR to `main` at the milestone; E2E Run All once Saif's checks and Ahmed's templates land.

## 7. Handy commands

```powershell
$py = "D:\DevKit\venv\Scripts\python.exe"
& $py database/seeds/seed.py --db backend/portal_vulnerable/users.db --passwords plain
& $py database/seeds/seed.py --db backend/portal_fixed/users.db      --passwords hashed
& $py backend/portal_vulnerable/app.py   # :5000   (or portal_fixed, never both)
& $py backend/pentest_tool/app.py        # :5001
git diff --no-index backend/portal_vulnerable backend/portal_fixed
```

Scratch test scripts (not in the repo): `C:\Users\TAYYAB~1\AppData\Local\Temp\claude\c7b2846e0fc0f4df\342255b9-4136-4656-8ee0-179cd3ed79e0\scratchpad\` (`verify_w1/`, `verify_w2/`, `t2_routes/`, `t3_runner/`, `t4_api/`, `t5_fixed/`, `fixes_w1/`).
