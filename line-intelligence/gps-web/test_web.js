/* Website tests: two people in two browsers share one server.
 *   node test_web.js [demo|live]     (starts its own server on a free port with a temporary data folder)
 */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const MODE = process.argv[2] || 'demo';
const PORT = 18000 + Math.floor(Math.random() * 1000);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'gpsweb_'));
const BASE = `http://127.0.0.1:${PORT}/`;
const results = [];
const check = (name, ok, detail = '') => { results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail ? `  [${detail}]` : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, HOST: '127.0.0.1', DATA_DIR: DATA, GPS_DEMO: MODE === 'demo' ? '1' : '0' }, stdio: 'pipe' });
  srv.stderr.on('data', d => process.stderr.write(d));
  for (let i = 0; i < 50; i++) { try { const r = await fetch(BASE + 'api/health'); if (r.ok) break; } catch (e) {} await wait(100); }
  const browser = await chromium.launch();
  const errors = [];
  const person = async () => { const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/open-meteo|geocoding|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(BASE); await page.waitForTimeout(700); return page; };
  const login = async (page, u, p = 'demo123') => { await page.fill('#lg-user', u); await page.fill('#lg-pass', p); await page.click('#login-form button[type=submit]'); await page.waitForTimeout(900); };
  const api = (page, method, url, body) => page.evaluate(async ([m, u, b]) => { const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, j: await r.json().catch(() => null) }; }, [method, url, body]);

  if (MODE === 'live') {
    const a = await person();
    check('Live: first visit shows the Director set-up form', await a.locator('#setup-form').isVisible());
    await a.fill('#su-name', 'Test Director'); await a.fill('#su-email', 'director@example.com'); await a.fill('#su-user', 'boss');
    await a.fill('#su-pass', 'longpass99'); await a.fill('#su-pass2', 'longpass99'); await a.click('#setup-form button[type=submit]'); await a.waitForTimeout(900);
    check('Live: Director signed in after set-up', await a.locator('#app').isVisible());
    const b = await person();
    check('Live: second visitor sees sign-in (not set-up)', await b.locator('#login-form').isVisible() && !(await b.locator('#setup-form').isVisible()));
    const again = await api(b, 'POST', '/api/setup', { user: { username: 'hacker', name: 'x', pw: 'a', salt: 'b' } });
    check('Live: nobody can run set-up a second time', again.status === 409);
    await login(b, 'boss', 'longpass99');
    check('Live: Director signs in from another browser', await b.locator('#app').isVisible());
    const file = JSON.parse(fs.readFileSync(path.join(DATA, 'gps-data.json'), 'utf8'));
    const u = file.data.users.find(x => x.username === 'boss');
    check('Live: password stored only as scrypt key (no app hash)', u.pwKey && !u.pw && !JSON.stringify(file).includes('longpass99'));
  } else {
    const ci = await person(), rm = await person(), other = await person();
    check('Demo: sign-in page with demo logins', await ci.locator('[data-demo-login="director"]').count() === 1);
    await login(ci, 'director', 'nope');
    check('Wrong password refused by the server', (await ci.locator('#lg-err').innerText()).includes('Wrong'));
    await login(ci, 'ci.1200'); await login(rm, 'rm.central'); await login(other, 'ci.7100');
    check('Three people signed in at once (CI 1200, RM Central, CI 7100)', await ci.locator('#app').isVisible() && await rm.locator('#app').isVisible() && await other.locator('#app').isVisible());
    const st = await api(ci, 'GET', '/api/state');
    check('No password data ever sent to the browser', !JSON.stringify(st.j).match(/"pw"|"pwKey"|"pwSalt"|"salt"/));
    // CI marks an item complete -> RM sees it waiting for approval
    const itId = await ci.evaluate(() => { const it = DB.items.find(i => i.siteId === 's1200' && i.status !== 'Complete'); it.status = 'Complete'; it.approval = 'Pending'; log('test complete'); save(); return it.id; });
    await ci.waitForTimeout(600);
    await rm.evaluate(() => refreshFromServer(true)); await rm.waitForTimeout(600);
    check("CI's completion reaches the Regional Manager's browser", await rm.evaluate(id => { const it = DB.items.find(i => i.id === id); return it.status === 'Complete' && it.approval === 'Pending'; }, itId));
    await rm.evaluate(id => { const it = DB.items.find(i => i.id === id); it.approval = 'Approved'; it.approvedBy = ME.name; save(); }, itId);
    await rm.waitForTimeout(600); await ci.evaluate(() => refreshFromServer(true)); await ci.waitForTimeout(600);
    check("Regional Manager's approval reaches the CI Manager", await ci.evaluate(id => DB.items.find(i => i.id === id).approval === 'Approved', itId));
    // permissions enforced by the server, not just the screen
    const foreign = await other.evaluate(() => DB.items.find(i => i.siteId === 's1200').id);
    const r1 = await api(other, 'PUT', '/api/patch', { patch: { cols: { items: { up: [{ id: foreign, siteId: 's1200', status: 'Complete', approval: 'Approved' }], del: [] } } } });
    check('Server refuses a CI Manager changing another plant', r1.j && r1.j.rejected === 1);
    const r2 = await api(other, 'PUT', '/api/patch', { patch: { doc: { company: 'Hacked' } } });
    check('Server refuses a CI Manager changing company settings', r2.j && r2.j.rejected === 1);
    const me = await other.evaluate(() => ({ ...ME }));
    const r3 = await api(other, 'PUT', '/api/patch', { patch: { cols: { users: { up: [{ ...me, role: 'global' }], del: [] } } } });
    check('Server refuses a CI Manager making themselves Director', r3.j && r3.j.rejected === 1);
    const euSite = await rm.evaluate(() => DB.sites.find(s => s.regionId === 'reg_benelux'));
    const r4 = await api(rm, 'PUT', '/api/patch', { patch: { cols: { sites: { up: [{ ...euSite, name: 'Moved' }], del: [] } } } });
    check('Server refuses a Regional Manager editing another region', r4.j && r4.j.rejected === 1);
    // Regional Manager creates a plant + CI login in their region; the new CI signs in elsewhere
    await rm.click('[data-nav="sites"]'); await rm.click('[data-site-edit="new"]');
    await rm.fill('[data-s="number"]', '1950'); await rm.fill('[data-s="name"]', 'Waco, TX'); await rm.fill('[data-s="lat"]', '31.55'); await rm.fill('[data-s="lon"]', '-97.15');
    await rm.fill('[data-ci="name"]', 'Pat Waco'); await rm.fill('[data-ci="email"]', 'pat.waco@example.com'); await rm.click('[data-save-site="new"]');
    await rm.waitForTimeout(700);
    const newU = await rm.locator('[data-new-user]').innerText(), newPw = await rm.locator('[data-new-pw]').innerText();
    const fresh = await person(); await login(fresh, newU, newPw);
    check('New CI login made by the Regional Manager works in another browser', await fresh.locator('#app').isVisible() && (await fresh.locator('main h2').first().innerText()).includes('1950'));
    await fresh.fill('[data-p="a"]', 'waco12345'); await fresh.fill('[data-p="b"]', 'waco12345'); await fresh.click('[data-save-pw]'); await fresh.waitForTimeout(600);
    await fresh.click('[data-act="logout"]'); await fresh.waitForTimeout(500); await login(fresh, newU, 'waco12345');
    check('…changes their temporary password and signs in with the new one', await fresh.locator('#app').isVisible());
    // persistence across a server restart
    srv.kill(); await wait(400);
    const srv2 = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, HOST: '127.0.0.1', DATA_DIR: DATA, GPS_DEMO: '1' }, stdio: 'ignore' });
    for (let i = 0; i < 50; i++) { try { const r = await fetch(BASE + 'api/health'); if (r.ok) break; } catch (e) {} await wait(100); }
    const after = await person(); await login(after, 'director');
    check('Data kept after the server restarts', await after.evaluate(id => DB.items.find(i => i.id === id).approval === 'Approved' && DB.sites.some(s => s.number === '1950'), itId));
    check('Director sees the audit trail with who did what', await after.evaluate(() => DB.audit.some(a => a.who === 'Morgan Blake')));
    check('Daily backup file written', fs.readdirSync(path.join(DATA, 'backups')).length >= 1);
    srv2.kill();
  }
  check('No JavaScript errors in the browsers', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close(); try { srv.kill(); } catch (e) {}
  fs.rmSync(DATA, { recursive: true, force: true });
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
