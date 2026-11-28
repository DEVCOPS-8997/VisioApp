"""authenticate(), quick_authenticate(), session helpers, login_required.

Owner: Tayyab (T2). Deliberate flaws V1 and V2 live here, each tagged with one comment.
"""

import sqlite3
from functools import wraps

from flask import redirect, session

if __package__:
    from . import db
else:
    import db


def authenticate(username, password):
    """Return the matching user row, or None. Any SQLite error counts as a failed login (D3)."""
    # INTENTIONAL-VULN V1: SQL built from user input by string formatting
    sql = f"SELECT * FROM users WHERE username = '{username}' AND password = '{password}'"
    try:
        return db.query_one(sql)
    except sqlite3.Error:
        return None


def quick_authenticate(username, password):
    """Return the user row if the username exists (parameterized lookup, D4)."""
    # INTENTIONAL-VULN V2: password is never verified
    return db.get_user_by_username(username)


def login_user(row):
    """Start a fresh session for this user (D5: the vulnerable build trusts the session)."""
    session.clear()
    session["user_id"] = row["id"]
    session["username"] = row["username"]
    session["role"] = row["role"]


def current_user():
    """The signed-in user as a dict, or None."""
    if "user_id" not in session:
        return None
    row = db.get_user_by_id(session["user_id"])
    if row is None:
        return None
    return {
        "id": session["user_id"],
        "username": session.get("username"),
        "role": session.get("role"),
        "display_name": row["display_name"],
    }


def login_required(view):
    """No session -> 302 /login."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if "user_id" not in session:
            return redirect("/login")
        return view(*args, **kwargs)
    return wrapped
