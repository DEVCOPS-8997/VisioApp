# Team and development plan

Approved module split, folder structure, roadmap and Git workflow. What to build is in [PRD.md](PRD.md); interfaces are in [API_SPECIFICATION.md](API_SPECIFICATION.md); architecture is in [PROJECT_BLUEPRINT.md](PROJECT_BLUEPRINT.md).

---

## 1. Team and ownership

| Member | Role | Branch | Owns |
|---|---|---|---|
| **Tayyab** | Backend, database, integration | `tayyab/backend-database` | `backend/portal_vulnerable/`, `backend/portal_fixed/`, tool core and API in `backend/pentest_tool/`, `database/`, `requirements.txt`, `.env.example`, merges into `main` |
| **Ahmed** | Frontend | `ahmed/frontend` | `frontend/` (portal templates, tool dashboard, report, CSS/JS) |
| **Saif** | Security testing and documentation | `saif/security-testing-docs` | `backend/pentest_tool/{validation,markers}.py`, `backend/pentest_tool/checks/`, `tests/`, `security/`, `scripts/`, `docs/`, `README.md` |

Shared (change only through a PR that tells the team): `contracts/`, `docs/API_SPECIFICATION.md`.

## 2. Folder structure

```
VisioApp/
├── backend/
│   ├── portal_vulnerable/            # T2  port 5000, flaws V1–V5            [Tayyab]
│   │   ├── app.py  db.py  auth.py  routes.py
│   ├── portal_fixed/                 # T5  created at ~min 125 as a copy      [Tayyab]
│   └── pentest_tool/                 # VisioScan, port 5001
│       ├── app.py  export.py         # T4  API + JSON/CSV export              [Tayyab]
│       ├── config.py  http_client.py  results.py   # T3 tool core            [Tayyab]
│       ├── validation.py  markers.py # S1  input rules, marker parsing        [Saif]
│       └── checks/                   # S2  REGISTRY + v1..v5 modules          [Saif]
│           ├── __init__.py
│           ├── v1_sqli.py  v2_auth_bypass.py  v3_priv_esc.py
│           └── v4_idor.py  v5_xss.py
├── frontend/
│   ├── templates/
│   │   ├── portal_vulnerable/        # A1/A2 base, login, quick_login, dashboard,
│   │   │                             #       admin, profile, search, error    [Ahmed]
│   │   └── tool/                     # A3/A4 base, index, report              [Ahmed]
│   └── static/
│       ├── portal/portal.css         # A1                                     [Ahmed]
│       └── tool/tool.css  tool.js    # A3                                     [Ahmed]
├── database/
│   ├── schema.sql                    # T1                                     [Tayyab]
│   └── seeds/seed.py                 # T1  --db PATH --passwords plain|hashed [Tayyab]
├── contracts/
│   └── tool-api.mock.json            # mock API data for the frontend         [shared]
├── security/
│   └── evidence/                     # S5  evidence.md, before/, after/       [Saif]
├── tests/
│   ├── unit/                         # S3  test_checks.py, test_validation.py [Saif]
│   └── integration/                  # S4  test_portal_{vulnerable,fixed}.py  [Saif]
├── scripts/
│   └── package_zip.py                # S6  builds TeamID_WebSecurity.zip      [Saif]
├── docs/                             # PRD, blueprint, specs, this plan       [Saif]
├── requirements.txt  .env.example  .gitignore  README.md
```

Every code file currently holds only its owner, purpose and agreed signatures (stubs). No logic is implemented yet. `portal_fixed/` and its templates are created later by copying the vulnerable build, so `git diff` shows only the fixes.

## 3. Modules

### Tayyab: backend, database, integration

| Module | Files | Depends on | Done when |
|---|---|---|---|
| **T1 Database** | `database/schema.sql`, `database/seeds/seed.py` | none | Seed creates admin, alice and bob, plain or hashed |
| **T2 Vulnerable portal** | `backend/portal_vulnerable/*.py` | T1 | 8 routes work, V1–V5 tagged `# INTENTIONAL-VULN V<n>` |
| **T3 Tool core** | `config.py`, `http_client.py`, `results.py` | contracts | `LabClient` (3 s timeout, no redirects, counter) and `Result` work |
| **T4 Tool API + export** | `pentest_tool/app.py`, `export.py` | T3 | `/api/v1/*` endpoints T-01 to T-09, run lock, JSON/CSV export |
| **T5 Fixed portal** | `backend/portal_fixed/` | T2 green | F1–F6 applied, tags changed to `# FIX V<n>` |
| **T6 Integration** | `requirements.txt`, `.env.example`, merges | all | Run All works end to end on both builds |

