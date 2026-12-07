#!/usr/bin/env node
/* GPS Scorecard — company web server.
 *
 *   node server.js                     -> http://localhost:8080  (the real workspace, starts empty)
 *   GPS_DEMO=1 node server.js          -> demo company (48 plants, demo logins, password demo123)
 *
 * No add-on packages: plain Node.js 18+ (http, crypto, fs).
 * Data: one JSON file in DATA_DIR (default ./data) + a dated copy every day in DATA_DIR/backups (kept 60 days).
 * Logins: checked here. Password hashes never leave the server (scrypt over the app's salted SHA-256).
 * Every change is checked against the signed-in person's role:
 *   Global CI Director: everything · Regional Manager: plants, items, regions and logins in own region(s)
 *   CI Manager / Pillar Lead: items of own plant + own profile/password.
 *
 * Environment: PORT (8080) · HOST (0.0.0.0) · DATA_DIR (./data) · GPS_DEMO (0/1)
 *              SECURE_COOKIE=1 when served over HTTPS (recommended; put IIS / nginx / Azure in front for TLS)
 *              SESSION_HOURS (12)
 */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = +(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const DEMO = process.env.GPS_DEMO === "1";
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const DATA_FILE = path.join(DATA_DIR, DEMO ? "gps-demo.json" : "gps-data.json");
const PAGE = path.join(__dirname, "public", DEMO ? "demo.html" : "index.html");
const SECURE = process.env.SECURE_COOKIE === "1";
const SESSION_MS = (+(process.env.SESSION_HOURS || 12)) * 3600e3;
const MAX_BODY = 25 * 1024 * 1024;
const COLS = ["items", "sites", "regions", "continents", "users"];
const SECRET_FIELDS = ["pw", "salt", "pwKey", "pwSalt", "password"];

fs.mkdirSync(path.join(DATA_DIR, "backups"), {recursive: true});

/* ------------------------------------------------------------------ store */
let STORE = null;                     // {version, data}
if (fs.existsSync(DATA_FILE)) STORE = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));

function persist() {
  STORE.version = (STORE.version || 0) + 1;
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(STORE));
  fs.renameSync(tmp, DATA_FILE);                                   // atomic replace
  const day = new Date().toISOString().slice(0, 10);
  const bk = path.join(DATA_DIR, "backups", path.basename(DATA_FILE, ".json") + "-" + day + ".json");
  fs.copyFileSync(DATA_FILE, bk);
  const old = fs.readdirSync(path.join(DATA_DIR, "backups")).filter(f => f.startsWith(path.basename(DATA_FILE, ".json"))).sort();
  old.slice(0, Math.max(0, old.length - 60)).forEach(f => fs.unlinkSync(path.join(DATA_DIR, "backups", f)));
}

/* ------------------------------------------------------------------ passwords */
const appHash = (salt, pw) => crypto.createHash("sha256").update(salt + "::" + pw, "utf8").digest("hex");   // same as the app's hashPw
function seal(u) {                    // the app sends salt + salted SHA-256; store only scrypt of it
  if (u.pw) { u.pwSalt = crypto.randomBytes(16).toString("hex"); u.pwKey = crypto.scryptSync(u.pw, u.pwSalt, 32).toString("hex"); delete u.pw; }
  delete u.password;
  return u;
}
function checkPw(u, pw) {
  if (!u || !u.pwKey || !u.salt) return false;
  const k = crypto.scryptSync(appHash(u.salt, pw), u.pwSalt, 32);
  return crypto.timingSafeEqual(k, Buffer.from(u.pwKey, "hex"));
}
const strip = u => { const c = {...u}; SECRET_FIELDS.forEach(f => delete c[f]); return c; };
function publicData() { const d = {...STORE.data}; d.users = (d.users || []).map(strip); return d; }

/* ------------------------------------------------------------------ sessions */
const SESS = new Map();               // token -> {uid, exp}
const FAILS = new Map();              // key -> {n, until}
function newSession(res, uid) {
  const t = crypto.randomBytes(32).toString("hex");
  SESS.set(t, {uid, exp: Date.now() + SESSION_MS});
  res.setHeader("Set-Cookie", `gps_sid=${t}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_MS / 1000 | 0}${SECURE ? "; Secure" : ""}`);
}
function sessionUser(req) {
  const m = /(?:^|;\s*)gps_sid=([a-f0-9]{64})/.exec(req.headers.cookie || "");
  if (!m || !STORE) return null;
  const s = SESS.get(m[1]);
  if (!s || s.exp < Date.now()) { SESS.delete(m[1]); return null; }
  const u = STORE.data.users.find(x => x.id === s.uid && x.active);
  if (!u) { SESS.delete(m[1]); return null; }
  s.exp = Date.now() + SESSION_MS;
  return {token: m[1], user: u};
}
setInterval(() => { const now = Date.now(); for (const [k, s] of SESS) if (s.exp < now) SESS.delete(k); }, 600e3).unref();

