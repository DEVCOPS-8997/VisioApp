# Saif security and verification progress

Updated 2026-11-28. Saif’s defensive work is pushed at `7668af7`. The latest verification used the attached source snapshot of `tayyab/backend-database` at `18531a3`, plus Saif’s tests, validation, marker parser, and API fixtures. The test harness used SQLite databases created by the project’s seed script. The attached portal templates were used as supplied.

## Module status

| Module | State | Work and remaining gap |
| --- | --- | --- |
| S1 · Validation and markers | **Verified** | Per-field input validation and HTML marker parsing passed their unit tests. The portal integration tests confirmed the markers in the attached templates. |
| S2 · VisioScan checks | **Defensive regressions run locally** | All five local entry points now report observed portal behavior through the tool API. The broader competition vulnerability verdicts remain open. |
| S3 · Unit tests | **Verified for current coverage** | 16 passed for validation, HTML marker handling, and saved API fixtures, including password masking in the fixtures. Check-specific verdict coverage remains open with S2. |
| S4 · Portal integration | **Verified on the attached snapshot** | Five baseline tests and 12 fixed portal tests passed. Repeat on the eventual combined Git commit. |
| S5 · Evidence | **In progress** | Automated results are recorded here and earlier runs are in the evidence log. Browser captures of ordinary sign-in and access-denied flows remain pending. |
| S6 · Scripts | **Defensive review script verified** | The existing review ZIP passed the archive integrity check. Final competition packaging is pending. |

## Verification on `18531a3`

**35 tests passed with zero skips** after adding dashboard regression coverage on both builds. The earlier integrated run had 33 passes. Saif’s branch alone ran 16 unit tests and skipped the two portal suites because the fixed app is absent and the baseline app factory is a stub.

With the local checks copied into the integrated snapshot, the Run All API exercised both seeded portals over loopback. Five defensive regressions passed on the fixed build. Four passed on the baseline, where search decoded literal entity text. The dashboard, populated report, and JSON and CSV exports returned HTTP 200 for each build. These checks use fixed demo inputs. Each result records the outcome under `regression` and leaves the broader verdict `INCONCLUSIVE`. The existing Run All form requires a nonblank V1 username and V5 marker to dispatch those two checks. The verification used `absent-demo-user` and `VS26 demo`.

| Fixed portal control | Verified behavior |
| --- | --- |
| Login and password storage | Valid login reached the dashboard, invalid credentials stayed signed out, and the seed stored a verifiable hash. |
| Quick Login | The form submitted to `/quick-login`. Invalid credentials were rejected and valid credentials reached the dashboard. |
| Admin and profile access | The admin panel denied a standard user and admitted an admin. Profile access worked for the owner and admin. Other and missing profiles returned 403 for a standard user, and a missing profile returned 404 for an admin. |
| Search output | An ordinary query containing `&` displayed correctly and was escaped in the HTML source. |
| Session configuration | Debug was off, the app used the configured secret, and the login cookie carried HttpOnly and SameSite. |

The read-only VisioScan smoke test exercised `/`, `/report`, `/api/v1/results`, `/api/v1/export.json`, and `/api/v1/export.csv`. All returned HTTP 200 on loopback and sent `X-Content-Type-Options: nosniff`. An unapproved Host received HTTP 400. The smoke test used an empty result store. [Earlier evidence](../security/evidence/evidence.md)

## Test and script reference

| File or command | Purpose |
| --- | --- |
| `backend/pentest_tool/validation.py` and `backend/pentest_tool/markers.py` | Validate inputs and interpret portal HTML contract markers. |
| `tests/unit/` and `tests/integration/` | Run offline checks and defensive regressions against both Flask builds. |
| `python -m unittest discover -s tests -v` | Run the full suite from the combined source tree with the pinned dependencies installed. The attached backend’s tool modules use script-style imports. In PowerShell, set `$env:PYTHONPATH = (Resolve-Path backend/pentest_tool).Path` in the active Python environment before running the suite. |
| `python scripts/package_zip.py --team VisioApp` | Build the existing defensive review ZIP under `dist/` for internal handoff. |
| `python -m zipfile -t dist/VisioApp_DefensiveReview.zip` | Check the archive’s integrity. |

For the next verification, record the combined commit SHA, test totals, failures or skips, and any browser capture filenames. Use seeded demo accounts for captures and keep passwords and session cookies out of the images. [Overall progress](PROJECT_STATUS.md) · [Security plan](SECURITY_PLAN.md)
