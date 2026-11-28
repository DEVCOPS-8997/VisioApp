"use strict";

/* VisioScan dashboard. Every number, chart and list is computed from the real API:
   GET /api/v1/config (tests, target, detected build) and GET /api/v1/results (saved runs).
   Nothing is sampled or invented. All text goes in through textContent (never as HTML markup). */

const STATUS = new Map([
    ["VULNERABLE", { label: "Vulnerable", tone: "issue" }],
    ["INCONCLUSIVE", { label: "Inconclusive", tone: "warn" }],
    ["NOT_VULNERABLE", { label: "Not vulnerable", tone: "pass" }],
    ["ERROR", { label: "Error", tone: "error" }],
]);
// Donut and legend order: red and green are never neighbours, so the gap is never colour-only.
const STATUS_ORDER = ["VULNERABLE", "INCONCLUSIVE", "NOT_VULNERABLE", "ERROR"];

const buildLabels = new Map([
    ["vulnerable", "Vulnerable"],
    ["fixed", "Fixed"],
    ["unknown", "Unknown"],
    ["unreachable", "Unreachable"],
]);

const summaryFields = ["test_id", "name", "build", "status", "started_at"];
const PAGE_SIZE = 10;
const SVG_NS = "http://www.w3.org/2000/svg";

const dateFormat = new Intl.DateTimeFormat(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dayTimeFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const relativeFormat = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const numberFormat = new Intl.NumberFormat();

/* ---------- small DOM helpers ---------- */

function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else node.setAttribute(key, value === true ? "" : String(value));
    }
    node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
    return node;
}

function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (value !== undefined && value !== null) node.setAttribute(key, String(value));
    }
    return node;
}

function text(value) {
    return typeof value === "string" ? value : "";
}

function statusInfo(status) {
    return STATUS.get(status) ?? { label: "Unknown status", tone: "error" };
}

function statusBadge(status) {
    const { label, tone } = statusInfo(status);
    return el("span", { class: `status status--${tone}`, text: label });
}

function formatMs(ms) {
    if (!Number.isFinite(ms)) return "—";
    return ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10000 ? 0 : 1)} s` : `${Math.round(ms)} ms`;
}

function relativeTime(ms) {
    const diff = (ms - Date.now()) / 1000;
    const abs = Math.abs(diff);
    if (abs < 45) return "just now";
    if (abs < 3600) return relativeFormat.format(Math.round(diff / 60), "minute");
    if (abs < 86400) return relativeFormat.format(Math.round(diff / 3600), "hour");
    return relativeFormat.format(Math.round(diff / 86400), "day");
}

function resultTime(value, { relative = false } = {}) {
    const timestamp = document.createElement("time");
    const recordedAt = new Date(value);
    timestamp.dateTime = value;
    if (Number.isNaN(recordedAt.getTime())) {
        timestamp.textContent = value;
        return timestamp;
    }
    timestamp.title = dateFormat.format(recordedAt);
    if (relative) {
        timestamp.dataset.relative = String(recordedAt.getTime());
        timestamp.textContent = relativeTime(recordedAt.getTime());
    } else {
        timestamp.textContent = dateFormat.format(recordedAt);
    }
    return timestamp;
}

function refreshRelativeTimes() {
    for (const node of document.querySelectorAll("time[data-relative]")) {
        node.textContent = relativeTime(Number(node.dataset.relative));
    }
}

/* ---------- result records ---------- */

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

function normalize(raw) {
    const base = summarize(raw);
    const evidence = raw.evidence && typeof raw.evidence === "object" ? raw.evidence : {};
    const regression = raw.regression && typeof raw.regression === "object" ? raw.regression : null;
    return {
        ...base,
        time: Date.parse(base.started_at),
        result_id: text(raw.result_id),
        method: text(raw.method),
        target_route: text(raw.target_route),
        batch_id: text(raw.batch_id),
        observed: text(raw.observed),
        note: text(raw.note),
        duration_ms: Number.isFinite(raw.duration_ms) ? raw.duration_ms : null,
        request_count: Number.isFinite(raw.request_count) ? raw.request_count : null,
        evidence: { baseline: text(evidence.baseline), attempt: text(evidence.attempt), snippet: text(evidence.snippet) },
        regression: regression && {
            check: text(regression.check),
            detail: text(regression.detail),
            passed: typeof regression.passed === "boolean" ? regression.passed : null,
        },
    };
}

function classifyBuild(build) {
    return build === "vulnerable" || build === "fixed" ? build : "unclassified";
}

function regressionText(regression) {
    if (!regression || regression.detail === "not run") return "Not run";
    const outcome = regression.passed === true ? "Passed" : regression.passed === false ? "Failed" : "No outcome";
    return [outcome, regression.check, regression.detail].filter(Boolean).join(" · ");
}

/** {test_id: {vulnerable: result, fixed: result}}: the newest result per test and build (results are newest first). */
function latestByTest(results) {
    const latest = new Map();
    for (const result of results) {
        const build = classifyBuild(result.build);
        if (build === "unclassified") continue;
        const entry = latest.get(result.test_id) ?? {};
        if (!entry[build]) entry[build] = result;
        latest.set(result.test_id, entry);
    }
    return latest;
}

/* ---------- exports of the filtered list ---------- */

function csvCell(value) {
    const guarded = /^[\s﻿]*[=+\-@]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
    return `"${guarded.replaceAll('"', '""')}"`;
}

