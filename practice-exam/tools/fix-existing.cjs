#!/usr/bin/env node
// Usage: node tools/fix-existing.cjs <fixes.json> [--only <id,id,...>] [--root <repo>]
//
// Corrects questions that are already in the bank, in place, keeping their IDs (saved progress refers to
// questions by ID). Accepts either form:
//   - an object keyed by ID:   {"3.2-04": {"e": "...", "o0": "new key text"}}
//   - a review-style array:    [{"id": "3.2-04", "fix": {"e": "..."}}]
// Fix fields: "q", "e", "o" (all four options, correct one first), or "o0" (just the correct option's text).
// Only the changed questions' lines change in the diff. --only applies a subset of the file.
const { parseArgs, readBank, writeBank, readJson } = require("./lib/bank.cjs");

function normalize(fixes) {
  if (Array.isArray(fixes)) return Object.fromEntries(fixes.map((r) => [r.id, r.fix]));
  return fixes;
}

function fixExisting(root, fixes, only) {
  const { bank } = readBank(root);
  const map = normalize(fixes);
  const ids = only || Object.keys(map);
  for (const id of ids) {
    const q = bank.find((x) => x.id === id), f = map[id];
    if (!q) throw new Error(`${id} isn't in the bank`);
    if (!f) throw new Error(`${id} has no fix in the file`);
    if (f.o !== undefined && (!Array.isArray(f.o) || f.o.length !== 4)) throw new Error(`${id}: "o" must list all 4 options`);
    if (f.q !== undefined) q.q = f.q;
    if (f.e !== undefined) q.e = f.e;
    if (f.o !== undefined) q.o = f.o;
    if (f.o0 !== undefined) q.o[0] = f.o0;
  }
  writeBank(root, bank);
  return ids;
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.positional[0]) { console.error("Usage: node tools/fix-existing.cjs <fixes.json> [--only <id,id>]"); process.exit(2); }
  const only = typeof args.flags.only === "string" ? args.flags.only.split(",") : null;
  console.log("Fixed existing: " + fixExisting(args.root, readJson(args.positional[0]), only).join(", "));
}

module.exports = { fixExisting };
