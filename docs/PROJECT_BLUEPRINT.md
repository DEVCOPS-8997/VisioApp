# Project blueprint

Architecture, folder structure, ZIP mapping and coding conventions. What to build is in [PRD.md](PRD.md). Interfaces between parts are in [API_SPECIFICATION.md](API_SPECIFICATION.md).

---

## 1. Architecture

**Pattern: three small, independent Flask applications.** Each one is a single process with a thin layered structure: routes → auth/db helpers → `sqlite3` (or `requests` for the tool).

Why: the brief requires two separately runnable apps plus a separate fixed build. Each app is a few hundred lines, so a blueprint or package hierarchy, an ORM or a service layer would add explanation cost and no marks. Microservices, SPAs and shared libraries were rejected for the same reason.

**No shared code between apps.** The fixed portal is a *copy* of the vulnerable one, so that `git diff` shows exactly the five fixes. The tool talks to the portal over HTTP only.

```mermaid
flowchart LR
  subgraph Browser
    J[Judge / tester]
  end
  subgraph Tool["VisioScan :5001 (backend/pentest_tool)"]
    UI[Dashboard + report<br/>Jinja + tool.js]
    API["/api/v1/* JSON"]
    RUN[Runner + checks v1..v5]
    STORE[(results/runs.json)]
  end
  subgraph Portal[":5000 - ONE of"]
    PV[portal_vulnerable]
    PF[portal_fixed]
  end
  DBV[(users.db<br/>plaintext pw)]
  DBF[(users.db<br/>hashed pw)]

  J -->|HTTP| UI
  UI -->|fetch JSON| API --> RUN
  RUN -->|requests, fixed base URL,<br/>3s timeout, no redirects| Portal
  RUN --> STORE
  J -->|manual confirmation| Portal
  PV --> DBV
  PF --> DBF
```

### 1.1 Check execution flow

```mermaid
sequenceDiagram
  participant B as Browser (tool.js)
  participant T as Tool API :5001
  participant C as Check module
  participant P as Portal :5000
  B->>T: POST /api/v1/tests/V4/run {inputs}
  T->>T: validate inputs (allowlist), acquire run lock
  T->>C: run(inputs, new_client)
  C->>P: GET /login (build detection)
  C->>P: POST /login (user A, fresh session)
  C->>P: GET /profile/<own_id>  (baseline)
  C->>P: GET /profile/<target_id> (attempt)
  C->>P: regression request(s)
  C-->>T: Result (status, evidence, regression)
  T->>T: append to results store
  T-->>B: 200 {data: Result}
  B->>B: render row via textContent
```

### 1.2 Authentication flow

| Step | Vulnerable build | Fixed build |
|---|---|---|
| Login | Builds its SQL from input (V1) | `SELECT ... WHERE username = ?`, then `check_password_hash` |
| Quick-login | Weak password verification (V2) | Calls the same `authenticate()` |
| Session contents | `user_id`, `username`, `role` | `user_id` only. The user row is reloaded from the DB on every request |
| Admin check | Influenced by a URL role value (V3) | `current_user()["role"] == "admin"` from the DB |
| Profile check | Logged-in only (V4) | Owner or admin, otherwise 403 |
| Search output | Unescaped (V5) | Autoescaped |

Sessions use Flask's signed cookie session in both builds.

### 1.3 Error handling, logging, configuration

