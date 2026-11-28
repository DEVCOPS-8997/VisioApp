# Security plan

Owner: Saif. Skeleton to be filled during the build. Requirements come from [PRD.md](PRD.md) §4.4 and §5.

## 1. Scope
Lab-only: Orbitline portal (vulnerable and fixed builds) and VisioScan, all bound to `127.0.0.1`. Synthetic data only.

## 2. Deliberate vulnerabilities
V1–V5 (V6 deferred), each tagged `# INTENTIONAL-VULN V<n>` in the vulnerable build. See PRD §4.2.

## 3. Fixed-build checklist
- [ ] F1 Parameterized SQL + Werkzeug password hashes
- [ ] F2 `/quick-login` uses the same `authenticate()`
- [ ] F3 Role read from the DB only
- [ ] F4 Profile ownership check (owner or admin, else 403)
- [ ] F5 Autoescaped templates, no `|safe` on user input
- [ ] F6 Secret key from env, debug off, hardened cookie flags

## 4. Tool safety controls
Fixed target, no URL input, 3 s timeout, no redirects, ≤ 8 requests per test, ≤ 40 per Run All, one run at a time, responses shown as text only.

## 5. Evidence handling
No session cookies or real passwords in evidence; password inputs masked as `***`.

## 6. Known limitations
- No HTTPS, so the `Secure` cookie flag cannot be set on `http://127.0.0.1`.
- The tool has no authentication (localhost, single operator).
- The vulnerable portal may hard-code a weak secret key (documented, lab-only).
