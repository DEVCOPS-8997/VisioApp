const statusLabels = new Map([
    ["VULNERABLE", ["Vulnerable", "issue"]],
    ["NOT_VULNERABLE", ["Not vulnerable", "pass"]],
    ["INCONCLUSIVE", ["Inconclusive", "neutral"]],
    ["ERROR", ["Error", "neutral"]],
]);

const buildLabels = new Map([
    ["vulnerable", "Vulnerable"],
    ["fixed", "Fixed"],
    ["unknown", "Unknown"],
    ["unreachable", "Unreachable"],
]);

const summaryFields = ["test_id", "name", "build", "status", "started_at"];
const outcomeCategories = [
    ["issue", "vulnerable"],
    ["pass", "not vulnerable"],
    ["neutral", "review or unknown"],
];

const dateFormat = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
});

function summarize(result) {
    const entries = summaryFields.map((key) => {
        const value = result?.[key];
        if (typeof value !== "string" || value.length === 0) {
            throw new Error("Invalid saved result");
        }
        return [key, value];
    });
    return Object.fromEntries(entries);
}

function statusBadge(status) {
    const [text, tone] = statusLabels.get(status) ?? ["Unknown status", "neutral"];
    const badge = document.createElement("span");
    badge.className = `status status--${tone}`;
    badge.textContent = text;
    return badge;
}

function resultTime(value) {
    const timestamp = document.createElement("time");
    const recordedAt = new Date(value);
    timestamp.dateTime = value;
    timestamp.textContent = Number.isNaN(recordedAt.getTime()) ? value : dateFormat.format(recordedAt);
    return timestamp;
}

function resultRow(result) {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    const testId = document.createElement("span");
    testId.className = "results-test-id";
    testId.textContent = result.test_id;
    heading.append(testId, result.name);
    row.append(heading);
    row.insertCell().textContent = buildLabels.get(result.build) ?? "Unknown";
    row.insertCell().append(statusBadge(result.status));
    row.insertCell().append(resultTime(result.started_at));
    return row;
}

function activityItem(result) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = `${result.test_id} · ${result.name}`;
    const details = document.createElement("div");
    details.className = "activity-details";
    details.append(buildLabels.get(result.build) ?? "Unknown", " · ", resultTime(result.started_at));
    item.append(name, statusBadge(result.status), details);
    return item;
}

function classifyBuild(build) {
    return build === "vulnerable" || build === "fixed" ? build : "unclassified";
}

function renderOutcomes(groups, results) {
    const counts = new Map(Array.from(groups, (group) => [
        group.dataset.buildOutcomes, { total: 0, issue: 0, pass: 0, neutral: 0 },
    ]));
    for (const result of results) {
        const build = counts.get(classifyBuild(result.build));
        const tone = statusLabels.get(result.status)?.[1] ?? "neutral";
        build[tone]++;
        build.total++;
    }
    const scale = Math.max(1, ...Array.from(counts.values(), ({ total }) => total));
    for (const group of groups) {
        const build = counts.get(group.dataset.buildOutcomes);
        const descriptions = outcomeCategories.map(([tone, label]) => {
            const segment = group.querySelector(`.outcome--${tone}`);
            const description = `${build[tone]} ${label}`;
            segment.style.width = `${build[tone] / scale * 100}%`;
            segment.title = description;
            return build[tone] ? description : "";
        });
        group.querySelector("[data-outcome-total]").textContent = build.total;
        group.querySelector("[data-outcome-description]").textContent = descriptions.filter(Boolean).join(" · ") || "No saved outcomes";
    }
}

function csvCell(value) {
    const guarded = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
    return `"${guarded.replaceAll('"', '""')}"`;
}

