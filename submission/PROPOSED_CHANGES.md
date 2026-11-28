# Proposed changes (not applied)

These are problems found while preparing the submission. Most are in files owned by other team members (ownership table in `CLAUDE.md`), so nothing here was changed. Each item has the file, what is wrong, why it matters for marks, and a suggested fix. Ordered by impact.

## P1. The five tool check modules are stubs (Saif, S2). High impact

- **Files:** `backend/pentest_tool/checks/v1_sqli.py`, `v2_auth_bypass.py`, `v3_priv_esc.py`, `v4_idor.py`, `v5_xss.py`.
- **Problem:** each `run(inputs, new_client)` only does `raise NotImplementedError`. Every tool run ends as `ERROR` / "Check module not implemented yet." Seen on 2026-11-28 in batches `b-20261128-140701` (vulnerable) and `b-20261128-140833` (fixed): [captures/tool-export-after-runs.json](captures/tool-export-after-runs.json).
- **Marks at risk:** "Five working modules (4 each)" = 20, plus tool-reproduced evidence in "Testing and evidence" and "Secure coding and retest".
- **Suggested fix:** implement the table in `docs/API_SPECIFICATION.md` §5 exactly. Each module:
  1. Gets a fresh client per logical user from `new_client()` (it already has the 3 s timeout, no redirects and the request budget).
  2. Runs baseline → attempt → regression.
  3. Decides from markers, never from HTTP 200 alone:
     - V1: baseline `alice` + wrong password must be 401. Attempt POST `/login` with `test_username`/`test_password`, then GET `/dashboard`. VULNERABLE if `#session-marker` is present (record `data-user`, `data-role`). NOT_VULNERABLE on 401 or `/dashboard` → 302 `/login`.
     - V2: POST `/quick-login`, then GET `/dashboard`. VULNERABLE if `#session-marker data-user=<username>`.
     - V3: log in, GET `/admin` (expect 403 `#access-denied`), then GET `/admin?role=<role_value>`. VULNERABLE if `#admin-marker`. Regression: `admin` opens `/admin`.
     - V4: log in as A, GET `/profile/<own_id>`, then `/profile/<target_id>`. VULNERABLE if `target_marker` is in the body. NOT_VULNERABLE on 403/404.
     - V5: GET `/search?q=<marker>`. VULNERABLE if the **raw** marker is inside `#search-echo` in the raw response body. NOT_VULNERABLE if `html.escape(marker)` is there and the raw form is not. Note "confirm execution manually".
  4. Returns a dict with `status`, `observed`, `evidence.snippet` (sanitized, ≤ 300 chars), `regression`.
- **Expected outcome to verify:** vulnerable build → 5 × VULNERABLE; fixed build → 5 × NOT_VULNERABLE; report verdicts → 5 × Remediated. The manual results in [EVIDENCE.md](EVIDENCE.md) show the markers each check should find.

## P2. V5 marker rule rejects a markup marker (Saif, S1, on `saif/security-testing-docs`). High impact once merged

- **File:** `backend/pentest_tool/validation.py` (Saif's branch), line 93: `re.fullmatch(r"[A-Za-z0-9 &'_.-]+", value)`.
- **Problem:** `<b>VS26</b>` is rejected with "Use a plain-text marker containing VS26." The brief (section 7) asks for "a harmless, locally defined **markup** marker", and API_SPEC §5 bans only `http`, `//`, `cookie`, `fetch`, `XMLHttpRequest`, `location`, `src=`, `import`. Without `<` and `>`, V5 cannot show the browser treating input as markup.
- **Note:** on our branch `validation.py` is still a stub, so the temporary validator in `backend/pentest_tool/app.py` is used. It accepts `<b>VS26</b>` (confirmed: Run All with that marker was accepted on 2026-11-28). The problem appears when Saif's branch is merged.
- **Suggested fix:** drop the character allowlist. Keep: `VS26` required, `max_length` 120, and the banned-word list (`_RESERVED_MARKER_TEXT`). Optionally also ban `on` + `=` event handlers and `<script` to keep it harmless.

## P3. Marker parser decodes entities, so V5 must read the raw body (Saif, S1). Medium

