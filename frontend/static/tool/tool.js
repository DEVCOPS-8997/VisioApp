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
    }

    controls.hidden = false;
    refresh.hidden = false;
    buildFilter.addEventListener("change", renderResults);
    statusFilter.addEventListener("change", renderResults);
    refresh.addEventListener("click", loadResults);
    exports.querySelectorAll("[data-export-summary]").forEach((button) => {
        button.addEventListener("click", () => downloadSummary(visibleResults, button.dataset.exportSummary));
    });
    loadResults();
}

const dashboard = document.querySelector("[data-results-url]");
if (dashboard) {
    setupDashboard(dashboard);
}

const printButton = document.querySelector("[data-print-report]");
if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener("click", () => window.print());
}
