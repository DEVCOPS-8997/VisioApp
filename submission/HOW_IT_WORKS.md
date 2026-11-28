# How the website works (plain English)

This guide explains the whole project to someone who is not a security expert. It covers every page and every button, using the names you see on screen. All pictures are real screenshots taken on 28 November 2026.

## 1. The three parts

There are three parts. Each runs on your own computer only (address `127.0.0.1`, which means "this machine").

1. **Orbitline Portal, vulnerable build** (`http://127.0.0.1:5000`). A small staff website for a made-up company. It has five security holes put there on purpose, so we can show them. A **red bar** at the top says `LAB BUILD: VULNERABLE`.
2. **Orbitline Portal, fixed build** (also `http://127.0.0.1:5000`). The same website with the five holes repaired. A **green bar** at the top says `LAB BUILD: FIXED`. Only one of the two builds runs at a time, because both use port 5000.
3. **VisioScan** (`http://127.0.0.1:5001`). A testing tool. It sends a few test requests to whichever portal build is running, saves what happened, and shows the results as cards, charts, tables and a report.

All users and data are fake. The three accounts are `admin`, `alice` and `bob` (passwords in [SUBMISSION_README.md](SUBMISSION_README.md#dummy-accounts-synthetic-lab-only)).

## 2. The portal, page by page

### Sign in page (`/login`)

![Sign in page, vulnerable build](screenshots/01-vuln-login-page.png)

- Type a **Username** and **Password**, then press **Sign in**.
- If they are right, you go to the dashboard.
- If they are wrong, the page stays and shows a red message: **Invalid username or password**.
- The link **Quick sign in** opens the second sign-in page.
- The password box shows dots, never the password.

![Failed sign in](screenshots/02-vuln-login-failed.png)

### Quick sign in page (`/quick-login`)

It looks the same as the normal sign-in page, with the title **Quick sign in**. It is a separate way in, kept apart so flaw V2 can be shown and fixed on its own. The link **Use the standard sign-in** goes back to `/login`.

### Dashboard (`/dashboard`)

![Dashboard as alice](screenshots/03-vuln-dashboard-alice.png)

After signing in you see:

- **Welcome, <your name>** and a small `LOGGED-IN` badge. The badge is the "logged-in marker" the brief asks for. The testing tool looks for it.
- Four tiles: **Username**, **Account role** (Standard user or Administrator), **Session** (Signed in) and **Portal build** (Vulnerable or Fixed).
- **Account details**: display name, username, role.
- **What you can open**: Yes or No for Dashboard, Your own profile, Portal search and Administration.
- **Quick actions**: **Open my profile**, **Search the portal**, **Open administration** (admins only) and **Sign out**.
- **View profile →** (top right) opens your own profile.

The dark left menu has **Dashboard**, **My profile**, **Search**, and **Administration** (admins only). At the bottom it shows who is signed in and a **Sign out** button. Sign out clears the session and goes back to the sign-in page.

An admin sees the extra **Administration** links:

![Dashboard as admin](screenshots/06-vuln-dashboard-admin.png)

### Profile (`/profile/<number>`)

![Alice's own profile](screenshots/04-vuln-profile-own-alice.png)

Shows one user's name and email. The number in the address is the user's ID: 1 is admin, 2 is alice, 3 is bob. Normally you should only see your own profile.

### Search (`/search`)

![Search page](screenshots/05-vuln-search-page.png)

Type words in **Search terms** and press **Search**. The page repeats your words under **Results for:**. You do not need to be signed in.

### Administration (`/admin`)

![Admin panel opened by the real admin](screenshots/07-vuln-admin-as-admin.png)

A harmless admin page. It shows the badge `ADMIN-PANEL-OK` (the "admin marker") and a **Back to dashboard** button. Only the admin should get here. Anyone else should get the **Access denied** page, which shows the badge `ACCESS-DENIED` and a **Return to portal** button.

## 3. The five flaws, how to see them, and how the fix stops them

Each flaw has one comment in the vulnerable code, `# INTENTIONAL-VULN V<n>`. In the fixed code the same place has `# FIX V<n>`. Full records with file and line numbers are in [EVIDENCE.md](EVIDENCE.md).

### V1. SQL injection (normal sign in)

**What it is.** The sign-in code glues your typed username straight into a database command. A special username can change the command itself, so the password is never checked.

**See it.** On the vulnerable build, open **Sign in**. Username `alice' --`, password `anything`. Press **Sign in**. You land on Alice's dashboard without knowing her password. (The `--` tells the database to ignore the rest of the command, which is the password check.)

| Attempt | Result on the vulnerable build |
|---|---|
| ![V1 input](screenshots/10-vuln-V1-attempt-input.png) | ![V1 signed in as alice](screenshots/11-vuln-V1-after-logged-in.png) |

**How the fix stops it.** The fixed build looks up the username with a safe, parameterized query (the typed text is only ever data, never part of the command). Then it checks the password against a secure hash with Werkzeug. The same input now shows **Invalid username or password**.

![V1 blocked on the fixed build](screenshots/51-fixed-V1-blocked-login-error.png)

### V2. Authentication bypass (quick sign in)

**What it is.** The **Quick sign in** page checks that the username exists but never checks the password.

**See it.** On the vulnerable build, open **Quick sign in**. Username `bob`, any wrong password (or none). Press **Quick sign in**. You are signed in as Bob.

![V2 signed in as bob with a wrong password](screenshots/13-vuln-V2-after-logged-in-as-bob.png)

**How the fix stops it.** In the fixed build, quick sign in uses exactly the same password check as normal sign in. A wrong or missing password shows **Invalid username or password**.

![V2 blocked](screenshots/53-fixed-V2-blocked-login-error.png)

### V3. Privilege escalation (admin page)

**What it is.** The admin page believes a `role` value written in the web address. A normal user can add `?role=admin` and become an admin for that page.

**See it.** Sign in as `alice`. Open `/admin`: you get **Access denied**. Now open `/admin?role=admin`: you get the admin panel with `ADMIN-PANEL-OK`.

| `/admin` as alice | `/admin?role=admin` as alice |
|---|---|
| ![denied](screenshots/14-vuln-V3-alice-admin-denied.png) | ![allowed](screenshots/15-vuln-V3-alice-role-admin-allowed.png) |

**How the fix stops it.** The fixed build ignores the address completely. It reads the signed-in user's role from the database. Alice gets **Access denied** (`ACCESS-DENIED`, HTTP 403) even with `?role=admin`. The real admin still gets in.

![V3 blocked](screenshots/54-fixed-V3-alice-role-admin-denied.png)

### V4. IDOR, broken access control (profiles)

**What it is.** Any signed-in user can read any profile just by changing the number in the address. Nobody checks whose profile it is.

**See it.** Sign in as `alice` (ID 2). Open `/profile/3`. You see Bob's name and email, `bob.okafor@orbitline.test`.

![V4 alice reads bob](screenshots/16-vuln-V4-alice-reads-bob-profile.png)

**How the fix stops it.** The fixed build only shows a profile to its owner or to a real admin. Alice opening `/profile/3` gets **Access denied**. Alice opening `/profile/2` (her own) still works.

![V4 blocked](screenshots/55-fixed-V4-alice-bob-profile-denied.png)

### V5. Reflected XSS (search)

**What it is.** The search page puts your words back into the page without making them safe first. So if you type HTML, the browser treats it as HTML instead of text. A real attacker could use this to run script in someone else's browser. We only use a harmless bold tag.

**See it.** Open `/search?q=<b>VS26</b>` on the vulnerable build. Under **Results for:** the word **VS26** appears in bold. The tags disappeared because the browser used them as markup.

![V5 bold](screenshots/17-vuln-V5-search-bold-markup.png)

**How the fix stops it.** The fixed build lets the template engine escape the text (turn `<` into `&lt;` and so on). The page now shows the exact characters `<b>VS26</b>` as plain text.

![V5 escaped](screenshots/57-fixed-V5-marker-shown-as-text.png)

### Normal use still works on the fixed build

| The admin opens `/admin` | Alice opens her own profile |
|---|---|
| ![admin ok](screenshots/58-fixed-regression-admin-opens-admin.png) | ![alice own profile](screenshots/56-fixed-regression-alice-own-profile.png) |

## 4. VisioScan, the testing tool

### Left menu

- **Overview**: the top of the dashboard (summary, charts, matrix).
- **Run tests**: the five test cards.
- **Saved results**: the table of every saved run.
- **Remediation report**: the before/after report page.
- **Scope** box (bottom): shows the only target, `http://127.0.0.1:5000`, and the limits: loopback target only, 3 s timeout, no redirects, at most 8 requests per test.

The menu highlights the section you are looking at as you scroll.

### Overview

![Tool overview](screenshots/31-tool-overview-kpis-charts.png)

- **Target**: always `http://127.0.0.1:5000`. You cannot type another address anywhere.
- **Detected build**: Vulnerable or Fixed. The tool reads it from the portal's sign-in page. It says Unreachable if no portal is running.
- **Last run**: when the newest saved result was made.
- **Run all tests** button: runs V1 to V5 one after another, using the values currently typed in the five test cards.
- **Re-check build** button: asks the portal again which build is running (use it after you switch builds).
- **Four figure cards (KPIs)**:
  - **Saved runs**: how many results are saved, how many tests and Run All batches they cover.
  - **Open findings**: how many tests came out Vulnerable on the vulnerable build (latest run of each test).
  - **Fixed build cleared**: how many of the 5 tests came out Not vulnerable on the fixed build, with a progress bar.
  - **Average test time**: the average time per test, and the total number of HTTP requests sent.
- **Test activity** chart: a line of saved runs over time. **Runs** shows how many; **Avg time** shows the average time. Point at a dot to see its numbers. **Show chart data as a table** shows the same numbers as a table.
- **Outcomes** donut: the share of saved runs that were Vulnerable, Not vulnerable, Inconclusive or Error. **All**, **Vulnerable** and **Fixed** pick which build to count.

Further down the overview:

![Full overview page](screenshots/32-tool-overview-full-page.png)

- **Remediation matrix**: one row per test, with the latest result on the vulnerable build, the latest on the fixed build, and a **Verdict** (see section 5). **Full report →** opens the report.
- **Quick actions**: **Run all tests** (same as the big button), **Run one test** (jumps to the test cards), **Open report**, **Export JSON** (downloads every saved result).
- **Recent activity**: the newest saved results. **View all →** jumps to the saved-results table.

### Run security tests (the five test cards)

![Test cards](screenshots/33-tool-run-tests-vulnerable-run.png)

Each card is one test, V1 to V5. A card shows:

- The test ID, its name, and the method and route it tests, for example `POST /login`.
- **Secure behaviour**: what a safe portal should do.
- The input boxes for that test only, already filled with sensible defaults where possible:
  - V1: **Lab test input (username field)** and **Password field value**.
  - V2: **Known dummy username** and **Wrong or blank password**.
  - V3: **Standard user**, **Standard user password**, **Supplied role value**.
  - V4: **User A username**, **User A password**, **User A profile ID**, **User B profile ID**, **User B unique marker**.
  - V5: **Harmless local marker (must contain VS26)**.
- A **Run V1** (… **Run V5**) button that runs just that test.
- After a run, the latest result: status, how long ago, number of requests, time in ms, **Observed**, **Note** and **Regression**.

If an input breaks the rules (for example an empty V5 marker), the card shows an error and nothing is sent:

![Validation error](screenshots/37-tool-V5-blank-marker-validation-error.png)

One test card after a run (this is the real result today, see the note in section 6):

![Single result](screenshots/34-tool-single-test-result-V1.png)

### Saved results

![Saved results with one row opened](screenshots/35-tool-saved-results-row-expanded.png)

- A table of every saved run, newest first: **Test**, **Build**, **Status**, **Time**, **Requests**, **Recorded**.
- **Details** opens a row to show Observed, Note, Route, Regression, Batch and Result ID.
- **Search** filters by test, name or observation. **Build** and **Status** filter the rows.
- **Previous** and **Next** page through long lists.
- **Refresh** reloads the table from the tool.
- **Filtered summary (JSON)** and **Filtered summary (CSV)** download only the rows you filtered.
- **Export all results (JSON)** and **Export all results (CSV)** download everything.
- **Clear saved results** deletes all saved results after you confirm. Exports and the report are empty afterwards.

### Remediation report (`/report`)

![Report top and scorecard](screenshots/38-tool-report-scorecard.png)

- The header shows the target, when the report was made, and how many results exist for each build.
- **Print report** opens the browser's print dialog. The page is laid out for paper or PDF.
- **Scorecard**: a table of V1 to V5, with the latest status on each build and the verdict.
- **Build comparison**: for each test, the vulnerable-build result next to the fixed-build result. Each side shows the inputs (passwords masked as `***`), Observed, Expected secure behavior, Note and Regression check.
- **Unclassified results**: runs where the build could not be detected (for example, the portal was down).

![Build comparison](screenshots/38c-tool-report-build-comparison.png)

## 5. What the words mean

### Status of one test run

| Status | Meaning |
|---|---|
| **Vulnerable** | The test proved the flaw: for example, the logged-in marker or the other user's email appeared when it should not. |
| **Not vulnerable** | The attack was blocked for this test, and the normal use still worked. |
| **Inconclusive** | The test could not decide, for example because a needed input was blank. In Run All, an empty V1 or V5 input makes that test Inconclusive and the others still run. |
| **Error** | Something went wrong: the portal was down, timed out after 3 s, hit the request limit, or the check could not run. An error is never counted as a finding. |

A timeout, a crash or a plain "200 OK" page is never treated as proof of a flaw. The tool looks for the exact markers (`LOGGED-IN`, `ADMIN-PANEL-OK`, the other user's email, the raw marker text).

### Verdict in the matrix and report (vulnerable build vs fixed build)

| Verdict | When it shows |
|---|---|
| **Remediated** | Vulnerable on the vulnerable build, and Not vulnerable on the fixed build. The fix works. |
| **Fix not effective** | Still Vulnerable on the fixed build. |
| **Flaw found: run on the fixed build** | Vulnerable on the vulnerable build, but no fixed-build run yet. |
| **Run on the vulnerable build** | Only a fixed-build run exists. |
| **Flaw not shown on the vulnerable build** | The vulnerable build came out Not vulnerable, so the "before" is missing. |
| **Needs review** | Any other mix, for example Error or Inconclusive on either side. |
| **No runs yet** | Nothing saved for this test. |

## 6. Where the tool stands today (honest note)

The tool's screens, inputs, safety limits, saving, exports and report all work. The five check modules that decide Vulnerable or Not vulnerable (`backend/pentest_tool/checks/v1..v5`, owned by Saif) are still empty. So every run today ends as **Error** with the note **Check module not implemented yet.**, and every verdict is **Needs review**. You can see this in the screenshots above. Tool verdicts are **PENDING (checks are stubs)**. The flaws themselves are proven by hand in the browser (section 3 and [EVIDENCE.md](EVIDENCE.md)).

## 7. Safety limits

- **Loopback only.** The portal and the tool listen on `127.0.0.1` only, never on the network.
- **One fixed target.** The tool's target is fixed in code (`http://127.0.0.1:5000`). No page or input accepts another address. It is not a proxy.
- **3 second timeout** on every request.
- **No redirects followed.** The tool never follows a redirect, so it cannot be sent to another host.
- **At most 8 requests per test**, and one run at a time.
- **Fresh session per test.** Each test uses its own new session, so tests do not affect each other.
- **Passwords masked.** Password inputs are stored and shown as `***` in results, exports and the report.
- **No cookies stored.** Cookies and `Set-Cookie` headers are never saved in results.
- **Read-only database.** Portal pages only read the database. Only the seed script writes it.
- **Harmless V5 marker.** It must contain `VS26` and must not contain words like `http`, `//`, `cookie`, `fetch` or `location`, so it cannot reach outside or read cookies.
