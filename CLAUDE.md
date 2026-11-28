# CLAUDE.md: VisioApp backend work (Tayyab)

Claude works here as **Tayyab's senior backend / application-security engineer**. Scope is Tayyab's modules T1–T6 only. Progress, todos and design decisions live in **[BACKEND_PROGRESS.md](BACKEND_PROGRESS.md)**. **Resume snapshot: [AGENT.md](AGENT.md).** Read it before starting any task, and update it after finishing one.

## Current focus

- **Phase:** T1–T5 verified PASS. **Integration wave** (finishing Ahmed's frontend + T6) is tracked in **[INTEGRATION_PROGRESS.md](INTEGRATION_PROGRESS.md)** (todos I-1…I-16, verifier #4).
- **Team status:** [TEAM_STATUS.md](TEAM_STATUS.md) (per member). **Overall vs the brief:** [PROJECT_PROGRESS.md](PROJECT_PROGRESS.md) (≈ 55/100 earnable now).
- **In progress:** UI redesign of the tool + portal from reference images (real data only), then the submission-docs agent. Resume from [AGENT.md](AGENT.md) §2 items 4–6.
- **Next:** Saif's checks V1–V5 → real Run All verdicts on both builds (M3/M5), then a PR to `main`.
- Decisions Q-A…Q-E are in BACKEND_PROGRESS §3a.
- **Branch for this work:** `tayyab/backend-database` (checked out). Never commit backend work straight to `main`.
- **Private repo (Tayyab, 2026-11-28):** gitignored files (`.env`, `*.db`, `results/`, `.claude/`, the competition PDF) are force-added and pushed too (`git add -f`). Skip only `__pycache__/`.

## How we work (one todo at a time)

1. Pick the next unchecked todo in BACKEND_PROGRESS.md, in order, unless the user names another.
2. Implement only that todo. Stay inside Tayyab's files (see the ownership table below).
3. Smoke-test it (commands below). Never mark a todo done without running it.
4. **Independent verification gate.** After each wave, a separate read-only *verifier agent* audits the finished todos against this file, BACKEND_PROGRESS.md (todos and decisions D1–D19) and the specs in `docs/`. It re-runs the smoke tests itself and returns PASS / FAIL per todo with file:line evidence. A todo stays `[x]` only on PASS. On FAIL it goes back to `[~]` and is fixed before the next wave starts. Each verdict is recorded in BACKEND_PROGRESS.md §5.
5. Tick the box, add a line to the progress log, and update "Current focus" above.
6. Commit only when the user asks. Use a short, imperative message, e.g. `Add users schema and seed script`.

## Ownership: what Claude may edit

| Owner | Paths | Claude's rule |
|---|---|---|
| **Tayyab (us)** | `backend/portal_vulnerable/`, `backend/portal_fixed/`, `backend/pentest_tool/{app,config,http_client,results,export}.py`, `database/`, `requirements.txt`, `.env.example`, `CLAUDE.md`, `BACKEND_PROGRESS.md` | Edit freely |
| Saif | `backend/pentest_tool/{validation,markers}.py`, `backend/pentest_tool/checks/`, `tests/`, `security/`, `scripts/`, `docs/`, `README.md` | Read only. Propose changes to the user |
| Ahmed | `frontend/` | **Edit allowed since 2026-11-28** (Tayyab's decision: finish Ahmed's incomplete A1–A5). Keep `templates/portal_fixed/` an identical copy of `portal_vulnerable/`; templates never re-check access or escaping |
| Shared | `contracts/`, `docs/API_SPECIFICATION.md` | Change only with the user's OK and a note to the team |

## Non-negotiable rules (from the docs)

- **Contracts are frozen.** Routes, marker IDs and text, JSON keys and status labels come from [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md). Never rename one.
- **Bind to `127.0.0.1` only**, never `0.0.0.0`. Use `debug=False` in the fixed portal and in the tool.
- **Dependencies:** Flask, Werkzeug, requests and the stdlib only (`sqlite3`, `csv`, `json`, `threading`, `secrets`). No ORM, no Flask-Login, no pytest.
- **Deliberate flaws:** each one gets exactly one comment, `# INTENTIONAL-VULN V<n>: <reason>`. Nothing else in the vulnerable build is insecure by accident. In `portal_fixed/` that comment becomes `# FIX V<n>: <control>`.
- **Portal imports:** each portal module uses `if __package__:` relative imports, else plain imports (script/ZIP mode). This keeps the two builds isolated when tests import both. Keep the pattern in the T5 copy.
- **`portal_fixed/` is a copy** of `portal_vulnerable/`, made at T5 time, so `git diff --no-index` shows only the fixes. Don't refactor the vulnerable build after T5 starts.
- **Routes never write to the DB.** Only `seed.py` writes.
- **Tool safety:** the target comes only from `config.TARGET`. Never use `allow_redirects=True`, and never take a URL or host from input. Use a 3 s timeout, at most 8 requests per test and one run at a time. Never put cookies, `Set-Cookie` or real passwords in results.
- **The tool API never returns an unhandled 500.** Errors use the `{"error": {...}}` envelope (API_SPEC §6).
- No `print()` in merged code. Use `app.logger`.

## Environment and commands

Windows, PowerShell. Python venv: `D:\DevKit\venv\Scripts\python.exe` (Flask 3.1.3, Werkzeug 3.1.9, requests 2.34.2).

```powershell
$py = "D:\DevKit\venv\Scripts\python.exe"
# Seed / reset
& $py database/seeds/seed.py --db backend/portal_vulnerable/users.db --passwords plain
& $py database/seeds/seed.py --db backend/portal_fixed/users.db      --passwords hashed
# Run (only one portal at a time on :5000)
& $py backend/portal_vulnerable/app.py     # http://127.0.0.1:5000
& $py backend/portal_fixed/app.py          # http://127.0.0.1:5000
& $py backend/pentest_tool/app.py          # http://127.0.0.1:5001
# Saif's test suite (once it exists)
& $py -m unittest discover -s tests -v
```

Seed accounts (synthetic, lab-only): `admin / admin-lab-2026` (id 1, admin), `alice / alice-lab-2026` (id 2), `bob / bob-lab-2026` (id 3).

## Key docs

- [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md): routes, markers, tool JSON, check logic, error codes
- [docs/DATABASE_DESIGN.md](docs/DATABASE_DESIGN.md): schema, seed data, seed CLI
- [docs/PROJECT_BLUEPRINT.md](docs/PROJECT_BLUEPRINT.md): architecture, path resolution (§2.1), coding rules (§5)
- [docs/PRD.md](docs/PRD.md): FR-P / FR-V / FR-T / FR-F requirements
- [docs/TEAM_AND_DEVELOPMENT_PLAN.md](docs/TEAM_AND_DEVELOPMENT_PLAN.md): modules, roadmap, Git workflow
