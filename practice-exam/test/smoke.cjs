// Smoke test for ccaf-practice.html: loads the page in jsdom and drives the main flows (answering,
// tabs, About, theme switching, erase). jsdom runs the scripts but does no layout or painting, so
// this checks behavior, not appearance. Run with `npm test` from practice-exam/.
const path = require("path");
const { JSDOM } = require("jsdom");
const fs = require("fs");
const html = fs.readFileSync(path.join(__dirname, "..", "ccaf-practice.html"), "utf8");
const errors = [];
let fail = 0;
const check = (cond, msg) => { console.log((cond ? "PASS " : "FAIL ") + msg); if (!cond) fail++; };

function boot(prefersDark, storage) {
  const vc = new (require("jsdom").VirtualConsole)();
  vc.on("jsdomError", (e) => errors.push(e.message));
  const dom = new JSDOM(html, { runScripts: "dangerously", url: "https://example.test/q.html", virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = (q) => ({ matches: q.includes("dark") ? prefersDark : false, addEventListener() {} });
      w.scrollTo = () => {};
      if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
    } });
  return dom.window;
}

// Fresh visit, light system
let w = boot(false);
let d = w.document, $ = (id) => d.getElementById(id);
check(!!d.querySelector("#practice .q"), "practice renders a question");
check(d.querySelectorAll("#practice .opt").length === 4, "four options");
check($("ticker").textContent.includes("New here?"), "first-visit ticker link shown");
check($("theme").textContent === "Theme: Auto", "theme starts Auto");
$("ticker").querySelector("button").click();
check(!$("about").hidden && $("practice").hidden, "ticker link opens About");
const about = $("about").textContent;
// The About text computes its counts from the bank, so compare against the bank, not a fixed number.
const bankSize = (html.slice(html.indexOf("const BANK = ")).match(/^  \{"id": /gm) || []).length;
check(bankSize > 0 && about.includes(`${bankSize} multiple-choice questions`) && about.includes("30 task statements"), "About counts from bank");
const d1Size = (html.slice(html.indexOf("const BANK = ")).match(/^  \{"id": "[^"]*", "d": 1,/gm) || []).length;
check(d1Size > 0 && about.includes(`27% of the exam, ${d1Size} questions`), "About domain line correct");
check(d.querySelector('nav button[data-view="about"]').getAttribute("aria-selected") === "true", "About tab selected");
[...$("about").querySelectorAll("button")].find((b) => b.textContent === "Progress").click();
check(!$("progress").hidden, "About -> Progress link works");
d.querySelector('nav button[data-view="about"]').click();
[...$("about").querySelectorAll("button")].find((b) => b.textContent === "Start practicing").click();
check(!$("practice").hidden, "Start practicing returns to practice");

// answer + keyboard
d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "1", bubbles: true }));
check(!!$("next"), "keyboard answer shows Next");
check(JSON.parse(w.localStorage.getItem("ccaf-practice-v1")).log.length === 1, "answer saved");
check(!$("ticker").textContent.includes("New here?"), "first-visit link gone after answering");

// theme cycle on light system: Auto -> Dark -> Light -> Auto
$("theme").click();
check(d.documentElement.dataset.theme === "dark" && w.localStorage.getItem("ccaf-practice-theme") === "dark", "light system: first click -> Dark, saved");
$("theme").click();
check(d.documentElement.dataset.theme === "light", "second click -> Light");
$("theme").click();
check(!d.documentElement.dataset.theme && w.localStorage.getItem("ccaf-practice-theme") === null, "third click -> Auto, cleared");

// Erase progress must not touch theme
$("theme").click();
d.querySelector('nav button[data-view="data"]').click();
const er = [...$("data").querySelectorAll("button")].find((b) => b.textContent.startsWith("Erase"));
er.click(); er.click();
check(w.localStorage.getItem("ccaf-practice-theme") === "dark", "erasing progress keeps theme");

// Dark system: first click goes Light
w = boot(true); d = w.document;
d.getElementById("theme").click();
check(d.documentElement.dataset.theme === "light", "dark system: first click -> Light");

// Saved theme applied at load (head script)
w = boot(false, { "ccaf-practice-theme": "dark" }); d = w.document;
check(d.documentElement.dataset.theme === "dark" && d.getElementById("theme").textContent === "Theme: Dark", "saved Dark applied on load");

// Progress view still renders after some answers
for (let i = 0; i < 8; i++) { d.body.dispatchEvent(new w.KeyboardEvent("keydown", { key: "a", bubbles: true })); d.getElementById("next").click(); }
d.querySelector('nav button[data-view="progress"]').click();
check(d.querySelectorAll("#progress .bar").length >= 35, "progress renders bars");

