#!/usr/bin/env node
// Usage: node tools/insert.cjs <batch.json> [more batches...] [--root <repo>]
//
// Adds new questions to the bank in ccaf-practice.html, keeping it sorted by task then ID. Existing
// questions are rewritten byte-for-byte as they were, so the diff shows only added lines (plus a
// trailing comma on the line before an insertion point at the very end). Refuses an ID that's already
// in the bank. Run validate-batch.cjs first, and `npm test` after.
const { parseArgs, readBank, writeBank, readJson } = require("./lib/bank.cjs");

function insert(root, batches) {
  const { bank } = readBank(root);
  const ids = new Set(bank.map((q) => q.id));
  const add = batches.flat();
  for (const q of add) {
    if (ids.has(q.id)) throw new Error(`${q.id} is already in the bank. New questions need new IDs; to change an existing one, use fix-existing.cjs.`);
    ids.add(q.id);
  }
  return writeBank(root, bank.concat(add)).length;
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.positional.length) { console.error("Usage: node tools/insert.cjs <batch.json> [more...]"); process.exit(2); }
  const batches = args.positional.map(readJson);
  const total = insert(args.root, batches);
  console.log(`Inserted ${batches.flat().length}; bank now has ${total} questions. Next: node tools/sync-counts.cjs && npm test`);
}

module.exports = { insert };