function downloadSummary(results, format) {
    const csv = format === "csv";
    const contents = csv
        ? [
            summaryFields.join(","),
            ...results.map((result) => summaryFields.map((key) => csvCell(result[key])).join(",")),
        ].join("\r\n") + "\r\n"
        : JSON.stringify({ results }, null, 2);
    const type = csv ? "text/csv;charset=utf-8" : "application/json";
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `visioscan-summary.${format}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function setupDashboard(dashboard) {
    const controls = dashboard.querySelector("[data-results-controls]");
    const buildFilter = dashboard.querySelector("#build-filter");
    const statusFilter = dashboard.querySelector("#status-filter");
    const overview = dashboard.querySelector("[data-results-summary]");
    const insights = dashboard.querySelector("[data-dashboard-insights]");
    const activity = insights.querySelector(".activity-list");
    const activityEmpty = insights.querySelector(".activity-empty");
    const outcomes = insights.querySelectorAll("[data-build-outcomes]");
    const refresh = dashboard.querySelector("[data-reload-results]");
    const feedback = dashboard.querySelector("#results-status");
    const table = dashboard.querySelector(".results-table");
    const rows = table.querySelector("tbody");
    const exports = dashboard.querySelector("[data-results-exports]");
    let results = [];
    let visibleResults = [];
    let loading = false;
    let reloadQueued = false;
    let loaded = false;
    let loadFailed = false;

    function renderOverview() {
        const latestFixed = new Map();
        const tests = new Set();
        let unresolved = 0;
        for (const result of results) {
            tests.add(result.test_id);
            if (result.build === "fixed" && !latestFixed.has(result.test_id)) {
                latestFixed.set(result.test_id, result.status);
            }
            if (result.status === "INCONCLUSIVE" || result.status === "ERROR") {
                unresolved++;
            }
        }
        const cleared = [...latestFixed.values()].filter((status) => status === "NOT_VULNERABLE").length;
        overview.querySelector("[data-summary-total]").textContent = results.length;
        overview.querySelector("[data-summary-tests]").textContent = tests.size;
        overview.querySelector("[data-summary-fixed]").textContent = latestFixed.size ? `${cleared} / ${latestFixed.size}` : "—";
        overview.querySelector("[data-summary-fixed-caption]").textContent = latestFixed.size
            ? "Latest result per check"
            : "No fixed results yet";
        overview.querySelector("[data-summary-unresolved]").textContent = unresolved;
        renderOutcomes(outcomes, results);
        activity.replaceChildren(...results.slice(0, 5).map(activityItem));
        activityEmpty.hidden = results.length > 0;
        overview.hidden = false;
        insights.hidden = false;
    }

    function renderResults() {
        visibleResults = results.filter(({ build, status }) => {
            const matchesBuild = buildFilter.value === "all" || classifyBuild(build) === buildFilter.value;
            return matchesBuild && (statusFilter.value === "all" || status === statusFilter.value);
        });
        rows.replaceChildren(...visibleResults.map(resultRow));
        table.hidden = visibleResults.length === 0;
        exports.hidden = table.hidden;

        const count = visibleResults.length;
        const countMessage = count === 1 ? "1 saved result." : `${count} saved results.`;
        const emptyMessage = results.length ? "No saved results match these filters." : "No saved results yet.";
        const summary = count ? countMessage : emptyMessage;
        if (loadFailed) {
            feedback.textContent = loaded
                ? `Refresh failed. Showing previously loaded results. ${summary}`
                : "Could not load saved results. Try Refresh.";
        } else {
            feedback.textContent = summary;
        }
    }

    async function loadResults() {
        if (loading) {
            // A run finished while a load was in flight: load once more afterwards so it shows up.
            reloadQueued = true;
            return;
        }
        loading = true;
        refresh.setAttribute("aria-disabled", "true");
        feedback.textContent = "Loading saved results…";
        try {
            const response = await fetch(dashboard.dataset.resultsUrl, {
                headers: { Accept: "application/json" },
                mode: "same-origin",
                redirect: "error",
                cache: "no-store",
            });
            if (!response.ok) {
                throw new Error("Could not load saved results");
            }
            const payload = await response.json();
            if (!Array.isArray(payload?.data?.results)) {
                throw new Error("Invalid saved-results response");
            }
            results = payload.data.results.map(summarize);
            renderOverview();
            loaded = true;
            loadFailed = false;
        } catch {
            loadFailed = true;
        } finally {
            loading = false;
            refresh.removeAttribute("aria-disabled");
        }
        renderResults();
        if (reloadQueued) {
            reloadQueued = false;
            loadResults();
        }
    }

    const clear =dashboard.querySelector("[data-clear-results]");

    controls.hidden = false;
    refresh.hidden = false;
    buildFilter.addEventListener("change", renderResults);
    statusFilter.addEventListener("change", renderResults);
    refresh.addEventListener("click", loadResults);
    exports.querySelectorAll("[data-export-summary]").forEach((button) => {
        button.addEventListener("click", () => downloadSummary(visibleResults, button.dataset.exportSummary));
    });
    if (clear) {
        clear.hidden = false;
        clear.addEventListener("click", async () => {
            if (!window.confirm("Delete all saved results? Exports and the report will be empty afterwards.")) {
                return;
            }
            try {
                const response = await fetch(dashboard.dataset.resultsUrl, {
                    method: "DELETE", mode: "same-origin", redirect: "error",
                });
                if (!response.ok) {
                    throw new Error("Clear failed");
                }
            } catch {
                feedback.textContent = "Could not clear saved results.";
                return;
            }
            loadResults();
        });
    }
    loadResults();
    return { reload: loadResults };
}

/* ---------- Scan controls: forms from /api/v1/config, Run and Run All ---------- */

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        ...options,
    });
    let payload = null;
    try {
        payload = await response.json();
    } catch {
        payload = null;
    }
    return { response, payload };
}

function apiErrorMessage(payload, fallback) {
    const message = payload?.error?.message;
    return typeof message === "string" && message ? message : fallback;
}

function fieldInput(test, field) {
    const wrapper = document.createElement("div");
    wrapper.className = "test-field";
    const id = `field-${test.id}-${field.name}`;
    const label = document.createElement("label");
    label.htmlFor = id;
    label.textContent = field.label + (field.required ? "" : " (optional)");
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    // Number fields are text inputs with a numeric keypad, so whatever is typed reaches the API
    // and its range/type message is shown (a type="number" input reports bad text as "").
    input.type = field.type === "password" ? "password" : "text";
    if (field.type === "number") input.inputMode = "numeric";
    input.autocomplete = "off";
    input.spellcheck = false;
    if (field.max_length) input.maxLength = field.max_length;
    if (field.default !== undefined && field.default !== null) input.value = String(field.default);
    const error = document.createElement("p");
    error.className = "field-error";
    error.id = `${id}-error`;
    error.hidden = true;
    input.setAttribute("aria-describedby", error.id);
    wrapper.append(label, input, error);
    return wrapper;
}

function formInputs(form, test) {
    const inputs = {};
    for (const field of test.fields) {
        const raw = form.elements.namedItem(field.name).value;
        // Number fields go as numbers when they parse; anything else is sent as typed and the API rejects it.
        inputs[field.name] = field.type === "number" && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : raw;
    }
    return inputs;
}

function showFieldErrors(form, test, fields, prefix = "") {
    let shown = 0;
    for (const field of test.fields) {
        const input = form.elements.namedItem(field.name);
        const error = form.querySelector(`#${CSS.escape(input.id)}-error`);
        const message = fields?.[prefix + field.name];
        error.hidden = !message;
        error.textContent = message ?? "";
        input.toggleAttribute("aria-invalid", Boolean(message));
        if (message) shown++;
    }
    return shown;
}

