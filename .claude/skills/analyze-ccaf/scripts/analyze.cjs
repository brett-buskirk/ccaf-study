#!/usr/bin/env node
// Turns a progress file exported from the practice exam ("Your data" -> "Export progress") into a study
// report: where you stand, which task statements to work on first, and which build steps cover them.
//
//   node analyze.cjs [ccaf-progress-*.json ...] [--coach | --json] [--misses N] [--color | --no-color]
//
// With no file, it uses the newest ccaf-progress-*.json in the current folder or ~/Downloads.
// Everything runs locally and nothing is written. Scoring follows the quiz page's own rules
// (practice-exam/README.md, "How scores are calculated"), so the numbers match the Progress tab.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

// scripts -> analyze-ccaf -> skills -> .claude -> repo root
const REPO = path.resolve(__dirname, "..", "..", "..", "..");
const { readBank, readTasks } = require(path.join(REPO, "practice-exam", "tools", "lib", "bank.cjs"));

// Same bands as the quiz page's Progress tab.
const STRONG = 80, MID = 60;
// Below this many questions seen, a task's percentage is too noisy to call weak or strong.
const MIN_SAMPLE = 3;
const EXPORT_NAME = /^ccaf-progress-.*\.json$/;
const WIDTH = 80;

function fail(msg) { console.error(msg); process.exit(2); }

function parseArgs(argv) {
  const a = { files: [], root: REPO, mode: "report", misses: 30, color: null, now: Date.now() };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "--coach") a.mode = "coach";
    else if (x === "--json") a.mode = "json";
    else if (x === "--color") a.color = true;
    else if (x === "--no-color") a.color = false;
    else if (x === "--root") a.root = path.resolve(argv[++i] || "");
    else if (x === "--misses") a.misses = Math.max(0, Number(argv[++i]) || 0);
    else if (x === "--now") a.now = Number(argv[++i]);   // lets the tests pin "today"
    else if (x === "--help" || x === "-h") a.mode = "help";
    else if (x.startsWith("--")) fail(`Unknown option ${x}. Try --help.`);
    else a.files.push(x);
  }
  return a;
}

const HELP = `Usage: analyze.cjs [ccaf-progress-*.json ...] [options]

Reads progress exported from the practice exam's "Your data" tab and prints a study report.
Several files are merged the way the quiz's Import does. With no file, the newest
ccaf-progress-*.json in the current folder or ~/Downloads is used.

  --coach        the report, then the missed questions for your focus areas as JSON
  --json         everything as JSON, no report
  --misses N     cap on missed questions in --coach output (default 30)
  --color        force color      --no-color   plain text (the default when piped)
  --root DIR     read the question bank from another copy of the repo`;

/** Newest exported file in the usual places, or null. */
function findExport() {
  const found = [];
  for (const dir of [process.cwd(), path.join(os.homedir(), "Downloads")]) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names.filter((n) => EXPORT_NAME.test(n))) {
      const file = path.join(dir, n);
      try { found.push({ file, m: fs.statSync(file).mtimeMs }); } catch { /* vanished; skip */ }
    }
  }
  return found.sort((a, b) => b.m - a.m)[0]?.file ?? null;
}

// ---------- reading the repo's own material ----------
/** Domain names and exam weights from the page's DOMAINS table, indexed 1-5. */
function readDomains(html) {
  const s = html.indexOf("const DOMAINS = [");
  const block = html.slice(s, html.indexOf("];", s));
  const rows = [...block.matchAll(/name: "([^"]+)", short: "([^"]+)".*?weight: (\d+)/g)];
  if (s < 0 || rows.length !== 5) throw new Error("couldn't read the DOMAINS table from ccaf-practice.html");
  return [null, ...rows.map((m) => ({ name: m[1], short: m[2], weight: Number(m[3]) }))];
}

/**
 * Which build steps cover each task statement, read from the "Exam task statements" table that opens
 * every build guide. Read at run time so it can't drift from the guides.
 */
