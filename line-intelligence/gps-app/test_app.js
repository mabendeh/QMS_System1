// End-to-end test of the GPS Scorecard app in headless Chromium (Playwright).
//   node test_app.js <app.html> <screenshot_dir>
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const APP = /^https?:/.test(process.argv[2]) ? process.argv[2] : 'file://' + path.resolve(process.argv[2]);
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
  let wxCalls = 0, geoCalls = 0;
  await page.route('https://api.open-meteo.com/**', r => { wxCalls++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ current: { temperature_2m: 78.4, weather_code: 1, wind_speed_10m: 7 } }) }); });
  await page.route('https://geocoding-api.open-meteo.com/**', r => { geoCalls++; r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ results: [{ name: 'Monterrey', admin1: 'Nuevo León', country: 'Mexico', latitude: 25.67, longitude: -100.31 }] }) }); });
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
  await page.fill('#lg-user', 'director'); await page.fill('#lg-pass', 'wrong'); await page.click('#login-form button[type=submit]'); await page.waitForTimeout(400);
  check('Wrong password rejected', (await text('#lg-err')).includes('Wrong'));
  await shot('01_login');

  // ---------- global
  await login('director');
  check('Global lands on Global overview with world map', (await text('main h2')).includes('Global overview') && await page.locator('.map-wrap .land path').count() > 150);
  check('Global sees 48 sites as pins', await page.locator('main .pin').count() === 48);
  check('Continent bubbles on the global map (4 continents)', await page.locator('main .rbubble[data-continent]').count() === 4);
  await page.waitForTimeout(1100); await shot('02_global_overview');
  await page.click('[data-div="Europe"]'); await page.waitForTimeout(300);
  check('Division filter (Europe) narrows to 12 sites', await page.locator('main .pin').count() === 12);
  await page.click('[data-div="All"]');
  await page.locator('main .rbubble').first().click(); await page.waitForTimeout(400);
  check('Clicking a continent on the map opens its continent overview', (await text('main h2')).includes('North America — Continent overview'));
  check('Continent overview shows its 3 regions as gauges', await page.locator('main [data-open-region]').count() === 3);
  await page.waitForTimeout(1100); await shot('03a_continent_north_america');
  await page.click('main [data-open-region="reg_central"]'); await page.waitForTimeout(400);
  check('Clicking a region opens its regional scorecard (4 plant gauges)', (await text('main h2')).includes('Central — Regional scorecard') && await page.locator('main .g5 .gcard').count() === 4);
  await page.waitForTimeout(1100); await shot('03_region_north_america');
  await page.click('[data-present="1"]'); await page.waitForTimeout(1200);
  check('Present (CEO) view opens full screen', await page.locator('#present').isVisible() && (await text('#present h1')).includes('GPS Bronze readiness'));
  await shot('04_present_global');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1100);
  check('Present view: arrow key moves to a continent slide', (await text('#present h1')).includes('continent readiness'));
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

  check('Default approver is the Regional Manager (lead cannot approve)', await page.evaluate(() => DB.settings.approver === 'regional'));
  await page.evaluate(() => { DB.settings.approver = 'either'; save(); });   // the lead tests below use 'either'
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
  await login('rm.central');
  check('Regional manager lands on My region', (await text('main h2')).includes('Central'));
  check('Regional manager cannot see Europe sites', await page.evaluate(() => !canSeeSite(site('s7100'))));
  check('Regional manager has full edit + approval in own region', await page.evaluate(() => canEditItems(site('s1100')) && canApprove(DB.items.find(i => i.siteId === 's1100'))));
  await page.click('[data-nav="sites"]'); await page.click('[data-site-edit="new"]');
  check('Regional: region is fixed to own region', await page.locator('[data-s="regionId"]').isDisabled());
  await page.fill('[data-s="number"]', '4650'); await page.fill('[data-s="name"]', 'Test City, TX'); await page.fill('[data-s="country"]', 'USA');
  const box = await page.locator('#modal-root .map-wrap svg').boundingBox();
  await page.mouse.click(box.x + box.width * 0.22, box.y + box.height * 0.33);
  const lat = await page.inputValue('[data-s="lat"]');
  check('Clicking the map places the site (lat/lon filled)', lat !== '');
  await page.click('[data-save-site="new"]');
  const newSite = await page.evaluate(() => DB.sites.find(s => s.number === '4650'));
  check('Regional adds site 4650 in own region with 32 Bronze items ready', newSite && newSite.regionId === 'reg_central' && await page.evaluate(id => siteItems(id).length, newSite.id) === 32);
  await page.click('[data-nav="users"]'); await page.click('[data-user-edit="new"]');
  const roles = await page.locator('[data-u="role"] option').allInnerTexts();
  check('Regional can only create CI manager and pillar lead logins', JSON.stringify(roles) === JSON.stringify(['CI Manager', 'Pillar Lead']));
  await page.fill('[data-u="name"]', 'Pat Test'); await page.fill('[data-u="email"]', 'pat.test@example.com'); await page.fill('[data-u="username"]', 'ci.4650');
  await page.selectOption('[data-u="siteId"]', newSite.id); await page.fill('[data-u="pw"]', 'start123'); await page.click('[data-save-user="new"]');
  check('Login created window shows username and temporary password', (await page.locator('[data-new-user]').innerText()) === 'ci.4650' && (await page.locator('[data-new-pw]').innerText()) === 'start123');
  check('“Email it” opens a prefilled email to the person', (await page.locator('[data-mail-login]').getAttribute('href')).startsWith('mailto:pat.test%40example.com'));
  await page.click('#modal-root [data-close]');
  await page.click('[data-user-edit="new"]'); await page.fill('[data-u="name"]', 'Lee Lead'); await page.fill('[data-u="email"]', 'lee.lead@example.com');
  await page.selectOption('[data-u="role"]', 'lead'); await page.selectOption('[data-u="siteId"]', newSite.id);
  await page.check('[data-pillar="FSQ"]'); await page.fill('[data-u="pw"]', 'start123'); await page.click('[data-save-user="new"]');
  check('Blank username -> unique automatic username (lead.4650)', (await page.locator('[data-new-user]').innerText()) === 'lead.4650');
  await page.click('#modal-root [data-close]');
  check('Regional created CI manager + pillar lead logins for 4650', await page.evaluate(() => DB.users.filter(u => u.siteId && site(u.siteId)?.number === '4650').length === 2));
  check('Passwords stored only as salted hashes', await page.evaluate(() => DB.users.every(u => /^[0-9a-f]{64}$/.test(u.pw) && !('password' in u))));
  await shot('09_regional_users');

  // ---------- new user signs in, must choose own password
  await login('ci.4650', 'start123');
  check('New CI manager signs in and must choose a password', await page.locator('[data-save-pw]').isVisible());
  await page.fill('[data-p="a"]', 'mypass99'); await page.fill('[data-p="b"]', 'mypass99'); await page.click('[data-save-pw]');
  check('New CI manager sees only plant 4650', (await text('main h2')).includes('4650'));
  await login('ci.4650', 'mypass99');
  check('Signs in with the new password', (await text('main h2')).includes('4650'));

  // ---------- global sees everything incl. new site; scores roll up
  await login('director');
  check('Global sees the new site (49 pins)', await page.locator('main .pin').count() === 49);
  const roll = await page.evaluate(() => { const r = regionStats('reg_central'); const ids = regionSites('reg_central').map(s => s.id); const all = stats(DB.items.filter(i => ids.includes(i.siteId))); return Math.abs(r.score - all.score) < 1e-9; });
  check('Region score = all its plants combined (automatic roll-up)', roll);
  check('Activity log records the actions', await page.evaluate(() => DB.audit.some(a => a.what.includes('Approved')) && DB.audit.some(a => a.what.includes('Created login'))));
  await page.click('[data-nav="settings"]'); await shot('10_settings');
  await page.reload(); await page.waitForTimeout(400);
  check('Data persists after closing / reopening', await page.evaluate(() => DB.sites.some(s => s.number === '4650')));
  await page.setViewportSize({ width: 820, height: 1000 }); await page.click('[data-nav="overview"]').catch(() => {}); await page.waitForTimeout(800);
  await shot('11_tablet_width');
  check('No JavaScript errors', errors.length === 0, errors.join(' | '));
  // ================= v2 features: add / modify / delete, weather, search, trends, export
  await login('director');
  await page.waitForTimeout(600);
  check('HQ weather shows on the dashboard (live, mocked)', (await page.locator('[data-wx="hq"]').first().innerText()).includes('78°F') && wxCalls > 0);
  check('Company trend chart shown', await page.locator('main .trend svg path').count() >= 2);
  // divisions
  await page.click('[data-nav="settings"]'); await page.click('[data-set-tab="divisions"]');
  await page.fill('[data-div-new]', 'Latin America'); await page.click('[data-div-add="1"]');
  check('Director adds a division', await page.evaluate(() => DB.divisions.includes('Latin America')));
  await page.evaluate(() => { region('reg_central').division = 'Tortilla'; save(); }); await page.click('[data-set-tab="divisions"]');
  const ti = await page.evaluate(() => DB.divisions.indexOf('Tortilla'));
  await page.fill(`[data-div-name="${ti}"]`, 'Tortilla & Flatbread'); await page.click(`[data-div-save="${ti}"]`);
  check('Director renames a division -> regions and their plants follow', await page.evaluate(() => region('reg_central').division === 'Tortilla & Flatbread' && siteDiv(site('s1100')) === 'Tortilla & Flatbread'));
  const li = await page.evaluate(() => DB.divisions.indexOf('Latin America')); await page.click(`[data-div-del="${li}"]`);
  check('Director deletes a division', await page.evaluate(() => !DB.divisions.includes('Latin America')));
  // pillars & Bronze items
  await page.click('[data-set-tab="pillars"]');
  const imi = await page.evaluate(() => DB.pillars.findIndex(p => p.code === 'IM'));
  await page.fill(`[data-pillar-name="${imi}"]`, 'Idea Management'); await page.click('[data-save-pillars="1"]');
  check('Director names a pillar (IM)', await page.evaluate(() => DB.pillars.find(p => p.code === 'IM').name === 'Idea Management'));
  await page.selectOption('[data-tpl-pillar]', 'EHS'); await page.fill('[data-tpl-new]', 'Monthly safety walk with plant manager'); await page.click('[data-tpl-add="1"]');
  check('New Bronze item added to every site (33 items each)', await page.evaluate(() => DB.sites.every(x => siteItems(x.id).length >= 33) && DB.template.some(t => t.code === 'EHS-3')));
  const tpi = await page.evaluate(() => DB.template.findIndex(t => t.code === 'EHS-3'));
  await page.fill(`[data-tpl-text="${tpi}"]`, 'Monthly safety walk'); await page.click(`[data-tpl-save="${tpi}"]`);
  check('Editing a Bronze item updates it at every site', await page.evaluate(() => DB.items.filter(i => i.code === 'EHS-3').every(i => i.text === 'Monthly safety walk')));
  await page.click(`[data-tpl-del="${tpi}"]`);
  check('Deleting a Bronze item removes it where not started', await page.evaluate(() => !DB.template.some(t => t.code === 'EHS-3') && !DB.items.some(i => i.code === 'EHS-3' && i.status === 'Not started')));
  // corporate location via search
  await page.click('[data-set-tab="general"]'); await page.fill('[data-geo-q="hq"]', 'Monterrey'); await page.click('[data-geo="hq"]'); await page.waitForTimeout(300);
  await page.click('[data-geo-pick="hq"]'); await page.click('[data-save-hq="1"]');
  check('Corporate location set by city search', await page.evaluate(() => Math.abs(DB.settings.hq.lat - 25.67) < 0.01 && DB.settings.hq.name.includes('Monterrey')) && geoCalls > 0);
  // regions
  await page.click('[data-nav="regions"]'); await page.click('[data-region-edit="new"]'); await page.fill('[data-r="name"]', 'Latin America'); await page.click('[data-save-region="new"]');
  const newReg = await page.evaluate(() => DB.regions.find(r => r.name === 'Latin America')?.id);
  check('Director adds a region', !!newReg);
  await page.click(`[data-region-edit="${newReg}"]`); await page.fill('[data-r="name"]', 'LATAM'); await page.click(`[data-save-region="${newReg}"]`);
  check('Director renames a region', await page.evaluate(id => region(id).name === 'LATAM', newReg));
  await page.click('[data-del-region="reg_central"]');
  check('Region with sites cannot be deleted (must move sites first)', await page.evaluate(() => !!region('reg_central')));
  await page.click(`[data-del-region="${newReg}"]`);
  check('Empty region deleted', await page.evaluate(id => !region(id), newReg));
  // export
  await page.click('[data-nav="overview"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-export-sites="overview"]')]);
  check('Export to Excel downloads a CSV', dl.suggestedFilename().endsWith('.csv'));
  // regional: add plant by city search, then delete it; delete a login
  await login('rm.central');
  await page.click('[data-nav="sites"]'); await page.click('[data-site-edit="new"]');
  await page.fill('[data-s="number"]', '5650'); await page.fill('[data-geo-q="site"]', 'Monterrey'); await page.click('[data-geo="site"]'); await page.waitForTimeout(300);
  await page.click('[data-geo-pick="site"]'); await page.fill('[data-s="targetDate"]', '2027-06-30'); await page.click('[data-save-site="new"]');
  const s56 = await page.evaluate(() => DB.sites.find(x => x.number === '5650'));
  check('Regional adds plant via city search: location + map position filled', s56 && s56.name.includes('Monterrey') && Math.abs(s56.lat - 25.67) < 0.01 && s56.targetDate === '2027-06-30');
  await page.evaluate(id => go('plant', id), s56.id); await page.waitForTimeout(500);
  check('Plant page shows plant weather and Bronze target countdown', (await page.locator(`[data-wx="site_${s56.id}"]`).count()) === 1 && (await page.locator('main .sub').first().innerText()).includes('Bronze target'));
  await page.click('[data-nav="sites"]'); await page.click(`[data-site-edit="${s56.id}"]`); await page.click(`[data-del-site="${s56.id}"]`);
  check('Regional deletes a plant (and its items)', await page.evaluate(id => !site(id) && !DB.items.some(i => i.siteId === id), s56.id));
  await page.click('[data-nav="users"]'); const uid45 = await page.evaluate(() => DB.users.find(u => u.username === 'lead.4650').id);
  await page.click(`[data-user-edit="${uid45}"]`); await page.click(`[data-del-user="${uid45}"]`);
  check('Regional deletes a login in their region', await page.evaluate(() => !DB.users.some(u => u.username === 'lead.4650')));
  check('Regional cannot delete Europe sites', await page.evaluate(() => !canManageSite(site('s7100'))));
  // CI manager: evidence link
  await login('ci.1200'); await page.click('[data-nav="items"]'); await page.locator('tr.row').first().click();
  await page.fill('[data-m="link"]', 'https://sharepoint.example/evidence/am1'); await page.click('[data-save-item]');
  check('CI manager saves an evidence link on an item', await page.evaluate(() => DB.items.some(i => i.siteId === 's1200' && i.link.includes('sharepoint'))));
  check('Item list shows the evidence link icon', (await page.locator('tr.row').first().innerText()).includes('🔗'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await login('director'); await page.waitForTimeout(1200); await shot('12_global_v2');
  await page.click('[data-nav="settings"]'); await page.click('[data-set-tab="pillars"]'); await shot('13_settings_pillars');
  await page.evaluate(() => go('plant', 's1200')); await page.waitForTimeout(1200); await shot('14_plant_v2');
  check('No JavaScript errors (v2)', errors.length === 0, errors.join(' | '));
  // ================= v3: region -> plant connection, division chosen on the region
  await login('director'); await page.click('[data-nav="regions"]');
  check('Demo has North America, Canada and Europe continents with regions inside', await page.evaluate(() => ['North America', 'Canada', 'Europe'].every(n => DB.continents.some(c => c.name === n)) && DB.regions.filter(r => continent(r.continentId)?.name === 'North America').length === 3));
  await page.click('[data-region-edit="new"]');
  await page.fill('[data-r="name"]', 'Mexico'); await page.selectOption('[data-r="division"]', 'Tortilla & Flatbread'); await page.fill('[data-r="area"]', 'Nuevo León'); await page.click('[data-save-region="new"]');
  const mx = await page.evaluate(() => DB.regions.find(r => r.name === 'Mexico'));
  check('Create region with its division and area', mx && mx.division === 'Tortilla & Flatbread' && mx.area === 'Nuevo León');
  await page.click(`[data-add-site-region="${mx.id}"]`);
  check('“Add plant” from a region presets that region', await page.inputValue('[data-s="regionId"]') === mx.id && (await page.locator('[data-div-note]').innerText()).includes('Tortilla'));
  await page.fill('[data-s="number"]', '7150'); await page.fill('[data-s="name"]', 'Monterrey, NL'); await page.fill('[data-s="lat"]', '25.67'); await page.fill('[data-s="lon"]', '-100.31'); await page.click('[data-save-site="new"]');
  check('Plant added to the region inherits its division', await page.evaluate(() => { const x = DB.sites.find(z => z.number === '7150'); return x && x.regionId === DB.regions.find(r => r.name === 'Mexico').id && siteDiv(x) === 'Tortilla & Flatbread'; }));
  await page.click(`[data-region-edit="${mx.id}"]`); await page.selectOption('[data-r="division"]', 'Dry Mix / Frozen'); await page.click(`[data-save-region="${mx.id}"]`);
  check('Changing the region division moves all its plants', await page.evaluate(() => siteDiv(DB.sites.find(z => z.number === '7150')) === 'Dry Mix / Frozen'));
  const ca = await page.evaluate(() => DB.regions.find(r => continent(r.continentId)?.name === 'Canada').id);
  await page.evaluate(() => go('sites')); await page.click(`[data-site-edit="${await page.evaluate(() => DB.sites.find(z => z.number === '7150').id)}"]`);
  await page.selectOption('[data-s="regionId"]', ca);
  check('Moving a plant shows the new region division at once', (await page.locator('[data-div-note]').innerText()).length > 0);
  await page.click('[data-save-site^="site_"]');
  check('Plant moved to Canada region', await page.evaluate(id => DB.sites.find(z => z.number === '7150').regionId === id, ca));
  await page.evaluate(() => go('regions')); await page.waitForTimeout(1100); await shot('15_regions_manage');
  check('No JavaScript errors (v3)', errors.length === 0, errors.join(' | '));
  // ================= v4: creating a plant creates its unique CI manager login with name + email
  await login('rm.central'); await page.click('[data-nav="sites"]'); await page.click('[data-site-edit="new"]');
  await page.fill('[data-s="number"]', '7250'); await page.fill('[data-s="name"]', 'Houston, TX'); await page.fill('[data-s="lat"]', '29.76'); await page.fill('[data-s="lon"]', '-95.37');
  await page.fill('[data-ci="name"]', 'Jordan Smith'); await page.fill('[data-ci="email"]', 'bad-email'); await page.click('[data-save-site="new"]');
  check('Invalid email is refused (plant not created)', await page.evaluate(() => !DB.sites.some(z => z.number === '7250')));
  await page.fill('[data-ci="email"]', 'Jordan.Smith@example.com'); await page.fill('[data-ci="phone"]', '555-0100'); await page.click('[data-save-site="new"]');
  const newU = await page.locator('[data-new-user]').innerText(), newPw = await page.locator('[data-new-pw]').innerText();
  check('Plant created -> unique login ci.7250 with temporary password shown', newU === 'ci.7250' && newPw.length === 10);
  check('Login stores name, email (lowercase), phone, title, plant and region', await page.evaluate(() => { const u = DB.users.find(z => z.username === 'ci.7250'); const x = DB.sites.find(z => z.number === '7250');
    return u.name === 'Jordan Smith' && u.email === 'jordan.smith@example.com' && u.phone === '555-0100' && u.title === 'CI Manager' && u.siteId === x.id && u.regionId === 'reg_central' && u.mustChange; }));
  await page.click('#modal-root [data-close]');
  await page.click('[data-site-edit="new"]'); await page.fill('[data-s="number"]', '7350'); await page.fill('[data-s="name"]', 'Austin, TX');
  await page.fill('[data-ci="name"]', 'Someone Else'); await page.fill('[data-ci="email"]', 'jordan.smith@example.com'); await page.click('[data-save-site="new"]');
  check('Same email cannot get a second login', await page.evaluate(() => !DB.sites.some(z => z.number === '7350')));
  await page.click('#modal-root [data-close]');
  await page.click('[data-nav="users"]');
  check('Users list shows the email', (await page.locator('main table').innerText()).includes('jordan.smith@example.com'));
  await login('ci.7250', newPw);
  check('New plant CI manager signs in with the temporary password and must set their own', await page.locator('[data-save-pw]').isVisible());
  await page.fill('[data-p="a"]', 'houston77'); await page.fill('[data-p="b"]', 'houston77'); await page.click('[data-save-pw]');
  check('…and lands on plant 7250 with the plant team shown', (await page.locator('main h2').first().innerText()).includes('7250') && (await page.locator('main').innerText()).includes('Jordan Smith'));
  await page.waitForTimeout(1100); await shot('16_new_plant_ci');
  check('No JavaScript errors (v4)', errors.length === 0, errors.join(' | '));
  // ================= v5: continents
  await login('director'); await page.click('[data-nav="regions"]');
  await page.click('[data-continent-edit="new"]'); await page.fill('[data-c="name"]', 'Oceania'); await page.click('[data-save-continent="new"]');
  const la = await page.evaluate(() => DB.continents.find(c => c.name === 'Oceania')?.id);
  check('Director creates a continent', !!la);
  await page.click(`[data-region-edit="new"][data-cont="${la}"]`);
  check('“Add region” inside a continent presets that continent', await page.inputValue('[data-r="continentId"]') === la);
  await page.fill('[data-r="name"]', 'Australia East'); await page.click('[data-save-region="new"]');
  const mxn = await page.evaluate(() => DB.regions.find(r => r.name === 'Australia East'));
  check('Region created inside the continent', mxn && mxn.continentId === la);
  await page.click(`[data-del-continent="${la}"]`);
  check('Continent with regions cannot be deleted', await page.evaluate(id => !!continent(id), la));
  await page.click(`[data-del-region="${mxn.id}"]`); await page.click(`[data-del-continent="${la}"]`);
  check('Empty continent deleted', await page.evaluate(id => !continent(id), la));
  await page.click(`[data-region-edit="reg_west"]`); await page.selectOption('[data-r="continentId"]', 'con_ca'); await page.click('[data-save-region="reg_west"]');
  check('Region moved to another continent (with its plants)', await page.evaluate(() => continentSites('con_ca').some(s => s.number === '3100')));
  await page.click(`[data-region-edit="reg_west"]`); await page.selectOption('[data-r="continentId"]', 'con_na'); await page.click('[data-save-region="reg_west"]');
  check('Continent score = all its plants combined', await page.evaluate(() => { const ids = continentSites('con_na').map(s => s.id); return Math.abs(continentStats('con_na').score - stats(DB.items.filter(i => ids.includes(i.siteId))).score) < 1e-9; }));
  await page.waitForTimeout(800); await shot('17_continents_regions');
  check('No JavaScript errors (v5)', errors.length === 0, errors.join(' | '));
  // ================= v6: several regional managers in one continent / one manager over several regions
  await login('director'); await page.click('[data-nav="users"]');
  const mkRegional = async (name, email, regions) => {
    await page.click('[data-user-edit="new"]'); await page.fill('[data-u="name"]', name); await page.fill('[data-u="email"]', email);
    await page.selectOption('[data-u="role"]', 'regional'); for (const r of regions) await page.check(`[data-u-region="${r}"]`);
    await page.click('[data-save-user="new"]'); const u = await page.locator('[data-new-user]').innerText(), p = await page.locator('[data-new-pw]').innerText();
    await page.click('#modal-root [data-close]'); return [u, p]; };
  const [eastU, eastP] = await mkRegional('Riley East', 'riley.east@example.com', ['reg_east']);
  const [multiU, multiP] = await mkRegional('Casey Multi', 'casey.multi@example.com', ['reg_central', 'reg_west']);
  check('Two more regional managers in North America (East; Central + West)', await page.evaluate(() => DB.users.filter(u => u.role === 'regional' && u.active && u.regionIds.some(id => continent(region(id)?.continentId)?.name === 'North America')).length === 5));
  await page.click('[data-user-edit="new"]'); await page.fill('[data-u="name"]', 'No Region'); await page.fill('[data-u="email"]', 'noregion@example.com'); await page.selectOption('[data-u="role"]', 'regional'); await page.click('[data-save-user="new"]');
  check('Regional login needs at least one region', await page.evaluate(() => !DB.users.some(u => u.email === 'noregion@example.com')));
  await page.click('#modal-root [data-close]');
  await page.click('[data-nav="regions"]');
  check('Central shows both of its managers (shared region)', (await page.locator('main tr', { hasText: 'Central' }).first().innerText()).includes('Casey Multi') && (await page.locator('main tr', { hasText: 'Central' }).first().innerText()).includes('Morgan Blake'));
  await login(multiU, multiP); await page.fill('[data-p="a"]', 'multi999'); await page.fill('[data-p="b"]', 'multi999'); await page.click('[data-save-pw]');
  check('Multi-region manager gets a region switcher with exactly their regions', await page.locator('[data-region-pick] option').count() === 2);
  check('…sees Central and West plants, not East', await page.evaluate(() => canSeeSite(site('s1200')) && canSeeSite(site('s3100')) && !canSeeSite(site('s1400'))));
  await page.selectOption('[data-region-pick]', 'reg_west'); await page.waitForTimeout(300);
  check('…switching shows the West regional scorecard', (await page.locator('main h2').first().innerText()).includes('West'));
  await page.click('[data-nav="sites"]'); await page.click('[data-site-edit="new"]');
  check('…can add a plant to either of their regions', !(await page.locator('[data-s="regionId"]').isDisabled()) && await page.locator('[data-s="regionId"] option').count() === 2);
  await page.click('#modal-root [data-close]');
  await login(eastU, eastP); await page.fill('[data-p="a"]', 'east9999'); await page.fill('[data-p="b"]', 'east9999'); await page.click('[data-save-pw]');
  check('East manager sees only East', (await page.locator('main h2').first().innerText()).includes('East') && await page.evaluate(() => !canSeeSite(site('s1200'))));
  check('No JavaScript errors (v6)', errors.length === 0, errors.join(' | '));
  // ================= v7: regional manager creates a region, adds a plant in it, approves CI completion
  await page.evaluate(() => { DB.settings.approver = 'regional'; save(); });
  await login(eastU, 'east9999');
  await page.click('[data-nav="regions"]');
  check('Regional manager has a Regions & plants page with only their regions', (await text('main h2')).includes('Regions & plants') && !(await page.locator('main').innerText()).includes('Central'));
  await page.click('main .toolbar [data-region-edit="new"], main [data-region-edit="new"] >> nth=0');
  await page.fill('[data-r="name"]', 'Southeast'); await page.fill('[data-r="area"]', 'Georgia, Florida'); await page.click('[data-save-region="new"]');
  const se = await page.evaluate(() => DB.regions.find(r => r.name === 'Southeast')?.id);
  check('Regional manager created region Southeast and it was added to their login', !!se && await page.evaluate(id => myRegions().includes(id) && DB.users.find(u => u.id === ME.id).regionIds.includes(id), se));
  await page.click(`[data-add-site-region="${se}"]`);
  check('Add plant opens with Southeast preselected', (await page.locator('[data-s="regionId"]').inputValue()) === se);
  await page.fill('[data-s="number"]', '5550'); await page.fill('[data-s="name"]', 'Atlanta, GA'); await page.fill('[data-s="lat"]', '33.75'); await page.fill('[data-s="lon"]', '-84.39');
  await page.fill('[data-ci="name"]', 'Jordan Atl'); await page.fill('[data-ci="email"]', 'jordan.atl@example.com');
  await page.click('[data-save-site="new"]');
  const ciU = await page.locator('[data-new-user]').innerText(), ciP = await page.locator('[data-new-pw]').innerText(); await page.click('#modal-root [data-close]');
  check('Plant 5500 is in Southeast with its own CI login', await page.evaluate(() => { const s = DB.sites.find(x => x.number === '5550'); return s && region(s.regionId).name === 'Southeast' && DB.users.some(u => u.siteId === s.id && u.role === 'ci'); }));
  check('Regional manager cannot edit a region that is not theirs', await page.evaluate(() => !canEditRegion('reg_central')));
  await login(ciU, ciP); await page.fill('[data-p="a"]', 'atl12345'); await page.fill('[data-p="b"]', 'atl12345'); await page.click('[data-save-pw]');
  const it55 = await page.evaluate(() => { const s = DB.sites.find(x => x.number === '5550'); const it = DB.items.find(i => i.siteId === s.id); it.status = 'Complete'; it.approval = 'Pending'; save(); return it.id; });
  check('CI manager cannot approve own completion', await page.evaluate(id => !canApprove(DB.items.find(i => i.id === id)), it55));
  await login(eastU, 'east9999'); await page.click('[data-nav="approvals"]');
  check('Completion shows in the Regional Manager approvals queue', await page.locator(`[data-approve="${it55}"]`).count() === 1);
  await page.click(`[data-approve="${it55}"]`);
  check('Regional Manager approves -> item Approved', await page.evaluate(id => DB.items.find(i => i.id === id).approval === 'Approved', it55));
  await login('lead.1200');
  check('With approver = Regional Manager, pillar lead cannot approve', await page.evaluate(() => approvalsQueue().length === 0));
  await login('director');
  await page.click('[data-nav="regions"]'); await page.click('main [data-region-edit="new"] >> nth=0');
  await page.fill('[data-r="name"]', 'Mountain'); await page.fill('[data-rm="name"]', 'Sam Mountain'); await page.fill('[data-rm="email"]', 'sam.mountain@example.com'); await page.click('[data-save-region="new"]');
  check('Creating a region with manager info generates the Regional Manager login (rm.mountain)', (await page.locator('[data-new-user]').innerText()) === 'rm.mountain'
    && await page.evaluate(() => { const u = DB.users.find(x => x.username === 'rm.mountain'); return u.role === 'regional' && region(u.regionIds[0]).name === 'Mountain'; }));
  await page.click('#modal-root [data-close]');
  await page.click('[data-nav="settings"]'); await page.click('[data-set-tab="general"]');
  check('Director can choose the approver in Settings', await page.locator('[data-approver]').count() === 1);
  await page.selectOption('[data-approver]', 'lead');
  check('Approver = Pillar Lead -> regional cannot approve', await page.evaluate(() => { const me = ME; ME = DB.users.find(u => u.username === 'rm.central'); const it = DB.items.find(i => i.siteId === 's1200'); const r = canApprove(it); ME = me; return !r; }));
  check('No JavaScript errors (v7)', errors.length === 0, errors.join(' | '));






  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  await browser.close();
})();
