"""Contract tests for HTML markers using inert response fixtures."""

import unittest

from backend.pentest_tool.markers import PageMarkers, ProfileMarker, SessionMarker, parse_markers


class TestMarkers(unittest.TestCase):
    def test_build_session_and_admin_markers(self):
        page = parse_markers(
            """<head><meta content='fixed' name='portal-build' /></head>
               <div data-role="admin" id="session-marker" data-user="ada">LOGGED-IN</div>
               <div id="admin-marker"><strong>ADMIN-PANEL-OK</strong></div>"""
        )
        self.assertEqual(page.build, "fixed")
        self.assertEqual(page.session, SessionMarker("ada", "admin"))
        self.assertTrue(page.admin)

    def test_denial_and_login_error_require_the_expected_text(self):
        page = parse_markers(
            '<div id="access-denied">ACCESS-DENIED</div>'
            '<p id="login-error" role="alert">Invalid username or password</p>'
        )
        self.assertTrue(page.access_denied)
        self.assertTrue(page.login_error)
        self.assertFalse(parse_markers('<div id="access-denied">Please wait</div>').access_denied)

    def test_repeated_attributes_keep_the_first_value(self):
        page = parse_markers(
            '<head><meta name="portal-build" content="fixed" content="vulnerable"></head>'
            '<div id="session-marker" data-user="alice" data-user="bob" '
            'data-role="user">LOGGED-IN</div>'
        )
        self.assertEqual(page.build, "fixed")
        self.assertEqual(page.session, SessionMarker("alice", "user"))

    def test_profile_uses_only_spans_inside_the_profile_section(self):
        page = parse_markers(
            """<span class="profile-email">outside@example.test</span>
               <section id="profile" data-user-id="2">
                 <div><span class="profile-name">Alice &amp; Co</span></div>
                 <span class="muted profile-email">alice@example.test</span>
               </section>"""
        )
        self.assertEqual(page.profile, ProfileMarker(2, "Alice & Co", "alice@example.test"))

    def test_search_echo_decodes_entities_and_keeps_adjacent_text_out(self):
        page = parse_markers(
            '<div id="search-echo">VS26 R&amp;D</div><p>Other content</p>'
        )
        self.assertEqual(page.search_echo, "VS26 R&D")
        self.assertEqual(parse_markers('<div id="search-echo"></div>').search_echo, "")

    def test_comments_templates_and_escaped_markers_are_inert(self):
        page = parse_markers(
            """<!-- <meta name="portal-build" content="fixed"> -->
               <template><p id="login-error">Invalid username or password</p></template>
               &lt;div id="admin-marker"&gt;ADMIN-PANEL-OK&lt;/div&gt;"""
        )
        self.assertEqual(page, PageMarkers())

    def test_ambiguous_or_incomplete_markers_are_ignored(self):
        page = parse_markers(
            """<meta name="portal-build" content="vulnerable">
               <meta name="portal-build" content="fixed">
               <div id="admin-marker">ADMIN-PANEL-OK</div>
               <div id="admin-marker">ADMIN-PANEL-OK</div>
               <div id="session-marker" data-role="user">LOGGED-IN</div>
               <section id="profile" data-user-id="unknown"></section>
               <div id="search-echo">unfinished"""
        )
        self.assertEqual(page, PageMarkers())
