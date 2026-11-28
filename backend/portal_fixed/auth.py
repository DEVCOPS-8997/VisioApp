"""authenticate(), quick_authenticate(), session helpers, login_required.

Owner: Tayyab (T5). Fixes F1 and F2 live here, each tagged with one comment.
"""

from functools import wraps

from flask import redirect, session
from werkzeug.security import check_password_hash, generate_password_hash

if __package__:
    from . import db
else:
    import db

# Hash checked when the username is unknown, so both paths cost one hash check (no username timing leak).
_DUMMY_HASH = generate_password_hash("orbitline-dummy-password")


def authenticate(username, password):
    """Return the matching user row, or None."""
    # FIX V1: parameterized lookup by username, then Werkzeug password-hash verification
    row = db.get_user_by_username(username)
    if row is None:
        check_password_hash(_DUMMY_HASH, password)
        return None
    try:
        ok = check_password_hash(row["password"], password)
    except ValueError:          # stored value isn't a Werkzeug hash (DB seeded with plain): fail closed
        ok = False
    return row if ok else None


def quick_authenticate(username, password):
    """Same check as /login: the route stays, the logic is authenticate()."""
    # FIX V2: delegates to authenticate(), so the password is always verified
    return authenticate(username, password)


def login_user(row):
    """Start a fresh session holding only user_id (session-fixation hygiene)."""
    session.clear()
    session["user_id"] = row["id"]


def current_user():
    """The signed-in user as a dict, or None. Reloaded from the DB on every call (BR-03)."""
    if "user_id" not in session:
        return None
    row = db.get_user_by_id(session["user_id"])
    if row is None:
        return None
    return {
        "id": row["id"],
        "username": row["username"],
        "role": row["role"],
        "display_name": row["display_name"],
    }


def login_required(view):
    """No valid session -> 302 /login (a stale session whose user is gone is cleared)."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        if current_user() is None:
            session.clear()
            return redirect("/login")
        return view(*args, **kwargs)
    return wrapped