// ---------- History ----------
// Read real questions from the page so the test doesn't depend on any particular question's wording.
// JSON strings can't contain a raw newline, so the first "];" followed by a newline ends the bank.
const bankStart = html.indexOf("const BANK = ") + "const BANK = ".length;
const BANK = JSON.parse(html.slice(bankStart, html.indexOf("];\n", bankStart) + 1));
const [q1, q2, q3, q4] = BANK;
const KEY = "ccaf-practice-v1";
const t0 = Date.UTC(2026, 10, 1);
const seeded = [
  { id: q1.id, ok: false, at: t0 + 1000 },                          // saved before History: no "a"
  { id: q2.id, ok: true, at: t0 + 2000 },                           // saved before History, correct
  { id: q3.id, ok: false, at: t0 + 3000, a: q3.o[2] },              // a recorded miss
  { id: q4.id, ok: true, guess: true, at: t0 + 4000, a: q4.o[0] },  // correct, marked as a guess
];
// 35 more correct answers from domain 5 so paging and the domain filter have something to work on.
const d5 = BANK.filter((q) => q.d === 5);
for (let i = 0; i < 35; i++) seeded.push({ id: d5[i % d5.length].id, ok: true, at: t0 + 10000 + i, a: d5[i % d5.length].o[0] });

w = boot(false); d = w.document; $ = (id) => d.getElementById(id);
d.querySelector('nav button[data-view="history"]').click();
check(!$("history").hidden && $("history").textContent.includes("Nothing here yet"), "History empty state");

w = boot(false, { [KEY]: JSON.stringify({ v: 1, log: seeded, focus: true, filter: null }) }); d = w.document; $ = (id) => d.getElementById(id);
d.querySelector('nav button[data-view="history"]').click();
let items = [...d.querySelectorAll("#history .hist-item")];
check(items.length === 30, "History shows the first 30 answers");
check($("history").textContent.includes("Showing 30 of 39"), "History reports how many are shown");
check(items[0].querySelector(".hist-q").textContent === d5[34 % d5.length].q, "History is newest first");
const chips = () => [...d.querySelectorAll("#history .chip")];
check(chips().map((c) => c.textContent).join("|") === "All (39)|Missed (2)|Guessed (1)", "filter counts are right");

chips()[1].click(); // Missed
items = [...d.querySelectorAll("#history .hist-item")];
check(items.length === 2 && items.every((i) => i.classList.contains("miss")), "Missed filter shows only misses");
const [recorded, legacy] = items; // newest first
check(recorded.textContent.includes("Your answer: " + q3.o[2]) && recorded.textContent.includes("Correct answer: " + q3.o[0]),
  "a recorded miss shows the chosen and the correct answer");
check(legacy.textContent.includes("not recorded") && legacy.textContent.includes("Correct answer: " + q1.o[0]),
  "a miss saved before History says the choice wasn't recorded");
check(recorded.querySelector("details p").textContent === q3.e, "explanation is available");

chips()[2].click(); // Guessed
items = [...d.querySelectorAll("#history .hist-item")];
check(items.length === 1 && items[0].textContent.includes("marked as a guess") && !items[0].textContent.includes("Correct answer:"),
  "Guessed filter shows the guess, without a separate correct-answer line");

chips()[0].click(); // All
const pick = d.querySelector("#history select");
pick.value = "5"; pick.dispatchEvent(new w.Event("change", { bubbles: true }));
check(chips()[0].textContent === "All (35)", "domain filter narrows the list");
pick.value = "0"; pick.dispatchEvent(new w.Event("change", { bubbles: true }));

[...$("history").querySelectorAll("button")].find((b) => b.textContent === "Show 9 more").click();
check(d.querySelectorAll("#history .hist-item").length === 39 &&
  ![...$("history").querySelectorAll("button")].some((b) => /^Show \d+ more$/.test(b.textContent)), "Show more loads the rest");

// A correct answer saved before History can only have been the correct option.
const oldRight = [...d.querySelectorAll("#history .hist-item")].find((i) => i.querySelector(".hist-q").textContent === q2.q);
check(oldRight.textContent.includes("Your answer: " + q2.o[0]), "a correct answer saved before History shows the correct option");

[...$("history").querySelectorAll("button")].find((b) => b.textContent === "Practice this question again").click();
check(!$("practice").hidden && $("qtext").textContent === d5[34 % d5.length].q, "Practice this question again opens that question");

// New answers record the chosen option's text, and History shows it.
const shownOpts = [...d.querySelectorAll("#practice .opt span:last-child")].map((s) => s.textContent);
d.querySelectorAll("#practice .opt")[2].click();
const last = JSON.parse(w.localStorage.getItem(KEY)).log.at(-1);
check(last.a === shownOpts[2], "a new answer stores the chosen option's text");
d.querySelector('nav button[data-view="history"]').click();
check(d.querySelector("#history .hist-item").textContent.includes("Your answer: " + shownOpts[2]), "History shows the new answer first");

check(errors.length === 0, "no script errors" + (errors.length ? ": " + errors.join(" | ") : ""));
process.exit(fail ? 1 : 0);
