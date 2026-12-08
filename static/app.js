"use strict";

const app = document.querySelector("#app");
const announce = document.querySelector("#announcer");
const docs = {
  session: "https://docs.factory.com/factory-app/quickstart",
  mission: "https://docs.factory.com/missions/overview",
  planning: "https://docs.factory.com/missions/planning",
  workstream: "https://docs.factory.com/workstreams/overview",
  continuation: "https://docs.factory.com/workstreams/quickstart#continue-a-mission-as-a-workstream",
  pull: "https://docs.factory.com/workstreams/pull-requests",
  streamsAutomation: "https://docs.factory.com/workstreams/automations",
  automation: "https://docs.factory.com/automations/custom",
};
const forms = {
  session: {
    number: "01", name: "Session", label: "ONE INVESTIGATION", title: "Find the drift.",
    summary: "A West-region total changes after the port. Use one Droid conversation to debug the SQL and prove a fix.",
    lesson: "Use a Session when the next step is a focused investigation, review, or edit you can steer in one conversation.",
    tradeoff: "Turn a one-off fix into a Mission when it becomes a bounded deliverable with multiple implementation and validation steps. If ownership and decisions will outlive that deliverable, use a Workstream.",
    cta: "Debug a mismatch", icon: '<path d="m6 7 5 5-5 5m8 0h5"/>',
  },
  mission: {
    number: "02", name: "Mission", label: "ONE DEFINED OUTCOME", title: "Ship the sales slice.",
    summary: "Port daily retail sales with a fixed acceptance rule. Approve the plan, check milestones, and deliver the slice.",
    lesson: "Use a Mission when you know what done means. Review a plan up front and let the Mission carry the work through implementation and validation milestones.",
    tradeoff: "Use a Session for one small change you want to steer directly. Use a Workstream when the goal keeps evolving and multiple owners need a common ledger beyond the slice.",
    cta: "Approve a migration plan", icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="m12 12 6-6"/>',
  },
  workstream: {
    number: "03", name: "Workstream", label: "ONE ONGOING PROGRAM", title: "Coordinate the cutover.",
    summary: "Keep independent owners, a pull request, and recurring reconciliation visible while the migration keeps moving.",
    lesson: "Use a Workstream for ongoing coordination. The orchestrator tracks shared tasks, decisions, PRs, and artifacts while worker agents do their tasks in regular Droid sessions.",
    tradeoff: "If one approved plan and a clear finish line are enough, use a Mission. If there is one narrow intervention and no ongoing coordination, stay in a Session.",
    cta: "Open the migration ledger", icon: '<path d="M5 6h5v5H5zm10 0h5v5h-5zM10 15h5v5h-5zm-3-4v2h10v-2m-5 2v2"/>',
  },
};

const sessionState = () => ({ code: "broken_sql", baseline: null, fixed: null, patched: false });
const missionState = () => ({ stage: 0, approved: false, baseline: null, fixed: null, delivered: false, handoff: null });
const workstreamState = () => ({
  tab: 0, task: 0, candidate: "broken", ci: null, reviewed: false, merged: false,
  destination: "standalone", autoCandidate: "fixed", latest: null, runNumber: 0, history: [], feed: [], carried: null,
});
const independent = { session: sessionState(), mission: missionState(), workstream: workstreamState() };
const guided = { chapter: 0, session: sessionState(), mission: missionState(), workstream: workstreamState() };
const chapters = ["Session", "Mission", "Workstream"];
let catalog = null;
let catalogError = false;
let catalogBusy = false;

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const current = () => {
  const key = location.hash.slice(1);
  return ["overview", "cases", "guide", "journey", ...Object.keys(forms)].includes(key) ? key : "overview";
};
const activeForm = () => current() === "journey" ? chapters[guided.chapter].toLowerCase() : current();
const activeData = () => (current() === "journey" ? guided : independent)[activeForm()];
const pill = (message, kind = "") => `<span class="pill ${kind}">${message}</span>`;
const button = (action, label, { disabled = false, secondary = false, value = "" } = {}) =>
  `<button type="button" class="btn${secondary ? " secondary" : ""}" data-action="${action}" data-value="${value}" data-focus="${action}:${value}"${disabled ? " disabled" : ""}>${label}</button>`;
