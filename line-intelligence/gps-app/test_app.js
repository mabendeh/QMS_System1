// End-to-end test of the GPS Scorecard app in headless Chromium (Playwright).
//   node test_app.js <app.html> <screenshot_dir>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const APP = 'file://' + path.resolve(process.argv[2]);
const SHOTS = process.argv[3];
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail ? `  [${detail}]` : '')); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(APP);
  const shot = n => page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true });
  const login = async (u, p = 'demo123') => {
    if (await page.locator('#app').isVisible()) { await page.click('[data-act="logout"]'); }
    await page.fill('#lg-user', u); await page.fill('#lg-pass', p); await page.click('#login-form button[type=submit]');
    await page.waitForTimeout(500);
  };
  const text = sel => page.locator(sel).first().innerText();

  // ---------- login
  check('Login screen shows', await page.locator('#login').isVisible());
  await page.fill('#lg-user', 'director'); await page.fill('#lg-pass', 'wrong'); await page.click('#login-form button[type=submit]');
  check('Wrong password rejected', (await text('#lg-err')).includes('Wrong'));
  await shot('01_login');

  // ---------- global
  await login('director');
  check('Global lands on Global overview with world map', (await text('main h2')).includes('Global overview') && await page.locator('.map-wrap .land path').count() > 150);
  check('Global sees 9 sites as pins', await page.locator('main .pin').count() === 9);
  check('Region bubbles on the map (2 regions)', await page.locator('main .rbubble').count() === 2);
  await page.waitForTimeout(1100); await shot('02_global_overview');
  await page.click('[data-div="Europe"]'); await page.waitForTimeout(300);
  check('Division filter (Europe) narrows to 2 sites', await page.locator('main .pin').count() === 2);
  await page.click('[data-div="All"]');
  await page.locator('main .rbubble').first().click(); await page.waitForTimeout(400);
  check('Clicking a region on the map opens its regional scorecard', (await text('main h2')).includes('Regional scorecard'));
  check('Regional page: one gauge per plant (7 NA plants)', await page.locator('main .g5 .gcard').count() === 7);
  await page.waitForTimeout(1100); await shot('03_region_north_america');
  await page.click('[data-present="1"]'); await page.waitForTimeout(1200);
  check('Present (CEO) view opens full screen', await page.locator('#present').isVisible() && (await text('#present h1')).includes('GPS Bronze readiness'));
  await shot('04_present_global');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1100);
  check('Present view: arrow key moves to a region slide', (await text('#present h1')).includes('regional readiness'));
  await shot('05_present_region');
  await page.keyboard.press('Escape');
  check('Esc closes present view', !(await page.locator('#present').isVisible()));

  // ---------- CI manager: mark item complete
  await login('ci.1200');
  check('CI manager lands on own plant', (await text('main h2')).includes('1200 · Duncanville'));
  check('CI manager has no site picker (only own plant)', await page.locator('[data-site-pick]').count() === 0);
  const before = await page.evaluate(() => siteStats('s1200'));
  await page.waitForTimeout(1100); await shot('06_ci_plant');
  await page.click('[data-nav="items"]');
  await page.selectOption('[data-f="status"]', 'Not started'); await page.waitForTimeout(200);
  const firstNotStarted = page.locator('tr.row').first(); const code = (await firstNotStarted.locator('td').first().innerText()).trim();
  await firstNotStarted.click(); await page.selectOption('[data-m="status"]', 'Complete');
  await page.fill('[data-m="notes"]', 'Evidence: photos in SharePoint'); await page.click('[data-save-item]');
  const it = await page.evaluate(c => DB.items.find(i => i.siteId === 's1200' && i.code === c), code);
  check(`CI marks ${code} Complete -> waits for approval`, it.status === 'Complete' && it.approval === 'Pending');
  const mid = await page.evaluate(() => siteStats('s1200'));
  check('Awaiting approval counts as in progress (+0.5), not done', mid.done === before.done && Math.abs(mid.score - before.score) > 0);
  await page.click('[data-add-item="s1200"]'); await page.fill('[data-m="text"]', 'New plant-specific task'); await page.click('[data-save-item]');
  check('CI manager can add a task', await page.evaluate(() => DB.items.some(i => i.text === 'New plant-specific task' && i.siteId === 's1200')));
  check('CI manager cannot approve', await page.evaluate(() => !canApprove(DB.items.find(i => i.approval === 'Pending' && i.siteId === 's1200'))));
  check('CI manager cannot see another plant', await page.evaluate(() => !canSeeSite(site('s1100'))));
  await shot('07_ci_items');

  // ---------- pillar lead: approve / send back
  await login('lead.1200');
  check('Pillar lead lands on My approvals', (await text('main h2')).includes('My approvals'));
  const pillar = it.pillar;
  const inQueue = await page.evaluate(id => approvalsQueue().some(i => i.id === id), it.id);
  check(`Lead sees ${code} only if it is one of their pillars (AM, PM)`, inQueue === ['AM', 'PM'].includes(pillar));
  await shot('08_lead_approvals');
  const q = await page.evaluate(() => approvalsQueue().map(i => i.id));
  if (q.length) {
    await page.click(`[data-approve="${q[0]}"]`);
    check('Lead approves -> item Approved with name and date', await page.evaluate(id => { const i = DB.items.find(x => x.id === id); return i.approval === 'Approved' && i.approvedBy.includes('Pillar Lead'); }, q[0]));
  }
  const q2 = await page.evaluate(() => approvalsQueue().map(i => i.id));
  if (q2.length) {
    await page.click(`[data-reject="${q2[0]}"]`); await page.click(`[data-confirm-reject="${q2[0]}"]`);
    check('Send back requires a reason', await page.evaluate(id => DB.items.find(x => x.id === id).approval === 'Pending', q2[0]));
    await page.fill('[data-reason]', 'Need photo of the CIL board'); await page.click(`[data-confirm-reject="${q2[0]}"]`);
    check('Send back -> item returns to In progress with the reason', await page.evaluate(id => { const i = DB.items.find(x => x.id === id); return i.status === 'In progress' && i.approval === 'Rejected' && i.comment.includes('CIL'); }, q2[0]));
  }
  check('Lead cannot edit items', await page.evaluate(() => !canEditItems(site('s1200'))));

  // ---------- regional: add a site and logins
  await login('rm.na');
  check('Regional manager lands on My region', (await text('main h2')).includes('North America'));
  check('Regional manager cannot see Europe sites', await page.evaluate(() => !canSeeSite(site('sEX1'))));
  check('Regional manager has full edit + approval in own region', await page.evaluate(() => canEditItems(site('s1100')) && canApprove(DB.items.find(i => i.siteId === 's1100'))));
  await page.click('[data-nav="sites"]'); await page.click('[data-site-edit="new"]');
  check('Regional: region is fixed to own region', await page.locator('[data-s="regionId"]').isDisabled());
  await page.fill('[data-s="number"]', '4500'); await page.fill('[data-s="name"]', 'Test City, TX'); await page.fill('[data-s="country"]', 'USA');
  await page.selectOption('[data-s="division"]', 'Tortilla');
  const box = await page.locator('#modal-root .map-wrap svg').boundingBox();
  await page.mouse.click(box.x + box.width * 0.22, box.y + box.height * 0.33);
  const lat = await page.inputValue('[data-s="lat"]');
  check('Clicking the map places the site (lat/lon filled)', lat !== '');
  await page.click('[data-save-site="new"]');
  const newSite = await page.evaluate(() => DB.sites.find(s => s.number === '4500'));
  check('Regional adds site 4500 in own region with 32 Bronze items ready', newSite && newSite.regionId === 'reg_na' && await page.evaluate(id => siteItems(id).length, newSite.id) === 32);
  await page.click('[data-nav="users"]'); await page.click('[data-user-edit="new"]');
  const roles = await page.locator('[data-u="role"] option').allInnerTexts();
  check('Regional can only create CI manager and pillar lead logins', JSON.stringify(roles) === JSON.stringify(['CI Manager', 'Pillar Lead']));
  await page.fill('[data-u="name"]', 'Pat Test'); await page.fill('[data-u="username"]', 'ci.4500');
  await page.selectOption('[data-u="siteId"]', newSite.id); await page.fill('[data-u="pw"]', 'start123'); await page.click('[data-save-user="new"]');
  await page.click('[data-user-edit="new"]'); await page.fill('[data-u="name"]', 'Lee Lead'); await page.fill('[data-u="username"]', 'lead.4500');
  await page.selectOption('[data-u="role"]', 'lead'); await page.selectOption('[data-u="siteId"]', newSite.id);
  await page.check('[data-pillar="FSQ"]'); await page.fill('[data-u="pw"]', 'start123'); await page.click('[data-save-user="new"]');
  check('Regional created CI manager + pillar lead logins for 4500', await page.evaluate(() => DB.users.filter(u => u.siteId && site(u.siteId)?.number === '4500').length === 2));
  check('Passwords stored only as salted hashes', await page.evaluate(() => DB.users.every(u => /^[0-9a-f]{64}$/.test(u.pw) && !('password' in u))));
  await shot('09_regional_users');

  // ---------- new user signs in, must choose own password
  await login('ci.4500', 'start123');
  check('New CI manager signs in and must choose a password', await page.locator('[data-save-pw]').isVisible());
  await page.fill('[data-p="a"]', 'mypass99'); await page.fill('[data-p="b"]', 'mypass99'); await page.click('[data-save-pw]');
  check('New CI manager sees only plant 4500', (await text('main h2')).includes('4500'));
  await login('ci.4500', 'mypass99');
  check('Signs in with the new password', (await text('main h2')).includes('4500'));

  // ---------- global sees everything incl. new site; scores roll up
  await login('director');
  check('Global sees the new site (10 pins)', await page.locator('main .pin').count() === 10);
  const roll = await page.evaluate(() => { const r = regionStats('reg_na'); const ids = regionSites('reg_na').map(s => s.id); const all = stats(DB.items.filter(i => ids.includes(i.siteId))); return Math.abs(r.score - all.score) < 1e-9; });
  check('Region score = all its plants combined (automatic roll-up)', roll);
  check('Activity log records the actions', await page.evaluate(() => DB.audit.some(a => a.what.includes('Approved')) && DB.audit.some(a => a.what.includes('Created login'))));
  await page.click('[data-nav="settings"]'); await shot('10_settings');
  await page.reload(); await page.waitForTimeout(400);
  check('Data persists after closing / reopening', await page.evaluate(() => DB.sites.some(s => s.number === '4500')));
  await page.setViewportSize({ width: 820, height: 1000 }); await page.click('[data-nav="overview"]').catch(() => {}); await page.waitForTimeout(800);
  await shot('11_tablet_width');
  check('No JavaScript errors', errors.length === 0, errors.join(' | '));
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
})();
