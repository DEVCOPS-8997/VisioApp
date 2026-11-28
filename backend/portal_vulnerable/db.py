"""SQLite helpers: get_db(), close_db(), query helpers (sqlite3.Row).

Owner: Tayyab (T2).

One read-only connection per request (D1/D2): routes never write, so the
connection is opened with `mode=ro`. Every helper here is parameterized;
the deliberate V1 flaw lives in auth.py, not in this module.
"""

import sqlite3
from pathlib import Path

from flask import current_app, g


def get_db():
    """Return this request's read-only connection, opening it on first use."""
    if "db" not in g:
        path = Path(current_app.config["DATABASE"]).resolve()
        if not path.is_file():
            raise RuntimeError(
                f"Portal database not found at {path}. Seed it first: "
                f"python database/seeds/seed.py --db {path} --passwords plain"
            )
        # as_uri() percent-encodes '#', '?' and spaces, so mode=ro can never be dropped by an odd path.
        conn = sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True)
        conn.execute("PRAGMA query_only = ON")
        conn.setlimit(sqlite3.SQLITE_LIMIT_ATTACHED, 0)   # no ATTACH: can't create or write other DB files
        conn.row_factory = sqlite3.Row
        g.db = conn
    return g.db


def close_db(_error=None):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def query_one(sql, args=()):
    return get_db().execute(sql, args).fetchone()


def query_all(sql, args=()):
    return get_db().execute(sql, args).fetchall()


def get_user_by_id(user_id):
    return query_one("SELECT * FROM users WHERE id = ?", (user_id,))


def get_user_by_username(username):
    return query_one("SELECT * FROM users WHERE username = ?", (username,))
