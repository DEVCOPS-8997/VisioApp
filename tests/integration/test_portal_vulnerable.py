"""Verify normal portal behavior on the competition's baseline build."""

import unittest

from tests.integration.portal_case import PortalTests


class TestPortalBaseline(PortalTests, unittest.TestCase):
    build = "vulnerable"
    password_mode = "plain"
