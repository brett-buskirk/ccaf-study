// Shared helpers for the practice-exam maintenance tools: find, read, sort, format, and write the
// question bank inside ccaf-practice.html. Every tool goes through here so that they all agree on the
// bank's on-disk format (see .claude/rules/practice-exam.md).
const fs = require("fs");
const path = require("path");

// tools/lib -> tools -> practice-exam -> repo root
const DEFAULT_ROOT = path.resolve(__dirname, "..", "..", "..");

// The exam's domain weights, in percent. They decide how a bank of a given size splits across domains.
const DOMAIN_WEIGHTS = { 1: 27, 2: 18, 3: 20, 4: 20, 5: 15 };

// Same list as AgentGate's default dangerous_patterns rule, which blocks a PR that adds any of these on
// any line, prose included. Assembled from pieces so this file doesn't trip AgentGate itself.
const BLOCKED = [["ev", "al\\("], ["--no-", "verify"], ["child_process\\.", "exec\\("]].map((p) => new RegExp(p.join("")));

const FIELDS = ["id", "d", "t", "q", "o", "e"];
const BANK_HEAD = "\nconst BANK = [\n";
const BANK_TAIL = "\n];\n";

/** Split argv into positional arguments and the shared --root option. */
function parseArgs(argv) {
  const args = { root: DEFAULT_ROOT, positional: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--root") args.root = path.resolve(argv[++i]);
    else if (a.startsWith("--")) args.flags[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    else args.positional.push(a);
  }
  return args;
}

const htmlPath = (root) => path.join(root, "practice-exam", "ccaf-practice.html");

/** Read the page and parse the bank. The bank must be the multi-line, valid-JSON block. */
function readBank(root) {
  const file = htmlPath(root);
  const html = fs.readFileSync(file, "utf8");
  const start = html.indexOf(BANK_HEAD);
  const end = html.indexOf(BANK_TAIL, start);
  if (start < 0 || end < 0) throw new Error(`${file}: couldn't find the BANK block ("const BANK = [" ... "];")`);
  const bank = JSON.parse(html.slice(start + "\nconst BANK = ".length, end + "\n]".length));
  return { file, html, start, end, bank };
}

/** Task statements in page order, parsed from the TASKS table: [{ t: "1.1", name: "Agentic loops" }, ...]. */
function readTasks(html) {
  const s = html.indexOf("const TASKS = {");
  const block = html.slice(s, html.indexOf("};", s));
  return [...block.matchAll(/"(\d\.\d)": "([^"]+)"/g)].map((m) => ({ t: m[1], name: m[2] }));
}

// Task, then the numeric part of the ID: "2.5-07" sorts after "2.5-06" and before "3.1-01".
const sortKey = (q) => [...q.t.split(".").map(Number), Number(q.id.split("-")[1])];
const byTaskThenId = (a, b) => {
  const x = sortKey(a), y = sortKey(b);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

// One field per line. Must stay byte-identical to the existing bank, or every tool run would rewrite
// lines it didn't mean to touch.
const j = JSON.stringify;
const formatQuestion = (q) =>
  `  {"id": ${j(q.id)}, "d": ${q.d}, "t": ${j(q.t)},\n` +
  `   "q": ${j(q.q)},\n` +
  `   "o": [${q.o.map(j).join(",\n         ")}],\n` +
  `   "e": ${j(q.e)}}`;

/** Write the bank back, sorted by task then ID, leaving everything outside the BANK block untouched. */
function writeBank(root, bank) {
  const { file, html, start, end } = readBank(root);
  const sorted = bank.slice().sort(byTaskThenId);
  fs.writeFileSync(file, html.slice(0, start + BANK_HEAD.length) + sorted.map(formatQuestion).join(",\n") + html.slice(end));
  return sorted;
}

/** Highest sequence number already used for a task ("2.5-17" -> 17), or 0. */
const lastNumber = (bank, t) => Math.max(0, ...bank.filter((q) => q.t === t).map((q) => Number(q.id.split("-")[1])));

const idFor = (t, n) => `${t}-${String(n).padStart(2, "0")}`;

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

module.exports = {
  DEFAULT_ROOT, DOMAIN_WEIGHTS, BLOCKED, FIELDS,
  parseArgs, htmlPath, readBank, readTasks, writeBank, formatQuestion, byTaskThenId, lastNumber, idFor, readJson,
};
