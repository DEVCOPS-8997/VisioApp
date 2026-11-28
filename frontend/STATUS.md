# Frontend status

This status covers Ahmed’s work on `ahmed/frontend`. The Orbitline UI,
read-only VisioScan dashboard, and remediation report were published in
commit `820295f`. The [frontend guide](README.md) has the local preview and
Flask integration details.

| Area | Implemented | Remaining |
| --- | --- | --- |
| A1–A2 · Orbitline layout and pages | Responsive layout, navigation, visible build label, sign-in, dashboard, profile, search, admin, and error screens. | The challenge-specific scanner markers and intentionally vulnerable behavior are outside this frontend implementation. |
| A3 · VisioScan dashboard | Result counts, outcomes chart, recent activity, build and status filters, refresh, and JSON/CSV summaries of displayed records. | The challenge’s scan-execution controls are outside this frontend implementation. Full backend exports belong to the tool API. |
| A4 · Remediation report | Latest result per test and build, status and timestamps, observed behavior, regression outcomes, and printable layout. | The challenge’s masked input and raw evidence fields are absent from the report. |
| A5 · Accessibility | Labeled inputs, text status labels, visible keyboard focus, skip links, and responsive layouts. | An accessibility pass on the integrated release is still pending. |

## Verification

- **Frontend preview:** Flask fixture tests covered template rendering,
  form behavior, HTML escaping, and routes. Chrome checks covered desktop
  and mobile layouts, keyboard focus, filtering, summary downloads, refresh
  failures, and PDF printing.
- **Fixed portal integration:** In a local test against Tayyab’s backend at
  `f7090d0`, Orbitline sign-in, sign-out, profile access, admin permissions,
  and search passed using a seeded SQLite database. This backend connection
  was tested in the workspace. The backend code belongs to
  `tayyab/backend-database`.
- **Saved-result integration:** The read-only dashboard and report loaded
  45 records from `tayyab/backend-database` at `4dad2d5`. All 45 had status
  `ERROR` with an unreachable target. The snapshot verifies data rendering
  and leaves the end-to-end test outcome open.

## Team handoff

Tayyab owns the live Flask routes, SQLite database, and API integration.
Saif owns security testing and evidence. The full release still needs
integrated verification. See the [team plan](../docs/TEAM_AND_DEVELOPMENT_PLAN.md#3-modules)
and [API specification](../docs/API_SPECIFICATION.md#4-visioscan-json-api-port-5001).
