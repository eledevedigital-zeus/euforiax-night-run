'use strict';
/* Vans Spot — servidor: archivos del juego + API (/api) + panel DEV (/admin).
   Uso: node server/server.cjs   (puerto 4180 o PORT). Sin dependencias obligatorias (Node ≥ 22, node:sqlite). */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const DB = require('./db.cjs');
const auth = require('./auth.cjs');
const Mailer = require('./mailer.cjs');

const ROOT = path.resolve(__dirname, '..');
const ADMIN_DIR = path.join(ROOT, 'admin');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4'
};
/* Carpetas que nunca se sirven como archivos (comparación sin mayúsculas: Windows no las distingue). */
const DENY = new Set(['data', 'server', 'docs', '_original', 'admin', 'node_modules']);
const SESSION_MS = 8 * 60 * 60 * 1000;
const LOCK_MAX = 5, LOCK_MS = 15 * 60 * 1000;
const TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'src', 'sucursal', 'ref'];
const EMAIL_RE = /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[a-z]{2,}$/i;
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/;

class ApiError extends Error {
  constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra; }
}
const bad = (code, message) => new ApiError(400, code, message);

/* ---------- utilidades de validación ---------- */
function cleanStr(v, max) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' && typeof v !== 'number') throw bad('invalid_type', 'Se esperaba texto.');
  // eslint-disable-next-line no-control-regex
  return String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}
function cleanText(v, max) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw bad('invalid_type', 'Se esperaba texto.');
  // eslint-disable-next-line no-control-regex
  return v.replace(/\r\n/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, max);
}
function cleanEmail(v) {
  const e = cleanStr(v, 300).toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) throw bad('invalid_email', 'El email no es válido.');
  return e;
}
function num(v, min, max, code) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw bad(code || 'invalid_number', 'Número fuera de rango.');
  return n;
}
function bool(v) { return v === true || v === 1 || v === '1' || v === 'true'; }
function cleanUrl(v, { allowEmpty = true, httpsOnly = false } = {}) {
  const s = cleanStr(v, 500);
  if (!s) { if (allowEmpty) return ''; throw bad('invalid_url', 'Falta la dirección.'); }
  let u;
  try { u = new URL(s); } catch (_) { throw bad('invalid_url', 'La dirección no es válida: ' + s); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && (!httpsOnly || local))) throw bad('invalid_url', 'La dirección tiene que empezar con https://');
  return u.toString();
}
function cleanTrack(body) {
  const src = (body && typeof body.track === 'object' && body.track) || (body && typeof body.utm === 'object' && body.utm) || {};
  const out = {};
  for (const k of TRACK_KEYS) {
    const v = src[k] !== undefined ? src[k] : body && body[k];
    if (typeof v === 'string' || typeof v === 'number') { const s = cleanStr(v, 80); if (s) out[k] = s; }
  }
  return out;
}
function i18nPair(v, max) {
  const o = v && typeof v === 'object' ? v : {};
  return { es: cleanStr(o.es, max), en: cleanStr(o.en, max) };
}
function campaignOpen(s, now) {
  const c = s.campaign;
  if (!c.active) return false;
  const t = now || Date.now();
  if (c.startsAt && t < Date.parse(c.startsAt)) return false;
  if (c.endsAt && t > Date.parse(c.endsAt)) return false;
  return true;
}
function maskCode(code) {
  const s = String(code);
  return s.length <= 4 ? '••••' : s.slice(0, Math.min(4, Math.floor(s.length / 2))) + '•'.repeat(Math.max(4, s.length - 4));
}