function downloadSummary(results, format) {
    const rows = results.map((result) => Object.fromEntries(summaryFields.map((key) => [key, result[key]])));
    const csv = format === "csv";
    const contents = csv
        ? [summaryFields.join(","), ...rows.map((row) => summaryFields.map((key) => csvCell(row[key])).join(","))].join("\r\n") + "\r\n"
        : JSON.stringify({ results: rows }, null, 2);
    const type = csv ? "text/csv;charset=utf-8" : "application/json";
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = el("a", { href: url, download: `visioscan-summary.${format}` });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- tooltip (shared) ---------- */

function makeTooltip(node) {
    return {
        show(lines, x, y) {
            node.replaceChildren(...lines.map(([label, tone, strong]) => {
                const row = el("div", { class: strong ? "tooltip__title" : "tooltip__row" });
                if (tone) row.append(el("span", { class: `swatch swatch--${tone}`, "aria-hidden": "true" }));
                row.append(label);
                return row;
            }));
            node.hidden = false;
            const pad = 12;
            const { width, height } = node.getBoundingClientRect();
            let left = x + pad;
            let top = y - height - pad;
            if (left + width > window.innerWidth - 8) left = x - width - pad;
            if (top < 8) top = y + pad;
            node.style.left = `${Math.max(8, left)}px`;
            node.style.top = `${top}px`;
        },
        hide() {
            node.hidden = true;
        },
    };
}

/* ---------- timeline (line / area chart with crosshair) ---------- */

const BUCKET_SIZES = [60e3, 5 * 60e3, 15 * 60e3, 3600e3, 6 * 3600e3, 86400e3];
const MAX_BUCKETS = 24;

function bucketize(results) {
    const timed = results.filter((r) => Number.isFinite(r.time));
    if (!timed.length) return null;
    const times = timed.map((r) => r.time);
    const min = Math.min(...times);
    const max = Math.max(...times);
    const tz = -new Date(min).getTimezoneOffset() * 60e3;   // align buckets to local clock time
    const key = (t, size) => Math.floor((t + tz) / size);
    let size = BUCKET_SIZES.find((s) => key(max, s) - key(min, s) + 1 <= MAX_BUCKETS);
    if (!size) size = 86400e3 * Math.ceil((max - min) / 86400e3 / (MAX_BUCKETS - 1));
    const first = key(min, size);
    const count = key(max, size) - first + 1;
    const buckets = Array.from({ length: count }, (_, i) => ({
        start: (first + i) * size - tz, runs: 0, durationSum: 0, durationN: 0, issue: 0, pass: 0, review: 0,
    }));
    for (const r of timed) {
        const bucket = buckets[key(r.time, size) - first];
        bucket.runs++;
        if (Number.isFinite(r.duration_ms)) {
            bucket.durationSum += r.duration_ms;
            bucket.durationN++;
        }
        const tone = statusInfo(r.status).tone;
        if (tone === "issue") bucket.issue++;
        else if (tone === "pass") bucket.pass++;
        else bucket.review++;
    }
    const multiDay = dayFormat.format(min) !== dayFormat.format(max);
    const label = (t) => (size >= 86400e3 ? dayFormat : multiDay ? dayTimeFormat : timeFormat).format(t);
    for (const bucket of buckets) {
        bucket.label = label(bucket.start);
        bucket.avg = bucket.durationN ? bucket.durationSum / bucket.durationN : null;
    }
    const unit = size >= 86400e3 ? `${size / 86400e3} day` : size >= 3600e3 ? `${size / 3600e3} hour` : `${size / 60e3} minute`;
    return { buckets, unit: unit.startsWith("1 ") ? unit.slice(2) : `${unit}s` };
}

function niceMax(value) {
    if (value <= 0) return 1;
    if (value <= 5) return Math.ceil(value);
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const step = [1, 2, 2.5, 5, 10].find((s) => s * magnitude >= value / 4) * magnitude;
    return Math.ceil(value / step) * step;
}

function renderTimeline(container, data, mode, tooltip) {
    container.replaceChildren();
    if (!data) {
        container.append(el("p", { class: "chart__empty", text: "No saved runs yet. Run a test to start the timeline." }));
        return;
    }
    const { buckets } = data;
    const value = (b) => (mode === "runs" ? b.runs : b.avg);
    const format = (v) => (mode === "runs" ? numberFormat.format(v) : formatMs(v));
    const width = Math.max(280, container.clientWidth || 600);
    const height = 240;
    const m = { top: 16, right: 16, bottom: 30, left: mode === "runs" ? 36 : 52 };
    const plotW = width - m.left - m.right;
    const plotH = height - m.top - m.bottom;
    const yMax = niceMax(Math.max(0, ...buckets.map((b) => value(b) ?? 0)));
    const ticks = yMax <= 5 && mode === "runs" ? yMax : 4;
    const x = (i) => m.left + (buckets.length === 1 ? plotW / 2 : (i / (buckets.length - 1)) * plotW);
    const y = (v) => m.top + plotH - (v / yMax) * plotH;

    const total = buckets.reduce((sum, b) => sum + b.runs, 0);
    const chart = svgEl("svg", {
        class: "chart__svg", width, height, viewBox: `0 0 ${width} ${height}`, role: "img", tabindex: "0",
        "aria-label": mode === "runs"
            ? `Line chart of ${total} saved runs grouped per ${data.unit}. Use the arrow keys to read each period.`
            : `Line chart of the average test time per ${data.unit}. Use the arrow keys to read each period.`,
    });

    for (let i = 0; i <= ticks; i++) {
        const v = (yMax / ticks) * i;
        const gy = y(v);
        chart.append(svgEl("line", { class: "chart__grid", x1: m.left, x2: width - m.right, y1: gy, y2: gy }));
        const label = svgEl("text", { class: "chart__axis", x: m.left - 8, y: gy + 4, "text-anchor": "end" });
        label.textContent = format(v);
        chart.append(label);
    }
    const labelEvery = Math.max(1, Math.ceil(buckets.length / Math.max(2, Math.floor(plotW / 80))));
    buckets.forEach((b, i) => {
        if (i % labelEvery !== 0 && i !== buckets.length - 1) return;
        if (i !== buckets.length - 1 && buckets.length - 1 - i < labelEvery) return;   // keep the last label clear
        const label = svgEl("text", { class: "chart__axis", x: x(i), y: height - 8, "text-anchor": "middle" });
        label.textContent = b.label;
        chart.append(label);
    });

    // Line and area, broken where a period has no value (Avg time with no timed runs).
    const segments = [];
    let current = [];
    buckets.forEach((b, i) => {
        const v = value(b);
        if (v === null) {
            if (current.length) segments.push(current);
            current = [];
        } else {
            current.push([x(i), y(v)]);
        }
    });
    if (current.length) segments.push(current);
    for (const points of segments) {
        const line = points.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join("");
        if (points.length > 1) {
            const base = y(0);
            chart.append(svgEl("path", { class: "chart__area", d: `${line}L${points.at(-1)[0].toFixed(1)},${base}L${points[0][0].toFixed(1)},${base}Z` }));
            chart.append(svgEl("path", { class: "chart__line", d: line }));
        }
    }
    const dots = buckets.map((b, i) => {
        const v = value(b);
        if (v === null) return null;
        const dot = svgEl("circle", { class: "chart__dot", cx: x(i), cy: y(v), r: buckets.length > 40 ? 2.5 : 4 });
        chart.append(dot);
        return dot;
    });
    // Direct label on the latest value only (selective labelling).
    const lastIndex = buckets.length - 1;
    if (value(buckets[lastIndex]) !== null) {
        const lv = value(buckets[lastIndex]);
        const tag = svgEl("text", { class: "chart__value", x: x(lastIndex) - 6, y: y(lv) - 10, "text-anchor": "end" });
        tag.textContent = format(lv);
        chart.append(tag);
    }

    const crosshair = svgEl("line", { class: "chart__crosshair", y1: m.top, y2: m.top + plotH, visibility: "hidden" });
    chart.append(crosshair);
    const hit = svgEl("rect", { class: "chart__hit", x: m.left - 12, y: m.top, width: plotW + 24, height: plotH });
    chart.append(hit);
    container.append(chart);

    let active = -1;
    function show(i, clientX, clientY) {
        active = i;
        const b = buckets[i];
        crosshair.setAttribute("x1", x(i));
        crosshair.setAttribute("x2", x(i));
        crosshair.setAttribute("visibility", "visible");
        dots.forEach((dot, j) => dot?.classList.toggle("is-active", j === i));
        const lines = [[b.label, null, true], [`${b.runs} ${b.runs === 1 ? "run" : "runs"}`, null]];
        if (b.issue) lines.push([`${b.issue} vulnerable`, "issue"]);
        if (b.pass) lines.push([`${b.pass} not vulnerable`, "pass"]);
        if (b.review) lines.push([`${b.review} inconclusive or error`, "warn"]);
        lines.push([`Avg time ${formatMs(b.avg)}`, null]);
        if (clientX === undefined) {
            const box = chart.getBoundingClientRect();
            clientX = box.left + x(i);
            clientY = box.top + (value(b) === null ? m.top + plotH / 2 : y(value(b)));
        }
        tooltip.show(lines, clientX, clientY);
    }
    function hide() {
        active = -1;
        crosshair.setAttribute("visibility", "hidden");
        dots.forEach((dot) => dot?.classList.remove("is-active"));
        tooltip.hide();
    }
    function nearest(clientX) {
        const box = chart.getBoundingClientRect();
        const px = clientX - box.left;
        if (buckets.length === 1) return 0;
        return Math.min(buckets.length - 1, Math.max(0, Math.round(((px - m.left) / plotW) * (buckets.length - 1))));
    }
    hit.addEventListener("pointermove", (event) => show(nearest(event.clientX), event.clientX, event.clientY));
    hit.addEventListener("pointerleave", hide);
    chart.addEventListener("blur", hide);
    chart.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End", "Escape"].includes(event.key)) return;
        event.preventDefault();
        if (event.key === "Escape") return hide();
        let i = active < 0 ? lastIndex : active;
        if (event.key === "ArrowLeft") i = Math.max(0, i - 1);
        if (event.key === "ArrowRight") i = Math.min(lastIndex, i + 1);
        if (event.key === "Home") i = 0;
        if (event.key === "End") i = lastIndex;
        show(i);
    });
}