function regressionText(regression) {
    if (!regression || regression.detail === "not run") {
        return "Not run";
    }
    const outcome = regression.passed ? "Passed" : "Failed";
    return [outcome, regression.check, regression.detail].filter(Boolean).join(" · ");
}

function renderTestResult(card, result) {
    const section = card.querySelector("[data-test-result]");
    const meta = card.querySelector("[data-result-meta]");
    const details = card.querySelector("[data-result-details]");
    meta.replaceChildren(statusBadge(result.status), " ", resultTime(result.started_at),
        ` · ${result.request_count ?? 0} requests · ${result.duration_ms ?? 0} ms`);
    const rows = [
        ["Observed", result.observed],
        ["Note", result.note],
        ["Baseline", result.evidence?.baseline],
        ["Attempt", result.evidence?.attempt],
        ["Evidence snippet", result.evidence?.snippet],
        ["Regression", regressionText(result.regression)],
    ];
    details.replaceChildren();
    for (const [term, value] of rows) {
        if (typeof value !== "string" || !value) continue;
        const dt = document.createElement("dt");
        dt.textContent = term;
        const dd = document.createElement("dd");
        if (term === "Evidence snippet") {
            const code = document.createElement("code");
            code.textContent = value;   // response text is shown as text, never parsed as HTML
            dd.append(code);
        } else {
            dd.textContent = value;
        }
        details.append(dt, dd);
    }
    section.hidden = false;
}

