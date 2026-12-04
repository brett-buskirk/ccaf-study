// Tests for the maintenance tools in practice-exam/tools/. Each tool runs as a real CLI against a
// throwaway copy of the repo's files in a temp directory, so the real bank is never touched.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const REPO = path.resolve(__dirname, "..", "..");
const TOOLS = path.join(REPO, "practice-exam", "tools");
let fail = 0;
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) fail++; };

function freshRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ccaf-tools-"));
  fs.mkdirSync(path.join(root, "practice-exam"));
  for (const f of ["practice-exam/ccaf-practice.html", "practice-exam/README.md", "README.md"]) fs.copyFileSync(path.join(REPO, f), path.join(root, f));
  return root;
}
const run = (tool, args, root) => spawnSync(process.execPath, [path.join(TOOLS, tool), ...args, "--root", root], { encoding: "utf8" });
const html = (root) => fs.readFileSync(path.join(root, "practice-exam", "ccaf-practice.html"), "utf8");
const { readBank } = require(path.join(TOOLS, "lib", "bank.cjs"));
const writeJson = (root, name, data) => { const p = path.join(root, name); fs.writeFileSync(p, JSON.stringify(data)); return p; };

// Two made-up questions for task 5.6, numbered after the last real one. Their wording shares nothing with
// the real bank, so the near-duplicate check stays quiet.
function sampleBatch(root) {
  const last = Math.max(...readBank(root).bank.filter((q) => q.t === "5.6").map((q) => Number(q.id.split("-")[1])));
  const id = (n) => `5.6-${String(last + n).padStart(2, "0")}`;
  return [
    { id: id(1), d: 5, t: "5.6", q: "Zorblat quizzle frumple: which wibbleton approach keeps the snorkel ledger trustworthy?",
      o: ["Tag every snorkel entry with its true origin", "Merge the snorkel entries into a single tally", "Drop entries older than the newest ledger", "Ask the frumple to rate each entry's tone"],
      e: "Placeholder explanation for the tools test. Tagging each entry with where it came from keeps provenance intact." },
    { id: id(2), d: 5, t: "5.6", q: "Plimbo vexcart drindle: what should the quongle report say when two drindle gauges disagree?",
      o: ["Show both gauge readings and name each source", "Average the gauges and report one figure", "Keep the reading from the larger and newer gauge only", "Leave the gauges out of the quongle report"],
      e: "Placeholder explanation for the tools test. Showing both readings with sources keeps the disagreement visible." },
  ];
}

// ---------- targets.cjs ----------
{
  const root = freshRoot();
  const n = readBank(root).bank.length;
  const r = run("targets.cjs", [String(n), "--json"], root);
  const rows = JSON.parse(r.stdout);
  check(r.status === 0 && rows.every((x) => x.add === 0), `targets: the current bank size (${n}) needs no additions`);
  const r2 = JSON.parse(run("targets.cjs", [String(n + 37), "--json"], root).stdout);
  check(r2.reduce((a, x) => a + x.target, 0) === n + 37 && r2.every((x) => x.add >= 0), "targets: a bigger bank sums exactly and never asks for removals");
  const dom = [1, 2, 3, 4, 5].map((d) => r2.filter((x) => x.t[0] === String(d)).reduce((a, x) => a + x.target, 0));
  check(dom[0] > dom[2] && dom[2] > dom[1] && dom[1] > dom[4] - 1, "targets: domain sizes follow the exam weights");
}

// ---------- validate-batch.cjs ----------
{
  const root = freshRoot();
  const good = sampleBatch(root);
  const r = run("validate-batch.cjs", [writeJson(root, "good.json", good)], root);
  check(r.status === 0 && /PASS/.test(r.stdout), "validate-batch: a well-formed batch passes");

  const bad = JSON.parse(JSON.stringify(good));
  bad[0].id = bad[0].id.replace(/\d+$/, (m) => String(Number(m) + 5));   // gap in the sequence
  bad[1].o[3] = bad[1].o[2];                                                // duplicate option
  bad[1].e += " Then commit with " + ["--no-", "verify"].join("") + ".";    // AgentGate-blocked token
  const out = run("validate-batch.cjs", [writeJson(root, "bad.json", bad)], root);
  check(out.status === 1, "validate-batch: a broken batch exits 1");
  check(/expected 5\.6-/.test(out.stdout), "validate-batch: catches an ID out of sequence");
  check(/two options are the same/.test(out.stdout), "validate-batch: catches duplicate options");
  check(/AgentGate blocks/.test(out.stdout), "validate-batch: catches a blocked token");

  const dupe = JSON.parse(JSON.stringify(good));
  dupe[0].q = readBank(root).bank.find((q) => q.t === "5.6").q;            // copy a real question's wording
  check(/near-duplicate/.test(run("validate-batch.cjs", [writeJson(root, "dupe.json", dupe)], root).stdout), "validate-batch: catches near-duplicate wording");

  // Answer length: one long key in a tiny batch only warns; long keys across a 10+ batch fail.
  const lastN = Number(good[good.length - 1].id.split("-")[1]) - good.length;
  const syl = ["bra", "cue", "dov", "fen", "gil", "hux", "jor", "kel", "lum", "mip", "nax", "pov", "quil", "rost", "sev", "tur"];
  const word = (k) => syl[k % 16] + syl[(k * 7 + 3) % 16] + syl[(k * 5 + 11) % 16];
  const longKeys = Array.from({ length: 10 }, (_, k) => ({
    id: `5.6-${String(lastN + 1 + k).padStart(2, "0")}`, d: 5, t: "5.6",
    q: `${word(k)} ${word(k + 20)} ${word(k + 40)}: which ${word(k + 60)} choice suits the ${word(k + 80)} case best?`,
    o: [`The ${word(k + 100)} option, which is clearly much longer than the others`, `Option ${word(k + 1)}`, `Option ${word(k + 2)}`, `Option ${word(k + 3)}`],
    e: "Placeholder explanation for the tools test, long enough to pass the length check.",
  }));
  const small = run("validate-batch.cjs", [writeJson(root, "small.json", longKeys.slice(0, 3))], root);
  check(small.status === 0 && /WARN the correct option is the longest/.test(small.stdout), "validate-batch: long keys in a small batch only warn");
  const big = run("validate-batch.cjs", [writeJson(root, "big.json", longKeys)], root);
  check(big.status === 1 && /FAIL the correct option is the longest/.test(big.stdout), "validate-batch: long keys across a 10-question batch fail");

  const targets = [{ t: "5.6", add: 3 }];
  check(/target says add 3/.test(run("validate-batch.cjs", [writeJson(root, "good2.json", good), "--targets", writeJson(root, "t.json", targets)], root).stdout),
    "validate-batch: --targets enforces per-task counts");
}