/* ---------- donut (outcome share) ---------- */

function renderDonut(figure, legend, results, tooltip) {
    const counts = new Map(STATUS_ORDER.map((status) => [status, 0]));
    for (const r of results) counts.set(r.status, (counts.get(r.status) ?? 0) + 1);
    const total = results.length;
    const size = 180;
    const radius = 70;
    const stroke = 24;
    const circumference = 2 * Math.PI * radius;
    const chart = svgEl("svg", {
        class: "donut__svg", width: size, height: size, viewBox: `0 0 ${size} ${size}`, role: "img",
        "aria-label": total
            ? `Donut chart of ${total} runs: ${STATUS_ORDER.map((s) => `${counts.get(s)} ${statusInfo(s).label.toLowerCase()}`).join(", ")}.`
            : "No runs to chart.",
    });
    chart.append(svgEl("circle", { class: "donut__track", cx: size / 2, cy: size / 2, r: radius, "stroke-width": stroke }));
    const present = STATUS_ORDER.filter((s) => counts.get(s) > 0);
    const gap = present.length > 1 ? 2 : 0;
    let offset = 0;
    for (const status of present) {
        const length = (counts.get(status) / total) * circumference;
        const { label, tone } = statusInfo(status);
        const segment = svgEl("circle", {
            class: `donut__seg tone--${tone}`, cx: size / 2, cy: size / 2, r: radius, "stroke-width": stroke,
            "stroke-dasharray": `${Math.max(0, length - gap).toFixed(2)} ${(circumference - length + gap).toFixed(2)}`,
            "stroke-dashoffset": (-offset).toFixed(2),
            transform: `rotate(-90 ${size / 2} ${size / 2})`,
        });
        const share = Math.round((counts.get(status) / total) * 100);
        segment.addEventListener("pointermove", (event) => tooltip.show(
            [[label, tone, true], [`${counts.get(status)} of ${total} runs (${share}%)`, null]], event.clientX, event.clientY));
        segment.addEventListener("pointerleave", () => tooltip.hide());
        chart.append(segment);
        offset += length;
    }
    const center = svgEl("text", { class: "donut__total", x: size / 2, y: size / 2 + 2, "text-anchor": "middle" });
    center.textContent = numberFormat.format(total);
    const caption = svgEl("text", { class: "donut__caption", x: size / 2, y: size / 2 + 22, "text-anchor": "middle" });
    caption.textContent = total === 1 ? "run" : "runs";
    chart.append(center, caption);
    figure.replaceChildren(chart);

    legend.replaceChildren(...STATUS_ORDER.map((status) => {
        const { label, tone } = statusInfo(status);
        const count = counts.get(status);
        const share = total ? Math.round((count / total) * 100) : 0;
        return el("li", {},
            el("span", { class: `swatch swatch--${tone}`, "aria-hidden": "true" }),
            el("span", { class: "donut__label", text: label }),
            el("span", { class: "donut__count", text: total ? `${share}% (${count})` : "0" }));
    }));
}

