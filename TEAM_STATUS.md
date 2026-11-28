# TEAM_STATUS.md: how much of each member's work is done

Updated 2026-11-28. Checked against [the team plan §3](docs/TEAM_AND_DEVELOPMENT_PLAN.md#3-modules) (each module's "done when" line). These are **our own test runs**, not a copy of anyone's status report.

| Branch | Tip checked |
|---|---|
| `tayyab/backend-database` | `18531a3` |
| `ahmed/frontend` | `69b3d7d` (docs only since `820295f`) |
| `saif/security-testing-docs` | `7668af7` |
| `main` | `9914982` (scaffold) |

**Combined test run** (our branch + Saif's branch merged in a separate working copy, `D:\Projects\VisioApp-verify`, no conflicts):
- **Saif's suite:** 33/33 pass. Since our `results.py` import fix, it also runs without `PYTHONPATH`.
- **Our checks:**
  - Portal E2E: 36 checks.
  - Tool E2E against real portals.
  - Verifier #4's portal, tool and report checks.
  - A new check of Saif's parser and validator against real pages.

  All pass, except one regression: the V5 marker rule (S1 below).

## Summary

| Member | Area | Done | One-line state |
|---|---|---|---|
| **Tayyab** | Backend, database, integration (T1–T6) | **~90%** | Everything built and verified. Left: merge Saif's branch, real Run All verdicts (needs S2), PR to `main` |
| **Ahmed** | Frontend (A1–A5) | **~95% of the modules** (about 60% of it by Ahmed, the rest completed by Tayyab) | All pages, markers, scan controls and the report work. Left: an accessibility pass on the integrated release |
| **Saif** | Security testing, docs, submission (S1–S6) | **~30%** | Validation, marker parser and tests are good. **The five check modules (S2) are still empty**, no before/after evidence, and the ZIP script builds the wrong package |

## Tayyab: T1–T6

| Module | Done when (team plan) | State | Evidence |
|---|---|---|---|
| T1 Database | Seed creates admin, alice, bob, plain or hashed | ✅ 100% | verifier #1 PASS; Saif's hash test passes |
| T2 Vulnerable portal | 8 routes, V1–V5 tagged | ✅ 100% | verifiers #1, #2; V1–V5 demonstrated in E2E |
| T3 Tool core | `LabClient` 3 s / no redirects / counter, `Result` | ✅ 100% | verifier #2 |
| T4 Tool API + export | `/api/v1/*`, run lock, JSON/CSV | ✅ 100% | verifier #2; works with Saif's validator |
| T5 Fixed portal | F1–F6, `# FIX V<n>` | ✅ 100% | verifier #3; Saif's 12 fixed-portal tests pass |
| T6 Integration | Run All end to end on both builds | 🟡 ~70% | Frontend integrated (verifier #4). **Left:** merge Saif's branch, real verdicts once S2 exists, PR to `main` |

## Ahmed: A1–A5

| Module | Done when | State | Who |
|---|---|---|---|
| A1 Portal layout | Banner, `<meta portal-build>`, nav | ✅ | Layout and nav by Ahmed; banner and meta added by Tayyab |
| A2 Portal pages | Every page has its exact §3 markers | ✅ | Pages by Ahmed. Markers, quick-login form, and removing the access/escape checks that hid V3–V5 done by Tayyab |
| A3 Tool dashboard | Forms from config, Run / Run All, `textContent`, exports | ✅ | Dashboard, filters, chart by Ahmed. Run forms, Run All, server exports, clear by Tayyab |
| A4 Report | Vulnerable vs Fixed columns, print | ✅ | Layout and print by Ahmed. Masked inputs and evidence by Tayyab |
| A5 Accessibility | Labels, text status, keyboard | 🟡 | Done in Ahmed's pages; a full pass on the integrated release is still open |

Ahmed's own `frontend/STATUS.md` (at `69b3d7d`) still lists markers, scan controls and report evidence as missing. Those were finished on Tayyab's branch (see [INTEGRATION_PROGRESS.md](INTEGRATION_PROGRESS.md)).

## Saif: S1–S6

| Module | Done when (team plan) | State | What we found |
|---|---|---|---|
| S1 Validation + markers | Allowlists, limits, V5 rules, marker extraction | 🟡 ~85% | Works with our API. Field errors, `V3.role_value`-style keys and Q-E all behave. Parser reads every marker on real pages from both builds. **Bug:** the V5 marker only allows `A-Z a-z 0-9 space & ' _ . -`, so `<b>VS26</b>` is rejected. The brief (§7) needs "a harmless, locally defined **markup** marker", and API_SPEC §5 bans only `http`, `//`, `cookie` and similar words, not `<` `>`. As it stands, V5 can't show the browser treating input as markup. **Note:** `parse_markers().search_echo` decodes entities, so raw `R&D` and escaped `R&amp;D` give the same text. The V5 check must compare the raw response body |
| S2 Check modules | V1–V5: baseline → attempt → regression + decision rules | ❌ 0% | `checks/v1…v5` are still stubs (`NotImplementedError`). Every tool run returns ERROR "Check module not implemented yet." **This is the biggest gap in the project** (rubric: 20 marks for the modules, plus most of the 15 evidence marks) |
| S3 Unit tests | Decision rules pass on saved sample responses | 🟡 ~40% | 16 good tests for validation, markers and the mock JSON. `test_checks.py` checks the mock file's shape, **not** any decision rule, because there are no checks to test |
| S4 Integration tests | Positive paths pass; flaws **present** in vulnerable, **blocked** in fixed | 🟡 ~50% | Positive paths: yes, both builds. **Flaws present in vulnerable: not tested at all.** Flaws blocked in fixed: only partly. V2 and V4 are covered. V1 is tested only with an apostrophe name, not an injection. V3 is tested only as admin with `role=user`, not alice with `role=admin`. V5 is tested only with `&`, not markup |
| S5 Evidence | 5 before/after records, manual confirmation, DevTools capture | ❌ ~10% | `security/evidence/evidence.md` has the table, but every row says "Pending". No screenshots and no DevTools capture. It also describes Ahmed's branch as missing markers and templates (stale since `a0d6102`) |
| S6 Docs + submission | Judge README and `TeamID_WebSecurity.zip` | 🟡 ~30% | `package_zip.py` builds `<team>_DefensiveReview.zip` (tests and docs only). The brief needs `TeamID_WebSecurity.zip` with `vulnerable_app/`, `fixed_app/`, `pentest_tool/`, `evidence/`, `requirements.txt`, `README.md`. The README still says the tool's app factory isn't implemented, and has no test inputs or known limitations |

### About the status files ChatGPT made for Saif

`PROJECT_STATUS.md` and `SAIF_PROGRESS.md` are **not on any GitHub branch**. Their test numbers are right (33 pass). They overstate two things:
- **S4 "Verified":** the tests never check that a flaw exists in the vulnerable build.
- **S1 "Verified":** the V5 marker rule blocks the markup the brief asks for.

## What to tell each person

- **Saif:**
  1. Write `checks/v1…v5` (API_SPEC §5 table).
  2. Allow `<` `>` in the V5 marker, keeping the banned-word list.
  3. Add vulnerable-build attack tests and the missing fixed-build ones (V1 injection, V3 alice + `role=admin`, V5 markup).
  4. Run Run All on both builds and record before/after evidence with screenshots and one DevTools capture.
  5. Fix `package_zip.py` to the brief's layout.
  6. Update the README.
- **Ahmed:** do the accessibility pass on `tayyab/backend-database` (that's where the finished frontend is). Update `frontend/STATUS.md`.
- **Tayyab:** merge Saif's branch into ours (tested, no conflicts). When the checks land, run M3 (5 × VULNERABLE) and M5 (5 × NOT VULNERABLE), then open the PR to `main`.
