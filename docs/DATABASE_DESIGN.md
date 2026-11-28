# Database design

The only database is `users.db` (SQLite). Each portal build has its own file beside its `app.py`. The tool does not use a database (see §6).

## 1. ER diagram

```mermaid
erDiagram
  USERS {
    INTEGER id PK
    TEXT username UK "NOT NULL"
    TEXT password "NOT NULL; plaintext in vulnerable build, Werkzeug hash in fixed"
    TEXT role "NOT NULL; CHECK in (user, admin)"
    TEXT display_name "NOT NULL"
    TEXT email UK "NOT NULL"
  }
```

There is one entity, as required by brief §4. Profiles are rows of `users`, so `/profile/<id>` maps to `users.id`.

## 2. Table: `users` (`database/schema.sql`)

```sql
DROP TABLE IF EXISTS users;
CREATE TABLE users (
    id           INTEGER PRIMARY KEY,
    username     TEXT    NOT NULL UNIQUE,
    password     TEXT    NOT NULL,
    role         TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    display_name TEXT    NOT NULL,
    email        TEXT    NOT NULL UNIQUE
);
```

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | INTEGER | PK (rowid alias) | Explicit IDs in the seed so tool defaults stay stable |
| `username` | TEXT | NOT NULL, UNIQUE (implicit index) | Login lookup key |
| `password` | TEXT | NOT NULL | **Sensitive.** Vulnerable build: plaintext (intentional and documented, lab-only). Fixed build: `generate_password_hash()` output, e.g. `scrypt:32768:8:1$…` |
| `role` | TEXT | NOT NULL, CHECK | The only source of truth for authorization in the fixed build |
| `display_name` | TEXT | NOT NULL | Shown on the dashboard and profile |
| `email` | TEXT | NOT NULL, UNIQUE | Doubles as each user's **unique dummy marker** for the V4 check |

Indexes: the UNIQUE constraints on `username` and `email` create indexes automatically. Nothing else is needed for 3 rows.

Normalization: 3NF (one entity, no repeating groups).

## 3. Seed data (synthetic, competition-only)

| id | username | password (competition-only) | role | display_name | email (unique marker) |
|---|---|---|---|---|---|
| 1 | `admin` | `admin-lab-2026` | admin | Ada Admin | `ada.admin@orbitline.test` |
| 2 | `alice` | `alice-lab-2026` | user | Alice Rivera | `alice.rivera@orbitline.test` |
| 3 | `bob` | `bob-lab-2026` | user | Bob Okafor | `bob.okafor@orbitline.test` |

`.test` is a reserved TLD, so these addresses can never be real. All names are fictional.

## 4. Seed / reset script (`database/seeds/seed.py`)

```
python database/seeds/seed.py --db backend/portal_vulnerable/users.db --passwords plain
python database/seeds/seed.py --db backend/portal_fixed/users.db      --passwords hashed
```

- It drops and recreates the table from `schema.sql`, then inserts the three rows with explicit IDs. It is idempotent, and it is the **reset** too.
- `--passwords hashed` stores `generate_password_hash(pw)`.
- It uses parameterized `executemany`, even for the vulnerable seed. Only the routes are vulnerable.
- `--db` is required in the repo. In the ZIP, `seed.py` sits beside `app.py` and defaults to `users.db` in its own folder. `schema.sql` is found next to the script or at `../schema.sql`, so the script works in both layouts.
- It prints the accounts it created, without passwords for the hashed mode.

## 5. Migration, backup, integrity

- **Migrations:** none. The schema is fixed by the brief. Any change means editing `schema.sql` and re-running the seed.
- **Backup:** not needed. The seed script is the source of truth. `*.db` is git-ignored.
- **Integrity:** the routes never write to the DB (all read-only). This satisfies "no destructive database changes". Both builds connect with a short-lived per-request connection.
- **Fixed build DB access:** every query uses `?` placeholders. The connection is opened read-write only because the seed shares the code path; routes only `SELECT`.

## 6. Tool results storage (not a database)

The tool keeps results in memory and appends each `Result` ([API_SPECIFICATION §4.3](API_SPECIFICATION.md#43-result-object)) to `backend/pentest_tool/results/runs.json`, which is git-ignored and recreated if missing. Exports are generated from this list. A JSON file is enough for under 100 records; a second SQLite schema would add work with no rubric value.
