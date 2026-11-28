"""The 8 portal routes (API_SPECIFICATION §2): /, /login, /quick-login, /dashboard, /admin, /profile/<id>, /search, /logout.

Owner: Tayyab (T2). Routes only read from the DB; only seed.py writes.
"""

from flask import Blueprint, abort, redirect, render_template, request, session

if __package__:
    from . import auth, db
else:
    import auth
    import db

bp = Blueprint("portal", __name__)

MAX_USERNAME = 64
MAX_PASSWORD = 128
MAX_QUERY = 200


def _handle_login(template, check):
    """Shared GET/POST logic for /login and /quick-login."""
    if request.method == "GET":
        return render_template(template, error=False)
    username = request.form.get("username", "")
    password = request.form.get("password", "")
    row = None
    if len(username) <= MAX_USERNAME and len(password) <= MAX_PASSWORD:
        row = check(username, password)
    if row is None:
        return render_template(template, error=True), 401
    auth.login_user(row)
    return redirect("/dashboard")


# P-01
@bp.route("/")
def index():
    return redirect("/dashboard" if "user_id" in session else "/login")


# P-02
@bp.route("/login", methods=["GET", "POST"])
def login():
    return _handle_login("login.html", auth.authenticate)


# P-03
@bp.route("/quick-login", methods=["GET", "POST"])
def quick_login():
    return _handle_login("quick_login.html", auth.quick_authenticate)


# P-08
@bp.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return redirect("/login")


# P-04
@bp.route("/dashboard")
@auth.login_required
def dashboard():
    return render_template("dashboard.html")


# P-05
@bp.route("/admin")
@auth.login_required
def admin():
    # FIX V3: role comes only from the DB row for the session's user_id; the URL role is ignored
    role = auth.current_user()["role"]
    if role != "admin":
        abort(403)
    return render_template("admin.html")


# P-06
@bp.route("/profile/<int:user_id>")
@auth.login_required
def profile(user_id):
    # FIX V4: owner or DB admin only, checked before the lookup so non-owners can't probe which ids exist
    viewer = auth.current_user()
    if viewer["id"] != user_id and viewer["role"] != "admin":
        abort(403)
    row = db.get_user_by_id(user_id)
    if row is None:
        abort(404)
    return render_template(
        "profile.html",
        profile={"id": row["id"], "display_name": row["display_name"], "email": row["email"]},
    )


# P-07
@bp.route("/search")
def search():
    q = request.args.get("q", "")[:MAX_QUERY]
    # FIX V5: plain str passed, so Jinja autoescapes the reflected query
    return render_template("search.html", q=q)
