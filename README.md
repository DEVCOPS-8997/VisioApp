# VisioApp

Initial project structure. The stack evident so far is Python Flask + SQLite + HTML/CSS/vanilla JS; final choices are still open (see "Open decisions").

## Layout

| Path | Purpose | Primary owner |
| --- | --- | --- |
| `frontend/` | Templates and static assets (CSS, JS, images) | Ahmed |
| `backend/app/` | Server application: `api/` (routes), `auth/` (authn/authz), `services/` (business logic), `models/` (data access), `utils/` | Tayyab |
| `database/` | `migrations/` and `seeds/`. Local DB files are git-ignored | Tayyab |
| `contracts/` | API definitions and shared contracts between frontend and backend | Tayyab + Ahmed |
| `security/` | Security configuration, policies and review material | Saif |
| `tests/` | `unit/`, `integration/`, `e2e/` | Saif |
| `docs/` | Project documentation | Saif |
| `deploy/` | Deployment and container configuration | Tayyab |
| `scripts/` | Developer and automation scripts | shared |

Ownership is a guideline for branching, not a folder-per-person split. Each role works inside the technical area above.

## Conventions

- Lowercase names; `snake_case` for Python, `kebab-case` for web assets.
- Empty folders contain a `.gitkeep`; delete it when the folder gets real files.
- Copy `.env.example` to `.env` for local settings. Never commit `.env`.

## Open decisions

Backend entry point and dependency files, how Flask is pointed at `frontend/`, migration tooling, API contract format, and test tooling.
