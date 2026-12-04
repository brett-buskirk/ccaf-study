#!/usr/bin/env node
// Usage: node tools/targets.cjs <total> [--root <repo>] [--json]
//
// How many questions each task statement needs for a bank of <total> questions, weighted like the exam.
// Domain totals use the exam weights (27/18/20/20/15%), rounded with the largest-remainder method so they
// sum exactly to <total>. Within a domain, questions are spread as evenly as possible; leftover questions
// go first to the tasks that already have the most, so growing the bank never asks you to remove any.
// For each task it prints the target, how many to add, and the first new ID.
const { parseArgs, readBank, readTasks, DOMAIN_WEIGHTS, lastNumber, idFor } = require("./lib/bank.cjs");

function computeTargets(bank, tasks, total) {
  // Largest-remainder rounding of total * weight across the five domains.
  const raw = [1, 2, 3, 4, 5].map((d) => ({ d, exact: (total * DOMAIN_WEIGHTS[d]) / 100 }));
  raw.forEach((r) => { r.n = Math.floor(r.exact); });
  let left = total - raw.reduce((a, r) => a + r.n, 0);
  for (const r of raw.slice().sort((a, b) => (b.exact - b.n) - (a.exact - a.n) || a.d - b.d)) if (left-- > 0) r.n++;

  const rows = [];
  for (const { d, n } of raw) {
    const inDomain = tasks.filter((x) => x.t[0] === String(d)).map((x) => ({ ...x, existing: bank.filter((q) => q.t === x.t).length }));
    const base = Math.floor(n / inDomain.length);
    let extra = n - base * inDomain.length;
    const order = inDomain.slice().sort((a, b) => b.existing - a.existing || a.t.localeCompare(b.t, "en", { numeric: true }));
    const target = Object.fromEntries(inDomain.map((x) => [x.t, base]));
    for (const x of order) if (extra-- > 0) target[x.t]++;
    for (const x of inDomain) {
      rows.push({ t: x.t, name: x.name, existing: x.existing, target: target[x.t], add: target[x.t] - x.existing,
        firstNewId: idFor(x.t, lastNumber(bank, x.t) + 1) });
    }
  }
  return rows;
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  const total = Number(args.positional[0]);
  if (!Number.isInteger(total) || total <= 0) { console.error("Usage: node tools/targets.cjs <total> [--json]"); process.exit(2); }
  const { html, bank } = readBank(args.root);
  const rows = computeTargets(bank, readTasks(html), total);
  if (args.flags.json) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
  for (const r of rows) console.log(`${r.t}  ${String(r.existing).padStart(3)} -> ${String(r.target).padStart(3)}  add ${String(r.add).padStart(3)}  first new ${r.firstNewId}  ${r.name}`);
  const dom = [1, 2, 3, 4, 5].map((d) => rows.filter((r) => r.t[0] === String(d)).reduce((a, r) => a + r.target, 0));
  console.log(`Domains: ${dom.join(" / ")} = ${dom.reduce((a, b) => a + b, 0)}. To add: ${rows.reduce((a, r) => a + Math.max(0, r.add), 0)}.`);
  const short = rows.filter((r) => r.add < 0);
  if (short.length) { console.log(`Over target already (would need removals): ${short.map((r) => r.t).join(", ")}`); process.exit(1); }
}

module.exports = { computeTargets };
