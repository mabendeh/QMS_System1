/**
 * Accounts, sync, privacy and administration, against a real auth server and database.
 * Needs a DISPOSABLE Supabase stack (for example `supabase start`) with the migrations applied and the
 * app running against it:
 *   BASE=http://localhost:3000 DATABASE_URL=postgresql://… npm run test:accounts
 * It creates two people and changes content. Never point it at a real project.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { BASE = "http://localhost:3000", DATABASE_URL, SHOTS } = process.env;
if (!DATABASE_URL || !/@(localhost|127\.0\.0\.1)[:/]/.test(DATABASE_URL)) { console.error("DATABASE_URL must be a local, disposable database."); process.exit(2); }
const sql = (q) => execFileSync("psql", [DATABASE_URL, "-qAtc", q], { encoding: "utf8" }).trim();
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const until = async (f, what, ms = 9000) => {
  const end = Date.now() + ms;
  let v;
  do { v = await f(); if (v) break; await new Promise((r) => setTimeout(r, 200)); } while (Date.now() < end);
  check(v, what);
};
const run = Date.now();
const [ANN, BEN] = [`ann${run}@example.com`, `ben${run}@example.com`];
const PASS = "correct horse 9";
const SECRET_TEXT = "Only I may read this line";

const browser = await chromium.launch();
const person = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => check(false, `no page error: ${e.message}`));
  await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
  return page;
};
const sign = async (page, mode, email) => {
  await page.goto(`${BASE}/en/auth?mode=${mode}`);
  await page.fill("#email", email);
  await page.fill("#password", PASS);
  await page.locator("form .btn.main").click();
  await page.waitForURL("**/en/journal");
};
const uid = (email) => sql(`select id from auth.users where email='${email}'`);

/* A guest plays, writes, then makes an account. */
const ann = await person();
await ann.goto(`${BASE}/en/journal`);
await ann.evaluate((text) => {
  const at = new Date().toISOString();
  localStorage.setItem("awakening.journey.v1", JSON.stringify({ v: 1, entries: { "w1.registry.0": { id: "w1.registry.0", kind: "reflection", body: { text, stage: "registry", q: 0 }, updatedAt: at } }, progress: { introSeen: true, guessBefore: 55, arrival: { defaults: [0, 1, 1, 0], chosen: [0, 1, 0, 0] }, done: ["registry", "banners"], fragments: [], limitsRead: [], results: {}, updatedAt: at } }));
}, SECRET_TEXT);
await sign(ann, "up", ANN);
await until(() => ann.getByText(SECRET_TEXT).isVisible(), "guest's writing follows them into the new account's journal");
const annId = uid(ANN);
await until(() => sql(`select progress->'done' from awakening.journeys where user_id='${annId}'`) === '["registry", "banners"]', "progress is saved to the account");
check(sql(`select count(*) from awakening.entries where user_id='${annId}'`) === "0", "writing is NOT sent while backup is off");
check(!sql(`select progress::text from awakening.journeys where user_id='${annId}'`).includes(SECRET_TEXT), "progress carries no written words");
await ann.locator("#backup").check();
await until(() => sql(`select count(*) from awakening.entries where user_id='${annId}'`) === "1", "backup on: writing is saved");
const phone = await person();
await sign(phone, "in", ANN);
await until(() => phone.getByText(SECRET_TEXT).isVisible(), "second device shows the backed-up writing");
await ann.goto(`${BASE}/en/admin`);
check(await ann.getByText("This page is for the people who maintain").isVisible(), "a player cannot open admin");

/* A second person becomes the first administrator, as the README describes. */
const ben = await person();
await sign(ben, "up", BEN);
await ben.goto(`${BASE}/en/admin`);
sql(`update awakening.profiles set role='admin' where id='${uid(BEN)}'`);
const tab = async (t, extra = "", l = "en") => { await ben.goto(`${BASE}/${l}/admin?tab=${t}${extra}`); await ben.locator(".admin .lead").waitFor(); };
for (const l of ["en", "ar"])
  for (const t of ["overview", "worlds", "texts", "research", "media", "people"]) {
    await tab(t, "", l);
    const d = ben.locator(".admin details").last();
    if (await d.count()) await d.locator("summary").click();
    await ben.evaluate(axe);
    const v = await ben.evaluate(() => window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] }).then((r) => r.violations.map((x) => `${x.id} ${x.nodes[0].target}`)));
    check(v.length === 0, `admin ${t} (${l}) is accessible ${v.join("; ")}`);
    if (SHOTS) await ben.screenshot({ path: `${SHOTS}/admin-${l}-${t}.png` });
  }
await tab("overview");
check(!(await ben.content()).includes(SECRET_TEXT), "overview shows counts, not writing");

const says = (text) => until(() => ben.locator('.admin [role="status"]').getByText(text).first().isVisible(), `admin sees "${text}"`);
await tab("texts", "&q=w1.hub.awake");
await ben.locator('textarea[name="en"]').fill("Same streets. New eyes.");
await ben.getByRole("button", { name: "Save draft" }).click();
await until(() => ben.getByText("Unpublished draft").isVisible(), "draft is marked");
check(sql("select count(*) from awakening.texts where status='published'") === "0", "a draft is not published");
await ben.getByRole("button", { name: "Publish" }).click();
await until(() => sql("select en from awakening.texts where status='published'") === "Same streets. New eyes.", "text is published");
await tab("texts", "&q=w1.finale.compare");
await ben.locator('textarea[name="en"]').fill("The marks are gone");
await ben.getByRole("button", { name: "Publish" }).click();
await says("Keep the marks in braces");
check(await ben.locator('textarea[name="en"]').inputValue() === "The marks are gone", "a refused form keeps what was typed");

