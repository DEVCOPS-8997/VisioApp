"""Fixed Orbitline portal: create_app(), template/static path resolution, runs on 127.0.0.1:5000.

Owner: Tayyab (T5).

Run from the repo root:  python backend/portal_fixed/app.py
Imported as a package (backend.portal_fixed.app) it uses relative imports; run as a
script (repo or ZIP layout) it imports sibling modules by plain name.
"""

import os
import secrets
import sys
from pathlib import Path

from flask import Flask, render_template

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
TEMPLATES = HERE / "templates" if (HERE / "templates").is_dir() else REPO / "frontend/templates/portal_fixed"
STATIC = HERE / "static" if (HERE / "static").is_dir() else REPO / "frontend/static/portal"

if __package__:
    # Imported as a package (e.g. backend.portal_vulnerable.app in tests): relative imports keep each
    # build's db/auth/routes separate, so the vulnerable and fixed builds never share modules.
    from . import auth, db
    from .routes import bp
else:
    # Run as a script (repo or ZIP layout): sibling modules are imported by plain name.
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    import auth  # noqa: E402
    import db  # noqa: E402
    from routes import bp  # noqa: E402

BUILD = "fixed"

ERROR_MESSAGES = {
    403: "Access denied.",
    404: "Page not found.",
    500: "Something went wrong.",
}


def _safe_current_user():
    """auth.current_user(), or None while auth.py is still a stub (T2.3)."""
    try:
        return auth.current_user()
    except NotImplementedError:
        return None


def _error_page(code):
    def handler(_error):
        return render_template("error.html", code=code, message=ERROR_MESSAGES[code]), code
    return handler


def create_app(test_config=None):
    app = Flask(__name__, template_folder=str(TEMPLATES), static_folder=str(STATIC))
    app.config.from_mapping(
        # Secret key from the environment, else a random per-start key (never hard-coded).
        SECRET_KEY=os.environ.get("PORTAL_SECRET_KEY") or secrets.token_hex(32),
        DATABASE=os.environ.get("PORTAL_DB") or str(HERE / "users.db"),
        BUILD=BUILD,
        # Hardened session cookie: no JS access, not sent on cross-site requests.
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        # No HTTPS on 127.0.0.1, so Secure cannot be set (SECURITY_PLAN §6).
        SESSION_COOKIE_SECURE=False,
    )
    if test_config:
        app.config.update(test_config)

    app.teardown_appcontext(db.close_db)
    app.register_blueprint(bp)

    @app.context_processor
    def inject_globals():
        return {"build": app.config["BUILD"], "user": _safe_current_user()}

    @app.after_request
    def security_headers(response):
        # Security headers on every response.
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Content-Security-Policy"] = "default-src 'self'"
        return response

    for code in (403, 404, 500):
        app.register_error_handler(code, _error_page(code))

    return app


if __name__ == "__main__":
    create_app().run(host="127.0.0.1", port=5000, debug=False)