// ---------- apply-review.cjs ----------
{
  const root = freshRoot();
  const batch = sampleBatch(root);
  const review = [
    { id: batch[0].id, verdict: "fix", severity: "nit", problem: "test", fix: { e: "A corrected explanation that is long enough to pass the checks easily." } },
    { id: batch[1].id, verdict: "drop", severity: "duplicate", problem: "test drop" },
  ];
  const bf = writeJson(root, "b.json", batch);
  const r = run("apply-review.cjs", [bf, writeJson(root, "r.json", review)], root);
  const final = JSON.parse(fs.readFileSync(path.join(root, "b.final.json"), "utf8"));
  check(r.status === 0 && final[0].e.startsWith("A corrected explanation"), "apply-review: applies a fix to only the given field");
  check(final.length === 2 && /DROP/.test(r.stdout), "apply-review: keeps dropped IDs in place and reports them");
}

// ---------- insert.cjs ----------
{
  const root = freshRoot();
  const before = html(root);
  const beforeBank = readBank(root).bank;
  const batch = sampleBatch(root);
  const r = run("insert.cjs", [writeJson(root, "b.json", batch)], root);
  const after = html(root);
  const afterBank = readBank(root).bank;
  check(r.status === 0 && afterBank.length === beforeBank.length + 2, "insert: adds the batch");
  const pos = afterBank.findIndex((q) => q.id === batch[0].id);
  check(afterBank[pos - 1].t === "5.6" && afterBank[pos + 1].id === batch[1].id, "insert: lands in task-then-ID order");
  // Every original line must still be there, in order: insertion only adds lines (plus one added comma).
  const a = before.split("\n"), b = after.split("\n");
  let i = 0;
  for (const line of b) if (i < a.length && (line === a[i] || line === a[i] + ",")) i++;
  check(i === a.length, "insert: existing lines are untouched (diff is additions only)");
  check(run("insert.cjs", [writeJson(root, "again.json", batch)], root).status !== 0, "insert: refuses an ID that's already in the bank");
}

// ---------- fix-existing.cjs ----------
{
  const root = freshRoot();
  const before = html(root).split("\n");
  const target = readBank(root).bank[3];
  const r = run("fix-existing.cjs", [writeJson(root, "f.json", { [target.id]: { e: "Rewritten explanation for the tools test, long enough to look real." } })], root);
  const after = html(root).split("\n");
  const changed = after.filter((l, k) => l !== before[k]);
  check(r.status === 0 && after.length === before.length && changed.length === 1 && changed[0].includes("Rewritten explanation"),
    "fix-existing: changes only the fixed field's line");
  const arr = [{ id: target.id, fix: { o0: "A replacement key for the test" } }];
  run("fix-existing.cjs", [writeJson(root, "f2.json", arr)], root);
  check(readBank(root).bank.find((q) => q.id === target.id).o[0] === "A replacement key for the test", "fix-existing: accepts review-style arrays and o0");
}

// ---------- sync-counts.cjs ----------
{
  const root = freshRoot();
  run("insert.cjs", [writeJson(root, "b.json", sampleBatch(root))], root);
  const n = readBank(root).bank.length;
  const r = run("sync-counts.cjs", [], root);
  const pr = fs.readFileSync(path.join(root, "practice-exam", "README.md"), "utf8");
  const rr = fs.readFileSync(path.join(root, "README.md"), "utf8");
  check(r.status === 0 && pr.includes(`**${n} multiple-choice questions**`) && rr.includes(`It's a ${n}-question quiz`), "sync-counts: updates both READMEs from the bank");
  fs.writeFileSync(path.join(root, "README.md"), rr.replace(/It's a \d+-question quiz/, "It's a quiz"));
  check(run("sync-counts.cjs", [], root).status !== 0, "sync-counts: fails loudly when a sentence it updates was reworded");
}

process.exit(fail ? 1 : 0);