function setupScanner(scanner, dashboardApi) {
    const list = scanner.querySelector("[data-test-list]");
    const template = scanner.querySelector("#test-card-template");
    const status = scanner.querySelector("#scanner-status");
    const buildPill = scanner.querySelector("[data-scanner-build]");
    const targetText = scanner.querySelector("[data-scanner-target]");
    const runAll = scanner.querySelector("[data-run-all]");
    const detect = scanner.querySelector("[data-detect-build]");
    const api = scanner.dataset.apiBase;
    const cards = new Map();
    let tests = [];
    let busy = false;

    function setBusy(value, message) {
        busy = value;
        scanner.toggleAttribute("aria-busy", value);
        for (const button of scanner.querySelectorAll("button")) {
            button.disabled = value;
        }
        if (message !== undefined) status.textContent = message;
    }

    function showBuild(build) {
        buildPill.textContent = buildLabels.get(build) ?? "Unknown";
        buildPill.className = `build-pill build-pill--${buildLabels.has(build) ? build : "unknown"}`;
    }

    async function loadConfig() {
        status.textContent = "Loading test definitions…";
        try {
            const { response, payload } = await apiRequest(scanner.dataset.configUrl);
            if (!response.ok || !Array.isArray(payload?.data?.tests)) {
                throw new Error("bad config");
            }
            const data = payload.data;
            targetText.textContent = data.target;
            showBuild(data.build);
            if (!tests.length) {
                tests = data.tests;
                list.replaceChildren(...tests.map(buildCard));
            }
            status.textContent = data.build === "unreachable"
                ? "The portal is not reachable. Start it on port 5000, then select Re-check build."
                : `${tests.length} tests ready.`;
            runAll.hidden = false;
            detect.hidden = false;
        } catch {
            showBuild("unknown");
            status.textContent = "Could not load the test definitions from the VisioScan API.";
            detect.hidden = false;
        }
    }

    function buildCard(test) {
        const card = template.content.firstElementChild.cloneNode(true);
        card.querySelector("[data-test-id]").textContent = test.id;
        card.querySelector("[data-test-name]").textContent = test.name;
        card.querySelector("[data-test-route]").textContent = `${test.method} ${test.target_route}`;
        card.querySelector("[data-test-expected]").textContent = test.expected_secure;
        card.querySelector("[data-test-fields]").append(...test.fields.map((field) => fieldInput(test, field)));
        const button = card.querySelector("[data-run-test]");
        button.textContent = `Run ${test.id}`;
        const form = card.querySelector("form");
        form.setAttribute("aria-label", `${test.id} inputs`);
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            runOne(test, card, form);
        });
        cards.set(test.id, { card, form, test });
        return card;
    }

    function formError(form, message) {
        const box = form.querySelector("[data-form-error]");
        box.hidden = !message;
        box.textContent = message ?? "";
    }

    async function runOne(test, card, form) {
        if (busy) return;
        formError(form, "");
        showFieldErrors(form, test, {});
        setBusy(true, `Running ${test.id}…`);
        try {
            const { response, payload } = await apiRequest(`${api}/tests/${encodeURIComponent(test.id)}/run`, {
                method: "POST",
                body: JSON.stringify({ inputs: formInputs(form, test) }),
            });
            if (response.ok && payload?.data) {
                renderTestResult(card, payload.data);
                showBuild(payload.data.build);
                status.textContent = `${test.id} finished: ${statusLabels.get(payload.data.status)?.[0] ?? payload.data.status}.`;
            } else {
                if (payload?.error?.fields) showFieldErrors(form, test, payload.error.fields);
                const message = apiErrorMessage(payload, `${test.id} could not run (HTTP ${response.status}).`);
                formError(form, message);
                status.textContent = message;
            }
        } catch {
            formError(form, "The VisioScan API did not respond.");
            status.textContent = "The VisioScan API did not respond.";
        } finally {
            setBusy(false);
        }
        dashboardApi?.reload();
    }

    async function runEverything() {
        if (busy) return;
        const inputs = {};
        for (const { form, test } of cards.values()) {
            formError(form, "");
            showFieldErrors(form, test, {});
            inputs[test.id] = formInputs(form, test);
        }
        setBusy(true, "Running all tests in order (V1–V5)…");
        try {
            const { response, payload } = await apiRequest(`${api}/tests/run-all`, {
                method: "POST",
                body: JSON.stringify({ inputs }),
            });
            if (response.ok && Array.isArray(payload?.data?.results)) {
                for (const result of payload.data.results) {
                    const entry = cards.get(result.test_id);
                    if (entry) renderTestResult(entry.card, result);
                }
                showBuild(payload.data.build);
                const counts = payload.data.results.map((r) => `${r.test_id} ${statusLabels.get(r.status)?.[0] ?? r.status}`);
                status.textContent = `Run all finished (${payload.data.batch_id}): ${counts.join(", ")}.`;
            } else {
                const fields = payload?.error?.fields ?? {};
                for (const { form, test } of cards.values()) {
                    if (showFieldErrors(form, test, fields, `${test.id}.`)) {
                        formError(form, "Fix the highlighted inputs.");
                    }
                }
                status.textContent = apiErrorMessage(payload, `Run all could not start (HTTP ${response.status}).`);
            }
        } catch {
            status.textContent = "The VisioScan API did not respond.";
        } finally {
            setBusy(false);
        }
        dashboardApi?.reload();
    }

    runAll.addEventListener("click", runEverything);
    detect.addEventListener("click", () => { if (!busy) loadConfig(); });
    loadConfig();
}

const dashboard = document.querySelector("[data-results-url]");
const dashboardApi = dashboard ? setupDashboard(dashboard) : null;

const scanner = document.querySelector("[data-config-url]");
if (scanner) {
    setupScanner(scanner, dashboardApi);
}

const printButton = document.querySelector("[data-print-report]");
if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener("click", () => window.print());
}
