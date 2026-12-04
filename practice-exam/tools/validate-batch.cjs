#!/usr/bin/env node
// Usage: node tools/validate-batch.cjs <batch.json> [--targets <targets.json>] [--root <repo>]
//
// Checks a batch of NEW questions before it goes to review or into the bank. Exits 1 on any FAIL.
// - Structure: exactly the six fields, a domain matching the task, four distinct non-empty options,
//   real question and explanation text, no "all/none of the above".
// - IDs continue each task's sequence in the bank with no gaps, and don't collide with existing IDs.
// - No AgentGate-blocked tokens.
// - Near-duplicates: similar question wording to anything in the bank or earlier in the batch.
//   (Similar ideas worded differently still need a human or reviewer to catch.)
// - Answer length: fails if the correct option is the longest in more than 35% of a batch of 10 or
//   more (warns for smaller batches, where one question swings the percentage).
// - With --targets (output of `targets.cjs <total> --json`), each task must add exactly its target.
const { parseArgs, readBank, readJson, BLOCKED, FIELDS, lastNumber, idFor } = require("./lib/bank.cjs");

const words = (s) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3);
const jaccard = (a, b) => {
  const A = new Set(a), B = new Set(b);
  let both = 0;
  for (const x of A) if (B.has(x)) both++;
  return both / (A.size + B.size - both || 1);
};

function validate(bank, batch, targets) {
  const fails = [], warns = [];
  const ids = new Set(bank.map((q) => q.id));
  const pool = bank.map((q) => ({ id: q.id, w: words(q.q) }));
  const tasks = [...new Set(batch.map((q) => q.t))];

  for (const t of tasks) {
    const got = batch.filter((q) => q.t === t);
    let n = lastNumber(bank, t);
    for (const q of got) { const want = idFor(t, ++n); if (q.id !== want) fails.push(`${q.id}: expected ${want} (IDs continue the task's sequence, in order)`); }
    if (targets) {
      const row = targets.find((r) => r.t === t);
      if (!row) fails.push(`task ${t}: not in the targets file`);
      else if (got.length !== row.add) fails.push(`task ${t}: ${got.length} questions, target says add ${row.add}`);
    }
  }
  if (targets) for (const r of targets) if (r.add > 0 && !tasks.includes(r.t)) warns.push(`task ${r.t}: target says add ${r.add}, batch has none`);

  for (const q of batch) {
    const id = q.id || "(no id)";
    const keys = Object.keys(q).sort().join(",");
    if (keys !== FIELDS.slice().sort().join(",")) fails.push(`${id}: fields must be exactly ${FIELDS.join(",")} (got ${keys})`);
    if (q.d !== Number(String(q.t)[0])) fails.push(`${id}: d should be ${String(q.t)[0]} for task ${q.t}`);
    if (ids.has(id)) fails.push(`${id}: ID already used`);
    ids.add(id);
    if (typeof q.q !== "string" || q.q.length < 40) fails.push(`${id}: question text missing or too short`);
    if (typeof q.e !== "string" || q.e.length < 60) fails.push(`${id}: explanation missing or too short`);
    if (!Array.isArray(q.o) || q.o.length !== 4 || q.o.some((o) => typeof o !== "string" || !o.trim())) fails.push(`${id}: needs exactly 4 non-empty options`);
    else if (new Set(q.o.map((o) => o.trim().toLowerCase())).size !== 4) fails.push(`${id}: two options are the same`);
    const text = [q.q, ...(q.o || []), q.e].join("\n");
    for (const re of BLOCKED) if (re.test(text)) fails.push(`${id}: contains a token AgentGate blocks (${re}); describe it in words`);
    if (/all of the above|none of the above/i.test(text)) fails.push(`${id}: no "all/none of the above"`);
    const w = words(q.q || "");
    for (const p of pool) {
      const s = jaccard(w, p.w);
      if (s >= 0.75) fails.push(`${id}: near-duplicate wording of ${p.id} (similarity ${s.toFixed(2)})`);
      else if (s >= 0.55) warns.push(`${id}: similar wording to ${p.id} (${s.toFixed(2)}); make sure it tests something different`);
    }
    pool.push({ id, w });
  }

  const n = batch.length || 1;
  const longest = batch.filter((q) => Array.isArray(q.o) && q.o[0].length === Math.max(...q.o.map((o) => o.length))).length;
  const shortest = batch.filter((q) => Array.isArray(q.o) && q.o[0].length === Math.min(...q.o.map((o) => o.length))).length;
  const lp = Math.round((100 * longest) / n), sp = Math.round((100 * shortest) / n);
  // A percentage means little for a handful of questions (one replacement question is 0% or 100%), so
  // small batches only get a warning. npm test's bank.cjs reports the share across the whole bank.
  const lengthMsg = `the correct option is the longest in ${lp}% of questions (limit 35%): lengthen distractors honestly or tighten keys`;
  if (lp > 35) (batch.length >= 10 ? fails : warns).push(lengthMsg);
  if (sp > 40) warns.push(`the correct option is the shortest in ${sp}% of questions`);
  return { fails, warns, summary: `${batch.length} questions. Correct option is longest in ${lp}%, shortest in ${sp}% (aim for 20-30% each).` };
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  if (!args.positional[0]) { console.error("Usage: node tools/validate-batch.cjs <batch.json> [--targets <targets.json>]"); process.exit(2); }
  const { bank } = readBank(args.root);
  const r = validate(bank, readJson(args.positional[0]), args.flags.targets ? readJson(args.flags.targets) : null);
  for (const f of r.fails) console.log("FAIL " + f);
  for (const w of r.warns) console.log("WARN " + w);
  console.log(r.summary);
  console.log(r.fails.length ? `${r.fails.length} FAIL, ${r.warns.length} WARN` : `PASS (${r.warns.length} WARN)`);
  process.exit(r.fails.length ? 1 : 0);
}

module.exports = { validate };
