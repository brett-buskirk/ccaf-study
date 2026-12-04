#!/usr/bin/env node
// Usage: node tools/sync-counts.cjs [--root <repo>]
//
// Rewrites the question counts that the READMEs state, from the bank itself: the total, the per-task
// range, the domain table in practice-exam/README.md, and the total in the root README. (The About tab
// computes its own counts, so it never needs this.) Fails loudly if a sentence it expects has been
// reworded, so the counts can't silently go stale.
const fs = require("fs");
const path = require("path");
const { parseArgs, readBank } = require("./lib/bank.cjs");

const DOMAIN_NAMES = ["", "Agentic architecture and orchestration", "Tool design and MCP integration",
  "Claude Code configuration and workflows", "Prompt engineering and structured output", "Context management and reliability"];

function syncCounts(root) {
  const { bank } = readBank(root);
  const n = bank.length, per = {}, dom = [0, 0, 0, 0, 0, 0];
  for (const q of bank) { per[q.t] = (per[q.t] || 0) + 1; dom[q.d]++; }
  const lo = Math.min(...Object.values(per)), hi = Math.max(...Object.values(per));
  const edit = (file, pairs) => {
    const p = path.join(root, file);
    let t = fs.readFileSync(p, "utf8");
    for (const [re, rep] of pairs) {
      if (!re.test(t)) throw new Error(`${file}: expected text not found (${re}). Update sync-counts.cjs if the sentence was reworded.`);
      t = t.replace(re, rep);
    }
    fs.writeFileSync(p, t);
  };
  edit("practice-exam/README.md", [
    [/- \*\*\d+ multiple-choice questions\*\* covering all \*\*30 task statements\*\* in the exam's \*\*five domains\*\*, with \d+ to \d+ questions per task statement\./,
      `- **${n} multiple-choice questions** covering all **30 task statements** in the exam's **five domains**, with ${lo} to ${hi} questions per task statement.`],
    ...[1, 2, 3, 4, 5].map((d) => [new RegExp(`(\\| ${d}\\. ${DOMAIN_NAMES[d]} \\| \\d+% \\| )\\d+( \\|)`), `$1${dom[d]}$2`]),
    [/The bank has \d+ fixed questions/, `The bank has ${n} fixed questions`],
  ]);
  edit("README.md", [[/It's a \d+-question quiz/, `It's a ${n}-question quiz`]]);
  return { n, dom: dom.slice(1), lo, hi };
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2));
  const r = syncCounts(args.root);
  console.log(`Counts synced: ${r.n} questions; domains ${r.dom.join(" / ")}; ${r.lo}-${r.hi} per task.`);
}

module.exports = { syncCounts };
