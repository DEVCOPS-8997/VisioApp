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

## Status

On `ahmed/frontend`, the Orbitline screens and read-only VisioScan dashboards
are implemented. The application factories in this branch are still stubs.
See the [frontend guide](frontend/README.md) for a local preview and the
[frontend status](frontend/STATUS.md) for completed work, verification, and
integration gaps.

## Docs

[PRD](docs/PRD.md) · [Blueprint](docs/PROJECT_BLUEPRINT.md) · [Tech stack](docs/TECH_STACK.md) · [API spec](docs/API_SPECIFICATION.md) · [Database design](docs/DATABASE_DESIGN.md) · [Security plan](docs/SECURITY_PLAN.md)
