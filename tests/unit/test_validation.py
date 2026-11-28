"""Unit tests for form normalization and field errors."""

import unittest

from backend.pentest_tool.validation import ValidationError, validate


class TestValidation(unittest.TestCase):
    def test_defaults_and_trimming(self):
        self.assertEqual(validate("V2", {}), {"username": "alice", "password": ""})
        cleaned = validate("V4", {"username": " alice ", "own_id": " 42 "})
        self.assertEqual(cleaned["username"], "alice")
        self.assertEqual(cleaned["own_id"], 42)
        self.assertEqual(cleaned["target_id"], 3)

    def test_optional_password_and_text_limits(self):
        cleaned = validate("V1", {"test_username": "a" * 64})
        self.assertEqual(cleaned["test_password"], "")
        cleaned = validate("V1", {"test_username": "alice", "test_password": "a" * 128})
        self.assertEqual(len(cleaned["test_password"]), 128)
        self.assert_errors("V1", {"test_username": "a" * 65, "test_password": "a" * 129},
                           "test_username", "test_password")

    def test_unknown_fields_and_validation_errors_are_reported_together(self):
        self.assert_errors("V1", {"test_username": "  ", "extra": "value"},
                           "test_username", "extra")
        self.assert_errors("V2", {"username": 123}, "username")
        self.assert_errors("V2", [], "inputs")
        self.assert_errors("V2", {"username": "ali\x00ce"}, "username")

    def test_profile_id_accepts_only_bounded_integers(self):
        cleaned = validate("V4", {"own_id": 1, "target_id": 9999})
        self.assertEqual((cleaned["own_id"], cleaned["target_id"]), (1, 9999))
        for value in (True, 0, 10000, 2.0, "2.0", "1e2", "١", "9" * 5000):
            with self.subTest(value=repr(value)[:30]):
                self.assert_errors("V4", {"target_id": value}, "target_id")

    def test_role_value_is_lowercase_and_bounded(self):
        self.assertEqual(validate("V3", {"role_value": " user "})["role_value"], "user")
        for value in ("USER", "user_1", "u" * 21):
            with self.subTest(value=value):
                self.assert_errors("V3", {"role_value": value}, "role_value")

    def test_search_accepts_only_plain_text_markers_with_the_required_token(self):
        marker = "VS26 Research & Development"
        self.assertEqual(validate("V5", {"marker": marker}), {"marker": marker})
        for value in ("", "vs26", "sample text", "VS26 <>", "VS26 FETCH", "VS26 " + "a" * 116):
            with self.subTest(value=value):
                self.assert_errors("V5", {"marker": value}, "marker")

    def test_unknown_test_ids_are_distinct_from_invalid_fields(self):
        with self.assertRaises(KeyError):
            validate("missing", {})

    def assert_errors(self, test_id, inputs, *fields):
        with self.assertRaises(ValidationError) as caught:
            validate(test_id, inputs)
        self.assertEqual(caught.exception.code, "VALIDATION_ERROR")
        self.assertEqual(set(caught.exception.fields), set(fields))
