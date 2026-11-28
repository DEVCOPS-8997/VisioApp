# VisioApp: Build, Break & Secure

Two local Flask apps for the Visio Spark 2026 web security challenge:

- **Orbitline Portal** (`127.0.0.1:5000`): an employee portal in a **vulnerable** build (flaws V1–V5) and a **fixed** build.
- **VisioScan** (`127.0.0.1:5001`): a testing tool that runs bounded checks against the portal and exports evidence.

Stack: Python 3.12, Flask 3.1, SQLite (`sqlite3`), `requests`, HTML/CSS/vanilla JS. No frontend framework, works offline.

## Team

| Member | Area | Branch |
|---|---|---|
| Tayyab | Backend, database, integration | `tayyab/backend-database` |
| Ahmed | Frontend | `ahmed/frontend` |
| Saif | Security testing, documentation | `saif/security-testing-docs` |

Module split, roadmap and Git workflow: [docs/TEAM_AND_DEVELOPMENT_PLAN.md](docs/TEAM_AND_DEVELOPMENT_PLAN.md).

## Folder structure

```
backend/portal_vulnerable/   vulnerable portal (Tayyab)
backend/portal_fixed/        fixed portal, created later as a copy (Tayyab)
backend/pentest_tool/        VisioScan: core + API (Tayyab), validation, markers, checks/ (Saif)
frontend/templates/          portal_vulnerable/ and tool/ templates (Ahmed)
frontend/static/             portal/ and tool/ CSS + JS (Ahmed)
database/                    schema.sql, seeds/seed.py (Tayyab)
contracts/                   tool-api.mock.json, shared API mock (shared)
security/evidence/           before/after evidence (Saif)
tests/                       unit/ and integration/ (Saif)
scripts/                     package_zip.py (Saif)
docs/                        PRD, blueprint, tech stack, API spec, DB design, team and security plans
```

Full annotated tree: [docs/TEAM_AND_DEVELOPMENT_PLAN.md §2](docs/TEAM_AND_DEVELOPMENT_PLAN.md#2-folder-structure).

## Run the defensive tests

From the repository root, run:

```sh
python -m unittest discover -s tests -v
```

The unit tests use the Python standard library. The integration tests use Flask's test client and seed a temporary database for each portal build. Check the evidence log for the latest test results and the prerequisites for running both suites. [Evidence records](security/evidence/evidence.md)

## Portal setup after integration

Use Python 3.12 and install the dependencies from `requirements.txt`. After the app and seed implementations are available, run the seed command for the build you are testing. Re-running the command resets that build's demo database.

```sh
python -m pip install -r requirements.txt
python database/seeds/seed.py --db backend/portal_vulnerable/users.db --passwords plain
python -m backend.portal_vulnerable.app
```

Stop the baseline portal before starting the fixed build on the same port.

```sh
python database/seeds/seed.py --db backend/portal_fixed/users.db --passwords hashed
python -m backend.portal_fixed.app
```

Start the tool in another terminal with `python -m backend.pentest_tool.app` once its application factory is implemented. The planned addresses are `http://127.0.0.1:5000` for the portal and `http://127.0.0.1:5001` for the tool.

| Demo account | Seed password | Role |
|---|---|---|
| `alice` | `alice-lab-2026` | Standard user |
| `bob` | `bob-lab-2026` | Standard user |
| `admin` | `admin-lab-2026` | Admin |

Sign in as Alice, verify that her profile opens and that the admin page is denied, then sign out and try an incorrect password. A safe search test is `VS26 Research & Development`. The local demo uses HTTP and synthetic accounts. [Security plan](docs/SECURITY_PLAN.md)

## Package the defensive review

`python scripts/package_zip.py --team YOUR_TEAM_ID` writes `dist/YOUR_TEAM_ID_DefensiveReview.zip`. The archive contains the defensive tests, their fixtures, validation and marker code, and evidence records. The complete competition submission depends on the runnable apps and verified evidence. [Evidence records](security/evidence/evidence.md)

## Docs

[PRD](docs/PRD.md) · [Blueprint](docs/PROJECT_BLUEPRINT.md) · [Tech stack](docs/TECH_STACK.md) · [API spec](docs/API_SPECIFICATION.md) · [Database design](docs/DATABASE_DESIGN.md) · [Security plan](docs/SECURITY_PLAN.md)