- **Portal**: unauthenticated → 302 to `/login`. Forbidden → 403 page with the `ACCESS-DENIED` marker. Unknown profile → 404. In the fixed build, any other error is a generic 500 page with no stack trace.
- **Tool**: every check runs inside `try/except`. `requests` exceptions → status `ERROR` with a short message. The API never returns an unhandled 500. API errors use the format in [API_SPECIFICATION §6](API_SPECIFICATION.md#6-error-format).
- **Logging**: Flask's default console logger. The tool logs one line per outbound request (`method path status ms`), never bodies or cookies.
- **Config**: environment variables only (see `.env.example`). The fixed portal reads `PORTAL_SECRET_KEY`; if it is missing, it falls back to `secrets.token_hex(32)` at startup. The vulnerable portal may hard-code a weak key, which is documented as a known weakness.
- **Deployment**: none. Local processes on `127.0.0.1` only. `deploy/` is not used.

## 2. Folder structure (inside the existing scaffold)

```
VisioApp/
├── backend/
│   ├── portal_vulnerable/          # Task A, port 5000                     [Tayyab]
│   │   ├── app.py                  # create_app(), path resolution, run on 127.0.0.1:5000
│   │   ├── db.py                   # get_db(), close_db(), query helpers
│   │   ├── auth.py                 # authenticate(), current_user(), login_required
│   │   └── routes.py               # the 8 routes (+ V6 later)
│   ├── portal_fixed/               # created at minute ~125 as a COPY, then patched [Tayyab]
│   │   └── (same files)
│   └── pentest_tool/               # Task B, port 5001
│       ├── app.py                  # UI routes + /api/v1/*                      [Tayyab]
│       ├── config.py               # TARGET constant, timeouts, request caps    [Tayyab]
│       ├── http_client.py          # LabClient: fresh session, timeout, no redirects, counter [Tayyab]
│       ├── results.py              # Result dataclass, in-memory store + runs.json [Tayyab]
│       ├── export.py               # JSON / CSV builders, report grouping       [Tayyab]
│       ├── validation.py           # per-test input allowlists + limits         [Saif]
│       ├── markers.py              # parsing of the page markers (API_SPEC §3)  [Saif]
│       └── checks/
│           ├── __init__.py         # REGISTRY = {"V1": v1_sqli.run, ...}        [Saif]
│           ├── v1_sqli.py  v2_auth_bypass.py  v3_priv_esc.py
│           ├── v4_idor.py  v5_xss.py                                           [Saif]
│           └── v6_errors.py        # deferred extension
├── frontend/
│   ├── templates/
│   │   ├── portal_vulnerable/      # base, login, quick_login, dashboard, admin,
│   │   │                           # profile, search, error  .html             [Ahmed]
│   │   ├── portal_fixed/           # copied at minute ~125 together with the backend
│   │   └── tool/                   # base.html, index.html, report.html         [Ahmed]
│   └── static/
│       ├── portal/portal.css                                                     [Ahmed]
│       └── tool/tool.css, tool.js                                                [Ahmed]
├── database/
│   ├── schema.sql                  # users table DDL                             [Tayyab]
│   └── seeds/seed.py               # --db PATH --passwords plain|hashed (drop+recreate) [Tayyab]
├── contracts/
│   └── tool-api.mock.json          # mock /config + results, for frontend before integration [Tayyab+Ahmed]
├── security/
│   └── evidence/                   # → ZIP evidence/                             [Saif]
│       ├── evidence.md             # one record per V (brief §10)
│       ├── before/  after/         # screenshots + exported JSON/CSV/HTML
├── tests/
│   ├── unit/test_checks.py         # decision rules on canned responses          [Saif]
│   └── integration/
│       ├── test_portal_vulnerable.py   # positive paths + flaws present          [Saif]
│       └── test_portal_fixed.py        # positive paths + flaws blocked          [Saif]
├── scripts/
│   └── package_zip.py              # builds TeamID_WebSecurity.zip (§3)           [Saif]
├── docs/                           # this blueprint                              [Saif maintains]
├── requirements.txt                                                              [Tayyab]
├── .env.example
└── README.md                       # also the ZIP README                         [Saif]
```

**Clean-up of the scaffold (task T-00, done):** delete the empty `backend/app/` subfolders, `deploy/`, `security/config/`, `tests/e2e/` and `database/migrations/`, plus every `.gitkeep` in a folder that now has real files. Manual end-to-end steps live in the TEAM plan, not in `tests/e2e/`.

### 2.1 Template and static path resolution

Each `app.py` uses the folders beside it if they exist (the ZIP layout), otherwise the scaffold folders:

```python
HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
TEMPLATES = HERE / "templates" if (HERE / "templates").is_dir() else REPO / "frontend/templates/<app_name>"
STATIC    = HERE / "static"    if (HERE / "static").is_dir()    else REPO / "frontend/static/<portal|tool>"
app = Flask(__name__, template_folder=str(TEMPLATES), static_folder=str(STATIC))
```

The DB path is `PORTAL_DB` if set, otherwise `HERE / "users.db"`. This means each build has its own `users.db`.

## 3. ZIP mapping

`python scripts/package_zip.py --team <TeamID>` writes `dist/<TeamID>_WebSecurity.zip`:

| ZIP path | Source in repo |
|---|---|
| `vulnerable_app/` | `backend/portal_vulnerable/*.py` + `frontend/templates/portal_vulnerable/` → `templates/` + `frontend/static/portal/` → `static/` + `database/schema.sql` + `database/seeds/seed.py` |
| `fixed_app/` | the same, from `portal_fixed` |
| `pentest_tool/` | `backend/pentest_tool/` (minus `results/`) + `frontend/templates/tool/` → `templates/` + `frontend/static/tool/` → `static/` |
| `evidence/` | `security/evidence/` |
| `requirements.txt`, `README.md` | repo root |
| `docs/` (optional extra) | `docs/` |

The script must exclude `__pycache__`, `*.db`, `.env` and `results/`. Inside the ZIP, `seed.py` sits beside `app.py`, so it must default `--db` to `./users.db` relative to its own folder.

## 4. Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Python files, functions, variables | `snake_case` | `check_password_hash`, `current_user()` |
| Classes | `PascalCase` | `LabClient`, `Result` |
| Constants | `UPPER_SNAKE` | `TARGET`, `REQUEST_TIMEOUT` |
| Check modules | `v<n>_<slug>.py`, each exposing `run(inputs, new_client) -> Result` (`new_client()` returns a fresh `LabClient`) | `v4_idor.py` |
| Test IDs | `V1`…`V6` (uppercase, used in the API, CSV and UI) | `V3` |
| Templates | `snake_case.html` | `quick_login.html` |
| CSS/JS files | `kebab-case` | `tool.css` |
| CSS classes | `kebab-case`, BEM-lite | `test-card`, `status-badge--vulnerable` |
| HTML marker IDs | `kebab-case`, fixed list in API_SPEC §3 | `session-marker` |
| Portal routes | exactly as in the brief | `/quick-login` |
| Tool API | `/api/v1/<plural-noun>`, kebab-case | `/api/v1/tests/run-all` |
| JSON keys | `snake_case` | `target_route`, `duration_ms` |
| DB tables/columns | `snake_case`, plural table | `users.display_name` |
| Env vars | `UPPER_SNAKE` with app prefix | `PORTAL_SECRET_KEY` |
| Test files | `test_<area>.py`, classes `Test<Thing>` | `test_portal_fixed.py` |
| Git branches | see [TEAM plan §6](TEAM_AND_DEVELOPMENT_PLAN.md#6-github-workflow) | `feat/tool-v4-idor` |

## 5. Coding rules everyone follows

1. Never change a route, marker, JSON key or status label on your own. Change the doc in the same PR and tell the team.
2. Portal code uses `sqlite3` with `row_factory = sqlite3.Row`. No ORM.
3. In the vulnerable build, every deliberate flaw is marked with one comment: `# INTENTIONAL-VULN V<n>: <one-line reason>`. Only V1–V5 (and V6 later) get this tag. Everything else is written normally and correctly. In the fixed copy, replace each tag with `# FIX V<n>: <control applied>`.
4. The tool never uses `allow_redirects=True`. It never takes a URL or path from user input, and it reads the target only from `config.TARGET`.
5. The tool UI never puts response content into `innerHTML`. Use `textContent`.
6. No `print()` debugging left in merged code. Use `app.logger`.
