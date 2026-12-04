#!/usr/bin/env node
// Usage: node tools/apply-review.cjs <batch.json> <review.json> [--out <file>]
//
// Merges a reviewer's verdicts into a batch of new questions and writes the result (default:
// <batch>.final.json next to the batch). The review is a JSON array with one entry per question that
// isn't fine:
//   {"id": "2.3-09", "verdict": "fix" | "drop", "severity": "...", "problem": "...", "fix": {"q"?, "o"?, "e"?}}
// "fix" replaces only the given fields; a replacement "o" must list all four options, correct one first.
// "drop" entries are reported but left in the output, because per-task counts and ID sequences must
// stay exact: write a replacement under the same ID, get it reviewed, and swap it in.
const path = require("path");
const fs = require("fs");
const { parseArgs, readJson } = require("./lib/bank.cjs");

function applyReview(batch, review) {
  const byId = Object.fromEntries(batch.map((q) => [q.id, q]));
  const out = { fixed: [], drops: [], unknown: [] };
  for (const r of review) {
    const q = byId[r.id];
    if (!q) { out.unknown.push(r.id); continue; }
    if (r.verdict === "drop") { out.drops.push(r); continue; }
    if (r.verdict !== "fix" || !r.fix) throw new Error(`${r.id}: verdict must be "fix" (with a fix object) or "drop"`);
    if (r.fix.o !== undefined && (!Array.isArray(r.fix.o) || r.fix.o.length !== 4)) throw new Error(`${r.id}: fix.o must list all 4 options`);
    for (const k of ["q", "o", "e"]) if (r.fix[k] !== undefined) q[k] = r.fix[k];
    out.fixed.push(r.id);
  }
  return out;
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  const [batchFile, reviewFile] = args.positional;
  if (!batchFile || !reviewFile) { console.error("Usage: node tools/apply-review.cjs <batch.json> <review.json> [--out <file>]"); process.exit(2); }
  const batch = readJson(batchFile), review = readJson(reviewFile);
  const r = applyReview(batch, review);
  const outFile = typeof args.flags.out === "string" ? args.flags.out : path.join(path.dirname(batchFile), path.basename(batchFile, ".json") + ".final.json");
  fs.writeFileSync(outFile, JSON.stringify(batch, null, 1) + "\n");
  const sev = {};
  for (const x of review) sev[x.severity] = (sev[x.severity] || 0) + 1;
  console.log(`${batch.length} questions; ${review.length} review entries ${JSON.stringify(sev)}; fixed ${r.fixed.length}; dropped ${r.drops.length}. Wrote ${outFile}`);
  for (const d of r.drops) console.log(`  DROP ${d.id} [${d.severity}] ${d.problem}`);
  if (r.drops.length) console.log("  Write a replacement for each dropped ID (same ID), have it reviewed, then swap it into the output.");
  if (r.unknown.length) { console.log("  Review mentions IDs not in the batch: " + r.unknown.join(", ")); process.exit(1); }
}

module.exports = { applyReview };
