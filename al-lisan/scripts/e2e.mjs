// End-to-end checks in a real browser, both language directions.
// Usage: start the app (npm run build && npm start), then:
//   BASE_URL=http://localhost:3000 node scripts/e2e.mjs [screenshotDir]
// Uses the Playwright that is installed globally or in node_modules.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures++;
    console.log(`  ✗ ${name}\n      ${err.message.split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(e.message));
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
const shot = async (name, opts = {}) => SHOTS && page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts });

for (const [locale, dir] of [["ar", "rtl"], ["en", "ltr"]]) {
  console.log(`\n[${locale}]`);
  await check(`homepage renders ${dir}`, async () => {
    const res = await page.goto(`${BASE}/${locale}`);
    assert(res.status() === 200, `status ${res.status()}`);
    assert((await page.getAttribute("html", "dir")) === dir, "wrong dir");
    assert((await page.getAttribute("html", "lang")) === locale, "wrong lang");
    await shot(`${locale}-home`, { fullPage: true });
  });

  await check("surah reader lists Al-ʿAlaq's 19 verses", async () => {
    await page.goto(`${BASE}/${locale}/quran/96`);
    const n = await page.locator(".verse-block").count();
    assert(n === 19, `found ${n} verses`);
    await shot(`${locale}-reader-96`);
  });

  await check("word analysis: selecting word 1 of 96:1 shows root ق ر أ", async () => {
    await page.goto(`${BASE}/${locale}/quran/96/1`);
    await page.locator('a[href*="w=1"]').first().click();
    await page.waitForURL(/w=1/);
    const selected = page.locator('[aria-current="true"]');
    assert((await selected.count()) === 1, "no selected word");
    assert(await page.getByText("ق ر أ").first().isVisible(), "root not shown");
    await shot(`${locale}-verse-96-1`, { fullPage: true });
  });

  await check("root page shows 88 occurrences for قرأ", async () => {
    await page.goto(`${BASE}/${locale}/root/${encodeURIComponent("قرأ")}`);
    const body = await page.textContent("main");
    assert(/88|٨٨/.test(body), "count 88 not found");
  });

  await check("search finds 96:1 from undiacritized text", async () => {
    await page.goto(`${BASE}/${locale}/search?q=${encodeURIComponent("اقرا باسم ربك")}`);
    assert((await page.locator('a[href*="/quran/96/1"]').count()) > 0, "no link to 96:1");
    await shot(`${locale}-search`);
  });

  await check("particles index and a particle page (preposition بِ)", async () => {
    const res = await page.goto(`${BASE}/${locale}/particles`);
    assert(res.status() === 200, `status ${res.status()}`);
    assert((await page.locator("[data-pos]").count()) >= 30, "too few particle tags");
    await shot(`${locale}-particles`, { fullPage: true });
    await page.goto(`${BASE}/${locale}/particles/P/${encodeURIComponent("ب")}`);
    assert((await page.getByTestId("particle-occurrences").locator("li").count()) > 0, "no occurrences");
  });

  await check("patterns index, a refrain, a phrase and a root pair", async () => {
    const res = await page.goto(`${BASE}/${locale}/patterns`);
    assert(res.status() === 200, `status ${res.status()}`);
    assert((await page.getByTestId("patterns-phrases").locator("a").count()) === 240, "expected 240 phrases");
    assert((await page.getByTestId("patterns-pairs").locator("a").count()) === 80, "expected 80 root pairs");
    assert((await page.getByTestId("patterns-endings").locator("tbody tr").count()) === 114, "expected 114 surahs");
    await shot(`${locale}-patterns`, { fullPage: true });
    await page.goto(`${BASE}/${locale}/patterns/refrain/55-13`);
    assert((await page.getByTestId("pattern-verses").locator("li").count()) === 31, "55:13 should list 31 verses");
    await page.goto(`${BASE}/${locale}/patterns/pair/${encodeURIComponent("شمس-قمر")}`);
    assert((await page.getByTestId("pattern-verses").locator("li").count()) > 0, "no verses for the pair");
    await shot(`${locale}-pattern-pair`);
    const bad = await page.goto(`${BASE}/${locale}/patterns/refrain/1-1`);
    assert(bad.status() === 404, `unknown refrain status ${bad.status()}`);
  });

  await check("verse page links its refrain and recurring phrases", async () => {
    await page.goto(`${BASE}/${locale}/quran/55/13`);
    await page.getByTestId("verse-patterns").locator('a[href*="/patterns/refrain/55-13"]').click();
    await page.waitForURL(/\/patterns\/refrain\/55-13/);
  });

  await check("word analysis links a particle segment to its page", async () => {
    await page.goto(`${BASE}/${locale}/quran/96/1?w=2`);
    await page.locator('a[href*="/particles/P/"]').first().click();
    await page.waitForURL(/\/particles\/P\//);
  });

  await check("surah profile shows counts for Al-Fatihah", async () => {
    await page.goto(`${BASE}/${locale}/quran/1`);
    await page.getByTestId("surah-profile").locator("summary").click();
    const text = await page.getByTestId("surah-profile").textContent();
    assert(/29|٢٩/.test(text), "word count 29 missing");
  });

  await check("verse 1 does not repeat the basmala (shown once as heading)", async () => {
    await page.goto(`${BASE}/${locale}/quran/96`);
    const first = await page.locator(".verse-block").first().textContent();
    assert(!first.includes("بِسْمِ"), "basmala inside verse 1");
  });

  await check("root quiz: answer, submit, get a server-checked score (not saved when signed out)", async () => {
    await page.goto(`${BASE}/${locale}/learn?surah=96&seed=5`);
    const questions = page.getByTestId("quiz-question");
    const n = await questions.count();
    assert(n === 10, `expected 10 questions, got ${n}`);
    assert(!(await page.content()).includes('"answers"'), "answers leaked to the page");
    for (let i = 0; i < n; i++) await questions.nth(i).getByRole("radio").first().click();
    await page.getByRole("button", { name: locale === "ar" ? "تحقق من الإجابات" : "Check answers" }).click();
    await page.getByTestId("quiz-score").waitFor();
    const main = await page.textContent("main");
    assert(main.includes(locale === "ar" ? "سجّل الدخول لحفظ نتائجك" : "Sign in to save your results"), "save notice missing");
    await shot(`${locale}-quiz`, { fullPage: true });
  });

  await check("unknown verse returns HTTP 404", async () => {
    const res = await page.goto(`${BASE}/${locale}/quran/1/8`);
    assert(res.status() === 404, `status ${res.status()}`);
  });

  await check("pricing shows plans without simulating payment", async () => {
    await page.goto(`${BASE}/${locale}/pricing`);
    assert((await page.locator("[data-plan]").count()) === 3, "expected 3 plan cards");
    assert((await page.locator("form[action*=checkout], button:has-text(\"Pay\")").count()) === 0, "unexpected payment UI");
    await shot(`${locale}-pricing`, { fullPage: true });
  });

  await check("assistant page loads", async () => {
    const res = await page.goto(`${BASE}/${locale}/assistant?verse=96:1`);
    assert(res.status() === 200, `status ${res.status()}`);
    await shot(`${locale}-assistant`);
  });
}

console.log("\n[language switch]");
await check("switching ar → en keeps the path and query, and flips direction", async () => {
  await page.goto(`${BASE}/ar/quran/96/1?w=2`);
  await page.getByTestId("language-switcher").click();
  await page.waitForURL(/\/en\/quran\/96\/1\?w=2/);
  assert((await page.getAttribute("html", "dir")) === "ltr", "dir not ltr");
});
await check("switching en → ar flips back to rtl", async () => {
  await page.getByTestId("language-switcher").click();
  await page.waitForURL(/\/ar\/quran\/96\/1\?w=2/);
  assert((await page.getAttribute("html", "dir")) === "rtl", "dir not rtl");
});
await check("bare / redirects to the remembered locale", async () => {
  await page.goto(`${BASE}/`);
  assert(/\/ar$/.test(page.url()), page.url());
});
await check("signed-out /dashboard redirects to sign-in", async () => {
  await page.goto(`${BASE}/en/dashboard`);
  assert(/\/en\/auth\/login/.test(page.url()), page.url());
});

console.log("\n[mobile]");
await page.setViewportSize({ width: 390, height: 844 });
await check("mobile verse page renders", async () => {
  await page.goto(`${BASE}/ar/quran/96/1?w=1`);
  await shot("ar-mobile-verse", { fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert(!overflow, "horizontal overflow on mobile");
});

await check("no client-side errors", async () => {
  const relevant = consoleErrors.filter((e) => !/404 \(Not Found\)|status of 404/.test(e));
  assert(relevant.length === 0, relevant.join(" | "));
});

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nall e2e checks passed");
process.exit(failures ? 1 : 0);
