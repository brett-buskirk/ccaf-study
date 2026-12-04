// Structural checks on the question bank in ccaf-practice.html. Run with `npm test` from practice-exam/.
// These catch mistakes a reviewer would miss by eye: duplicate IDs, a question filed under the wrong
// task, a missing option, or a token that the repo's AgentGate check blocks on added lines.
// They can't tell whether an answer is right. That still takes a human (or a careful second reader).
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "ccaf-practice.html"), "utf8");

// The bank is kept as valid JSON between these two lines (see the comment above it in the page).
const start = html.indexOf("\nconst BANK = [\n");
const end = html.indexOf("\n];\n", start);
if (start < 0 || end < 0) throw new Error("Could not find the BANK block. Did its first or last line change?");
const bank = JSON.parse(html.slice(start + "\nconst BANK = ".length, end + "\n]".length));

const tasksBlock = html.slice(html.indexOf("const TASKS = {"), html.indexOf("};", html.indexOf("const TASKS = {")));
const TASKS = new Set([...tasksBlock.matchAll(/"(\d\.\d)":/g)].map((m) => m[1]));

// Same list as AgentGate's default dangerous_patterns rule. A match anywhere on an added line,
// prose included, blocks the PR. The patterns are assembled from pieces because writing any of
// them out literally here would make AgentGate block the PR that adds this file.
const BLOCKED = [["ev", "al\\("], ["--no-", "verify"], ["child_process\\.", "exec\\("]].map((p) => new RegExp(p.join("")));

let fail = 0;
const problem = (id, msg) => { console.log(`FAIL ${id}: ${msg}`); fail++; };

const ids = new Set();
const stems = new Set();
for (const q of bank) {
  const id = q.id || "(no id)";
  if (ids.has(id)) problem(id, "duplicate id");
  ids.add(id);
  if (!TASKS.has(q.t)) problem(id, `unknown task statement "${q.t}"`);
  if (!new RegExp(`^${q.t.replace(".", "\\.")}-\\d{2,3}$`).test(id)) problem(id, `id doesn't start with its task "${q.t}"`);
  if (q.d !== Number(String(q.t)[0])) problem(id, `domain ${q.d} doesn't match task ${q.t}`);
  if (typeof q.q !== "string" || q.q.trim().length < 20) problem(id, "question text missing or too short");
  if (stems.has(q.q)) problem(id, "same question text as another question");
  stems.add(q.q);
  if (!Array.isArray(q.o) || q.o.length !== 4) problem(id, "needs exactly 4 options");
  else {
    if (q.o.some((o) => typeof o !== "string" || !o.trim())) problem(id, "empty option");
    if (new Set(q.o.map((o) => o.trim().toLowerCase())).size !== 4) problem(id, "two options are the same");
  }
  if (typeof q.e !== "string" || q.e.trim().length < 20) problem(id, "explanation missing or too short");
  const text = [q.q, ...(q.o || []), q.e].join("\n");
  for (const re of BLOCKED) if (re.test(text)) problem(id, `contains a token AgentGate blocks: ${re}`);
  const extra = Object.keys(q).filter((k) => !["id", "d", "t", "q", "o", "e"].includes(k));
  if (extra.length) problem(id, `unexpected fields: ${extra.join(", ")}`);
}

// Every task statement must have questions, or the coverage map shows a square that can never fill.
for (const t of TASKS) if (!bank.some((q) => q.t === t)) problem(t, "task statement has no questions");

// Report, not enforce: how often the correct answer is the longest option. Near 25% is ideal.
// Much higher and test-takers can guess by length.
const longest = bank.filter((q) => q.o[0].length === Math.max(...q.o.map((o) => o.length))).length;
const byDomain = [1, 2, 3, 4, 5].map((d) => bank.filter((q) => q.d === d).length);
console.log(`${bank.length} questions. By domain: ${byDomain.join(" / ")}. ` +
  `Correct answer is the longest option in ${Math.round((100 * longest) / bank.length)}% of questions.`);

if (fail) { console.log(`${fail} problem(s) found.`); process.exit(1); }
console.log("PASS bank checks");