function readBuildMap(root, taskNames) {
  const map = {};
  let dirs = [];
  try { dirs = fs.readdirSync(root).filter((d) => /^build-\d\d-/.test(d)).sort(); } catch { return map; }
  for (const dir of dirs) {
    let text;
    try { text = fs.readFileSync(path.join(root, dir, "README.md"), "utf8"); } catch { continue; }
    const lines = text.split("\n");
    const head = lines.findIndex((l) => l.startsWith("|") && l.includes("Exam task statements"));
    if (head < 0) continue;
    for (let i = head + 2; i < lines.length && lines[i].startsWith("|"); i++) {
      const cells = lines[i].split("|").map((c) => c.trim());
      const [, step, title, tasks] = cells;
      for (const m of (tasks || "").matchAll(/\b\d\.\d\b/g)) {
        if (!(m[0] in taskNames)) continue;
        (map[m[0]] ||= []).push({ build: Number(dir.slice(6, 8)), dir, step, title: title.replace(/`/g, "") });
      }
    }
  }
  return map;
}

// ---------- reading the export ----------
/**
 * Load and merge exported files. An export is untrusted input: entries are rebuilt field by field, and
 * anything that doesn't refer to a question in the bank is dropped, as the quiz page does on load.
 */
function loadExports(files, byId) {
  const seen = new Set();
  const log = [];
  const dropped = { notInBank: 0, malformed: 0, duplicate: 0 };
  for (const file of files) {
    let data;
    try { data = JSON.parse(fs.readFileSync(file, "utf8")); }
    catch (e) { fail(`${file}: ${e.code === "ENOENT" ? "no such file" : "couldn't be read as JSON"}.`); }
    if (!data || !Array.isArray(data.log)) {
      fail(`${file}: this doesn't look like exported progress (it has no "log" list).\nExport it from the quiz's "Your data" tab; the file is named ccaf-progress-YYYY-MM-DD.json.`);
    }
    for (const r of data.log) {
      if (!r || typeof r.id !== "string" || !Number.isFinite(r.at)) { dropped.malformed++; continue; }
      if (!byId.has(r.id)) { dropped.notInBank++; continue; }
      const key = r.id + ":" + r.at;   // the quiz's Import deduplicates on the same pair
      if (seen.has(key)) { dropped.duplicate++; continue; }
      seen.add(key);
      log.push({ id: r.id, ok: r.ok === true, at: r.at, guess: r.guess === true, a: typeof r.a === "string" ? r.a : null });
    }
  }
  log.sort((a, b) => a.at - b.at);
  return { log, dropped };
}

// ---------- analysis ----------
// A correct answer marked as a guess counts as not yet known, as on the quiz page.
const isKnown = (r) => r.ok && !r.guess;
const pctOf = (n, d) => (d ? Math.round((100 * n) / d) : null);
const band = (p) => (p == null ? "none" : p >= STRONG ? "strong" : p >= MID ? "mid" : "weak");

function analyze({ bank, taskList, domains, builds, log, now, missCap }) {
  // Per-question history: the first attempt, the latest, and how many were misses.
  const hist = new Map();
  for (const r of log) {
    const h = hist.get(r.id) || { first: r, latest: r, attempts: 0, misses: 0 };
    h.latest = r; h.attempts++; if (!r.ok) h.misses++;
    hist.set(r.id, h);
  }

  const mk = () => ({ total: 0, seen: 0, known: 0, guessed: 0, missed: 0, attempts: 0, firstKnown: 0 });
  const all = mk();
  const taskG = Object.fromEntries(taskList.map((x) => [x.t, mk()]));
  const domG = domains.map(() => mk());
  for (const q of bank) {
    const h = hist.get(q.id);
    for (const g of [all, taskG[q.t], domG[q.d]]) {
      g.total++;
      if (!h) continue;
      g.seen++; g.attempts += h.attempts;
      if (isKnown(h.latest)) g.known++; else if (h.latest.ok) g.guessed++; else g.missed++;
      if (isKnown(h.first)) g.firstKnown++;
    }
  }

  // Overall score: each started domain's percentage, weighted by its share of the exam.
  const weighted = (key) => {
    let num = 0, den = 0;
    for (let d = 1; d <= 5; d++) if (domG[d].seen) { num += domains[d].weight * pctOf(domG[d][key], domG[d].seen); den += domains[d].weight; }
    return den ? Math.round(num / den) : null;
  };

  const domRows = [1, 2, 3, 4, 5].map((d) => ({ d, ...domains[d], ...domG[d], pct: pctOf(domG[d].known, domG[d].seen) }));

  const tasksIn = (d) => taskList.filter((x) => x.t[0] === String(d)).length;
  const taskRows = taskList.map(({ t, name }) => {
    const g = taskG[t], d = Number(t[0]);
    const pct = pctOf(g.known, g.seen);
    // The exam publishes weights per domain only. Splitting a domain's weight evenly across its task
    // statements is this tool's assumption, used for ranking and nothing else.
    const weight = domains[d].weight / tasksIn(d);
    // Exam-weight points still to win. The +1/+2 smoothing (as in the quiz's weak-area picker) keeps an
    // unseen task at "assume half" and stops one lucky or unlucky answer from deciding the ranking.
    const gap = weight * (1 - (g.known + 1) / (g.seen + 2));
    const status = !g.seen ? "not started" : g.seen < MIN_SAMPLE ? "barely sampled" : pct < MID ? "weak" : pct < STRONG ? "shaky" : "strong";
    return { t, name, d, ...g, pct, weight: +weight.toFixed(2), gap: +gap.toFixed(2), status, builds: builds[t] || [] };
  });

  // Focus: tasks with enough answers to judge and room to improve, by gap. Tasks with too few answers
  // go in their own list, since "unknown" and "weak" call for different advice. If nothing sampled
  // is below the strong band, the unexplored tasks are the focus.
  const byGap = (a, b) => b.gap - a.gap;
  const unexplored = taskRows.filter((x) => x.seen < MIN_SAMPLE).sort(byGap);
  const sampledWeak = taskRows.filter((x) => x.seen >= MIN_SAMPLE && x.pct < STRONG).sort(byGap);
  const focus = (sampledWeak.length ? sampledWeak : unexplored.length ? unexplored : taskRows.filter((x) => x.known < x.total).sort(byGap)).slice(0, 5);
  const strengths = taskRows.filter((x) => x.seen >= 5 && x.pct >= STRONG).sort((a, b) => b.pct - a.pct || b.seen - a.seen).slice(0, 5);

  // Sticky: missed at least twice and still not known. Recovered: missed once or more, known now.
  const byId = new Map(bank.map((q) => [q.id, q]));
  const sticky = [], recoveredIds = [];
  for (const [id, h] of hist) {
    if (h.misses >= 2 && !isKnown(h.latest)) sticky.push({ id, t: byId.get(id).t, q: byId.get(id).q, misses: h.misses, attempts: h.attempts });
    else if (h.misses >= 1 && isKnown(h.latest)) recoveredIds.push(id);
  }
  sticky.sort((a, b) => b.misses - a.misses || a.id.localeCompare(b.id));

  // Recent form: the last N answers against the N before them.
  const w = Math.min(50, Math.floor(log.length / 2));
  const rate = (rows) => pctOf(rows.filter(isKnown).length, rows.length);
  const trend = w >= 10 ? { window: w, recent: rate(log.slice(-w)), prior: rate(log.slice(-2 * w, -w)) } : null;

  const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  const days = new Set(log.map((r) => dayKey(r.at))).size;
  const activity = log.length ? {
    answers: log.length, days, perDay: Math.round(log.length / days),
    first: log[0].at, last: log.at(-1).at, daysSinceLast: Math.max(0, Math.floor((now - log.at(-1).at) / 864e5)),
  } : null;

  const coverage = pctOf(all.seen, all.total);
  const score = weighted("known");
  const stage = !all.seen ? "empty"
    : coverage < 25 ? "exploring"
    : coverage < 80 ? "building"
    : score >= STRONG && domRows.every((r) => r.pct >= MID + 10) ? "ready" : "closing";

  // Missed questions for the focus tasks, most-missed first, dealt out task by task so one task
  // can't use up the whole cap. Only bank text is passed through: the chosen answer is reported
  // only when it is one of the question's own options, never as free text from the file.
  const queues = focus.map((f) => bank.filter((q) => q.t === f.t && hist.has(q.id) && !isKnown(hist.get(q.id).latest))
    .sort((a, b) => hist.get(b.id).misses - hist.get(a.id).misses));
  const misses = [];
  for (let i = 0; misses.length < missCap && queues.some((qu) => qu[i]); i++) {
    for (const qu of queues) {
      const q = qu[i];
      if (!q || misses.length >= missCap) continue;
      const h = hist.get(q.id);
      misses.push({
        id: q.id, t: q.t, question: q.q, correct: q.o[0],
        chose: h.latest.ok ? null : q.o.includes(h.latest.a) ? h.latest.a : null,
        guessedRight: h.latest.ok, timesMissed: h.misses, attempts: h.attempts, explanation: q.e,
      });
    }
  }

  return {
    stage, score, firstTry: weighted("firstKnown"), coverage, overall: all,
    retried: log.length - all.seen, recovered: recoveredIds.length,
    domains: domRows, tasks: taskRows, focus, unexplored, strengths, sticky, trend, activity, misses,
  };
}

// ---------- the report ----------
function makePaint(on) {
  const wrap = (code) => (s) => (on ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  return { bold: wrap(1), dim: wrap(2), red: wrap(31), green: wrap(32), yellow: wrap(33), cyan: wrap(36) };
}
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");
const fmtDate = (ms, withYear) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function buildRef(builds) {
  if (!builds.length) return "No build step covers this directly. Use the quiz explanations and the docs.";
  return builds.map((b) => `Build ${b.build} step ${b.step} (${b.title})`).join("; ");
}

function render(a, src, c) {
  const tone = (p) => ({ strong: c.green, mid: c.yellow, weak: c.red, none: c.dim })[band(p)];
  // plain: an uncolored bar, for coverage, where the score bands don't apply.
  const bar = (p, n, plain) => {
    if (p == null) return c.dim("·".repeat(n));
    const fill = Math.round((p / 100) * n);
    return (plain ? String : tone(p))("█".repeat(fill)) + c.dim("░".repeat(n - fill));
  };
  const pc = (p) => tone(p)((p == null ? "–" : p + "%").padStart(4));
  const out = [];
  const h = (title, note) => out.push("", "  " + c.bold(c.cyan(title)) + (note ? c.dim("  " + note) : ""));
  const rule = "  " + c.dim("─".repeat(WIDTH - 4));

  out.push("", rule, "  " + c.bold("CCAF practice exam · study analysis"), rule);
  const act = a.activity;
  const span = fmtDate(act.first) === fmtDate(act.last) ? fmtDate(act.last, true) : `${fmtDate(act.first)} to ${fmtDate(act.last, true)}`;
  out.push(`  ${c.dim("Source")}  ${clip(src.label, WIDTH - 12)}`);
  out.push(`  ${c.dim("Study ")}  ${plural(act.answers, "answer")} over ${plural(act.days, "day")} (${span}), about ${act.perDay} a day`);
  const skipped = src.dropped.notInBank + src.dropped.malformed;
  if (skipped) out.push(`  ${c.dim("Note  ")}  ${plural(skipped, "entry").replace("entrys", "entries")} skipped (not in the current question bank, or unreadable)`);

  h("WHERE YOU STAND");
  out.push(`    Exam-weighted score  ${pc(a.score)}  ${bar(a.score, 20)}  ${c.dim("latest answer per question")}`);
  if (a.retried > 0) out.push(`    First-try score      ${pc(a.firstTry)}  ${bar(a.firstTry, 20)}  ${c.dim("before any retries")}`);
  out.push(`    Coverage             ${String(a.coverage + "%").padStart(4)}  ${bar(a.coverage, 20, true)}  ${a.overall.seen} of ${a.overall.total} questions seen`);
  const stageText = {
    exploring: "Early days. You've seen under a quarter of the bank, so the score will\n    swing. Keep sampling every domain before you read much into it.",
    building: "Building coverage. The score describes what you've seen so far, not the\n    whole exam. Unseen areas below matter as much as the red ones.",
    closing: "You've covered most of the bank. What's left is closing specific gaps, and\n    the focus list below is where the exam-weighted points are.",
    ready: `Strong across the board on this bank (${STRONG}%+ overall, no domain under ${MID + 10}%).\n    Check it's understanding and not recall: explain why each wrong option is wrong.`,
  }[a.stage];
  out.push("", "    " + stageText);
  if (a.retried > 0 && a.firstTry != null && a.score - a.firstTry >= 10) {
    out.push("", `    ${c.yellow("Heads up:")} ${a.score - a.firstTry} points of your score came from retrying questions you'd`,
      "    already seen. The exam only gives first tries, so weigh the first-try score.");
  }

  h("BY DOMAIN", "score · known/seen · unseen · share of exam");
  for (const r of a.domains) {
    out.push(`    ${r.d} ${clip(r.name, 40).padEnd(40)} ${bar(r.pct, 10)} ${pc(r.pct)} ${`${r.known}/${r.seen}`.padStart(7)} ${String(r.total - r.seen).padStart(4)} ${String(r.weight + "%").padStart(4)}`);
  }

  h("FOCUS FIRST", "biggest exam-weighted gaps, largest first");
  if (!a.focus.length) out.push("    Nothing left to fix: every question in the bank is known.");
  a.focus.forEach((f, i) => {
    const detail = f.seen ? `${f.status}, ${f.pct}% (${f.known} of ${f.seen} known, ${f.total - f.seen} unseen)` : `not started (${f.total} questions)`;
    out.push(`    ${i + 1}. ${c.bold(`${f.t} ${f.name}`)}  ${tone(f.seen < MIN_SAMPLE ? null : f.pct)(detail)}`);
    for (const line of wrapText(buildRef(f.builds), WIDTH - 9)) out.push("       " + c.dim(line));
  });

  if (a.unexplored.length && a.focus[0].seen >= MIN_SAMPLE) {
    h("NOT YET EXPLORED", `fewer than ${MIN_SAMPLE} questions seen, so no score to trust`);
    for (const line of wrapText(a.unexplored.map((u) => `${u.t} ${u.name} (${u.seen} of ${u.total})`).join(" · "), WIDTH - 6)) out.push("    " + line);
  }

  if (a.strengths.length) {
    h("STRENGTHS", `${STRONG}%+ on at least 5 questions seen`);
    for (const s of a.strengths) out.push(`    ${c.green("✓")} ${`${s.t} ${s.name}`.padEnd(38)} ${pc(s.pct)}  ${s.known} of ${s.seen} known`);
  }

  h("EVERY TASK STATEMENT", "score · known/seen of total");
  let lastD = 0;
  for (const t of a.tasks) {
    if (t.d !== lastD && lastD) out.push("");
    lastD = t.d;
    out.push(`    ${t.t} ${clip(t.name, 34).padEnd(34)} ${bar(t.pct, 10)} ${pc(t.pct)} ${`${t.known}/${t.seen}`.padStart(7)} of ${t.total}`);
  }

  h("HABITS AND PATTERNS");
  const o = a.overall;
  out.push(`    Latest answers: ${c.green(o.known + " known")}, ${c.red(o.missed + " missed")}, ${c.yellow(o.guessed + " right but marked as a guess")}`);
  if (a.recovered) out.push(`    ${plural(a.recovered, "question")} you once missed ${a.recovered === 1 ? "is" : "are"} now known. That's the retry loop working.`);
  if (a.trend) {
    const diff = a.trend.recent - a.trend.prior;
    const word = Math.abs(diff) < 5 ? "holding steady" : diff > 0 ? c.green("trending up") : c.yellow("down");
    out.push(`    Recent form: ${a.trend.recent}% of your last ${a.trend.window} answers, ${a.trend.prior}% of the ${a.trend.window} before: ${word}`);
    if (diff <= -5) out.push(c.dim("    A dip is normal while the quiz is steering you toward weak and unseen areas."));
  }
  if (act.daysSinceLast >= 7) out.push(`    Last answer was ${act.daysSinceLast} days ago. Short, frequent sessions beat long gaps.`);
  if (a.sticky.length) {
    out.push("", `    ${c.bold("Sticky questions")} ${c.dim("(missed twice or more, still not known)")}`);
    for (const s of a.sticky.slice(0, 6)) out.push(`    ${c.red(s.id.padEnd(7))} ×${s.misses}  ${clip(s.q, WIDTH - 20)}`);
    if (a.sticky.length > 6) out.push(c.dim(`    …and ${a.sticky.length - 6} more. In the quiz: History, then Missed.`));
  }

  h("NEXT STEPS");
  const steps = [];
  const top = a.focus[0];
  if (top) {
    steps.push(`In the quiz, open Progress and select "${top.t} ${top.name}" to practice only that task statement.`);
    if (top.builds.length) steps.push(`Then do it by hand: ${top.builds.map((b) => `Build ${b.build} step ${b.step}`).join(", ")}, and the "Break it on purpose" section that follows.`);
  }
  if (a.sticky.length) steps.push(`Open History, choose Missed, and reread the explanations for your ${plural(a.sticky.length, "sticky question")} before retrying them.`);
  if (a.coverage < 80) steps.push(`${o.total - o.seen} questions are still unseen. Leave "Favor my weak and unseen areas" on.`);
  steps.push("After another 50 or so answers, export again and rerun this to see what moved.");
  steps.forEach((s, i) => wrapText(s, WIDTH - 9).forEach((line, j) => out.push(`    ${j ? "  " : i + 1 + "."} ${line}`)));

  out.push("", c.dim("  Practice scores describe this question bank, not the real exam."),
    c.dim("  Unofficial material, not affiliated with Anthropic."), "");
  return out.join("\n");
}

function wrapText(text, width) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + " " + word).length > width) lines.push(word); else lines[lines.length - 1] = cur ? cur + " " + word : word;
  }
  return lines;
}

// ---------- main ----------
function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.mode === "help") { console.log(HELP); return; }

  if (!args.files.length) {
    const found = findExport();
    if (!found) {
      fail(`No progress file given, and no ccaf-progress-*.json in this folder or ~/Downloads.\n\nTo get one: open the practice exam, go to "Your data", and choose "Export progress".\nThen run this again with the path to the downloaded file.`);
    }
    args.files.push(found);
  }

  let bankData, domains, taskList;
  try {
    bankData = readBank(args.root);
    domains = readDomains(bankData.html);
    taskList = readTasks(bankData.html);
  } catch (e) { fail(`Couldn't read the question bank: ${e.message}\nRun this from a clone of the ccaf-study repo.`); }
  const taskNames = Object.fromEntries(taskList.map((x) => [x.t, x.name]));
  const byId = new Map(bankData.bank.map((q) => [q.id, q]));

  const { log, dropped } = loadExports(args.files, byId);
  const source = { files: args.files.map((f) => path.basename(f)), dropped };
  if (!log.length) {
    if (args.mode === "json") { console.log(JSON.stringify({ source, stage: "empty" }, null, 1)); return; }
    console.log(`\n  ${source.files.join(", ")} has no answers to analyze yet.\n  Answer some questions in the practice exam, export again from "Your data", and rerun this.\n`);
    return;
  }

  const result = analyze({
    bank: bankData.bank, taskList, domains, log, now: args.now, missCap: args.misses,
    builds: readBuildMap(args.root, taskNames),
  });

  if (args.mode === "json") { console.log(JSON.stringify({ source, ...result }, null, 1)); return; }

  const useColor = args.color ?? (process.stdout.isTTY && !process.env.NO_COLOR && args.mode === "report");
  console.log(render(result, { label: source.files.join(" + "), dropped }, makePaint(useColor)));

  if (args.mode === "coach") {
    // Compact, machine-readable detail for the skill: what to look at when explaining the misses.
    const slim = (f) => ({ t: f.t, name: f.name, status: f.status, pct: f.pct, known: f.known, seen: f.seen, total: f.total, builds: f.builds });
    console.log("=== COACH DATA (JSON) ===");
    console.log(JSON.stringify({ stage: result.stage, focus: result.focus.map(slim), unexplored: result.unexplored.map((u) => u.t), stickyIds: result.sticky.map((s) => s.id), misses: result.misses }, null, 1));
  }
}

main();
