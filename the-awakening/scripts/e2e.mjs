/**
 * Plays World 1 from the first screen to the last, as four different people would, and
 * checks accessibility, layout and errors at every step. These runs use the still city that
 * devices without 3D get, because drawing in software starves the timed experiments; a fifth
 * visitor checks the 3D city itself. GL=1 plays everything in 3D, on a machine with a GPU;
 * MOTION=1 keeps the interface animations, which every click then waits for.
 *   BASE=http://localhost:3000 npm run test:e2e        (the app must be running)
 *   SHOTS=dir ONLY=en-desktop,ar-phone npm run test:e2e
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { console.error("Playwright is needed: npm i -g playwright && npx playwright install chromium"); process.exit(2); }

const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const { outputFiles } = await build({ stdin: { contents: 'export {ui} from "@/content/ui"; export {world1 as w1} from "@/content/world1";', resolveDir: process.cwd() }, bundle: true, write: false, format: "esm", alias: { "@": "./src" } });
const { ui, w1 } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const people = [
  { id: "en-desktop", l: "en", size: [1280, 800], slips: 4, notice: false },
  { id: "ar-desktop", l: "ar", size: [1440, 900], slips: 0, notice: true },
  { id: "ar-phone", l: "ar", size: [390, 844], touch: true, slips: 5, notice: false },
  { id: "en-phone-plain", l: "en", size: [360, 640], touch: true, slips: 0, notice: false, skipCrossing: true },
  { id: "city-3d", l: "ar", size: [1280, 720], city: true },
].map((p) => ({ ...p, nogl: !p.city && !process.env.GL, calm: !p.city && !process.env.MOTION })).filter((p) => !process.env.ONLY || process.env.ONLY.split(",").includes(p.id));

async function play(browser, who) {
  const problems = new Set();
  const [width, height] = who.size;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: !!who.touch, isMobile: !!who.touch, reducedMotion: who.calm ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => problems.add(`error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.add(`console: ${m.text().slice(0, 160)}`));
  if (who.nogl) await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
  const t = (x) => x[who.l];
  const press = (label) => page.getByRole("button", { name: t(label), exact: true }).first().click();
  const must = (ok, what) => { if (!ok) problems.add(`expected: ${what}`); };
  let shot = 0;
  const look = async (name) => {
    await page.waitForTimeout(who.nogl ? 300 : 2500);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${who.id}-${String(++shot).padStart(2, "0")}-${name}.png` });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 1) problems.add(`${name}: page is ${wide}px too wide`);
    await page.evaluate(axe);
    const found = await page.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] }).then((r) => r.violations.map((v) => `${v.id} ${v.nodes[0].target}`)));
    for (const f of found) problems.add(`${name}: a11y ${f}`);
  };
  const moment = async (stage, keep) => {
    await press(ui.stay);
    await page.locator("#reflection").waitFor();
    await look(`${stage}-moment`);
    for (let i = 0; i < w1.moments[stage].length; i++) {
      if (keep && i === 0) { await page.fill("#reflection", keep); await press(ui.moment.keep); } else await press(ui.moment.pass);
    }
  };
  const why = async (stage) => {
    await page.locator(".claim").first().waitFor();
    await page.locator(".claim summary").first().click();
    await look(`${stage}-why`);
    await press(ui.why.finish);
  };
  const enter = async (id) => {
    await page.locator(".hub").waitFor();
    const wide = await page.locator(".placelist").isHidden();
    if (id === "vow") await press(w1.places.vow);
    else await page.locator(wide ? ".marker" : ".placelist button").filter({ hasText: t(w1.places[id]) }).click({ force: true });
    await page.locator(".sheet section").waitFor();
  };

  if (who.city) {
    const stages = ["registry", "banners", "crossing", "square", "archive", "gate", "vow"];
    await page.goto(`${BASE}/${who.l}`);
    await look("opening");
    await page.evaluate((done) => localStorage.setItem("awakening.journey.v1", JSON.stringify({ v: 1, entries: {}, progress: { introSeen: true, guessBefore: 60, arrival: { defaults: [0, 1, 1, 0], chosen: [0, 1, 0, 0] }, done, fragments: [], limitsRead: [], results: {}, updatedAt: "2026-01-01" } })), stages.slice(0, 5));
    await page.goto(`${BASE}/${who.l}/world/1`);
    await page.locator(".marker").first().waitFor();
    await look("hub");
    // Every marker sits inside the picture, and none covers another's centre.
    const boxes = await page.locator(".marker").evaluateAll((m) => m.map((x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2]; }));
    must(boxes.length === 6, "six markers in the city");
    for (const [i, a] of boxes.entries()) {
      must(a[0] > 0 && a[0] < width && a[1] > 0 && a[1] < height, `marker ${i} on screen`);
      for (const [k, b] of boxes.entries()) must(i === k || Math.abs(a[0] - b[0]) > b[2] || Math.abs(a[1] - b[1]) > b[3], `marker ${i} clear of marker ${k}`);
    }
    await enter("gate");
    await look("gate");
    await ctx.close();
    return problems;
  }

  await page.goto(`${BASE}/${who.l}`);
  must((await page.getAttribute("html", "dir")) === (who.l === "ar" ? "rtl" : "ltr"), "page direction");
  await look("opening");
  await page.locator(".title a").click();
  await page.locator(".subtitle").waitFor();
  await look("intro");
  if (who.id === "en-desktop") for (let i = 0; i < w1.intro.length; i++) await press(ui.next); else await press(ui.skip);
  await page.locator("#guess").fill("70");
  await look("guess");
  await press(ui.next);
  await page.locator(".form input").first().waitFor();
  await page.locator(".form fieldset").nth(1).locator("input:not(:checked)").check();
  await look("arrival");
  await press(w1.arrival.sign);
  await page.locator(".hub").waitFor();
  await page.waitForTimeout(who.nogl ? 0 : 3000);
  await look("hub");

  await enter("registry");
  await press(w1.registry.some);
  await look("registry-reveal");
  must(await page.locator(".formback li").count() === 4, "four lines on the form");
  await moment("registry", who.l === "ar" ? "كتبت هذا بنفسي" : "I wrote this myself");
  await why("registry");

  await enter("banners");
  await look("banners-pick");
  for (let i = 0; i < 5; i++) { await page.locator(".pair button").nth(i % 2).click(); await page.waitForTimeout(60); }
  await press(w1.banners.lookAt);
  await look("banners-explain");
  const off = w1.banners.reasons.length - 1;
  while (await page.locator(".one").count()) { await page.locator(".choices button").nth(who.notice ? off : 0).click(); await page.waitForTimeout(80); }
  await look("banners-reveal");
  if (!who.notice) await press(w1.banners.noIdea);
  await moment("banners");
  await why("banners");

  await enter("crossing");
  await look("crossing-rule");
  if (who.skipCrossing) await press(w1.crossing.skip);
  else {
    // A stand-in for the player's hands: sees the signal in the page, presses the arrow key.
    await page.evaluate((slips) => {
      let reversed = false, seen = null, left = slips;
      window.__rev = () => { reversed = true; };
      window.__walker = setInterval(() => {
        const s = document.querySelector(".lamp .sig");
        if (!s) { seen = null; return; }
        if (s === seen) return;
        seen = s;
        let side = (s.querySelector("circle") !== null) !== reversed ? "ArrowLeft" : "ArrowRight";
        if (reversed && left > 0) { left--; side = side === "ArrowLeft" ? "ArrowRight" : "ArrowLeft"; }
        dispatchEvent(new KeyboardEvent("keydown", { key: side }));
      }, 30);
    }, who.slips);
    await press(w1.crossing.begin);
    if (SHOTS) { await page.locator(".lamp .sig").waitFor(); await page.screenshot({ path: `${SHOTS}/${who.id}-crossing-walk.png` }); }
    const go = page.getByRole("button", { name: t(w1.crossing.go), exact: true });
    await go.waitFor({ timeout: 60000 });
    await page.evaluate(() => window.__rev());
    await go.click();
    await page.getByRole("button", { name: t(ui.stay), exact: true }).waitFor({ timeout: 60000 });
    await page.evaluate(() => clearInterval(window.__walker));
  }
  await look("crossing-reveal");
  await moment("crossing");
  await why("crossing");

  await enter("square");
  await press(w1.square.ready);
  for (let i = 0; i < 3; i++) {
    if (i === 0) await look("square-look");
    await page.locator("#first").fill("70");
    if (i === 0) await look("square-first");
    await press(w1.square.say);
    await page.locator("#final").fill(who.slips ? "80" : "70");
    if (i === 0) await look("square-crowd");
    await press(w1.square.confirm);
  }
  await page.getByRole("button", { name: t(ui.stay), exact: true }).waitFor();
  await look("square-reveal");
  await moment("square");
  await why("square");

  await enter("archive");
  for (let i = 0; i < 3; i++) await page.locator(".shelf button").nth(i * 2).click();
  await page.fill("#own-belief", who.l === "ar" ? "يجب أن أكون قويًّا" : "I must be strong");
  await look("archive-pick");
  await press(w1.archive.open);
  for (let i = 0; i < 4; i++) {
    for (const g of await page.locator(".choices").all()) await g.locator("button").nth(i % 3).click();
    if (i === 0) await look("archive-belief");
    await page.locator(".btn.main").click();
    await page.waitForTimeout(80);
  }
  await look("archive-sum");
  await moment("archive");
  await why("archive");

  await enter("gate");
  await press(ui.next);
  for (let i = 0; i < w1.gate.dilemmas.length; i++) {
    await page.locator(".choices button").first().click();
    if (i === 0) await look("gate-dilemma");
    await press(ui.next);
    await page.waitForTimeout(80);
  }
  await press(ui.next);
  for (let i = 0; i < w1.gate.quiz.length; i++) {
    await page.locator(".choices button").nth(i % 2).click();
    if (i === 0) await look("gate-quiz");
    await press(ui.next);
    await page.waitForTimeout(80);
  }
  await look("gate-result");
  await press(ui.next);
  await why("gate");

  await enter("vow");
  await page.locator(".choices button").first().click();
  await look("vow");
  await press(w1.vow.start);
  await why("vow");
  await page.locator(".subtitle").waitFor();
  await look("finale");
  await press(ui.skip);
  await page.locator("#guess").fill("40");
  await press(ui.next);
  await look("end");
  must((await page.locator(".sheet").innerText()).includes(new Intl.NumberFormat(who.l === "ar" ? "ar-EG" : "en-US").format(70)), "first guess repeated at the end");

  // Everything survives a reload, and the journal holds what was kept and nothing that was not.
  await page.goto(`${BASE}/${who.l}/journal`);
  await page.locator(".entry").first().waitFor();
  must(await page.locator(".entry").count() === 1, "exactly the one reflection that was kept");
  await page.locator(".days .choices button").first().click();
  await look("journal");
  for (const p of ["map", "evidence", "method", "auth", "nowhere"]) { await page.goto(`${BASE}/${who.l}/${p}`); await look(p); }
  await page.goto(`${BASE}/${who.l}/world/1`);
  await page.locator(".hub").waitFor();
  await page.waitForTimeout(who.nogl ? 0 : 3000);
  await look("dawn");
  await page.goto(`${BASE}/${who.l}/journal`);
  await press(ui.journal.erase);
  await press(ui.journal.eraseYes);
  await page.waitForTimeout(200);
  must(await page.locator(".entry").count() === 0, "erased journal is empty");
  must(!(await page.evaluate(() => JSON.stringify(localStorage))).match(/كتبت هذا بنفسي|I wrote this myself/), "nothing written is left in storage");
  await ctx.close();
  return problems;
}

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let failed = false;
await Promise.all(people.map(async (who) => {
  const start = Date.now();
  let problems;
  try { problems = await play(browser, who); } catch (e) { problems = new Set([`stopped: ${e.message.split("\n").slice(0, 4).join(" | ")}`, e.stack.match(/e2e\.mjs:\d+/g)?.join(" ")]); }
  // The 404 page is visited on purpose.
  const list = [...problems].filter((p) => !/status of 404|Error creating WebGL context/.test(p));
  if (list.length) failed = true;
  console.log(`${list.length ? "FAIL" : "ok  "} ${who.id} (${Math.round((Date.now() - start) / 1000)}s)${list.map((p) => `\n     ${p}`).join("")}`);
}));
await browser.close();
process.exit(failed ? 1 : 0);
