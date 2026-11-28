"""Drop + recreate users from schema.sql and insert the 3 seed accounts.

Usage: python database/seeds/seed.py --db PATH --passwords plain|hashed

Idempotent: every run drops and recreates the table, so it is also the reset.
schema.sql is found beside this script (ZIP layout) or at ../schema.sql (repo layout).

Owner: Tayyab (T1). Implemented.
"""

import argparse
import sqlite3
import sys
from pathlib import Path

from werkzeug.security import generate_password_hash

HERE = Path(__file__).resolve().parent

# Synthetic, competition-only accounts (docs/DATABASE_DESIGN.md §3).
SEED_USERS = [
    (1, "admin", "admin-lab-2026", "admin", "Ada Admin", "ada.admin@orbitline.test"),
    (2, "alice", "alice-lab-2026", "user", "Alice Rivera", "alice.rivera@orbitline.test"),
    (3, "bob", "bob-lab-2026", "user", "Bob Okafor", "bob.okafor@orbitline.test"),
]


def find_schema():
    for candidate in (HERE / "schema.sql", HERE.parent / "schema.sql"):
        if candidate.is_file():
            return candidate
    return None


def main():
    parser = argparse.ArgumentParser(description="Reset users.db with the seed accounts.")
    parser.add_argument("--db", default=str(HERE / "users.db"),
                        help="SQLite file to (re)create (default: users.db beside this script)")
    parser.add_argument("--passwords", choices=("plain", "hashed"), default="plain",
                        help="store passwords as plaintext (vulnerable build) or Werkzeug hashes (fixed build)")
    args = parser.parse_args()

    schema_path = find_schema()
    if schema_path is None:
        sys.exit(f"error: schema.sql not found in {HERE} or {HERE.parent}")

    if args.passwords == "hashed":
        rows = [(i, u, generate_password_hash(pw), r, d, e) for i, u, pw, r, d, e in SEED_USERS]
    else:
        rows = SEED_USERS

    conn = sqlite3.connect(args.db)
    try:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.executemany(
            "INSERT INTO users (id, username, password, role, display_name, email) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            rows,
        )
        conn.commit()
    finally:
        conn.close()

    print(f"Seeded {args.db} ({args.passwords} passwords):")
    for user_id, username, _pw, role, _name, _email in SEED_USERS:
        print(f"  {user_id}  {username:<6} {role}")
    if args.passwords == "plain":
        print("Note: passwords are stored as plaintext (intentional, lab-only).")


if __name__ == "__main__":
    main()
