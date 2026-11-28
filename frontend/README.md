# Frontend integration

The application factories can use the template and static paths described in the
[project blueprint](../docs/PROJECT_BLUEPRINT.md#21-template-and-static-path-resolution).
The portal uses `templates/portal_vulnerable/` and `static/portal/`. VisioScan
uses `templates/tool/` and `static/tool/`. Both use Flask's `static` endpoint.

## Orbitline portal

- Pass `current_user` (or `user`, as the fixed portal does) as a user row or
  mapping, or `None` for a guest. The templates use `id`, `username`,
  `display_name`, `role`, and optional `email`. Pass the authorized profile
  separately as `profile`, including `id`, `display_name`, and `email`.
- Both sign-in pages submit `username` and `password` to `POST /login`.
  Render the sign-in template with a 401 response and `login_failed=True` on
  rejected credentials. Sign-out submits to `POST /logout`. If the server
  issues a form CSRF token, pass its value as `csrf_token`.
- Pass a validated search query as `q` and render errors with the HTTP status
  and the matching `status_code` or `code` context value. An optional `build` value
  (`vulnerable` or `fixed`) supplies the visible build label.
- Keep authentication, authorization, CSRF validation, and HTTP response
  codes in the server routes. Template visibility is only a display rule.

## VisioScan

- Render `index.html` at `/`. The dashboard makes a same-origin
  `GET /api/v1/results` request and expects `{data: {results: [...]}}` in
  newest-first order. Use
  [the shared fixture](../contracts/tool-api.mock.json) to develop before the
  route is ready.
- The dashboard filters saved results locally and downloads the visible
  summary as JSON or CSV. The summary contains test ID, name, build, status,
  and timestamp.
- Render `report.html` at `/report` with `results` in the same newest-first
  order, plus `target` and `generated_at` (ISO 8601). The report compares the
  latest outcome per test and build and includes a print layout.