/* ---------- remediation matrix ---------- */

function verdictFor(entry) {
    const before = entry.vulnerable?.status;
    const after = entry.fixed?.status;
    if (!before && !after) return ["No runs yet", "error"];
    if (after === "VULNERABLE") return ["Fix not effective", "issue"];
    if (before === "VULNERABLE" && after === "NOT_VULNERABLE") return ["Remediated", "pass"];
    if (!after) return [before === "VULNERABLE" ? "Flaw found: run on the fixed build" : "Run on the fixed build", "error"];
    if (!before) return ["Run on the vulnerable build", "error"];
    if (before === "NOT_VULNERABLE") return ["Flaw not shown on the vulnerable build", "warn"];
    return ["Needs review", "warn"];
}

function matrixCell(result) {
    const cell = el("td");
    if (!result) {
        cell.append(el("span", { class: "muted", text: "Not run" }));
        return cell;
    }
    cell.append(statusBadge(result.status), el("span", { class: "matrix__when" }, resultTime(result.started_at, { relative: true })));
    return cell;
}

/* ---------- dashboard (results, KPIs, charts, table) ---------- */

function setupDashboard(root, shared) {
    const q = (selector) => root.querySelector(selector);
    const tooltip = makeTooltip(q("[data-tooltip]"));
    const timeline = q("[data-timeline]");
    const timelineCaption = q("[data-timeline-caption]");
    const timelineRows = q("[data-timeline-table] tbody");
    const modeButtons = root.querySelectorAll("[data-timeline-mode]");
    const donutFigure = q("[data-donut-figure]");
    const donutLegend = q("[data-donut-legend]");
    const donutButtons = root.querySelectorAll("[data-donut-build]");
    const matrixRows = q("[data-matrix] tbody");
    const matrixProgress = q("[data-matrix-progress]");
    const activity = q(".activity-list");
    const activityEmpty = q(".activity-empty");
    const lastRun = q("[data-last-run]");
    const controls = q("[data-results-controls]");
    const search = q("#results-search");
    const buildFilter = q("#build-filter");
    const statusFilter = q("#status-filter");
    const refresh = q("[data-reload-results]");
    const feedback = q("#results-status");
    const table = q(".results-table");
    const rows = table.querySelector("tbody");
    const pager = q("[data-pager]");
    const exports = q("[data-results-exports]");
    const clear = q("[data-clear-results]");

    let results = [];
    let visibleResults = [];
    let page = 0;
    let timelineMode = "runs";
    let donutBuild = "all";
    let loading = false;
    let reloadQueued = false;
    let loaded = false;
    let loadFailed = false;
    let skipped = 0;

    function setKpi(name, value, note) {
        q(`[data-kpi="${name}"]`).textContent = value;
        if (note !== undefined) q(`[data-kpi-note="${name}"]`).textContent = note;
    }

    function renderKpis() {
        const batches = new Set(results.map((r) => r.batch_id).filter(Boolean));
        const tests = new Set(results.map((r) => r.test_id));
        const latest = latestByTest(results);
        const vulnLatest = [...latest.values()].map((e) => e.vulnerable).filter(Boolean);
        const fixedLatest = [...latest.values()].map((e) => e.fixed).filter(Boolean);
        const open = vulnLatest.filter((r) => r.status === "VULNERABLE").length;
        const cleared = fixedLatest.filter((r) => r.status === "NOT_VULNERABLE").length;
        const timed = results.filter((r) => Number.isFinite(r.duration_ms));
        const requests = results.reduce((sum, r) => sum + (r.request_count ?? 0), 0);

        setKpi("total", results.length ? numberFormat.format(results.length) : "0",
            results.length
                ? `${tests.size} ${tests.size === 1 ? "test" : "tests"} covered · ${batches.size} Run All ${batches.size === 1 ? "batch" : "batches"}`
                : "Run a test to record the first result");
        setKpi("open", vulnLatest.length ? String(open) : "—",
            vulnLatest.length ? `of ${vulnLatest.length} tested on the vulnerable build` : "No vulnerable-build runs yet");
        setKpi("cleared", fixedLatest.length ? `${cleared} / ${fixedLatest.length}` : "—",
            fixedLatest.length ? "Tests passing on the fixed build" : "No fixed-build runs yet");
        q("[data-kpi-meter]").style.width = `${fixedLatest.length ? (cleared / fixedLatest.length) * 100 : 0}%`;
        const avg = timed.length ? timed.reduce((s, r) => s + r.duration_ms, 0) / timed.length : null;
        setKpi("speed", formatMs(avg), results.length ? `${numberFormat.format(requests)} HTTP requests sent in total` : "Per test run");

        lastRun.replaceChildren(results.length ? resultTime(results[0].started_at, { relative: true }) : "No runs yet");
    }

    function renderTimelineCard() {
        const data = bucketize(results);
        renderTimeline(timeline, data, timelineMode, tooltip);
        timelineCaption.textContent = data
            ? `${timelineMode === "runs" ? "Saved runs" : "Average test time"} per ${data.unit}`
            : "Runs over time";
        timelineRows.replaceChildren(...(data?.buckets ?? []).filter((b) => b.runs).map((b) => el("tr", {},
            el("th", { scope: "row", text: b.label }),
            el("td", { text: String(b.runs) }),
            el("td", { text: String(b.issue) }),
            el("td", { text: String(b.pass) }),
            el("td", { text: String(b.review) }),
            el("td", { text: formatMs(b.avg) }))));
    }

    function renderDonutCard() {
        const subset = donutBuild === "all" ? results : results.filter((r) => classifyBuild(r.build) === donutBuild);
        renderDonut(donutFigure, donutLegend, subset, tooltip);
    }

    function renderMatrix() {
        const latest = latestByTest(results);
        const ids = [...new Set([...shared.tests.map((t) => t.id), ...latest.keys()])].sort();
        const names = new Map(shared.tests.map((t) => [t.id, t.name]));
        for (const r of results) if (!names.has(r.test_id)) names.set(r.test_id, r.name);
        let remediated = 0;
        matrixRows.replaceChildren(...ids.map((id) => {
            const entry = latest.get(id) ?? {};
            const [verdict, tone] = verdictFor(entry);
            if (verdict === "Remediated") remediated++;
            const head = el("th", { scope: "row" }, el("span", { class: "results-test-id", text: id }), names.get(id) ?? "");
            return el("tr", {}, head, matrixCell(entry.vulnerable), matrixCell(entry.fixed),
                el("td", {}, el("span", { class: `verdict verdict--${tone}`, text: verdict })));
        }));
        if (!ids.length) {
            matrixRows.append(el("tr", {}, el("td", { colspan: "4", class: "muted", text: "Test definitions are loading." })));
        }
        matrixProgress.hidden = !ids.length;
        q("[data-matrix-meter]").style.width = `${ids.length ? (remediated / ids.length) * 100 : 0}%`;
        q("[data-matrix-summary]").textContent = `${remediated} of ${ids.length} tests remediated (flaw shown before the fix, blocked after it)`;
    }

    function renderActivity() {
        activity.replaceChildren(...results.slice(0, 6).map((r) => {
            const { tone } = statusInfo(r.status);
            return el("li", { class: "activity" },
                el("span", { class: `activity__dot tone--${tone}`, "aria-hidden": "true" }),
                el("div", { class: "activity__body" },
                    el("strong", { text: `${r.test_id} · ${r.name}` }),
                    el("span", { class: "activity__details" }, statusBadge(r.status), ` on the ${(buildLabels.get(r.build) ?? "unknown").toLowerCase()} build`)),
                el("span", { class: "activity__time" }, resultTime(r.started_at, { relative: true })));
        }));
        activityEmpty.hidden = results.length > 0;
    }

    function detailRow(result, id) {
        const list = el("dl", { class: "result-details result-details--grid" });
        const pairs = [
            ["Observed", result.observed],
            ["Note", result.note],
            ["Route", [result.method, result.target_route].filter(Boolean).join(" ")],
            ["Baseline", result.evidence.baseline],
            ["Attempt", result.evidence.attempt],
            ["Regression", regressionText(result.regression)],
            ["Batch", result.batch_id],
            ["Result ID", result.result_id],
        ];
        for (const [term, value] of pairs) {
            if (value) list.append(el("div", {}, el("dt", { text: term }), el("dd", { text: value })));
        }
        if (result.evidence.snippet) {
            list.append(el("div", { class: "result-details__wide" }, el("dt", { text: "Evidence snippet" }),
                el("dd", {}, el("code", { text: result.evidence.snippet }))));
        }
        const cell = el("td", { colspan: "7" }, list);
        return el("tr", { class: "detail-row", id, hidden: true }, cell);
    }

    function resultRows(result, index) {
        const row = el("tr");
        const heading = el("th", { scope: "row" }, el("span", { class: "results-test-id", text: result.test_id }), result.name);
        const detailId = `result-detail-${page}-${index}`;
        const toggle = el("button", {
            class: "row-toggle", type: "button", "aria-expanded": "false", "aria-controls": detailId,
            "aria-label": `Details for ${result.test_id} ${result.name}`,
        }, "Details");
        const detail = detailRow(result, detailId);
        toggle.addEventListener("click", () => {
            const open = toggle.getAttribute("aria-expanded") === "true";
            toggle.setAttribute("aria-expanded", String(!open));
            detail.hidden = open;
        });
        row.append(heading,
            el("td", { text: buildLabels.get(result.build) ?? "Unknown" }),
            el("td", {}, statusBadge(result.status)),
            el("td", { class: "num", text: formatMs(result.duration_ms ?? NaN) }),
            el("td", { class: "num", text: result.request_count === null ? "—" : String(result.request_count) }),
            el("td", {}, resultTime(result.started_at)),
            el("td", {}, toggle));
        return [row, detail];
    }

    function renderResults() {
        const term = search.value.trim().toLowerCase();
        visibleResults = results.filter((r) => {
            const matchesBuild = buildFilter.value === "all" || classifyBuild(r.build) === buildFilter.value;
            const matchesStatus = statusFilter.value === "all" || r.status === statusFilter.value;
            const matchesTerm = !term || [r.test_id, r.name, r.observed, r.note].some((v) => v.toLowerCase().includes(term));
            return matchesBuild && matchesStatus && matchesTerm;
        });
        const pages = Math.max(1, Math.ceil(visibleResults.length / PAGE_SIZE));
        page = Math.min(page, pages - 1);
        const start = page * PAGE_SIZE;
        const slice = visibleResults.slice(start, start + PAGE_SIZE);
        rows.replaceChildren(...slice.flatMap(resultRows));
        table.hidden = slice.length === 0;
        exports.hidden = table.hidden;
        pager.hidden = visibleResults.length <= PAGE_SIZE;
        q("[data-pager-info]").textContent = visibleResults.length
            ? `Showing ${start + 1}–${start + slice.length} of ${visibleResults.length}`
            : "";
        q('[data-page="prev"]').disabled = page === 0;
        q('[data-page="next"]').disabled = page >= pages - 1;

        const count = visibleResults.length;
        const countMessage = count === 1 ? "1 saved result." : `${count} saved results.`;
        const emptyMessage = results.length ? "No saved results match these filters." : "No saved results yet.";
        const summary = (count ? countMessage : emptyMessage) + (skipped ? ` ${skipped} unreadable record(s) skipped.` : "");
        if (loadFailed) {
            feedback.textContent = loaded
                ? `Refresh failed. Showing previously loaded results. ${summary}`
                : "Could not load saved results. Try Refresh.";
        } else {
            feedback.textContent = summary;
        }
    }

    function renderAll() {
        renderKpis();
        renderTimelineCard();
        renderDonutCard();
        renderMatrix();
        renderActivity();
        renderResults();
        shared.onResults?.(results);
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
            const response = await fetch(root.dataset.resultsUrl, {
                headers: { Accept: "application/json" }, mode: "same-origin", redirect: "error", cache: "no-store",
            });
            if (!response.ok) throw new Error("Could not load saved results");
            const payload = await response.json();
            if (!Array.isArray(payload?.data?.results)) throw new Error("Invalid saved-results response");
            skipped = 0;
            results = payload.data.results.flatMap((raw) => {
                try {
                    return [normalize(raw)];
                } catch {
                    skipped++;
                    return [];
                }
            });
            loaded = true;
            loadFailed = false;
        } catch {
            loadFailed = true;
        } finally {
            loading = false;
            refresh.removeAttribute("aria-disabled");
        }
        renderAll();
        if (reloadQueued) {
            reloadQueued = false;
            loadResults();
        }
    }

    function pressed(buttons, active) {
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === active)));
    }

    modeButtons.forEach((button) => button.addEventListener("click", () => {
        timelineMode = button.dataset.timelineMode;
        pressed(modeButtons, button);
        renderTimelineCard();
    }));
    donutButtons.forEach((button) => button.addEventListener("click", () => {
        donutBuild = button.dataset.donutBuild;
        pressed(donutButtons, button);
        renderDonutCard();
    }));
    controls.hidden = false;
    refresh.hidden = false;
    for (const input of [buildFilter, statusFilter]) {
        input.addEventListener("change", () => { page = 0; renderResults(); });
    }
    search.addEventListener("input", () => { page = 0; renderResults(); });
    q('[data-page="prev"]').addEventListener("click", () => { page--; renderResults(); });
    q('[data-page="next"]').addEventListener("click", () => { page++; renderResults(); });
    refresh.addEventListener("click", loadResults);
    exports.querySelectorAll("[data-export-summary]").forEach((button) => {
        button.addEventListener("click", () => downloadSummary(visibleResults, button.dataset.exportSummary));
    });
    if (clear) {
        clear.hidden = false;
        clear.addEventListener("click", async () => {
            if (!window.confirm("Delete all saved results? Exports and the report will be empty afterwards.")) return;
            try {
                const response = await fetch(root.dataset.resultsUrl, { method: "DELETE", mode: "same-origin", redirect: "error" });
                if (!response.ok) throw new Error("Clear failed");
            } catch {
                feedback.textContent = "Could not clear saved results.";
                return;
            }
            loadResults();
        });
    }
    let resizeFrame = 0;
    new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(renderTimelineCard);
    }).observe(timeline);
    window.setInterval(refreshRelativeTimes, 30000);
    loadResults();
    return { reload: loadResults, rerenderMatrix: renderMatrix };
}

