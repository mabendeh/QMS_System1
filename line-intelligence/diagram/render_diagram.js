// Render nugget_line_diagram.svg -> PNG (2x) and PDF (tabloid landscape) with the preinstalled Playwright/Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const dir = __dirname;
  const svg = fs.readFileSync(path.join(dir, 'nugget_line_diagram.svg'), 'utf8');
  const html = `<html><head><style>@page{size:17in 11in;margin:0}body{margin:0}svg{width:100%;height:auto;display:block}</style></head><body>${svg}</body></html>`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 2400, height: 1790 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.locator('svg').screenshot({ path: path.join(dir, 'nugget_line_diagram.png') });
  const small = await browser.newPage({ viewport: { width: 2400, height: 1790 }, deviceScaleFactor: 1 });
  await small.setContent(html);
  await small.locator('svg').screenshot({ path: path.join(dir, 'nugget_line_diagram_excel.png') });
  await page.pdf({ path: path.join(dir, 'nugget_line_diagram.pdf'), width: '17in', height: '12.68in', printBackground: true });
  await browser.close();
  console.log('rendered PNG + PDF');
})();
