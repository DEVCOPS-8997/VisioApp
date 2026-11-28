# Evidence

## Team branch verification on 2026-11-28

Reviewed Tayyab’s `4dad2d5` and Ahmed’s `69b3d7d` in an isolated checkout. The backend application source at Tayyab’s tip matches `f7090d0`. The intervening backend changes include stored lab data and run results, which were excluded from the test copy. Flask exercised the actual route, template, and SQLite code using databases created by the project’s seed script.

| Run | Observed result |
|---|---|
| Published source with Saif’s existing tests | 33 tests ran. 18 passed, 5 failed, and 10 errored. The baseline pages lacked the build marker, so their five tests stopped at the HTML contract assertion. The fixed portal raised `TemplateNotFound` for pages because Ahmed’s branch has no `frontend/templates/portal_fixed/` directory. |
| Isolated integration preview | **33 passed with zero skips.** The preview used Ahmed’s templates with temporary contract markers, a corrected quick-login form action, and a copy under `frontend/templates/portal_fixed/`. These template edits are local to the preview. |
| Read-only VisioScan API and pages | `/`, `/report`, `/api/v1/results`, `/api/v1/export.json`, and `/api/v1/export.csv` returned 200 using the allowed loopback host and a fresh empty result store. An unapproved Host header received 400, and the dashboard, report, and results responses carried `X-Content-Type-Options: nosniff`. |

The fixed quick-login test now confirms the form submits to `/quick-login`. The profile tests expect 403 for a standard user regardless of whether the other profile exists, and verify 404 for an admin requesting a missing profile. This matches the backend’s authorization-before-lookup order.

| Fixed control | Observed in the isolated preview |
|---|---|
| F1 · Login and password storage | Correct credentials opened Alice’s dashboard and incorrect credentials stayed signed out. An ordinary username containing an apostrophe received 401. The seed stored a verifiable hash, and source review found a bound username query. |
| F2 · Quick login | The form targeted `/quick-login`. An incorrect password received 401 and the correct password opened Alice’s dashboard. Source review confirmed shared password verification. |
| F3 · Admin access | Alice received 403 and the real admin received 200. Source review confirmed the role is read from the database. |
| F4 · Profile access | Alice’s own profile loaded. Both another employee’s profile and a missing profile received 403 for Alice. The admin could open the other employee’s profile and received 404 for a missing profile. |
| F5 · Search output | The ordinary query containing `&` displayed correctly and the response source escaped it as `&amp;`. |
| F6 · Session settings | Debug was off, the configured secret was used, and the sign-in cookie carried HttpOnly and SameSite. Source review found a loopback-only entry point and a random fallback secret. |

For the next team run, Ahmed’s frontend needs the fixed template directory, the agreed portal markers, and the correct quick-login form target. The read-only dashboard routes were verified. Browser captures and full VisioScan run verification remain pending. The five check functions in the downloaded backend are stubs.

## Scaffold verification on 2026-11-28

Ran `python -m unittest discover -s tests -v` on Python 3.14.5 from `saif/security-testing-docs` at `9914982` with the local changes. **16 unit tests passed.** They cover input validation, response marker parsing, and the saved API contract fixtures. The new marker test confirms that repeated attributes keep the first build and username values, following HTML tokenization. [HTML Standard](https://html.spec.whatwg.org/multipage/parsing.html#attribute-name-state)

| Integration suite | Observed result | Local prerequisites |
|---|---|---|
| Baseline | Skipped in class setup. `backend/portal_vulnerable/app.py` raises `NotImplementedError` in `create_app()`. | Implement the app factory, routes, database and authentication helpers, and portal templates. |
| Fixed | Skipped in class setup. `backend/portal_fixed/app.py` is absent. | Provide the fixed application and its templates. |
| Both | No portal requests ran. | Implement `database/seeds/seed.py` and `database/schema.sql` to produce the temporary test database. Flask and Werkzeug are also missing from the tested Python environment. |

At the time of this run, the primary checkout and its cached refs pointed to `9914982`. The later isolated checkout supplied the team revisions recorded above.

The fixed search regression now rejects an unescaped copy of the ordinary search query in the response source. With synthetic HTML, the assertion accepted an escaped search result and rejected an unescaped result even when an escaped copy appeared elsewhere on the page. Portal execution is still pending.

## Pending portal verification

The expected results below come from the project contract. Before-and-after browser captures remain pending. The isolated run’s observed defensive results appear above. [Security plan](../../docs/SECURITY_PLAN.md)

| Finding and route | Before fix | Remediation | After fix |
|---|---|---|---|
| V1 SQL injection on `POST /login` | Pending | Parameterize lookup and verify a password hash | Pending. Valid login creates a session and incorrect credentials are denied |
| V2 Authentication bypass on `POST /quick-login` | Pending | Use the shared password verification function | Pending. Wrong password receives 401 and a valid password works |
| V3 Privilege escalation on `GET /admin` | Pending | Load the user's role from the database | Pending. Standard user receives 403 and the real admin can open the panel |
| V4 Broken profile access control on `GET /profile/<id>` | Pending | Require the profile owner or an admin | Pending. Another employee's profile receives 403 and authorized access works |
| V5 Reflected XSS on `GET /search` | Pending | Use HTML autoescaping for search text | Pending. A plain-text query containing an ampersand displays correctly and its HTML is escaped |

Run valid login, invalid login, and standard-user admin denial first on each available build. In DevTools Network, capture the status of a standard user's ordinary `GET /admin` request with headers and cookies out of view. Record the commit, build, date, observed status, and capture filename here. [Before captures](before/README.md), [after captures](after/README.md)