/* Lee un lote de códigos: uno por línea, o CSV con una columna llamada code/codigo/cupon. */
function parseCodes(text) {
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return { codes: [], invalid: 0, invalidSamples: [], inFileDup: 0 };
  const split = l => l.split(/[,;\t]/).map(c => c.trim().replace(/^"(.*)"$/, '$1').trim());
  let col = 0, start = 0;
  const head = split(lines[0]).map(h => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const idx = head.findIndex(h => ['code', 'codigo', 'cupon', 'coupon', 'codigos', 'codes'].includes(h));
  if (idx >= 0) { col = idx; start = 1; }
  const seen = new Set(), codes = [], invalidSamples = [];
  let invalid = 0, inFileDup = 0;
  for (let i = start; i < lines.length; i++) {
    const c = split(lines[i])[col] || '';
    if (!CODE_RE.test(c)) { invalid++; if (invalidSamples.length < 5) invalidSamples.push(c.slice(0, 40)); continue; }
    if (seen.has(c)) { inFileDup++; continue; }
    seen.add(c); codes.push(c);
  }
  return { codes, invalid, invalidSamples, inFileDup };
}

function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita fórmulas al abrir en Excel
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCsv(header, rows) {
  return '﻿' + [header, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

/* ---------- límites por IP en memoria ---------- */
function makeLimiter() {
  const m = new Map();
  const timer = setInterval(() => { const t = Date.now(); for (const [k, e] of m) if (e.reset < t) m.delete(k); }, 60000);
  timer.unref();
  return {
    hit(key, max, windowMs) {
      const t = Date.now();
      let e = m.get(key);
      if (!e || e.reset < t) { e = { n: 0, reset: t + windowMs }; m.set(key, e); }
      e.n++;
      return e.n <= max ? 0 : Math.ceil((e.reset - t) / 1000);
    },
    stop() { clearInterval(timer); }
  };
}
const LIMITS = {
  // por IP. Generosos a propósito: en 4G muchos celulares comparten la misma IP pública (CGNAT)
  config: [600, 60e3], lead: [200, 10 * 60e3], start: [400, 10 * 60e3], end: [400, 10 * 60e3], claim: [100, 60 * 60e3],
  admin: [600, 10 * 60e3], login: [20, 15 * 60e3], other: [300, 60e3]
};

/* ---------- servidor ---------- */
function start(opts = {}) {
  const dataDir = path.resolve(opts.dataDir || process.env.VS_DATA_DIR || path.join(ROOT, 'data'));
  const port = opts.port !== undefined ? opts.port : Number(process.env.PORT || 4180);
  const host = opts.host || process.env.HOST || '0.0.0.0';
  const trustProxy = opts.trustProxy !== undefined ? opts.trustProxy : process.env.VS_TRUST_PROXY === '1';
  const production = opts.production !== undefined ? opts.production : process.env.NODE_ENV === 'production';
  // sin panel en esta campaña: /admin y /api/admin solo existen con VS_ADMIN=1
  const ipHeader = String(opts.ipHeader || process.env.VS_CLIENT_IP_HEADER || 'x-azure-clientip').toLowerCase();
  const adminOn = opts.admin !== undefined ? !!opts.admin : process.env.VS_ADMIN === '1';
  // premio único: el mismo cupón para todos (debe coincidir con coupon.code de js/config.js)
  const couponCode = String(opts.couponCode || process.env.VS_COUPON_CODE || 'VANS-GAME').slice(0, 40);
  const frameAncestors = opts.frameAncestors || process.env.VS_FRAME_ANCESTORS || "'self'";
  const certFile = opts.tlsCert || process.env.VS_TLS_CERT || process.env.BA_TLS_CERT;
  const keyFile = opts.tlsKey || process.env.VS_TLS_KEY || process.env.BA_TLS_KEY;
  const tls = !!(certFile && keyFile);
  const log = opts.quiet ? () => {} : (...a) => console.log(...a);
  const logErr = opts.quiet ? () => {} : (...a) => console.error(...a);

  const db = DB.open(dataDir);
  const mailer = Mailer.create(dataDir);
  const limiter = makeLimiter();
  const failures = new Map(); // ip -> {n, first}
  let globalFails = { n: 0, first: 0 };

  let adminCache = { mtime: -1, rec: null };
  function adminRecord() {
    let mtime = 0;
    try { mtime = fs.statSync(path.join(dataDir, 'config.json')).mtimeMs; } catch (_) { mtime = 0; }
    if (mtime !== adminCache.mtime) adminCache = { mtime, rec: (auth.readConfig(dataDir).admin) || null };
    return adminCache.rec;
  }

  const DEV_OK = !production;
  const gameCsp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' data: blob:", "media-src 'self' data: blob:",
    "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    'frame-ancestors ' + frameAncestors
  ].join('; ');
  const adminCsp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:", "connect-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
  ].join('; ');

  function isSecure(req) {
    if (tls) return true;
    if (process.env.VS_COOKIE_SECURE === '1') return true;
    return trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  }
  function clientIp(req) {
    // Detrás de Azure Front Door la IP real del jugador viene en X-Azure-ClientIP (se cambia con VS_CLIENT_IP_HEADER)
    if (trustProxy && ipHeader && typeof req.headers[ipHeader] === 'string' && req.headers[ipHeader]) return req.headers[ipHeader].split(',')[0].trim().slice(0, 64);
    if (trustProxy && req.headers['x-forwarded-for']) {
      const parts = String(req.headers['x-forwarded-for']).split(',').map(s => s.trim()).filter(Boolean);
      if (parts.length) return parts[parts.length - 1].slice(0, 64);
    }
    return String(req.socket.remoteAddress || '?');
  }
  function baseHeaders(req, kind) {
    const h = {
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(self), gyroscope=(self), magnetometer=(self)'
    };
    if (kind === 'admin') { h['Content-Security-Policy'] = adminCsp; h['X-Frame-Options'] = 'DENY'; h['X-Robots-Tag'] = 'noindex, nofollow'; h['Cache-Control'] = 'no-store'; }
    else if (kind === 'api') { h['Content-Security-Policy'] = "default-src 'none'; frame-ancestors 'none'"; h['Cache-Control'] = 'no-store'; }
    else { h['Content-Security-Policy'] = gameCsp; if (frameAncestors === "'self'") h['X-Frame-Options'] = 'SAMEORIGIN'; }
    if (isSecure(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    return h;
  }
  function sendJson(req, res, status, obj, extraHeaders) {
    const body = JSON.stringify(obj);
    res.writeHead(status, Object.assign(baseHeaders(req, 'api'), { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }, extraHeaders || {}));
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  function sendError(req, res, e) {
    if (!(e instanceof ApiError)) { logErr('[vans-spot] error', e && e.stack || e); e = new ApiError(500, 'server_error', 'Error interno.'); }
    const extra = {};
    if (e.status === 429 && e.extra && e.extra.retryAfter) extra['Retry-After'] = String(e.extra.retryAfter);
    sendJson(req, res, e.status, Object.assign({ error: e.code, message: e.message }, e.extra || {}), extra);
  }
  function plain(req, res, status, text, kind) {
    res.writeHead(status, Object.assign(baseHeaders(req, kind || 'game'), { 'Content-Type': 'text/plain; charset=utf-8' }));
    res.end(text);
  }

  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (!ct.startsWith('application/json')) { reject(new ApiError(415, 'unsupported_media_type', 'Se espera JSON (Content-Type: application/json).')); req.resume(); return; }
      const len = Number(req.headers['content-length'] || 0);
      if (len > limit) { reject(new ApiError(413, 'payload_too_large', 'El envío es demasiado grande.')); req.resume(); return; }
      const chunks = []; let size = 0, done = false;
      req.on('data', c => {
        if (done) return;
        size += c.length;
        if (size > limit) { done = true; reject(new ApiError(413, 'payload_too_large', 'El envío es demasiado grande.')); req.resume(); return; }
        chunks.push(c);
      });
      req.on('end', () => {
        if (done) return; done = true;
        if (!size) return resolve({});
        try {
          const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (!v || typeof v !== 'object' || Array.isArray(v)) return reject(bad('bad_json', 'Se espera un objeto JSON.'));
          resolve(v);
        } catch (_) { reject(bad('bad_json', 'JSON inválido.')); }
      });
      req.on('error', () => { if (!done) { done = true; reject(bad('bad_request', 'Error leyendo el envío.')); } });
    });
  }
  function limit(req, name) {
    const [max, win] = LIMITS[name];
    const retry = limiter.hit(name + '|' + clientIp(req), max, win);
    if (retry) throw new ApiError(429, 'rate_limited', 'Demasiados intentos. Probá de nuevo en un rato.', { retryAfter: retry });
  }

  /* ---------- público ---------- */
  function publicTiers(c, lang) {
    return (c.benefits || []).filter(b => b.active).map(b => ({ tier: b.tier, name: b.name, description: b.description, points: b.points, link: b.link || c.storeUrl }));
  }
  function benefitOf(c, tier) { return (c.benefits || []).find(b => b.tier === tier) || null; }
  /* El cupón conserva el beneficio con el que se entregó, aunque después se cambie en el panel. */
  function claimBenefit(c, claim) {
    if (claim.benefit_es) return { name: { es: claim.benefit_es, en: claim.benefit_en || claim.benefit_es }, description: { es: claim.desc_es || '', en: claim.desc_en || claim.desc_es || '' }, link: claim.link || '' };
    return c ? benefitOf(c, claim.tier) : null;
  }
  const mailing = new Set();
  function sendClaim(claim) {
    if (mailing.has(claim.id)) return Promise.reject(new Error('Ya se está enviando.'));
    mailing.add(claim.id);
    const s = db.settings(), c = db.country(claim.country), lead = db.leadByEmail(claim.email), lang = lead && lead.lang === 'en' ? 'en' : 'es', ben = claimBenefit(c, claim);
    return Promise.resolve().then(() => mailer.send(s.mail, { to: claim.email, name: (lead && lead.name) || claim.name || '', code: claim.code, benefit: ben ? ben.name[lang] : '', site: c ? (c.site || c.storeUrl || '') : '', lang }))
      .then(r => { db.markEmailSent(claim.id); return r; }, e => { logErr('[vans-spot] mail', e.message); db.markEmailFailed(claim.id, e.message); db.audit('system', 'mail_error', { email: claim.email, error: e.message }); throw e; })
      .finally(() => mailing.delete(claim.id));
  }
  async function mailQueue() { for (const cl of db.mailDue(20)) { try { await sendClaim(cl); } catch (_) { /* queda para el próximo intento */ } } }
  const mailTimer = setInterval(() => { mailQueue().catch(() => {}); }, 30000); mailTimer.unref();
  function leadToken(req, body) {
    const h = req.headers['x-vs-lead'];
    return typeof h === 'string' && h ? h : (body && typeof body.leadToken === 'string' ? body.leadToken : '');
  }
  function claimView(c, claim, sameDevice) {
    const b = claimBenefit(c, claim);
    return {
      tier: claim.tier, benefit: b ? b.name : null, description: b ? b.description : null,
      link: b ? (b.link || (c ? c.storeUrl : '')) : '', site: c ? c.site : '',
      code: sameDevice ? claim.code : maskCode(claim.code), masked: !sameDevice, at: claim.created_at
    };
  }

  async function apiConfig(req, res, url) {
    limit(req, 'config');
    const id = String(url.searchParams.get('country') || 'ar').toLowerCase();
    if (!/^[a-z]{2}$/.test(id)) throw bad('invalid_country', 'País inválido.');
    const c = db.country(id);
    if (!c) throw new ApiError(404, 'country_not_found', 'País desconocido.');
    const s = db.settings();
    const open = campaignOpen(s) && c.active;
    sendJson(req, res, 200, {
      campaign: { active: open, id: s.campaign.id, name: s.campaign.name, startsAt: s.campaign.startsAt, endsAt: s.campaign.endsAt },
      country: { id: c.id, name: c.name, site: c.site, storeUrl: c.storeUrl, active: c.active },
      countries: db.countries().filter(x => x.active).map(x => ({ id: x.id, name: x.name, site: x.site })),
      tiers: c.active ? publicTiers(c) : [],
      minAge: s.minAge, serverTime: new Date().toISOString()
    });
  }

  async function apiLead(req, res) {
    limit(req, 'lead');
    const b = await readBody(req, 16 * 1024);
    const s = db.settings();
    const name = cleanStr(b.name, 80);
    if (!name) throw bad('invalid_name', 'Falta el nombre.');
    if (name.split(/\s+/).filter(Boolean).length < 2) throw bad('invalid_name', 'Hace falta nombre y apellido.');
    const email = cleanEmail(b.email);
    const age = Math.round(num(b.age, 1, 120, 'invalid_age'));
    if (age < s.minAge) throw new ApiError(403, 'underage', 'Edad mínima: ' + s.minAge + '.');
    if (b.consent !== true) throw bad('consent_required', 'Hace falta aceptar las bases y la política de privacidad.');
    const lang = b.lang === 'en' ? 'en' : 'es';
    let country = null;
    if (b.country !== undefined && b.country !== null && b.country !== '') {
      country = cleanStr(b.country, 2).toLowerCase();
      if (!db.country(country)) throw bad('invalid_country', 'País desconocido.');
    }
    const r = db.upsertLead({ email, name, age, lang, marketingOptIn: b.marketingOptIn === true, country, track: cleanTrack(b) });
    const token = db.issueLeadToken(email);
    sendJson(req, res, 200, { ok: true, leadId: r.id, created: r.created, leadToken: token });
  }

  async function apiRunStart(req, res) {
    limit(req, 'start');
    const b = await readBody(req, 8 * 1024);
    const email = cleanEmail(b.email);
    const lead = db.leadByEmail(email);
    if (!lead) throw new ApiError(404, 'lead_not_found', 'Primero hay que cargar los datos.');
    const tokenHash = db.tokenMatches(email, leadToken(req, b));
    if (!tokenHash) throw new ApiError(403, 'lead_token_invalid', 'Volvé a cargar tus datos para jugar.');
    const country = cleanStr(b.country || lead.country || 'ar', 2).toLowerCase();
    if (!db.country(country)) throw bad('invalid_country', 'País desconocido.');
    const levelId = cleanStr(b.levelId, 40);
    if (!/^[a-z0-9-]{1,40}$/.test(levelId)) throw bad('invalid_level', 'Nivel inválido.');
    const vehicle = b.vehicle === 'bmx' ? 'bmx' : b.vehicle === 'skate' ? 'skate' : null;
    if (!vehicle) throw bad('invalid_vehicle', 'Disciplina inválida.');
    const t = Date.now();
    const runId = db.createRun({ email, country, levelId, vehicle, startedAt: t, tokenHash });
    const av = b.avatar && typeof b.avatar === 'object' && !Array.isArray(b.avatar) ? b.avatar : {};
    const pick = (v, ok) => { v = cleanStr(v, 40); return v && ok.test(v) ? v : null; };
    db.leadPlayed(email, { vehicle, gender: pick(av.gender, /^(female|male|maligno)$/), sole: pick(av.sole, /^(clasica|plataforma)$/), shoe: pick(av.shoe, /^[a-z0-9-]{1,40}$/), rider: pick(av.rider, /^[A-Za-z0-9_.:-]{1,40}$/) });
    sendJson(req, res, 200, { runId, serverTime: new Date(t).toISOString() });
  }

  function getRunChecked(b, req) {
    const runId = cleanStr(b.runId, 64);
    if (!/^[a-f0-9]{32}$/.test(runId)) throw bad('invalid_run', 'Pasada inválida.');
    const run = db.getRun(runId);
    if (!run) throw new ApiError(404, 'run_not_found', 'Pasada desconocida.');
    if (b.email !== undefined && b.email !== null && b.email !== '' && cleanEmail(b.email) !== run.email) throw new ApiError(403, 'run_email_mismatch', 'La pasada es de otro email.');
    const tok = leadToken(req, b);
    const sameDevice = !!tok && db.tokenMatches(run.email, tok) === run.token_hash;
    return { run, sameDevice };
  }

  async function apiRunEnd(req, res) {
    limit(req, 'end');
    const b = await readBody(req, 16 * 1024);
    const { run, sameDevice } = getRunChecked(b, req);
    if (run.status !== 'started') throw new ApiError(409, 'run_already_ended', 'Esta pasada ya se cerró.');
    const s = db.settings(), ac = s.antiCheat;
    const score = Math.round(num(b.score, 0, 1e9, 'invalid_score'));
    const time = num(b.time === undefined ? 0 : b.time, 0, 86400, 'invalid_time');
    const completed = b.completed === true;
    let stats = b.stats && typeof b.stats === 'object' && !Array.isArray(b.stats) ? b.stats : {};
    if (JSON.stringify(stats).length > 4000) stats = { truncated: true };
    const t = Date.now();
    const elapsed = (t - run.started_at) / 1000;
    const margin = ac.timeMarginSec;
    const statElapsed = typeof stats.elapsed === 'number' && Number.isFinite(stats.elapsed) ? stats.elapsed : null;
    let reason = null;
    if (elapsed > ac.maxRunAgeMin * 60) reason = 'run_expired';
    else if (elapsed < ac.minRunSec) reason = 'too_fast';
    else if (time > elapsed + margin || (statElapsed !== null && statElapsed > elapsed + margin)) reason = 'time_mismatch';
    else if (time > ac.maxGameSec + margin) reason = 'time_out_of_range';
    else if (score > ac.maxScore) reason = 'score_cap';
    else if (score > ac.bonusAllowance + ac.maxPointsPerSec * Math.min(elapsed, ac.maxGameSec + margin)) reason = 'score_rate';

    const c = db.country(run.country);
    const open = campaignOpen(s, t) && c && c.active;
    const eligible = !reason && open ? publicTiers(c).filter(x => x.points <= score).map(x => x.tier) : [];
    const ok = db.endRun(run.id, { endedAt: t, status: reason ? 'rejected' : 'ended', score, time, completed, stats, eligible, rejectReason: reason });
    if (!ok) throw new ApiError(409, 'run_already_ended', 'Esta pasada ya se cerró.');
    // el cupón solo se entrega si completó VANS dentro del tiempo y la partida es válida
    db.leadFinished(run.email, reason ? 0 : score, !reason && completed ? couponCode : null);
    if (reason) db.audit('system', 'run_rejected', { runId: run.id, email: run.email, score, time, elapsed: Math.round(elapsed), reason });
    const existing = db.claimFor(s.campaign.id, run.email);
    const stock = db.stock();
    sendJson(req, res, 200, {
      ok: !reason, rejected: !!reason, reason: reason || undefined,
      campaignActive: !!open, eligibleTiers: eligible,
      tiers: c ? publicTiers(c).map(x => Object.assign(x, {
        eligible: eligible.includes(x.tier),
        available: ((stock[c.id + ':' + x.tier] || {}).free || 0) > 0
      })) : [],
      claimed: existing ? claimView(c, existing, sameDevice && existing.token_hash === run.token_hash) : null,
      serverTime: new Date(t).toISOString()
    });
  }

  async function apiClaim(req, res) {
    limit(req, 'claim');
    const b = await readBody(req, 8 * 1024);
    const { run, sameDevice } = getRunChecked(b, req);
    if (!sameDevice) throw new ApiError(403, 'lead_token_invalid', 'Volvé a cargar tus datos desde este dispositivo.');
    if (run.status === 'started') throw new ApiError(409, 'run_not_ended', 'La pasada todavía no terminó.');
    if (run.status === 'rejected') throw new ApiError(403, 'run_rejected', 'No pudimos validar esta pasada.');
    const s = db.settings();
    const c = db.country(run.country);
    const lead = db.leadByEmail(run.email);
    const sendMail = async (claim) => {
      const p = sendClaim(claim);
      const r = await Promise.race([p.then(() => true, () => false),
        new Promise(r2 => setTimeout(() => r2(null), 5000))]);
      return r === null ? 'pending' : r;
    };
    const existing = db.claimFor(s.campaign.id, run.email);
    if (existing) {
      const same = existing.token_hash === run.token_hash;
      let emailSent = false;
      if (!same && db.takeResendSlot(existing.id)) emailSent = await sendMail(existing);
      return sendJson(req, res, 200, Object.assign({ existing: true, emailSent }, claimView(c, existing, same)));
    }
    if (!campaignOpen(s) || !c || !c.active) throw new ApiError(403, 'campaign_closed', 'La campaña no está activa.');
    const tier = Math.round(num(b.tier, 1, 3, 'invalid_tier'));
    const eligible = (() => { try { return JSON.parse(run.eligible || '[]'); } catch (_) { return []; } })();
    if (!eligible.includes(tier)) throw new ApiError(403, 'tier_not_eligible', 'Ese nivel no se alcanzó en esta pasada.');
    const r = db.assign({ campaignId: s.campaign.id, email: run.email, name: lead ? lead.name : '', countryId: c.id, tier, runId: run.id, score: run.score, track: lead ? lead.track : '{}', tokenHash: run.token_hash,
      benefit: (x => x && Object.assign({}, x, { link: x.link || c.storeUrl }))(benefitOf(c, tier)) });
    if (r.outOfStock) {
      db.audit('system', 'out_of_stock', { country: c.id, tier });
      throw new ApiError(409, 'out_of_stock', 'Se agotaron los cupones de este nivel. Probá con otro.');
    }
    const same = r.claim.token_hash === run.token_hash;
    const emailSent = r.existing ? false : await sendMail(r.claim);
    db.audit('player', r.existing ? 'claim_repeat' : 'claim', { email: run.email, country: c.id, tier: r.claim.tier, runId: run.id });
    sendJson(req, res, 200, Object.assign({ existing: r.existing, emailSent }, claimView(c, r.claim, same)));
  }

  /* ---------- admin ---------- */
  function cookies(req) {
    const out = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }
  function cookieName(req) { return isSecure(req) ? '__Host-vs_admin' : 'vs_admin'; }
  function sessionToken(req) { const c = cookies(req); return c['__Host-vs_admin'] || c.vs_admin || ''; }
  function isAuthed(req) {
    const rec = adminRecord();
    if (!rec) return false;
    return db.checkSession(sessionToken(req), rec.updatedAt ? Date.parse(rec.updatedAt) : 0);
  }
  function checkCsrf(req) {
    if (req.headers['x-vs-admin'] !== '1') throw new ApiError(403, 'csrf', 'Pedido rechazado (falta cabecera de seguridad).');
    const reqHost = String((trustProxy && req.headers['x-forwarded-host']) || req.headers.host || '').toLowerCase();
    const src = req.headers.origin || req.headers.referer;
    if (!src || src === 'null') throw new ApiError(403, 'csrf', 'Pedido rechazado (origen desconocido).');
    let h;
    try { h = new URL(src).host.toLowerCase(); } catch (_) { throw new ApiError(403, 'csrf', 'Pedido rechazado (origen inválido).'); }
    if (!reqHost || h !== reqHost) throw new ApiError(403, 'csrf', 'Pedido rechazado (otro origen).');
  }
  function lockState(ip) {
    const t = Date.now();
    if (globalFails.first && t - globalFails.first > LOCK_MS) globalFails = { n: 0, first: 0 };
    if (globalFails.n >= 50) return Math.ceil((globalFails.first + LOCK_MS - t) / 1000);
    const f = failures.get(ip);
    if (f && t - f.first > LOCK_MS) { failures.delete(ip); return 0; }
    return f && f.n >= LOCK_MAX ? Math.ceil((f.first + LOCK_MS - t) / 1000) : 0;
  }
  function recordFailure(ip) {
    const t = Date.now();
    const f = failures.get(ip) || { n: 0, first: t };
    f.n++; failures.set(ip, f);
    if (!globalFails.first) globalFails.first = t;
    globalFails.n++;
    return LOCK_MAX - f.n;
  }

  async function adminLogin(req, res) {
    limit(req, 'login');
    checkCsrf(req);
    const b = await readBody(req, 4 * 1024);
    const ip = clientIp(req);
    const rec = adminRecord();
    if (!rec) throw new ApiError(503, 'admin_not_configured', 'Todavía no hay clave. En el servidor corré: node server/set-password.cjs');
    const locked = lockState(ip);
    if (locked) throw new ApiError(429, 'locked', 'Demasiados intentos fallidos. Esperá ' + Math.ceil(locked / 60) + ' min.', { retryAfter: locked });
    const pw = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    if (!auth.verifyPassword(pw, rec)) {
      const left = recordFailure(ip);
      db.audit('admin', 'login_failed', { ip });
      if (left <= 0) throw new ApiError(429, 'locked', 'Demasiados intentos fallidos. Esperá 15 min.', { retryAfter: Math.ceil(LOCK_MS / 1000) });
      throw new ApiError(401, 'bad_password', 'Clave incorrecta.', { attemptsLeft: left });
    }
    failures.delete(ip);
    const token = db.createSession(ip, SESSION_MS);
    db.audit('admin', 'login', { ip });
    const secure = isSecure(req);
    const cookie = cookieName(req) + '=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + SESSION_MS / 1000 + (secure ? '; Secure' : '');
    sendJson(req, res, 200, { ok: true, expiresInSec: SESSION_MS / 1000 }, { 'Set-Cookie': cookie });
  }
  function adminLogout(req, res) {
    db.dropSession(sessionToken(req));
    const secure = isSecure(req);
    sendJson(req, res, 200, { ok: true }, { 'Set-Cookie': cookieName(req) + '=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0' + (secure ? '; Secure' : '') });
  }

  function publicSettings(s) {
    const m = JSON.parse(JSON.stringify(s.mail));
    m.smtp.hasPass = !!m.smtp.pass; m.smtp.pass = '';
    m.webhook.hasSecret = !!m.webhook.secret; m.webhook.secret = '';
    m.api.hasKey = !!m.api.key; m.api.key = ''; m.icommUrl = Mailer.ICOMM_URL;
    m.nodemailerInstalled = (() => { try { require.resolve('nodemailer'); return true; } catch (_) { return false; } })();
    return { campaign: s.campaign, antiCheat: s.antiCheat, lowStockThreshold: s.lowStockThreshold, minAge: s.minAge, mail: m };
  }
  function saveSettings(b) {
    const s = db.settings();
    const changed = [];
    if (b.campaign) {
      const c = b.campaign;
      const id = cleanStr(c.id !== undefined ? c.id : s.campaign.id, 40);
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) throw bad('invalid_campaign_id', 'El identificador de campaña sólo admite letras, números, - y _.');
      const date = v => {
        if (v === null || v === '' || v === undefined) return null;
        const t = Date.parse(cleanStr(v, 40));
        if (!Number.isFinite(t)) throw bad('invalid_date', 'Fecha inválida.');
        return new Date(t).toISOString();
      };
      const next = { id, name: cleanStr(c.name !== undefined ? c.name : s.campaign.name, 80), active: c.active !== undefined ? bool(c.active) : s.campaign.active,
        startsAt: c.startsAt !== undefined ? date(c.startsAt) : s.campaign.startsAt, endsAt: c.endsAt !== undefined ? date(c.endsAt) : s.campaign.endsAt };
      if (next.startsAt && next.endsAt && next.startsAt > next.endsAt) throw bad('invalid_dates', 'La fecha de fin es anterior a la de inicio.');
      db.saveSetting('campaign', next); changed.push('campaign');
    }
    if (b.antiCheat) {
      const a = b.antiCheat, o = s.antiCheat;
      const pick = (k, min, max) => a[k] !== undefined ? num(a[k], min, max, 'invalid_' + k) : o[k];
      db.saveSetting('antiCheat', {
        maxPointsPerSec: pick('maxPointsPerSec', 1, 100000), bonusAllowance: pick('bonusAllowance', 0, 1e7), maxScore: pick('maxScore', 1, 1e9),
        timeMarginSec: pick('timeMarginSec', 0, 600), minRunSec: pick('minRunSec', 0, 600), maxRunAgeMin: pick('maxRunAgeMin', 1, 1440), maxGameSec: pick('maxGameSec', 10, 3600)
      }); changed.push('antiCheat');
    }
    if (b.lowStockThreshold !== undefined) { db.saveSetting('lowStockThreshold', Math.round(num(b.lowStockThreshold, 0, 1e7))); changed.push('lowStockThreshold'); }
    if (b.minAge !== undefined) { db.saveSetting('minAge', Math.round(num(b.minAge, 0, 99))); changed.push('minAge'); }
    if (b.mail) {
      const m = b.mail, o = s.mail;
      const provider = m.provider !== undefined ? String(m.provider) : o.provider;
      if (!['none', 'smtp', 'webhook', 'icomm', 'api'].includes(provider)) throw bad('invalid_provider', 'Proveedor de mail inválido.');
      const sm = m.smtp || {}, wh = m.webhook || {}, ap = m.api || {};
      const apiHeader = ap.headerName !== undefined ? cleanStr(ap.headerName, 60) : o.api.headerName;
      if (apiHeader && !/^[A-Za-z0-9-]{1,60}$/.test(apiHeader)) throw bad('invalid_header', 'Nombre de cabecera inválido.');
      const apiUrl = ap.url !== undefined ? cleanUrl(ap.url, { httpsOnly: true }) : o.api.url;
      // si cambia el destino, la clave guardada no viaja a la dirección nueva
      const sameHost = u => { try { return new URL(u).host; } catch (_) { return ''; } };
      const typedKey = typeof ap.key === 'string' && ap.key ? ap.key.replace(/[\r\n]/g, '').slice(0, 500) : '';
      const keepKey = provider === o.provider && sameHost(apiUrl) === sameHost(o.api.url) && apiHeader === o.api.headerName;
      const apiBody = ap.body !== undefined ? cleanText(ap.body, 8000) : o.api.body;
      if (provider === 'api') { try { JSON.parse(apiBody); } catch (_) { throw bad('invalid_body', 'El cuerpo de la API tiene que ser un JSON válido.'); } }
      const headerName = wh.headerName !== undefined ? cleanStr(wh.headerName, 60) : o.webhook.headerName;
      if (headerName && !/^[A-Za-z0-9-]{1,60}$/.test(headerName)) throw bad('invalid_header', 'Nombre de cabecera inválido.');
      const next = {
        provider,
        from: m.from !== undefined ? cleanStr(m.from, 200) : o.from,
        replyTo: m.replyTo !== undefined ? cleanStr(m.replyTo, 200) : o.replyTo,
        subject: m.subject ? { es: cleanStr(m.subject.es, 300), en: cleanStr(m.subject.en, 300) } : o.subject,
        body: m.body ? { es: cleanText(m.body.es, 8000), en: cleanText(m.body.en, 8000) } : o.body,
        smtp: {
          host: sm.host !== undefined ? cleanStr(sm.host, 200) : o.smtp.host,
          port: sm.port !== undefined ? Math.round(num(sm.port, 1, 65535, 'invalid_port')) : o.smtp.port,
          secure: sm.secure !== undefined ? bool(sm.secure) : o.smtp.secure,
          user: sm.user !== undefined ? cleanStr(sm.user, 200) : o.smtp.user,
          pass: sm.clearPass ? '' : (typeof sm.pass === 'string' && sm.pass ? sm.pass.slice(0, 500) : o.smtp.pass)
        },
        webhook: {
          url: wh.url !== undefined ? cleanUrl(wh.url, { httpsOnly: true }) : o.webhook.url,
          headerName: headerName || 'X-Webhook-Secret',
          secret: wh.clearSecret ? '' : (typeof wh.secret === 'string' && wh.secret ? wh.secret.slice(0, 500) : o.webhook.secret)
        },
        api: { url: apiUrl, headerName: apiHeader || 'Authorization', prefix: ap.prefix !== undefined ? cleanStr(ap.prefix, 40) : o.api.prefix, key: ap.clearKey ? '' : (typedKey || (keepKey ? o.api.key : '')), body: apiBody }
      };
      db.saveSetting('mail', next); changed.push('mail');
    }
    return changed;
  }
  function saveCountryFrom(id, b) {
    const cur = db.country(id);
    if (!cur) throw new ApiError(404, 'country_not_found', 'País desconocido.');
    const name = b.name ? i18nPair(b.name, 60) : cur.name;
    if (!name.es) throw bad('invalid_name', 'Falta el nombre del país.');
    if (!name.en) name.en = name.es;
    const next = {
      id, name,
      site: b.site !== undefined ? cleanStr(b.site, 120) : cur.site,
      storeUrl: b.storeUrl !== undefined ? cleanUrl(b.storeUrl) : cur.storeUrl,
      active: b.active !== undefined ? bool(b.active) : cur.active,
      benefits: cur.benefits.map(x => Object.assign({}, x))
    };
    if (Array.isArray(b.benefits)) {
      for (const nb of b.benefits.slice(0, 3)) {
        const tier = Math.round(num(nb && nb.tier, 1, 3, 'invalid_tier'));
        const old = next.benefits.find(x => x.tier === tier) || { tier, name: { es: '', en: '' }, description: { es: '', en: '' }, points: 0, link: '', active: true };
        const nm = nb.name ? i18nPair(nb.name, 80) : old.name;
        if (!nm.es) throw bad('invalid_benefit_name', 'Falta el nombre del nivel ' + tier + '.');
        if (!nm.en) nm.en = nm.es;
        const upd = {
          tier, name: nm,
          description: nb.description ? i18nPair(nb.description, 300) : old.description,
          points: nb.points !== undefined ? Math.round(num(nb.points, 0, 1e7, 'invalid_points')) : old.points,
          link: nb.link !== undefined ? cleanUrl(nb.link) : old.link,
          active: nb.active !== undefined ? bool(nb.active) : old.active
        };
        const i = next.benefits.findIndex(x => x.tier === tier);
        if (i >= 0) next.benefits[i] = upd; else next.benefits.push(upd);
      }
      next.benefits.sort((a, c) => a.tier - c.tier);
      const act = next.benefits.filter(x => x.active);
      for (let i = 1; i < act.length; i++) if (act[i].points <= act[i - 1].points) throw bad('points_order', 'Cada nivel tiene que pedir más puntos que el anterior.');
    }
    // cambiar QUÉ es el beneficio con códigos ya cargados: hay que decir si esos códigos sirven para el nuevo
    const st0 = db.stock(), changed = next.benefits.map(x => ({ x, old: cur.benefits.find(y => y.tier === x.tier) })).filter(q => q.old && q.old.name.es !== q.x.name.es)
      .map(q => ({ tier: q.x.tier, from: q.old.name.es, to: q.x.name.es, free: (st0[id + ':' + q.x.tier] || {}).free || 0 })).filter(q => q.free > 0);
    const act = b.codesAction;
    if (changed.length && act !== 'keep' && act !== 'discard') throw new ApiError(409, 'codes_linked', 'Cambiaste un beneficio que tiene códigos cargados: ' + changed.map(q => 'nivel ' + q.tier + ' («' + q.from + '» → «' + q.to + '», ' + q.free + ' códigos libres)').join('; ') + '.');
    db.saveCountry(next);
    if (act === 'discard') for (const q of changed) { const n = db.deleteFreeCodes(id, q.tier); db.audit('admin', 'codes_delete_free', { country: id, tier: q.tier, deleted: n, reason: 'cambio de beneficio' }); }
    return db.country(id);
  }
  function trackOf(json) { try { return JSON.parse(json || '{}') || {}; } catch (_) { return {}; } }

  async function adminRoute(req, res, url, p) {
    limit(req, 'admin');
    const m = req.method;
    if (p === '/api/admin/login' && m === 'POST') return adminLogin(req, res);
    if (p === '/api/admin/me' && m === 'GET') return sendJson(req, res, 200, { authed: isAuthed(req), configured: !!adminRecord() });
    if (m !== 'GET' && m !== 'HEAD') checkCsrf(req);
    if (!isAuthed(req)) throw new ApiError(401, 'auth_required', 'Iniciá sesión.');
    if (p === '/api/admin/logout' && m === 'POST') return adminLogout(req, res);

    if (p === '/api/admin/summary' && m === 'GET') {
      const s = db.settings();
      return sendJson(req, res, 200, Object.assign(db.summary(), { mailPending: db.mailPending(), campaignOpen: campaignOpen(s), campaign: s.campaign, audit: db.recentAudit(15) }));
    }
    if (p === '/api/admin/settings' && m === 'GET') return sendJson(req, res, 200, publicSettings(db.settings()));
    if (p === '/api/admin/settings' && m === 'POST') {
      const b = await readBody(req, 64 * 1024);
      const changed = saveSettings(b);
      db.audit('admin', 'settings', { changed });
      return sendJson(req, res, 200, Object.assign({ ok: true }, publicSettings(db.settings())));
    }
    if (p === '/api/admin/countries' && m === 'GET') return sendJson(req, res, 200, { countries: db.countries() });
    let mm = p.match(/^\/api\/admin\/countries\/([a-z]{2})$/);
    if (mm && m === 'POST') {
      const b = await readBody(req, 32 * 1024);
      const c = saveCountryFrom(mm[1], b);
      db.audit('admin', 'country', { id: mm[1] });
      return sendJson(req, res, 200, { ok: true, country: c });
    }
    if (p === '/api/admin/stock' && m === 'GET') {
      const s = db.settings(), st = db.stock();
      const rows = [];
      for (const c of db.countries()) for (const b of c.benefits) {
        const x = st[c.id + ':' + b.tier] || { free: 0, assigned: 0 };
        rows.push({ country: c.id, countryName: c.name.es, countryActive: c.active, tier: b.tier, benefit: b.name.es, benefitActive: b.active,
          free: x.free, assigned: x.assigned, low: x.free < s.lowStockThreshold });
      }
      return sendJson(req, res, 200, { threshold: s.lowStockThreshold, rows });
    }
    if (p === '/api/admin/codes/import' && m === 'POST') {
      const b = await readBody(req, 3 * 1024 * 1024);
      const country = cleanStr(b.country, 2).toLowerCase();
      if (!db.country(country)) throw bad('invalid_country', 'Elegí un país.');
      const tier = Math.round(num(b.tier, 1, 3, 'invalid_tier'));
      if (typeof b.text !== 'string') throw bad('invalid_text', 'Pegá los códigos o elegí un archivo.');
      const parsed = parseCodes(b.text);
      if (parsed.codes.length > 100000) throw bad('too_many', 'Máximo 100.000 códigos por importación.');
      const batch = new Date().toISOString() + ' ' + cleanStr(b.fileName || 'pegado', 80);
      const r = db.importCodes(country, tier, parsed.codes, batch);
      const out = { ok: true, imported: r.imported, duplicated: r.duplicated + parsed.inFileDup, invalid: parsed.invalid, invalidSamples: parsed.invalidSamples, free: db.freeCount(country, tier) };
      db.audit('admin', 'codes_import', { country, tier, imported: out.imported, duplicated: out.duplicated, invalid: out.invalid });
      return sendJson(req, res, 200, out);
    }
    if (p === '/api/admin/codes/delete-free' && m === 'POST') {
      const b = await readBody(req, 4 * 1024);
      const country = cleanStr(b.country, 2).toLowerCase();
      if (!db.country(country)) throw bad('invalid_country', 'Elegí un país.');
      const tier = Math.round(num(b.tier, 1, 3, 'invalid_tier'));
      if (b.confirm !== true) throw bad('confirm_required', 'Falta confirmar.');
      const n = db.deleteFreeCodes(country, tier);
      db.audit('admin', 'codes_delete_free', { country, tier, deleted: n });
      return sendJson(req, res, 200, { ok: true, deleted: n });
    }
    const q = cleanStr(url.searchParams.get('q'), 120);
    const lim = Math.round(num(url.searchParams.get('limit') || 100, 1, 500));
    const off = Math.round(num(url.searchParams.get('offset') || 0, 0, 1e9));
    const countryMap = Object.fromEntries(db.countries().map(c => [c.id, c]));
    const benefitName = (cid, tier) => { const c = countryMap[cid]; const b = c && c.benefits.find(x => x.tier === tier); return b ? b.name.es : ''; };
    if (p === '/api/admin/claims' && m === 'GET') {
      const rows = db.listClaims({ q, limit: lim, offset: off }).map(r => ({
        email: r.email, name: r.name, country: r.country, tier: r.tier, benefit: r.benefit_es || benefitName(r.country, r.tier), code: r.code, id: r.id, mailTries: r.mail_tries, mailError: r.mail_error, mailNext: r.mail_next,
        at: r.created_at, score: r.score, track: trackOf(r.track), emailSent: !!r.email_sent, campaign: r.campaign_id
      }));
      return sendJson(req, res, 200, { rows });
    }
    if (p === '/api/admin/leads' && m === 'GET') {
      const rows = db.listLeads({ q, limit: lim, offset: off }).map(r => ({
        email: r.email, name: r.name, age: r.age, lang: r.lang, country: r.country, marketingOptIn: !!r.marketing_opt_in,
        consentAt: r.consent_at, createdAt: r.created_at, track: trackOf(r.track)
      }));
      return sendJson(req, res, 200, { rows });
    }
    if ((p === '/api/admin/claims.csv' || p === '/api/admin/leads.csv') && m === 'GET') {
      const stamp = new Date().toISOString().slice(0, 10);
      let csv, name;
      if (p === '/api/admin/claims.csv') {
        const rows = db.listClaims({ q, limit: 1e9, offset: 0 });
        csv = toCsv(['email', 'nombre', 'pais', 'nivel', 'beneficio', 'codigo', 'fecha', 'puntaje', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'sucursal', 'src', 'ref', 'mail_enviado', 'campana'],
          rows.map(r => { const t = trackOf(r.track); return [r.email, r.name, r.country, r.tier, r.benefit_es || benefitName(r.country, r.tier), r.code, r.created_at, r.score, t.utm_source, t.utm_medium, t.utm_campaign, t.utm_content, t.sucursal, t.src, t.ref, r.email_sent ? 'si' : 'no', r.campaign_id]; }));
        name = 'vans-spot-asignaciones-' + stamp + '.csv';
      } else {
        const rows = db.listLeads({ q, limit: 1e9, offset: 0 });
        csv = toCsv(['email', 'nombre', 'edad', 'idioma', 'pais', 'acepta_novedades', 'consentimiento', 'alta', 'actualizado', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'sucursal', 'src', 'ref'],
          rows.map(r => { const t = trackOf(r.track); return [r.email, r.name, r.age, r.lang, r.country, r.marketing_opt_in ? 'si' : 'no', r.consent_at, r.created_at, r.updated_at, t.utm_source, t.utm_medium, t.utm_campaign, t.utm_content, t.sucursal, t.src, t.ref]; }));
        name = 'vans-spot-leads-' + stamp + '.csv';
      }
      db.audit('admin', 'export', { file: name });
      res.writeHead(200, Object.assign(baseHeaders(req, 'api'), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="' + name + '"' }));
      return res.end(csv);
    }
    if (p === '/api/admin/mail/resend' && m === 'POST') {
      const b = await readBody(req, 4 * 1024), cl = db.claimById(Math.round(num(b.id, 1, 1e12, 'invalid_id')));
      if (!cl) throw new ApiError(404, 'claim_not_found', 'No existe ese cupón.');
      try { await sendClaim(cl); } catch (e) { throw new ApiError(502, 'mail_failed', e.message); }
      db.audit('admin', 'mail_resend', { email: cl.email });
      return sendJson(req, res, 200, { ok: true });
    }
    if (p === '/api/admin/mail/test' && m === 'POST') {
      const b = await readBody(req, 4 * 1024);
      const to = cleanEmail(b.to);
      const s = db.settings();
      try {
        const r = await mailer.send(s.mail, { to, name: 'Prueba', code: 'PRUEBA-1234', benefit: 'Envío gratis', site: 'www.vans.com.ar', lang: b.lang === 'en' ? 'en' : 'es' });
        db.audit('admin', 'mail_test', { to, provider: r.provider });
        return sendJson(req, res, 200, { ok: true, provider: r.provider });
      } catch (e) {
        throw new ApiError(502, 'mail_failed', e.message);
      }
    }
    if (p === '/api/admin/audit' && m === 'GET') return sendJson(req, res, 200, { rows: db.recentAudit(lim) });
    throw new ApiError(404, 'not_found', 'Ruta desconocida.');
  }

  async function api(req, res, url) {
    const p = url.pathname.replace(/\/+$/, '');
    try {
      if (p.startsWith('/api/admin/')) { if (!adminOn) throw new ApiError(404, 'not_found', 'Ruta desconocida.'); return await adminRoute(req, res, url, p); }
      if (p === '/api/health' && req.method === 'GET') return sendJson(req, res, 200, { ok: true });
      if (p === '/api/config' && (req.method === 'GET' || req.method === 'HEAD')) return await apiConfig(req, res, url);
      if (req.method === 'POST') {
        if (p === '/api/lead') return await apiLead(req, res);
        if (p === '/api/run/start') return await apiRunStart(req, res);
        if (p === '/api/run/end') return await apiRunEnd(req, res);
        if (p === '/api/claim') return await apiClaim(req, res);
      }
      limit(req, 'other');
      throw new ApiError(404, 'not_found', 'Ruta desconocida.');
    } catch (e) { sendError(req, res, e); }
  }

  /* ---------- archivos ---------- */
  function serveFile(req, res, baseDir, rel, kind) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return plain(req, res, 405, 'Método no permitido', kind);
    const segs = rel.split('/').filter(Boolean);
    if (segs.some(s => s.startsWith('.') || s.includes('\\') || s.includes(':'))) return plain(req, res, 404, 'No encontrado', kind);
    const file = path.resolve(baseDir, ...segs);
    if (!file.startsWith(baseDir + path.sep)) return plain(req, res, 404, 'No encontrado', kind);
    let real;
    try { real = fs.realpathSync.native(file); } catch (_) { return plain(req, res, 404, 'No encontrado', kind); }
    const relReal = path.relative(baseDir, real);
    if (!relReal || relReal.startsWith('..') || path.isAbsolute(relReal)) return plain(req, res, 404, 'No encontrado', kind);
    const first = relReal.split(path.sep)[0].toLowerCase();
    if (kind === 'game' && (DENY.has(first) || (!DEV_OK && first === 'dev'))) return plain(req, res, 404, 'No encontrado', kind);
    const type = TYPES[path.extname(real).toLowerCase()];
    if (!type) return plain(req, res, 404, 'No encontrado', kind);
    fs.stat(real, (err, st) => {
      if (err || !st.isFile()) return plain(req, res, 404, 'No encontrado', kind);
      const etag = 'W/"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
      const h = Object.assign(baseHeaders(req, kind), { 'Content-Type': type, ETag: etag });
      if (kind !== 'admin') h['Cache-Control'] = /\.(html|js|css|json|webmanifest)$/i.test(real) ? 'no-cache' : 'public, max-age=3600';
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, h); return res.end(); }
      h['Content-Length'] = st.size;
      res.writeHead(200, h);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(real).on('error', () => res.destroy()).pipe(res);
    });
  }

  function handler(req, res) {
    let url;
    try {
      if (String(req.url).length > 4096) return plain(req, res, 414, 'URL demasiado larga');
      url = new URL(req.url, 'http://local');
    } catch (_) { return plain(req, res, 400, 'Pedido inválido'); }
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch (_) { return plain(req, res, 400, 'Pedido inválido'); }
    if (pathname.includes('\0')) return plain(req, res, 400, 'Pedido inválido');
    if (pathname === '/api' || pathname.startsWith('/api/')) return api(req, res, url);
    if (!adminOn && (pathname === '/admin' || pathname.startsWith('/admin/'))) return plain(req, res, 404, 'No encontrado');
    if (pathname === '/admin') { res.writeHead(301, Object.assign(baseHeaders(req, 'admin'), { Location: '/admin/' })); return res.end(); }
    if (pathname.startsWith('/admin/')) {
      const rel = pathname.slice('/admin/'.length) || 'index.html';
      return serveFile(req, res, ADMIN_DIR, rel, 'admin');
    }
    const rel = pathname.replace(/^\/+/, '') || 'index.html';
    return serveFile(req, res, ROOT, rel, 'game');
  }

  function safeHandler(req, res) {
    try { handler(req, res); } catch (e) { logErr('[vans-spot]', e); try { plain(req, res, 500, 'Error'); } catch (_) { /* nada */ } }
  }

  const server = tls ? https.createServer({ cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile) }, safeHandler) : http.createServer(safeHandler);
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  server.maxHeadersCount = 100;

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      server.on('error', e => logErr('[vans-spot]', e.message));
      const actual = server.address().port;
      const proto = tls ? 'https' : 'http';
      log('Vans Spot — PC: ' + proto + '://localhost:' + actual + (adminOn ? '   panel: ' + proto + '://localhost:' + actual + '/admin/' : '   (sin panel)'));
      if (!opts.quiet) for (const a of Object.values(os.networkInterfaces()).flat()) if (a && a.family === 'IPv4' && !a.internal) log('Wi-Fi / LAN: ' + proto + '://' + a.address + ':' + actual);
      if (adminOn && !adminRecord()) log('Aviso: el panel no tiene clave todavía. Fijala con: node server/set-password.cjs');
      resolve({
        server, db, port: actual, url: proto + '://127.0.0.1:' + actual, dataDir,
        close: () => new Promise(r => { limiter.stop(); server.close(() => { try { db.close(); } catch (_) { /* nada */ } r(); }); server.closeAllConnections && server.closeAllConnections(); })
      });
    });
  });
}

module.exports = { start, parseCodes, maskCode, toCsv };

if (require.main === module) {
  start().catch(e => { console.error(e.message); process.exitCode = 1; });
}
