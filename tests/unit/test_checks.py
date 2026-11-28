"""Check the saved tool API fixtures for shape and password redaction."""

import json
from pathlib import Path
import unittest

from backend.pentest_tool.results import Result
from backend.pentest_tool.validation import FIELDS


ROOT = Path(__file__).resolve().parents[2]


class TestResultFixtures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        contract = ROOT / "contracts" / "tool-api.mock.json"
        cls.fixtures = json.loads(contract.read_text(encoding="utf-8"))

    def test_configuration_fields_agree_with_validation_rules(self):
        definitions = self.fixtures["config"]["data"]["tests"]
        self.assertEqual({definition["id"] for definition in definitions}, set(FIELDS))
        for definition in definitions:
            with self.subTest(test_id=definition["id"]):
                rules = FIELDS[definition["id"]]
                self.assertEqual({field["name"] for field in definition["fields"]}, set(rules))
                for field in definition["fields"]:
                    rule = rules[field["name"]]
                    self.assertEqual(field["default"], rule.default)
                    self.assertEqual(field["required"], rule.required)
                    self.assertEqual(field.get("max_length"), rule.max_length)
                    if field["type"] == "number":
                        self.assertEqual((field["min"], field["max"]), (1, 9999))

    def test_sample_results_use_result_shape_and_mask_passwords(self):
        definitions = {
            definition["id"]: definition["fields"]
            for definition in self.fixtures["config"]["data"]["tests"]
        }
        for item in self.fixtures["results"]["data"]["results"]:
            with self.subTest(result_id=item["result_id"]):
                self.assertEqual(set(item), set(Result.__dataclass_fields__))
                result = Result(**item)
                self.assertLessEqual(len(result.evidence["snippet"]), 300)
                self.assertLessEqual(result.request_count, 8)
                for field in definitions[result.test_id]:
                    if field["type"] == "password":
                        self.assertEqual(result.inputs[field["name"]], "***")
