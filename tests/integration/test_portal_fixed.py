"""Verify legitimate use and defensive behavior on the fixed portal."""

from contextlib import closing
from html import escape
from http.cookies import SimpleCookie
import sqlite3
import unittest

from tests.integration.portal_case import ADMIN_PASSWORD, ALICE_PASSWORD, PortalTests


class TestPortalFixed(PortalTests, unittest.TestCase):
    build = "fixed"
    password_mode = "hashed"

    def test_quick_login_requires_a_valid_password(self):
        form = self.client.get("/quick-login")
        self.assert_page(form, 200)
        self.assertIn('action="/quick-login"', form.get_data(as_text=True))
        failed = self.login("alice", "incorrect-test-password", "/quick-login")
        self.assertTrue(self.assert_page(failed, 401).login_error)
        self.assert_redirect(self.client.get("/dashboard"), "/login")
        self.assert_redirect(self.login("alice", ALICE_PASSWORD, "/quick-login"), "/dashboard")
        self.assertEqual(self.assert_page(self.client.get("/dashboard"), 200).session.username, "alice")

    def test_standard_user_is_denied_another_users_profile(self):
        self.assert_redirect(self.login("alice", ALICE_PASSWORD), "/dashboard")
        for profile_id in (3, 9999):
            with self.subTest(profile_id=profile_id):
                page = self.assert_page(self.client.get(f"/profile/{profile_id}"), 403)
                self.assertTrue(page.access_denied)
                self.assertIsNone(page.profile)

    def test_normal_login_handles_an_apostrophe_in_an_unknown_username(self):
        response = self.login("O'Neil", "incorrect-test-password")
        self.assertTrue(self.assert_page(response, 401).login_error)
        self.assert_redirect(self.client.get("/dashboard"), "/login")

    def test_admin_access_uses_the_role_from_the_account(self):
        self.assert_redirect(self.login("admin", ADMIN_PASSWORD), "/dashboard")
        response = self.client.get("/admin", query_string={"role": "user"})
        self.assertTrue(self.assert_page(response, 200).admin)

    def test_search_escapes_ampersands_without_changing_displayed_text(self):
        query = "VS26 Research & Development"
        response = self.client.get("/search", query_string={"q": query})
        self.assertEqual(self.assert_page(response, 200).search_echo, query)
        source = response.get_data(as_text=True)
        self.assertIn(escape(query), source)
        self.assertNotIn(query, source)

    def test_seeded_password_uses_a_verifiable_hash(self):
        from werkzeug.security import check_password_hash

        with closing(sqlite3.connect(self.database)) as connection:
            stored_password, = connection.execute(
                "SELECT password FROM users WHERE username = ?", ("alice",),
            ).fetchone()
        self.assertTrue(check_password_hash(stored_password, ALICE_PASSWORD))

    def test_debug_is_off_and_session_cookie_is_httponly(self):
        self.assertFalse(self.app.debug)
        self.assertEqual(self.app.secret_key, "integration-test-only-key")
        response = self.login("alice", ALICE_PASSWORD)
        self.assert_redirect(response, "/dashboard")
        cookies = SimpleCookie()
        for header in response.headers.getlist("Set-Cookie"):
            cookies.load(header)
        session_cookie = cookies.get(self.app.config["SESSION_COOKIE_NAME"])
        self.assertIsNotNone(session_cookie)
        self.assertTrue(session_cookie["httponly"])
        self.assertIn(session_cookie["samesite"].lower(), {"lax", "strict"})
