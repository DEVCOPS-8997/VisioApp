# Security plan

Saif owns validation, response marker parsing, defensive tests, and evidence records. The portal controls come from section 4.4 of the project PRD.

## Fixed portal verification

| Control | Automated coverage | Review when the portal is available |
|---|---|---|
| F1 Login with parameterized queries and hashed passwords | Valid and invalid login, unknown name with an apostrophe, seeded hash verification | Confirm parameter binding at every DB query |
| F2 Shared password verification for both sign-in routes | Correct and incorrect passwords on `/quick-login` | Confirm both routes call the same authentication function |
| F3 Database-backed admin authorization | Standard user denied and seeded admin admitted, including with non-admin role metadata | Confirm the role is loaded from the database on each request |
| F4 Profile ownership | Owner and admin access, other standard user denied | Confirm the ownership check covers every profile lookup |
| F5 Output escaping | Plain-text search and ampersand escaping | Review search templates for automatic escaping |
| F6 Session configuration | Environment-provided secret, debug off, HttpOnly and SameSite cookie assertions | Confirm the app binds to loopback and uses a random secret if the environment variable is empty |

## Tool inputs and results

Validation applies per-form field allowlists, maximum lengths, and ID ranges. The search marker accepts plain text containing `VS26`. The marker parser interprets response HTML as structured data and treats duplicate recognized markers as ambiguous. Unit tests verify the saved API contract shape and password masking in its sample results.

Live checks of the documented timeout, redirect handling, request limits, and result rendering require the HTTP client and tool API, which are stubs on the current branch.

## Evidence handling

Record the build, test date, action, observed status, and expected behavior. Capture only synthetic account data. Crop browser captures to exclude cookie headers, password fields, and unrelated requests. Mask exported password fields as `***`. [Evidence records](../security/evidence/evidence.md)

## 6. Known limitations

The design uses loopback HTTP for the demo. Production HTTPS and Secure cookies are outside the competition scope. The tool design assumes one local operator.
