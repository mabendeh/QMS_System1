// Renders every svg/*.svg to png/<id>.png (256x256, transparent) and icon_sheet.png.
// Usage: node render_png.js   (uses the Playwright + Chromium preinstalled in the container)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const dir = __dirname;
  const svgDir = path.join(dir, 'svg');
  const pngDir = path.join(dir, 'png');
  fs.mkdirSync(pngDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
  const files = fs.readdirSync(svgDir).filter(f => f.endsWith('.svg'));
  for (const f of files) {
    const svg = fs.readFileSync(path.join(svgDir, f), 'utf8').replace('width="64" height="64"', 'width="256" height="256"');
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(pngDir, f.replace('.svg', '.png')), omitBackground: true });
  }
  const sheet = await browser.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2 });
  await sheet.goto('file://' + path.join(dir, 'icon_sheet.html'));
  await sheet.screenshot({ path: path.join(dir, 'icon_sheet.png'), fullPage: true });
  await browser.close();
  console.log(`${files.length} PNGs rendered`);
})();
