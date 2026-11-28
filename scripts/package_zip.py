"""Package the defensive review files for handoff."""

import argparse
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
REVIEW_FILES = (
    "requirements.txt",
    "backend/pentest_tool/markers.py",
    "backend/pentest_tool/results.py",
    "backend/pentest_tool/validation.py",
    "contracts/tool-api.mock.json",
    "docs/SECURITY_PLAN.md",
    "security/evidence/evidence.md",
    "security/evidence/before/README.md",
    "security/evidence/after/README.md",
    "tests/__init__.py",
    "tests/integration/__init__.py",
    "tests/integration/portal_case.py",
    "tests/integration/test_portal_fixed.py",
    "tests/integration/test_portal_vulnerable.py",
    "tests/unit/__init__.py",
    "tests/unit/test_checks.py",
    "tests/unit/test_markers.py",
    "tests/unit/test_validation.py",
)
REVIEW_README = """# VisioApp defensive review

Run the offline unit tests from this directory with Python 3.12 or later.

```sh
python -m unittest discover -s tests/unit -v
```

The integration tests need the portal implementations, templates, and seed
script in the VisioApp repository. Run `python -m unittest discover -s tests -v`
from that repository once those pieces are available.

See [Security plan](docs/SECURITY_PLAN.md) for control coverage and
[Evidence](security/evidence/evidence.md) for the status of browser verification.
"""


def package_review(team):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", team):
        raise ValueError("Use 1 to 64 letters, digits, dashes or underscores for the team ID.")

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    destination = output / f"{team}_DefensiveReview.zip"
    with NamedTemporaryFile(dir=output, suffix=".zip", delete=False) as handle:
        temporary_path = Path(handle.name)
    try:
        with ZipFile(temporary_path, "w", compression=ZIP_DEFLATED) as archive:
            archive.writestr("README.md", REVIEW_README)
            for name in REVIEW_FILES:
                source = (ROOT / name).resolve(strict=True)
                if not source.is_relative_to(ROOT):
                    raise ValueError(f"Review file resolves outside the repository: {name}")
                archive.write(source, name)
        temporary_path.replace(destination)
    finally:
        temporary_path.unlink(missing_ok=True)
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--team", required=True, help="Team identifier for the archive name")
    arguments = parser.parse_args()
    try:
        destination = package_review(arguments.team)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(destination.relative_to(ROOT))


if __name__ == "__main__":
    main()