/* ------------------------------------------------------------------ permissions */
const regionsOf = u => (u.regionIds && u.regionIds.length ? u.regionIds : (u.regionId ? [u.regionId] : []));
function checker(actor, D, newRegions) {
  const R = new Set([...regionsOf(actor), ...newRegions]);
  const before = D.sites.slice();                  // so items of a plant deleted in the same change still resolve to its region
  const siteRegion = id => (D.sites.find(s => s.id === id) || before.find(s => s.id === id) || {}).regionId;
  const isGlobal = actor.role === "global", isRegional = actor.role === "regional";
  const subset = (ids, set) => (ids || []).every(i => set.has(i));
  return {
    items: r => isGlobal || (isRegional ? R.has(siteRegion(r.siteId)) : r.siteId === actor.siteId && !!actor.siteId),
    sites: r => isGlobal || (isRegional && R.has(r.regionId)),
    regions: r => isGlobal || (isRegional && R.has(r.id)),
    continents: () => isGlobal,
    users: (r, old) => {
      if (isGlobal) return true;
      if (r.id === actor.id) {                                     // own profile / password
        return old && r.role === old.role && (r.siteId || "") === (old.siteId || "") && r.active === old.active &&
               (r.username === old.username) && subset(regionsOf(r), new Set([...regionsOf(old), ...newRegions]));
      }
      if (!isRegional || r.role === "global") return false;
      if (r.role === "regional") return subset(regionsOf(r), R) && regionsOf(r).length > 0;
      return R.has(siteRegion(r.siteId)) || R.has(r.regionId);
    },
  };
}