### Ahmed: frontend

| Module | Files | Depends on | Done when |
|---|---|---|---|
| **A1 Portal layout** | `portal_vulnerable/base.html`, `static/portal/portal.css` | markers | Build banner, `<meta portal-build>`, nav bar |
| **A2 Portal pages** | login, quick_login, dashboard, admin, profile, search, error | A1 | Every page carries its exact markers (API_SPEC §3) |
| **A3 Tool dashboard** | `tool/base.html`, `tool/index.html`, `tool.js`, `tool.css` | mock JSON | Forms from `config.fields`, Run / Run All, results via `textContent`, export buttons |
| **A4 Report** | `tool/report.html` | `Result` shape | Vulnerable vs Fixed columns per test, print styles |
| **A5 Accessibility + polish** | all frontend | A1–A4 | Labelled inputs, status in text, keyboard operable |

### Saif: security testing and documentation

| Module | Files | Depends on | Done when |
|---|---|---|---|
| **S1 Validation + markers** | `validation.py`, `markers.py` | contracts | Allowlists, limits, V5 marker rules, marker extraction |
| **S2 Check modules** | `checks/*.py` | `LabClient` interface | V1–V5: baseline → attempt → regression + decision rules |
| **S3 Unit tests** | `tests/unit/*` | S1, S2 | Decision rules pass on saved sample responses |
| **S4 Integration tests** | `tests/integration/*` | T2, T5 | Positive paths pass; flaws present (vulnerable) and blocked (fixed) |
| **S5 Evidence** | `security/evidence/*` | T2+S2, then T5 | 5 before/after records, manual confirmation, DevTools capture |
| **S6 Docs + submission** | `README.md`, `scripts/package_zip.py`, `docs/*` | all | Judge README and `TeamID_WebSecurity.zip` |

**Fallback:** if Tayyab is behind at minute 75, `export.py` moves to Ahmed (it feeds his report).

## 4. Shared contracts (frozen at minute 15)

1. **Page markers**: [API_SPECIFICATION §3](API_SPECIFICATION.md#3-page-markers-shared-contract). Ahmed renders, Saif parses.
2. **Tool JSON** (`Config`, `Result`, errors): [API_SPECIFICATION §4, §6](API_SPECIFICATION.md#4-visioscan-json-api-port-5001) and `contracts/tool-api.mock.json`. Tayyab serves, Ahmed consumes.
3. **Check interface**: every check module exposes `run(inputs, new_client) -> Result`. `new_client()` returns a fresh `LabClient` (one per logical user) with `get(path, params=None)`, `post(path, data=None)`, `.requests` and `.request_count`. Tayyab provides, Saif consumes.

Changing any contract means changing the doc in the same PR and telling the team.

## 5. Roadmap (180 minutes)

| Minutes | Tayyab | Ahmed | Saif | Milestone |
|---|---|---|---|---|
| 0–15 | Freeze contracts, check stubs | Read markers + mock | Read API_SPEC §5 | **M1** contracts frozen |
| 15–75 | T1 → T2 → T3 | A1 → A2 | S1 → S2 | **M2** vulnerable portal runs, checks written |
| 75–100 | T4, integration 1 | A3, connect to real API | S3, tune checks | **M3** Run All on vulnerable = 5 × VULNERABLE |
| 100–125 | Integration fixes | A4 | S5 before-fix evidence | **M4** before-fix evidence complete |
| 125–145 | T5 fixed build | A5, copy templates to `portal_fixed/` | S4, retest | **M5** fixed = 5 × NOT VULNERABLE, all regressions pass |
| 145–170 | T6 final merge (V6 only if M5 green and before min 150) | Evidence screenshots | S5 after-fix, S6 README + ZIP | **M6** ZIP built |
| 170–180 | Buffer | Buffer | Buffer | Submit |

## 6. GitHub workflow

- `main` is always runnable. Only merged, working code lands there.
- Each member works on their role branch. Short feature branches such as `feat/tool-v4-idor` are optional and branch from the role branch.
- Before starting work: `git pull origin main` into your role branch.
- Merge into `main` through a PR at each milestone (M2, M3, M5, M6). Tayyab merges; the owner of a file reviews changes to it.
- Commit messages: imperative and short, e.g. `Add V4 IDOR check`.
- Never commit `.env`, `*.db`, `results/`, `dist/` or the competition PDF (all git-ignored).
