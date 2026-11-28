"""Shared setup and legitimate-use assertions for the two portal builds."""

import importlib
import os
from pathlib import Path
import subprocess
import sys
from tempfile import NamedTemporaryFile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

from backend.pentest_tool.checks import REGISTRY
from backend.pentest_tool.markers import SessionMarker, parse_markers


ROOT = Path(__file__).resolve().parents[2]
ALICE_PASSWORD = "alice-lab-2026"
ADMIN_PASSWORD = "admin-lab-2026"


class PortalTests:
    @classmethod
    def setUpClass(cls):
        module_name = f"backend.portal_{cls.build}.app"
        try:
            module = importlib.import_module(module_name)
        except ModuleNotFoundError as error:
            if error.name in {module_name, f"backend.portal_{cls.build}"}:
                raise unittest.SkipTest(f"The {cls.build} portal is absent.") from error
            raise

        test_output = ROOT / "test-results"
        test_output.mkdir(exist_ok=True)
        with NamedTemporaryFile(prefix="portal-", suffix=".db", dir=test_output, delete=False) as temp:
            cls.database = Path(temp.name)
        cls.addClassCleanup(cls.database.unlink, missing_ok=True)
        with patch.dict(os.environ, {
            "PORTAL_DB": str(cls.database),
            "PORTAL_SECRET_KEY": "integration-test-only-key",
        }):
            try:
                cls.app = module.create_app()
            except NotImplementedError as error:
                raise unittest.SkipTest(f"The {cls.build} app factory is a stub.") from error

        subprocess.run(
            [
                sys.executable, str(ROOT / "database" / "seeds" / "seed.py"),
                "--db", str(cls.database), "--passwords", cls.password_mode,
            ],
            cwd=ROOT, check=True, capture_output=True, text=True, timeout=30,
        )
        cls.app.config["TESTING"] = True

    def setUp(self):
        self.client = self.app.test_client()

    def test_signed_out_navigation(self):
        for path in ("/", "/dashboard", "/admin", "/profile/2"):
            with self.subTest(path=path):
                self.assert_redirect(self.client.get(path), "/login")
        self.assert_page(self.client.get("/login"), 200)
        self.assert_page(self.client.get("/quick-login"), 200)

    def test_normal_login_failed_login_and_logout(self):
        response = self.login("alice", "incorrect-test-password")
        self.assertTrue(self.assert_page(response, 401).login_error)
        self.assert_redirect(self.client.get("/dashboard"), "/login")

        self.assert_redirect(self.login("alice", ALICE_PASSWORD), "/dashboard")
        self.assertEqual(
            self.assert_page(self.client.get("/dashboard"), 200).session,
            SessionMarker("alice", "user"),
        )
        self.assert_redirect(self.client.get("/"), "/dashboard")

        self.assert_redirect(self.client.post("/logout"), "/login")
        self.assert_redirect(self.client.get("/dashboard"), "/login")

    def test_standard_user_own_profile_and_admin_denial(self):
        self.assert_redirect(self.login("alice", ALICE_PASSWORD), "/dashboard")
        self.assertTrue(self.assert_page(self.client.get("/admin"), 403).access_denied)
        profile = self.assert_page(self.client.get("/profile/2"), 200).profile
        self.assertIsNotNone(profile)
        self.assertEqual(profile.user_id, 2)
        self.assertEqual(profile.name, "Alice Rivera")
        self.assertEqual(profile.email, "alice.rivera@orbitline.test")

    def test_admin_can_open_panel_and_employee_profile(self):
        self.assert_redirect(self.login("admin", ADMIN_PASSWORD), "/dashboard")
        self.assertTrue(self.assert_page(self.client.get("/admin"), 200).admin)
        profile = self.assert_page(self.client.get("/profile/3"), 200).profile
        self.assertIsNotNone(profile)
        self.assertEqual(profile.user_id, 3)
        self.assert_page(self.client.get("/profile/9999"), 404)

    def test_public_search_shows_plain_text(self):
        query = "VS26-plain-text"
        response = self.client.get("/search", query_string={"q": query})
        self.assertEqual(self.assert_page(response, 200).search_echo, query)

    def test_dashboard_regressions_on_seeded_portal(self):
        app = self.app

        class PortalClient:
            def __init__(self):
                self.session = app.test_client()

            def get(self, path, params=None):
                return self.wrap(self.session.get(path, query_string=params))

            def post(self, path, data=None):
                return self.wrap(self.session.post(path, data=data))

            @staticmethod
            def wrap(response):
                return SimpleNamespace(status_code=response.status_code, headers=response.headers,
                                       text=response.get_data(as_text=True))

        for test_id, run in REGISTRY.items():
            with self.subTest(test_id=test_id):
                result = run({}, PortalClient)
                self.assertEqual(result["status"], "INCONCLUSIVE")
                self.assertEqual(result["regression"]["passed"], test_id != "V5" or self.build == "fixed",
                                 result["observed"])

    def login(self, username, password, path="/login"):
        return self.client.post(path, data={"username": username, "password": password})

    def assert_page(self, response, status):
        self.assertEqual(response.status_code, status)
        markers = parse_markers(response.get_data(as_text=True))
        self.assertEqual(markers.build, self.build)
        return markers

    def assert_redirect(self, response, location):
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.headers.get("Location"), location)