await tab("research");
const src = ben.locator("details.new").first();
await src.locator("summary").click();
for (const [k, v] of Object.entries({ id: "test-source", title: "A test source", authors: "Tester, T.", year: "2020", venue: "Test Journal", url: "https://example.com/x" })) await src.locator(`[name="${k}"]`).fill(v);
await src.locator('[name="honest"]').check();
await src.getByRole("button", { name: "Save" }).click();
await until(() => sql("select count(*) from awakening.sources where id='test-source'") === "1", "source is added");
const cl = ben.locator("details.new").last();
await cl.locator("summary").click();
await cl.locator('[name="id"]').fill("test-claim");
for (const k of ["statement", "summary", "limits", "link"]) for (const l of ["en", "ar"]) await cl.locator(`[name="${k}_${l}"]`).fill(`Test ${k} in ${l}, long enough to pass.`);
await cl.locator('[name="sources"]').selectOption(["test-source", await cl.locator('[name="sources"] option').last().getAttribute("value")]);
await cl.getByRole("button", { name: "Save" }).click();
await until(() => sql("select count(*) from awakening.claim_sources where claim_id='test-claim'") === "2", "claim is added with a new and a built-in source");
const reader = await person();
const visible = async (text) => { await reader.goto(`${BASE}/en/evidence`); return reader.getByText(text).first().isVisible(); };
check(!(await visible("Test statement in en")), "an unreviewed claim is hidden from players");
const judge = async (statement, decision) => {
  await tab("research");
  const d = ben.locator("details").filter({ hasText: statement }).first();
  await d.locator("summary").click();
  await d.locator('[name="decision"]').selectOption(decision);
  await d.locator('[name="note"]').fill("Checked in the automated test.");
  await d.getByRole("button", { name: "Review" }).click();
  await d.locator('[role="status"]').getByText("Saved").waitFor();
};
await judge("Test statement in en", "approve");
await until(() => visible("Test statement in en"), "an approved claim appears");
await judge("What is already ticked", "retire");
await until(async () => !(await visible("What is already ticked")), "a retired built-in claim disappears");
await judge("What is already ticked", "approve");
await until(() => visible("What is already ticked"), "and returns when approved again");

await tab("media");
const m = ben.locator("details.new");
await m.locator("summary").click();
for (const [k, v] of Object.entries({ id: "clip", ref: "/media/x.mp4", objective_en: "Test the media slot", objective_ar: "اختبار خانة الوسائط" })) await m.locator(`[name="${k}"]`).fill(v);
await m.locator('[name="ready"]').check();
await m.getByRole("button", { name: "Save" }).click();
await says("needs captions in both languages");

await tab("worlds");
const w = ben.locator("details").first();
await w.locator("summary").click();
await w.locator('[name="published"]').uncheck();
await w.getByRole("button", { name: "Save" }).click();
await until(async () => { await reader.goto(`${BASE}/en/map`); return (await reader.locator('li[value="1"] a').count()) === 0; }, "unpublishing takes World 1 off the map");
await w.locator('[name="published"]').check();
await w.getByRole("button", { name: "Save" }).click();
await until(async () => { await reader.goto(`${BASE}/en/map`); return (await reader.locator('li[value="1"] a').count()) === 1; }, "and publishing brings it back");

await tab("people", `&q=${BEN}`);
await ben.locator('[name="role"]').selectOption("player");
await ben.getByRole("button", { name: "Save" }).click();
await says("last administrator");
await tab("people", `&q=${ANN}`);
await ben.locator('[name="role"]').selectOption("editor");
await ben.getByRole("button", { name: "Save" }).click();
await until(() => sql(`select role from awakening.profiles where id='${annId}'`) === "editor", "a role is given");
await ben.getByRole("button", { name: "Give a year" }).click();
await until(() => ben.getByRole("button", { name: "End access" }).isVisible(), "access is granted");
await ann.goto(`${BASE}/en/admin?tab=people`);
check(await ann.locator(".admin .filters a").count() === 5 && await ann.locator(".people").count() === 0, "an editor has every tab except people");

/* Leaving: backup off removes the copy, erase removes everything. */
await ann.goto(`${BASE}/en/journal`);
await ann.locator("#backup").click();
await until(() => sql(`select count(*) from awakening.entries where user_id='${annId}'`) === "0", "backup off deletes the account's copy");
await ann.waitForTimeout(3000);
check(sql(`select count(*) from awakening.entries where user_id='${annId}'`) === "0", "and it is not sent again");
await ann.getByRole("button", { name: "Erase my journey" }).click();
await ann.getByRole("button", { name: "Erase it all" }).click();
await until(async () => (await ann.getByText(SECRET_TEXT).count()) === 0, "erased here");
await ann.waitForTimeout(3000);
check(!/registry/.test(sql(`select coalesce(max(progress::text),'') from awakening.journeys where user_id='${annId}'`)), "erased in the account");
await ann.getByRole("button", { name: "Sign out" }).click();
await until(() => ann.getByRole("link", { name: "Sign in" }).isVisible(), "signed out");

await browser.close();
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