function applyPatch(actor, patch) {
  const D = STORE.data;
  let rejected = 0, changed = false;
  const cols = patch.cols || {};
  // regions a Regional Manager creates in this patch become theirs
  const newRegions = actor.role === "regional"
    ? ((cols.regions && cols.regions.up) || []).filter(r => r && r.id && !D.regions.some(x => x.id === r.id)).map(r => r.id) : [];
  const ok = checker(actor, D, newRegions);
  for (const c of ["continents", "regions", "sites", "users", "items"]) {        // parents first
    const p = cols[c]; if (!p) continue;
    D[c] = D[c] || [];
    for (const r of (p.up || [])) {
      if (!r || typeof r.id !== "string") { rejected++; continue; }
      const i = D[c].findIndex(x => x.id === r.id), old = i >= 0 ? D[c][i] : null;
      if ((old && !ok[c](old, old)) || !ok[c](r, old)) { rejected++; continue; }
      if (c === "users") {
        if (D.users.some(x => x.id !== r.id && x.username === r.username)) { rejected++; continue; }
        const rec = seal({...(old || {}), ...r});
        if (!r.pw && old) { rec.pwKey = old.pwKey; rec.pwSalt = old.pwSalt; rec.salt = old.salt; }
        if (i >= 0) D.users[i] = rec; else D.users.push(rec);
      } else if (i >= 0) D[c][i] = r; else D[c].push(r);
      changed = true;
    }
    for (const id of (p.del || [])) {
      const i = D[c].findIndex(x => x.id === id); if (i < 0) continue;
      if (!ok[c](D[c][i], D[c][i]) || (c === "users" && id === actor.id && actor.role !== "global")) { rejected++; continue; }
      D[c].splice(i, 1); changed = true;
    }
  }
  for (const [k, v] of Object.entries(patch.doc || {})) {
    if (!["settings", "divisions", "pillars", "template", "company"].includes(k)) continue;
    if (actor.role !== "global") { rejected++; continue; }
    D[k] = v; changed = true;
  }
  if (Array.isArray(patch.history) && patch.history.length) {
    D.history = D.history || [];
    for (const h of patch.history) { if (!h || !h.date) continue; const i = D.history.findIndex(x => x.date === h.date); if (i >= 0) D.history[i] = h; else D.history.push(h); }
    D.history.sort((a, b) => a.date < b.date ? -1 : 1); D.history = D.history.slice(-400); changed = true;
  }
  if (Array.isArray(patch.audit) && patch.audit.length) { patch.audit.forEach(w => audit(actor, String(w).slice(0, 300))); changed = true; }
  if (changed) persist();
  return rejected;
}
function audit(actor, what) {
  const D = STORE.data; D.audit = D.audit || [];
  D.audit.unshift({at: new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC", who: actor ? actor.name : "system", what});
  D.audit = D.audit.slice(0, 2000);
}

/* ------------------------------------------------------------------ http */
function send(res, code, obj, headers = {}) {
  const body = typeof obj === "string" ? obj : JSON.stringify(obj);
  res.writeHead(code, Object.assign({"Content-Type": typeof obj === "string" ? "text/html; charset=utf-8" : "application/json", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin"}, headers));
  res.end(body);
}
function readBody(req) {
  return new Promise((ok, bad) => {
    let n = 0; const chunks = [];
    req.on("data", c => { n += c.length; if (n > MAX_BODY) { bad(new Error("too big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch (e) { bad(e); } });
  });
}
const pub = () => ({company: STORE ? STORE.data.company : "", demo: !!(STORE && STORE.data.settings && STORE.data.settings.demo),
                    needsSetup: !STORE || !STORE.data.users.some(u => u.role === "global" && u.active)});
const state = me => ({version: STORE.version, data: publicData(), me: me.id});

async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  if (req.method === "GET" && (p === "/" || p === "/index.html")) return send(res, 200, fs.readFileSync(PAGE, "utf8"));
  if (p === "/api/health") return send(res, 200, {ok: true, demo: DEMO, version: STORE ? STORE.version : 0});
  if (!p.startsWith("/api/")) return send(res, 404, {error: "Not found"});
  if (req.method !== "GET" && (req.headers["content-type"] || "").indexOf("application/json") !== 0 && p !== "/api/logout")
    return send(res, 415, {error: "JSON only"});

  if (p === "/api/state" && req.method === "GET") {
    if (!STORE) return send(res, 200, {empty: true});
    const s = sessionUser(req);
    if (!s) return send(res, 200, {public: pub()});
    if (url.searchParams.get("since") === String(STORE.version)) return send(res, 200, {unchanged: true, version: STORE.version});
    return send(res, 200, state(s.user));
  }
  if (p === "/api/init" && req.method === "POST") {              // first start only: the page sends the starting workspace
    if (STORE) return send(res, 409, {error: "Already set up"});
    const b = await readBody(req);
    const d = b.data;
    if (!d || !Array.isArray(d.users) || !Array.isArray(d.sites) || !Array.isArray(d.items)) return send(res, 400, {error: "Bad data"});
    if (!DEMO && d.users.length) return send(res, 400, {error: "The real workspace starts without logins"});
    d.users.forEach(seal);
    d.audit = []; STORE = {version: 0, data: d}; audit(null, DEMO ? "Demo workspace created" : "Workspace created"); persist();
    return send(res, 200, {ok: true});
  }
  if (p === "/api/setup" && req.method === "POST") {             // first Director login (only while there is none)
    if (!STORE) return send(res, 409, {error: "Open the page first"});
    if (!pub().needsSetup) return send(res, 409, {error: "Already set up – sign in"});
    const b = await readBody(req), u = b.user || {};
    if (!/^[a-z0-9._-]{3,}$/.test(u.username || "") || !u.pw || !u.salt || !u.name) return send(res, 400, {error: "Missing details"});
    const rec = seal({...u, role: "global", active: true, mustChange: false, regionIds: [], siteId: ""});
    STORE.data.users.push(rec);
    if (b.company) STORE.data.company = String(b.company).slice(0, 120);
    audit(rec, "Workspace set up — Director login created"); persist();
    newSession(res, rec.id);
    return send(res, 200, state(rec));
  }
  if (p === "/api/login" && req.method === "POST") {
    if (!STORE) return send(res, 409, {error: "Open the page first"});
    const b = await readBody(req);
    const name = String(b.username || "").trim().toLowerCase(), key = name + "|" + (req.socket.remoteAddress || "");
    const f = FAILS.get(key);
    if (f && f.until > Date.now()) return send(res, 429, {error: "Too many attempts – wait 15 minutes"});
    const u = STORE.data.users.find(x => x.username === name && x.active);
    if (!checkPw(u, String(b.password || ""))) {
      const n = (f && f.until > Date.now() - 900e3 ? f.n : 0) + 1;
      FAILS.set(key, {n, until: n >= 8 ? Date.now() + 900e3 : 0});
      return send(res, 200, {fail: true, error: "Wrong username or password."});   // 200: a wrong password is an answer, not a page error
    }
    FAILS.delete(key);
    newSession(res, u.id); audit(u, "Signed in"); persist();
    return send(res, 200, state(u));
  }
  if (p === "/api/logout" && req.method === "POST") {
    const s = sessionUser(req); if (s) { SESS.delete(s.token); audit(s.user, "Signed out"); persist(); }
    return send(res, 200, {ok: true}, {"Set-Cookie": `gps_sid=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${SECURE ? "; Secure" : ""}`});
  }
  if (p === "/api/patch" && req.method === "PUT") {
    const s = sessionUser(req);
    if (!s) return send(res, 401, {error: "Signed out – please sign in again"});
    const b = await readBody(req);
    const rejected = applyPatch(s.user, b.patch || {});
    if (rejected) console.log(`[${new Date().toISOString()}] ${s.user.username}: ${rejected} change(s) refused`);
    return send(res, 200, {ok: true, version: STORE.version, rejected});
  }
  return send(res, 404, {error: "Not found"});
}

http.createServer((req, res) => handle(req, res).catch(e => { console.error(e); if (!res.headersSent) send(res, 500, {error: "Server error"}); }))
  .listen(PORT, HOST, () => console.log(`GPS Scorecard ${DEMO ? "DEMO " : ""}running on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}  (data: ${DATA_FILE})`));