/* ---------- scan controls: forms from /api/v1/config, Run and Run All ---------- */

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
    const id = `field-${test.id}-${field.name}`;
    const label = el("label", { for: id, text: field.label + (field.required ? "" : " (optional)") });
    // Number fields are text inputs with a numeric keypad, so whatever is typed reaches the API
    // and its range/type message is shown (a type="number" input reports bad text as "").
    const input = el("input", {
        id, name: field.name, type: field.type === "password" ? "password" : "text",
        inputmode: field.type === "number" ? "numeric" : null,
        autocomplete: "off", spellcheck: "false",
        maxlength: field.max_length || null,
        "aria-describedby": `${id}-error`,
    });
    if (field.default !== undefined && field.default !== null) input.value = String(field.default);
    const error = el("p", { class: "field-error", id: `${id}-error`, hidden: true });
    return el("div", { class: "test-field" }, label, input, error);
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

function renderTestResult(card, raw) {
    let result;
    try {
        result = normalize(raw);
    } catch {
        return;
    }
    const section = card.querySelector("[data-test-result]");
    const meta = card.querySelector("[data-result-meta]");
    const details = card.querySelector("[data-result-details]");
    meta.replaceChildren(statusBadge(result.status), " ", resultTime(result.started_at, { relative: true }),
        ` · ${result.request_count ?? 0} requests · ${formatMs(result.duration_ms ?? 0)}`);
    const rows = [
        ["Observed", result.observed],
        ["Note", result.note],
        ["Baseline", result.evidence.baseline],
        ["Attempt", result.evidence.attempt],
        ["Evidence snippet", result.evidence.snippet],
        ["Regression", regressionText(result.regression)],
    ];
    details.replaceChildren();
    for (const [term, value] of rows) {
        if (!value) continue;
        const dd = el("dd");
        if (term === "Evidence snippet") dd.append(el("code", { text: value }));   // response text stays text
        else dd.textContent = value;
        details.append(el("dt", { text: term }), dd);
    }
    section.hidden = false;
}