const docLink = (kind, label) => `<a class="doc-link" href="${docs[kind]}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
const heading = (label, title, extra = "") => `<div class="panel-head"><div><p class="label">${label}</p><h2 tabindex="-1" data-spot>${title}</h2></div>${extra}</div>`;
const icon = (key) => `<span class="form-icon ${key}" aria-hidden="true"><svg viewBox="0 0 24 24">${forms[key].icon}</svg></span>`;
const error = (s) => s.error ? '<p class="callout bad" role="alert">Could not run the local parity check. Check that the Python server is running, then try again.</p>' : "";
const busy = (s, job) => s.busy === job;
const checks = (steps, selected, action) => `<ol class="checkpoint-bar">${steps.map((step, index) => {
  const here = index === selected ? ' aria-current="step"' : "";
  const inside = `<small>${step.meta || `0${index + 1}`}</small>${step.label}`;
  return `<li>${action
    ? `<button type="button" data-action="${action}" data-value="${index}" data-focus="${action}:${index}"${here}${step.disabled ? " disabled" : ""}>${inside}</button>`
    : `<span class="checkpoint-static"${here}>${inside}</span>`}</li>`;
}).join("")}</ol>`;

function diagram() {
  return `<figure class="diagram" aria-label="Migration map from Teradata through a SQL parity check to Databricks">
    <svg viewBox="0 0 438 303" aria-hidden="true">
      <defs><pattern id="dots" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#719786" opacity=".35"/></pattern></defs>
      <rect x="1" y="1" width="436" height="301" rx="15" fill="#1d382e" stroke="#4c6a58"/>
      <rect x="15" y="41" width="408" height="247" rx="8" fill="url(#dots)"/>
      <path d="M18 41H420m-402 218h402" stroke="#4c6a58"/>
      <g font-family="ui-monospace, monospace" font-size="10" letter-spacing="1">
        <text x="18" y="26" fill="#dcf496">FIG. 01</text><text x="79" y="26" fill="#c2d3c5">RETAIL SALES / MIGRATION MAP</text>
        <text x="24" y="279" fill="#c2d3c5">TERADATA</text><text x="182" y="279" fill="#dcf496">PARITY CHECK</text><text x="343" y="279" fill="#c2d3c5">DATABRICKS</text>
      </g>
      <path d="M68 175h72l33-43h91l30 43h76" fill="none" stroke="#dcf496" stroke-width="2"/>
      <path d="M68 175h73l30 41h94l31-41" fill="none" stroke="#ebac86" stroke-width="1.5" stroke-dasharray="5 5"/>
      <rect x="28" y="122" width="79" height="107" rx="11" fill="#233e34" stroke="#739083"/>
      <rect x="168" y="80" width="101" height="105" rx="12" fill="#2c4837" stroke="#dcf496"/>
      <rect x="331" y="122" width="79" height="107" rx="11" fill="#233e34" stroke="#739083"/>
      <g fill="none" stroke="#c1ddbf" stroke-width="1.6" stroke-linejoin="round">
        <ellipse cx="67.5" cy="156" rx="19" ry="7"/><path d="M48.5 156v34c0 9 38 9 38 0v-34M48.5 168c0 9 38 9 38 0m-38 11c0 9 38 9 38 0"/>
        <path d="m349 159 21.5-10 21.5 10-21.5 11zm0 12 21.5 11 21.5-11m-43 12 21.5 11 21.5-11"/>
      </g>
      <circle cx="218.5" cy="132" r="28" fill="#39583f" stroke="#8ea575"/><path d="m206 132 8 8 17-19" fill="none" stroke="#dcf496" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <g fill="#dcf496"><circle cx="107" cy="175" r="3.5"/><circle cx="331" cy="175" r="3.5"/></g>
      <circle cx="218.5" cy="216" r="3.5" fill="#ebac86"/>
    </svg>
  </figure>`;
}

function overview() {
  return `<section class="hero" aria-labelledby="page-title">
    <div class="hero-copy">
      <p class="eyebrow">FIELD LAB 01 · DATA PLATFORM MIGRATION</p>
      <h1 id="page-title" tabindex="-1">Grandma’s platform <em>retirement.</em></h1>
      <p>Move daily sales from Grandma’s Teradata to Grandson’s Databricks. Learn when to use a Session, a Mission, or a Workstream by running the same SQL check at three different scales.</p>
      <div class="hero-actions"><a class="btn light" id="start-guided" href="#journey">Start the guided run <span aria-hidden="true">↗</span></a><a class="hero-link" href="#cases">Try a standalone scenario</a></div>
    </div>${diagram()}
  </section>
  <div class="demo-index"><b>THE ROUTE</b><span>Teradata → SQLite rehearsal → Databricks</span><span>01 / RETAIL SALES</span></div>
  <section id="cases" aria-labelledby="cases-title">
    <div class="section-heading"><div><p class="eyebrow">STANDALONE SCENARIOS</p><h2 id="cases-title" tabindex="-1">Pick the size of the job.</h2></div><p>Each lab starts fresh and works on its own. The guided run connects all three.</p></div>
    <div class="route-grid">${Object.entries(forms).map(([key, form]) =>
      `<a class="route-card" id="open-${key}" href="#${key}"><span class="card-header">${icon(key)}<span>${form.number} / ${form.label}</span></span><h3>${form.name}</h3><p>${form.summary}</p><span class="card-cta">${form.cta}<span aria-hidden="true">↗</span></span></a>`
    ).join("")}</div>
  </section>`;
}

const tasks = [
  { title: "Port daily sales", owner: "Mina · SQL owner", detail: "Owns the candidate patch and the pull request for the sales slice. The reconciliation owner can work in parallel." },
  { title: "Reconcile CDC", owner: "Ravi · Data quality", detail: "Checks the candidate against the legacy baseline and owns the recurring parity monitor. A passing check is evidence, not merge approval." },
  { title: "Plan cutover", owner: "Jules · Platform", detail: "Drafts rollback and cutover steps while SQL and reconciliation move independently. Production cutover is outside this lab." },
];

function ledgerPanel(s) {
  const selected = tasks[s.task];
  const statuses = [
    s.merged ? "MERGED IN DEMO" : "PR OPEN",
    s.ci?.passed ? "PARITY VERIFIED" : "IN PROGRESS",
    s.merged ? "READY FOR PLANNING" : "WAITS ON PR",
  ];
  return `<section class="panel">${heading("FACTORY DEMO · SHARED LEDGER", "Coordinate three owners", pill("3 TASKS"))}
    <div class="task-grid" role="group" aria-label="Tasks">${tasks.map((task, i) => `<button type="button" class="task-button" data-action="task" data-value="${i}" data-focus="task:${i}" aria-pressed="${s.task === i}"><span class="label">TASK-0${i + 1} · ${statuses[i]}</span><strong>${task.title}</strong><small>${task.owner}</small></button>`).join("")}</div>
    <div class="callout"><strong>${selected.owner}</strong>${selected.detail}</div>
    <p class="callout"><strong>The orchestrator and worker sessions</strong>The orchestrator maintains the ledger and coordinates the dependencies. Mina, Ravi, and Jules represent worker agents in regular Droid sessions, not three separate Missions.</p>
  </section>
  <section class="panel">${heading("FACTORY DEMO · DELIVERED RESULTS", "Workstream automation feed", pill(`${s.feed.length} DELIVERED`))}
    ${s.feed.length ? `<ul class="feed">${s.feed.map((run) => `<li><strong>Run ${run.number} · ${run.trigger}</strong><span>${run.result.passed ? "Parity passed" : "Parity failed"}. ${brief(run.result, true)}</span></li>`).join("")}</ul>`
      : "<p>No deliveries yet. Simulate a scheduled run with the Workstream destination to add a result here.</p>"}
  </section>`;
}

function pullPanel(s) {
  const hasPatch = s.candidate === "fixed";
  return `<section class="panel">${heading("GITHUB PR DEMO · #24", "Port daily retail sales", pill(s.merged ? "MERGED IN DEMO" : "OPEN IN DEMO", s.merged ? "good" : "neutral"))}
    <p><strong>Author:</strong> Mina · <strong>Base:</strong> main · <strong>Sample branch rules:</strong> passing CI and human approval.</p>
    <ul class="check-list">
      <li><strong>Candidate revision</strong>${pill(hasPatch ? "PATCH APPLIED" : "ORIGINAL", hasPatch ? "good" : "")}</li>
      <li><strong>CI · silver-sales-parity</strong>${pill(s.ci ? s.ci.passed ? "PASS" : "FAIL" : "NOT RUN", s.ci ? s.ci.passed ? "good" : "bad" : "")}</li>
      <li><strong>Human review</strong>${pill(s.reviewed ? "APPROVED" : "REQUIRED", s.reviewed ? "good" : "neutral")}</li>
    </ul>
    <p>${s.merged ? "The demo recorded both gates and the merge. No GitHub pull request was opened or merged." :
      s.reviewed ? "Both gates are satisfied. A separate merge action records the simulated merge." :
      s.ci?.passed ? "Green CI is necessary but not sufficient. Review the diff and explicitly record human approval before merging." :
      s.ci ? "The failed check blocks review and merge. Apply the proposed patch; this clears the previous check." :
      "Run the parity check for this revision. Review and merge stay blocked while the check is missing or failed."}</p>
    ${error(s)}
    <div class="actions">
      ${button("run-ci", busy(s, "run-ci") ? "Running CI…" : "Run CI parity", { disabled: s.merged || !!s.busy, secondary: !!s.ci?.passed })}
      ${!hasPatch ? button("apply-pr", "Apply proposed patch", { disabled: !s.ci || s.ci.passed || !!s.busy, secondary: true }) : ""}
      ${button("review-pr", "Approve as reviewer", { disabled: !s.ci?.passed || s.reviewed || s.merged || !!s.busy, secondary: true })}
      ${button("merge-pr", "Merge demo PR", { disabled: !s.reviewed || s.merged || !!s.busy })}
    </div>
    ${s.ci ? resultPanel(s.ci) : ""}
  </section>
  <section class="panel">${heading("PROPOSED CHANGE · SQL DIFF", "Inspect the cancellation fix")}
    <p>${hasPatch ? "Shown as applied to the demo PR." : "Preview the patch before applying it to the demo PR."} The Databricks candidates use portable SQL that SQLite runs locally; no Databricks runtime is involved.</p>
    ${catalog ? codeBlock(catalog.diff, "Databricks SQL · original → corrected", true) : codeUnavailable()}
  </section>`;
}

function automationPanel(s) {
  const run = s.latest;
  return `<section class="panel">${heading("FACTORY DEMO · RECURRING AUTOMATION", "Monitor nightly parity", pill("02:00 UTC DAILY", "neutral"))}
    <p>Try two setups: run a separate standalone check now, or simulate a nightly tick with a chosen destination. Each runs SQLite now; neither creates a real schedule.</p>
    <div class="automation-options">
      <fieldset${s.busy ? " disabled" : ""}><legend class="label">SCHEDULED RESULT DESTINATION</legend>
        <label class="choice"><input type="radio" name="destination" value="standalone" data-focus="destination:standalone"${s.destination === "standalone" ? " checked" : ""}> <span><strong>Standalone history</strong><br><span class="subtle">The scheduled result stays with the automation.</span></span></label>
        <label class="choice"><input type="radio" name="destination" value="workstream" data-focus="destination:workstream"${s.destination === "workstream" ? " checked" : ""}> <span><strong>Migration Workstream</strong><br><span class="subtle">In Factory, runs usually report to the orchestrator or an agent’s session. Here the result appears in the shared ledger’s demo feed.</span></span></label>
      </fieldset>
      <label class="subtle" for="automation-candidate">Candidate to monitor <select id="automation-candidate" data-focus="automation-candidate:"${s.busy ? " disabled" : ""}><option value="fixed"${s.autoCandidate === "fixed" ? " selected" : ""}>Corrected Databricks port</option><option value="broken"${s.autoCandidate === "broken" ? " selected" : ""}>Original Databricks port</option></select></label>
    </div>
    ${error(s)}
    <div class="actions">
      ${button("run-manual", busy(s, "run-manual") ? "Running standalone…" : "Run standalone check now", { disabled: !!s.busy, secondary: true })}
      ${button("run-scheduled", busy(s, "run-scheduled") ? "Running scheduled check…" : "Simulate scheduled tick", { disabled: !!s.busy })}
    </div>
    ${run ? `<div class="callout"><strong>Run ${run.number} · ${run.trigger}</strong>Delivered to ${run.destination === "workstream" ? "the Migration Workstream feed" : "standalone history only"}. ${
      run.destination === "workstream" ? `<div class="actions">${button("workstream-tab", "View workstream feed", { value: 0, secondary: true })}</div>` : "No workstream entry was added."
    }</div>${resultPanel(run.result)}` : ""}
  </section>
  <section class="panel">${heading("FACTORY DEMO · STANDALONE RESULTS", "Standalone automation history", pill(`${s.history.length} RUNS`))}
    ${s.history.length ? `<ul class="feed">${s.history.map((item) => `<li><strong>Run ${item.number} · ${item.trigger}</strong><span>${item.result.passed ? "Parity passed" : "Parity failed"}. ${brief(item.result, true)}</span></li>`).join("")}</ul>`
      : "<p>No standalone results yet. Run a standalone check or choose Standalone history as the scheduled destination.</p>"}</section>`;
}

function workstreamPanel(s) {
  return `${checks([
    { label: "Shared ledger", meta: "TASKS" },
    { label: "Pull request", meta: "PR #24" },
    { label: "Automations", meta: "MONITOR" },
  ], s.tab, "workstream-tab")}${[ledgerPanel, pullPanel, automationPanel][s.tab](s)}`;
}

function artifacts(key, s) {
  if (key === "session") return !s.baseline ? "<p>Run the original candidate to collect the first artifact.</p>" :
    `<div class="artifact"><p class="label">01 · Baseline failure</p><p>${brief(s.baseline, true)}</p></div>
    ${s.fixed ? `<div class="artifact"><p class="label">02 · Corrected check</p><p>${brief(s.fixed)}</p></div>` : ""}`;
  if (key === "mission") return `<div class="artifact"><p class="label">01 · Slice plan</p><p>${s.approved ? "Approved: daily regional sales only." : "Awaiting approval."}</p></div>
    ${s.baseline ? `<div class="artifact"><p class="label">02 · ${s.handoff ? "Carried Session run" : "Mission baseline"}</p><p>${brief(s.baseline, true)}</p></div>` : ""}
    ${s.fixed ? `<div class="artifact"><p class="label">03 · Mission validation</p><p>${brief(s.fixed)}</p></div>` : ""}`;
  return `${s.carried ? `<div class="artifact"><p class="label">01 · Continued Mission</p><p>Approved plan and completed milestones. ${brief(s.carried.fixed)}</p></div><div class="artifact"><p class="label">02 · Original Session evidence</p><p>${brief(s.carried.baseline, true)}</p></div>` : ""}
    <div class="artifact"><p class="label">PR #24 · Parity evidence</p><p>${brief(s.ci, true)}</p></div>
    <div class="artifact"><p class="label">AUTOMATION · WORKSTREAM DELIVERIES</p><p>${s.feed.length} in the shared feed.</p></div>`;
}

function route() {
  const isGuided = current() === "journey";
  const key = activeForm();
  const form = forms[key];
  const s = activeData();
  const available = [true, !!guided.mission.handoff, !!guided.workstream.carried];
  return `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="#overview">Overview</a><span aria-hidden="true">/</span><span>${isGuided ? "Guided run" : `${form.name} lab`}</span></nav>
    <header class="route-header"><div><p class="eyebrow">${isGuided ? `GUIDED RUN · CHAPTER ${guided.chapter + 1} OF 3 · ${form.name}` : `STANDALONE ${form.number} · ${form.name}`}</p>
    <h1 id="page-title" tabindex="-1">${form.title}</h1><p>${form.summary}</p></div>${pill("LOCAL FACTORY DEMO", "neutral")}</header>
    ${isGuided ? checks(chapters.map((name, index) => ({ label: name, disabled: !available[index] })), guided.chapter, "chapter") : ""}
    <div class="workspace">
      <div class="stack">${key === "session" ? sessionPanel(s, isGuided) : key === "mission" ? missionPanel(s, isGuided) : workstreamPanel(s)}</div>
      <aside class="rail" aria-label="Field notes">
        <section class="note tinted"><p class="label">WHY THIS FORM FITS</p><h2>${form.name}</h2><p>${form.lesson}</p><h3>When to switch</h3><p>${form.tradeoff}</p>${docLink(key, "Read the Factory docs")}</section>
        <section class="note"><p class="label">${isGuided ? "GUIDED RUN" : "STANDALONE LAB"}</p><h2>Artifact trail</h2>${artifacts(key, s)}</section>
        <section class="note"><p class="label">BOUNDARIES</p><h2>What runs here?</h2><p>SQLite runs the portable Databricks candidate SQL on synthetic orders and compares it with a hand-reconciled Teradata baseline. Neither vendor engine is run. Product actions are local simulations.</p>
        ${key === "mission" ? docLink("planning", "Mission planning") + (isGuided ? docLink("continuation", "Continue as Workstream") : "") :
          key === "workstream" ? docLink("pull", "Workstream pull requests") + docLink("streamsAutomation", "Workstream automations") + docLink("automation", "Custom automations") : ""}</section>
      </aside>
    </div>`;
}

function render({ initial = false, focus = "", panel = false } = {}) {
  const oldFocus = document.activeElement?.dataset.focus;
  const hadPanelFocus = document.activeElement?.hasAttribute("data-spot");
  const view = current();
  app.innerHTML = view === "guide" ? guide() : (view === "overview" || view === "cases") ? overview() : route();
  for (const item of document.querySelectorAll("[data-nav]")) {
    if (item.dataset.nav === view || (view === "cases" && item.dataset.nav === "overview")) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  if (view === "cases" && initial) {
    document.querySelector("#cases-title").focus();
    return;
  }
  if (initial) {
    window.scrollTo(0, 0);
    app.querySelector("#page-title").focus({ preventScroll: true });
    return;
  }
  if (panel) app.querySelector("[data-spot]")?.focus();
  else if (focus || oldFocus || hadPanelFocus) {
    const target = Array.from(app.querySelectorAll("[data-focus]")).find((el) => el.dataset.focus === (focus || oldFocus) && !el.disabled);
    (target || app.querySelector("[data-spot]"))?.focus({ preventScroll: true });
  }
}

async function loadCatalog() {
  if (catalogBusy) return;
  catalogBusy = true;
  if (catalogError) render();
  try {
    const response = await fetch("/api/catalog");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (!["legacy_sql", "broken_sql", "fixed_sql", "diff"].every((key) => typeof data[key] === "string")) throw new Error("Invalid SQL catalog");
    catalog = data;
    catalogError = false;
  } catch {
    catalogError = true;
  } finally {
    catalogBusy = false;
    if (activeData()) render();
  }
}

async function runParity(s, job, candidate, onResult) {
  if (s.busy) return;
  const focus = `${job}:`;
  s.busy = job;
  s.error = false;
  render({ focus });
  try {
    const response = await fetch("/api/parity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidate }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const result = await response.json();
    if (typeof result.passed !== "boolean" || result.candidate !== candidate || !["expected", "actual", "differences"].every((key) => Array.isArray(result[key]))) throw new Error("Invalid parity result");
    onResult(result);
    if (activeData() === s) announce.textContent = result.passed ? "Local parity passed." : "Local parity failed.";
  } catch {
    s.error = true;
  } finally {
    s.busy = null;
    if (activeData() === s) render();
  }
}

app.addEventListener("click", (event) => {
  const control = event.target.closest("button[data-action]");
  if (!control) return;
  const { action, value } = control.dataset;
  const s = activeData();
  let panel = false;
  switch (action) {
    case "retry-catalog": loadCatalog(); return;
    case "chapter": guided.chapter = Number(value); render({ initial: true }); return;
    case "show-code": s.code = value; break;
    case "session-reset": Object.assign(s, sessionState(), { error: false }); break;
    case "session-baseline":
      runParity(s, action, "broken", (result) => { s.baseline = result; s.code = "broken_sql"; }); return;
    case "session-patch": s.patched = true; s.code = "fixed_sql"; break;
    case "session-fixed":
      runParity(s, action, "fixed", (result) => { s.fixed = result; }); return;
    case "handoff":
      if (!s.fixed?.passed) return;
      if (!guided.mission.handoff) {
        guided.mission.handoff = { baseline: s.baseline, fixed: s.fixed };
        guided.mission.baseline = s.baseline;
      }
      guided.chapter = 1; render({ initial: true }); return;
    case "mission-approve": s.approved = true; s.stage = 1; panel = true; break;
    case "mission-stage": s.stage = Number(value); panel = true; break;
    case "mission-baseline":
      runParity(s, action, "broken", (result) => { s.baseline = result; }); return;
    case "mission-fixed":
      runParity(s, action, "fixed", (result) => { s.fixed = result; }); return;
    case "mission-deliver": if (s.fixed?.passed) s.delivered = true; panel = true; break;
    case "continue-workstream":
      if (!s.delivered) return;
      if (!guided.workstream.carried) guided.workstream.carried = { baseline: s.baseline, fixed: s.fixed };
      guided.chapter = 2; render({ initial: true }); return;
    case "workstream-tab": s.tab = Number(value); panel = true; break;
    case "task": s.task = Number(value); break;
    case "run-ci":
      runParity(s, action, s.candidate, (result) => { s.ci = result; if (!result.passed) s.reviewed = false; }); return;
    case "apply-pr": s.candidate = "fixed"; s.ci = null; s.reviewed = false; break;
    case "review-pr": if (s.ci?.passed) s.reviewed = true; break;
    case "merge-pr": if (s.ci?.passed && s.reviewed) s.merged = true; break;
    case "run-manual":
    case "run-scheduled": {
      const scheduled = action === "run-scheduled";
      const destination = scheduled ? s.destination : "standalone";
      runParity(s, action, s.autoCandidate, (result) => {
        s.runNumber += 1;
        s.latest = { number: s.runNumber, trigger: scheduled ? "Scheduled tick (demo)" : "Manual run (demo)", destination, result };
        if (destination === "workstream") s.feed.unshift(s.latest);
        else s.history.unshift(s.latest);
      });
      return;
    }
    default: return;
  }
  render({ focus: control.dataset.focus, panel });
});

app.addEventListener("change", (event) => {
  const control = event.target;
  const s = activeData();
  if (control.name === "destination") s.destination = control.value;
  if (control.id === "automation-candidate") s.autoCandidate = control.value;
});
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#main").focus();
});
function guide() {
  return `<section class="guide-heading"><p class="eyebrow">CHOOSING A FACTORY FORM</p><h1 id="page-title" tabindex="-1">The field guide.</h1><p>Start with the simplest form that fits the work. Move to another form when the definition of done, ownership, or time horizon changes.</p></section>
    <div class="guide-grid">${Object.entries(forms).map(([key, form]) => `<article class="note">${icon(key)}<h2>${form.name}</h2><p>${form.lesson}</p><h3>When not to use it</h3><p>${form.tradeoff}</p>${docLink(key, "Factory documentation")}<a class="btn secondary" href="#${key}">Try the ${form.name}</a></article>`).join("")}</div>
    <section class="panel">${heading("COMBINING FORMS", "Three handoffs that are not the same")}
      <ol class="plan-copy">
        <li><strong>Manual artifact handoff:</strong> Attach the Session’s failing run and proposed fix to a new Mission. This is not a native Session-to-Mission conversion.</li>
        <li><strong>Native continuation:</strong> From a Mission, use <strong>Continue as workstream</strong>. Factory documents that this carries the Mission’s context into a new Workstream.</li>
        <li><strong>Regular worker sessions:</strong> A Workstream orchestrator assigns tasks to agents in regular Droid sessions. These sessions are distinct from the standalone Session that produced the initial artifact.</li>
      </ol>
      <div class="actions"><a class="btn" href="#journey">Try all three together</a>${docLink("continuation", "Continue a Mission as a Workstream")}</div>
    </section>`;
}

const codeTabs = {
  legacy_sql: ["Teradata baseline", "Teradata · representative SQL"],
  broken_sql: ["Databricks original", "Databricks candidate · original"],
  fixed_sql: ["Databricks corrected", "Databricks candidate · corrected"],
};

function codeBlock(text, label, diff = false) {
  const code = diff ? text.trimEnd().split("\n").map((line) => line.startsWith("+")
    ? `<span class="plus">${esc(line)}</span>`
    : line.startsWith("-") ? `<span class="minus">${esc(line)}</span>` : esc(line)).join("\n") : esc(text.trimEnd());
  return `<div class="code-window"><p class="file">${label}</p><pre tabindex="0" aria-label="${label}"><code>${code}</code></pre></div>`;
}

function codeUnavailable() {
  return catalogError
    ? `<p class="callout bad">The SQL catalog could not be loaded from the local server.</p><div class="actions">${button("retry-catalog", "Retry SQL catalog", { disabled: catalogBusy, secondary: true })}</div>`
    : '<p class="subtle">Loading the runnable example’s SQL catalog…</p>';
}

function queryPanel(s) {
  return `<section class="panel">${heading("MIGRATION SOURCE · READ ONLY", "Inspect the SQL")}
    <div class="tabs" role="group" aria-label="SQL examples">${Object.entries(codeTabs).map(([key, [label]]) =>
      `<button type="button" class="tab" data-action="show-code" data-value="${key}" data-focus="show-code:${key}" aria-pressed="${key === s.code}">${label}</button>`
    ).join("")}</div>${catalog ? codeBlock(catalog[s.code], codeTabs[s.code][1]) : codeUnavailable()}
  </section>`;
}

function resultPanel(result) {
  const badKeys = new Set(result.differences.map((d) => `${d.sale_date}|${d.region}`));
  const pairs = new Map();
  for (const column of ["expected", "actual"]) {
    for (const row of result[column]) {
      const key = `${row.sale_date}|${row.region}`;
      if (!pairs.has(key)) pairs.set(key, { date: row.sale_date, region: row.region });
      pairs.get(key)[column] = row;
    }
  }
  const cell = (row, key) => row ? esc(row[key].toLocaleString("en-US")) : "—";
  return `<div class="callout ${result.passed ? "good" : "bad"}" data-result="${result.passed ? "pass" : "fail"}">
    <strong>${result.passed ? "Parity passed" : "Parity failed"}</strong>
    ${result.passed
      ? `All ${result.expected.length} date × region groups match on order count and net cents.`
      : `${result.differences.length} of ${pairs.size} date × region groups drift on order count or net cents.`}
  </div>
  <div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable parity results">
    <table><caption class="sr-only">Expected legacy totals and actual ${esc(result.candidate)} candidate totals</caption><thead><tr><th scope="col">Date</th><th scope="col">Region</th><th scope="col" class="number">Expected<br>orders</th><th scope="col" class="number">Actual<br>orders</th><th scope="col" class="number">Expected<br>net cents</th><th scope="col" class="number">Actual<br>net cents</th></tr></thead>
    <tbody>${Array.from(pairs.entries()).map(([key, pair]) => `<tr${badKeys.has(key) ? ' class="drift"' : ""}><td>${esc(pair.date)}</td><th scope="row">${esc(pair.region)}</th><td class="number">${cell(pair.expected, "order_count")}</td><td class="number">${cell(pair.actual, "order_count")}</td><td class="number">${cell(pair.expected, "net_cents")}</td><td class="number">${cell(pair.actual, "net_cents")}</td></tr>`).join("")}</tbody></table>
  </div>`;
}

function brief(result, driftOnly = false) {
  if (!result) return "Not run";
  if (driftOnly && result.differences.length) {
    const { region, expected, actual } = result.differences[0];
    if (expected && actual) return `${esc(region)}: ${expected.order_count} → ${actual.order_count} orders; ${expected.net_cents.toLocaleString("en-US")} → ${actual.net_cents.toLocaleString("en-US")} cents.`;
  }
  return result.passed ? `${result.expected.length} groups matched.` : `${result.differences.length} drifting group${result.differences.length === 1 ? "" : "s"}.`;
}

function sessionPanel(s, isGuided) {
  let action;
  if (!s.baseline) action = button("session-baseline", busy(s, "session-baseline") ? "Running original…" : "Run original candidate", { disabled: !!s.busy });
  else if (!s.patched) action = button("session-patch", "Apply proposed fix");
  else if (!s.fixed) action = button("session-fixed", busy(s, "session-fixed") ? "Running correction…" : "Run corrected candidate", { disabled: !!s.busy });
  else action = isGuided ? button("handoff", "Attach evidence to a Mission") : '<a class="btn secondary" href="#cases">Choose another scenario</a>';
  return `<section class="panel" id="session-work">${heading("LOCAL SQLITE CHECK", "Compare legacy and candidate", pill("READ-ONLY FIXTURE"))}
    ${checks([{ label: "Reproduce" }, { label: "Apply fix" }, { label: "Verify" }], !s.baseline ? 0 : !s.patched ? 1 : 2)}
    <p>${!s.baseline ? "Run the original candidate in SQLite and compare it with a hand-reconciled legacy baseline. Both use the same synthetic retail orders." :
      !s.patched ? "The original candidate filters canceled events before choosing the latest event per order. That can leave an older posted event eligible. Apply the proposed patch to rank first and filter the latest event second." :
      !s.fixed ? "The corrected candidate picks one latest event per order before excluding canceled orders. Rerun the comparison to test that change." :
      isGuided ? "Attach the failed run and the corrected check to your new Mission. This is a manual handoff, not a Session-to-Mission conversion." :
      "The fix is ready to share. A standalone Session can stop at this verified change; it doesn't need a Mission or Workstream."}</p>
    ${error(s)}
    <div class="actions">${action}${s.baseline ? button("session-reset", "Reset diagnostic", { disabled: !!s.busy, secondary: true }) : ""}</div>
    ${s.fixed ? resultPanel(s.fixed) : s.baseline ? resultPanel(s.baseline) : ""}
  </section>${queryPanel(s)}`;
}

function missionPanel(s, isGuided) {
  const before = checks([
    { label: "Plan", meta: s.approved ? "APPROVED" : "01" },
    { label: "Milestones", meta: s.fixed?.passed ? "VERIFIED" : "02", disabled: !s.approved },
    { label: "Deliver", meta: s.delivered ? "COMPLETE" : "03", disabled: !s.fixed?.passed },
  ], s.stage, "mission-stage");
  if (s.stage === 0) return `<section class="panel">${heading("FACTORY DEMO · PLAN REVIEW", "Approve the slice plan", pill(s.approved ? "APPROVED" : "AWAITING APPROVAL", s.approved ? "good" : "neutral"))}
    ${before}
    <p><strong>Scope:</strong> port the daily net sales report for one synthetic retail fixture. No new domains or production cutover in this Mission.</p>
    <ol class="plan-copy"><li>Capture the original candidate’s mismatch at the date × region grain.</li><li>Port the cancellation rule and compare both order counts and integer net cents.</li><li>Deliver the SQL change alongside parity evidence when all groups match.</li></ol>
    ${s.handoff ? `<div class="callout"><strong>Attached from the Session · manual handoff</strong>${brief(s.handoff.baseline, true)} The fixed run matched ${s.handoff.fixed.expected.length} groups.</div>` : ""}
    <div class="actions">${s.approved ? button("mission-stage", "View milestones", { value: 1 }) : button("mission-approve", "Approve plan and start")}</div>
  </section>`;
  if (s.stage === 1) {
    const action = !s.baseline ? button("mission-baseline", busy(s, "mission-baseline") ? "Capturing baseline…" : "Capture migration baseline", { disabled: !!s.busy }) :
      !s.fixed?.passed ? button("mission-fixed", busy(s, "mission-fixed") ? "Checking parity…" : "Validate corrected slice", { disabled: !!s.busy }) :
      button("mission-stage", "Review delivery", { value: 2 });
    return `<section class="panel">${heading("FACTORY DEMO · MILESTONE CHECKS", "Prove the port against the fixture")}
      ${before}<ul class="check-list"><li><strong>M1 · Record the baseline mismatch</strong>${pill(s.baseline ? s.handoff ? "EVIDENCE ATTACHED" : "MISMATCH RECORDED" : "NOT STARTED", s.baseline ? "good" : "")}</li>
      <li><strong>M2 · Verify the corrected candidate</strong>${pill(s.fixed?.passed ? "VERIFIED" : s.fixed ? "FAILED" : "PENDING", s.fixed ? s.fixed.passed ? "good" : "bad" : "")}</li></ul>
      <p>Acceptance requires each date and region to match on both metrics. Matching only the number of result rows would miss a drift.</p>
      ${error(s)}<div class="actions">${action}</div>${s.fixed ? resultPanel(s.fixed) : s.baseline ? resultPanel(s.baseline) : ""}
    </section>${s.baseline ? queryPanel({ ...s, code: s.code || "fixed_sql" }) : ""}`;
  }
  return `<section class="panel">${heading("FACTORY DEMO · DELIVERY", s.delivered ? "Slice delivered" : "Confirm the delivery", pill(s.delivered ? "COMPLETE" : "READY", "good"))}
    ${before}
    <p>${s.delivered && isGuided
      ? "The slice is complete, but the broader cutover is still in motion. In Factory, Continue as workstream carries the Mission’s context into a new Workstream on the same machine and folder. This button rehearses that transition locally."
      : s.delivered ? "This standalone Mission is done. Start a separate workstream only if you need ongoing coordination across more owners, PRs, and recurring checks."
      : "Deliver the corrected SQL with a baseline failure and a passing reconciliation report. The demo records your confirmation separately from the SQL check."}</p>
    <div class="actions">${!s.delivered ? button("mission-deliver", "Mark slice delivered")
      : isGuided ? button("continue-workstream", "Continue as workstream") : '<a class="btn secondary" href="#cases">Choose another scenario</a>'}</div>
    ${resultPanel(s.fixed)}
  </section>`;
}

window.addEventListener("hashchange", () => render({ initial: true }));
if (location.hash) render({ initial: true });
else render();
loadCatalog();