- **File:** `backend/pentest_tool/markers.py` (Saif's branch), `parse_markers().search_echo`.
- **Problem:** it returns decoded text, so a raw `<b>VS26</b>` and an escaped `&lt;b&gt;VS26&lt;/b&gt;` can look the same. A V5 check built on it could not tell vulnerable from fixed.
- **Suggested fix:** in `v5_xss.py`, search the raw response text inside the `#search-echo` element for the exact raw marker and for `html.escape(marker)` (and Jinja's `&#39;` / `&#34;` forms for quotes).

## P4. Submission ZIP script (Saif, S6). High impact for "Runnable package" (3 marks)

- **File:** `scripts/package_zip.py`.
- **Problem:** on our branch it is a stub (`raise NotImplementedError`). On Saif's branch it builds `<team>_DefensiveReview.zip` with tests and docs only (line 54). The brief (section 13) needs `TeamID_WebSecurity.zip` containing `vulnerable_app/`, `fixed_app/`, `pentest_tool/`, `evidence/`, `requirements.txt`, `README.md`.
- **Suggested fix:** map as in `docs/PROJECT_BLUEPRINT.md` §3:
  - `vulnerable_app/` ← `backend/portal_vulnerable/*.py` + `templates/` (from `frontend/templates/portal_vulnerable/`) + `static/` (from `frontend/static/portal/`) + `users.db`. The portal `app.py` already prefers a sibling `templates/` and `static/` folder (ZIP mode).
  - `fixed_app/` ← the same from `portal_fixed`.
  - `pentest_tool/` ← `backend/pentest_tool/` (without `results/runs.json` and `__pycache__`) + `templates/` + `static/` from `frontend/…/tool`.
  - `evidence/` ← `submission/` (these documents, `screenshots/`, `captures/`).
  - `database/seeds/seed.py`, `database/schema.sql`, `requirements.txt`, and `submission/SUBMISSION_README.md` as `README.md`.
  - Then unzip into an empty folder and run all three apps from it as a smoke test.

## P5. Integration tests miss the attack cases (Saif, S4). Medium

- **Files:** `tests/integration/test_portal_vulnerable.py`, `tests/integration/test_portal_fixed.py` (Saif's branch).
- **Problem:** no test checks that a flaw **exists** in the vulnerable build. On the fixed build, V1 is tested only with an apostrophe name (not `alice' --`), V3 only as admin with `role=user` (not alice with `role=admin`), V5 only with `&` (not markup).
- **Suggested fix:** add, using the Flask test client:
  - Vulnerable: `alice' --` login → `LOGGED-IN`; quick-login `bob` + wrong password → `LOGGED-IN`; alice `/admin?role=admin` → `ADMIN-PANEL-OK`; alice `/profile/3` → `bob.okafor@orbitline.test`; `/search?q=<b>VS26</b>` → raw `<b>VS26</b>` in `#search-echo`.
  - Fixed: the same five inputs → 401, 401, 403, 403, and `&lt;b&gt;VS26&lt;/b&gt;`.

## P6. Root README and evidence file are stale (Saif, S5/S6). Medium

- **Files:** `README.md` (says "Structure and stubs only… no logic is implemented yet"), `security/evidence/evidence.md` (every row "Pending"; `security/evidence/before/` and `after/` are empty).
- **Suggested fix:** replace `README.md` with the content of [SUBMISSION_README.md](SUBMISSION_README.md) (setup, seed/reset, run commands, accounts, test inputs, limitations). Point `security/evidence/evidence.md` at [EVIDENCE.md](EVIDENCE.md), or copy the screenshots into `before/` and `after/`.

## P7. Misleading "Observed" text when a check is not implemented (Tayyab, T3). Low

- **File:** `backend/pentest_tool/runner.py` (`NO_RESPONSE = "No response from target."`, line 41, used as the default `observed` for ERROR payloads).
- **Problem:** with the stub checks, results say "Observed: No response from target." even though the portal answered (the build-detection `GET /login` returned 200, recorded in `requests`). The Note gives the real reason, but a judge reading only Observed could be misled.
- **Suggested fix:** for the not-implemented and bad-result cases, set `observed` to "Not run: check module missing." (or reuse the note). Keep "No response from target." for connection errors and timeouts only. This is in Tayyab's own scope; it was left alone here because this agent only writes to `submission/`.

## P8. Small frontend inconsistencies (Ahmed's files, edited by Tayyab). Low

- **Verdict colours differ between the dashboard and the report.** `frontend/static/tool/tool.js` `verdictFor()` (line 459) uses tone `warn` for "Needs review" and `error` for "Flaw found: run on the fixed build" / "Run on the vulnerable build". `frontend/templates/tool/report.html` `verdict` macro (line 16) uses `error` for "Needs review" and `warn` for the other two. Suggest one shared mapping.
- **Favicon 404.** Both apps log one console error for `/favicon.ico`. Add a small favicon or `<link rel="icon" href="data:,">` in `frontend/templates/*/base.html`.
- **`frontend/STATUS.md`** (Ahmed's branch) still lists markers, scan controls and report evidence as missing; they were finished on `tayyab/backend-database`.