function setupScanner(root, shared) {
    const list = root.querySelector("[data-test-list]");
    const template = root.querySelector("#test-card-template");
    const status = root.querySelector("#scanner-status");
    const buildPill = root.querySelector("[data-scanner-build]");
    const targetText = root.querySelector("[data-scanner-target]");
    const runAll = root.querySelector("[data-run-all]");
    const quickRunAll = root.querySelector('[data-quick="run-all"]');
    const detect = root.querySelector("[data-detect-build]");
    const api = root.dataset.apiBase;
    const cards = new Map();
    let busy = false;

    function setBusy(value, message) {
        busy = value;
        root.toggleAttribute("aria-busy", value);
        for (const button of root.querySelectorAll("[data-run-control]")) button.disabled = value;
        if (message !== undefined) status.textContent = message;
    }

    function showBuild(build) {
        buildPill.textContent = buildLabels.get(build) ?? "Unknown";
        buildPill.className = `build-pill build-pill--${buildLabels.has(build) ? build : "unknown"}`;
    }

    function showLatest(results) {
        const latest = new Map();
        for (const r of results) if (!latest.has(r.test_id)) latest.set(r.test_id, r);
        for (const [id, { card }] of cards) {
            const slot = card.querySelector("[data-test-latest]");
            const r = latest.get(id);
            slot.replaceChildren(...(r ? [statusBadge(r.status)] : []));
            slot.title = r ? `Latest: ${statusInfo(r.status).label} on the ${(buildLabels.get(r.build) ?? "unknown").toLowerCase()} build` : "";
        }
    }

    async function loadConfig() {
        status.textContent = "Loading test definitions…";
        try {
            const { response, payload } = await apiRequest(root.dataset.configUrl);
            if (!response.ok || !Array.isArray(payload?.data?.tests)) throw new Error("bad config");
            const data = payload.data;
            targetText.textContent = data.target;
            showBuild(data.build);
            if (!shared.tests.length) {
                shared.tests = data.tests;
                list.replaceChildren(...data.tests.map(buildCard));
                shared.dashboard?.rerenderMatrix();
                showLatest(shared.results);
            }
            status.textContent = data.build === "unreachable"
                ? "The portal is not reachable. Start it on port 5000, then select Re-check build."
                : `${shared.tests.length} tests ready against the ${(buildLabels.get(data.build) ?? "unknown").toLowerCase()} build.`;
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
                status.textContent = `${test.id} finished: ${statusInfo(payload.data.status).label}.`;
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
        shared.dashboard?.reload();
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
                const counts = payload.data.results.map((r) => `${r.test_id} ${statusInfo(r.status).label}`);
                status.textContent = `Run all finished: ${counts.join(", ")}.`;
            } else {
                const fields = payload?.error?.fields ?? {};
                for (const { form, test } of cards.values()) {
                    if (showFieldErrors(form, test, fields, `${test.id}.`)) formError(form, "Fix the highlighted inputs.");
                }
                status.textContent = apiErrorMessage(payload, `Run all could not start (HTTP ${response.status}).`);
            }
        } catch {
            status.textContent = "The VisioScan API did not respond.";
        } finally {
            setBusy(false);
        }
        shared.dashboard?.reload();
    }

    runAll.addEventListener("click", runEverything);
    quickRunAll?.addEventListener("click", runEverything);
    detect.addEventListener("click", () => { if (!busy) loadConfig(); });
    loadConfig();
    return { showLatest };
}

/* ---------- sidebar: highlight the section in view ---------- */

function setupScrollSpy() {
    const links = new Map([...document.querySelectorAll(".sidebar__nav [data-nav]")].map((a) => [a.dataset.nav, a]));
    const sections = [...links.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    if (!sections.length || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!visible) return;
        for (const [id, link] of links) {
            if (id === visible.target.id) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
        }
    }, { rootMargin: "-20% 0px -65% 0px" });
    sections.forEach((section) => observer.observe(section));
}

/* ---------- boot ---------- */

const appRoot = document.querySelector("[data-app]");
if (appRoot) {
    const shared = { tests: [], results: [], dashboard: null, scanner: null };
    shared.onResults = (results) => {
        shared.results = results;
        shared.scanner?.showLatest(results);
    };
    shared.dashboard = setupDashboard(appRoot, shared);
    shared.scanner = setupScanner(appRoot, shared);
    setupScrollSpy();
}

const printButton = document.querySelector("[data-print-report]");
if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener("click", () => window.print());
}
