'use strict';
/* EFX Night Run (EuforiaX) — servidor: archivos del juego + API (/api).
   Uso: node server/server.cjs   (puerto 4180 o PORT). Sin dependencias (Node ≥ 22, node:sqlite).
   No hay panel de administración: los leads se exportan con `node server/export-leads.cjs`. */
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const DB = require('./db.cjs');

const ROOT = path.resolve(__dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4'
};
/* Carpetas que nunca se sirven como archivos (comparación sin mayúsculas: Windows no las distingue). */
const DENY = new Set(['data', 'server', 'docs', '_original', 'admin', 'node_modules']);
const TRACK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'src', 'sucursal', 'ref'];
const EMAIL_RE = /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[a-z]{2,}$/i;
const BODIES = ['curvy', 'slim', 'athletic', 'broad'];
const STYLES = ['fetish', 'sado', 'gatubela', 'raso', 'harness', 'drag'];
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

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
function cleanTrack(body) {
  const src = (body && typeof body.track === 'object' && body.track) || (body && typeof body.utm === 'object' && body.utm) || {};
  const out = {};
  for (const k of TRACK_KEYS) {
    const v = src[k] !== undefined ? src[k] : body && body[k];
    if (typeof v === 'string' || typeof v === 'number') { const s = cleanStr(v, 80); if (s) out[k] = s; }
  }
  return out;
}
/* character = {body, skin, style, accent}: si viene, tiene que ser válido (el pelo y otros detalles no se guardan). */
function cleanCharacter(c) {
  if (c === undefined || c === null) return { body: null, skin: null, style: null, accent: null };
  if (typeof c !== 'object' || Array.isArray(c)) throw bad('invalid_character', 'Personaje inválido.');
  const body = cleanStr(c.body, 20), style = cleanStr(c.style, 20), accent = cleanStr(c.accent, 12);
  const skin = c.skin === undefined || c.skin === null ? null : num(c.skin, 0, 4, 'invalid_character');
  if (body && !BODIES.includes(body)) throw bad('invalid_character', 'Tipo de cuerpo inválido.');
  if (style && !STYLES.includes(style)) throw bad('invalid_character', 'Estilo inválido.');
  if (accent && !HEX_RE.test(accent)) throw bad('invalid_character', 'Color inválido.');
  return { body: body || null, skin: skin === null ? null : Math.round(skin), style: style || null, accent: accent ? accent.toLowerCase() : null };
}
function campaignOpen(s, now) {
  const c = s.campaign;
  if (!c.active) return false;
  const t = now || Date.now();
  if (c.startsAt && t < Date.parse(c.startsAt)) return false;
  if (c.endsAt && t > Date.parse(c.endsAt)) return false;
  return true;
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
  config: [600, 60e3], lead: [200, 10 * 60e3], start: [400, 10 * 60e3], end: [400, 10 * 60e3], other: [300, 60e3]
};

/* ---------- servidor ---------- */
function start(opts = {}) {
  const dataDir = path.resolve(opts.dataDir || process.env.VS_DATA_DIR || path.join(ROOT, 'data'));
  const port = opts.port !== undefined ? opts.port : Number(process.env.PORT || 4180);
  const host = opts.host || process.env.HOST || '0.0.0.0';
  const trustProxy = opts.trustProxy !== undefined ? opts.trustProxy : process.env.VS_TRUST_PROXY === '1';
  const production = opts.production !== undefined ? opts.production : process.env.NODE_ENV === 'production';
  const ipHeader = String(opts.ipHeader || process.env.VS_CLIENT_IP_HEADER || 'x-azure-clientip').toLowerCase();
  // premio único: el mismo cupón para todos (debe coincidir con coupon.code de js/config.js)
  const couponCode = String(opts.couponCode || process.env.VS_COUPON_CODE || 'EFX15').slice(0, 40);
  const coupon = { code: couponCode, discount: '15%', minPurchase: '$50.000', validUntil: '28/02/2027', site: 'euforiax.com.ar', storeUrl: 'https://euforiax.com.ar/' };
  const frameAncestors = opts.frameAncestors || process.env.VS_FRAME_ANCESTORS || "'self'";
  const certFile = opts.tlsCert || process.env.VS_TLS_CERT;
  const keyFile = opts.tlsKey || process.env.VS_TLS_KEY;
  const tls = !!(certFile && keyFile);
  const log = opts.quiet ? () => {} : (...a) => console.log(...a);
  const logErr = opts.quiet ? () => {} : (...a) => console.error(...a);

  const db = DB.open(dataDir);
  const limiter = makeLimiter();

  const DEV_OK = !production;
  const gameCsp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' data: blob: https://*.mitiendanube.com", "media-src 'self' data: blob:",
    "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    'frame-ancestors ' + frameAncestors
  ].join('; ');

  function isSecure(req) {
    if (tls) return true;
    if (process.env.VS_COOKIE_SECURE === '1') return true;
    return trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
  }
  function clientIp(req) {
    // Detrás de un proxy (Azure Front Door, nginx) la IP real viene en una cabecera (se cambia con VS_CLIENT_IP_HEADER)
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
    if (kind === 'api') { h['Content-Security-Policy'] = "default-src 'none'; frame-ancestors 'none'"; h['Cache-Control'] = 'no-store'; }
    else { h['Content-Security-Policy'] = gameCsp; if (frameAncestors === "'self'") h['X-Frame-Options'] = 'SAMEORIGIN'; }
    if (isSecure(req)) h['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    return h;
  }
  function sendJson(req, res, status, obj, extra) {
    const body = JSON.stringify(obj);
    res.writeHead(status, Object.assign(baseHeaders(req, 'api'), { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }, extra || {}));
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  function sendError(req, res, e) {
    if (!(e instanceof ApiError)) { logErr('[efx-night-run] error', e && e.stack || e); e = new ApiError(500, 'server_error', 'Error interno.'); }
    const extra = e.status === 429 && e.extra && e.extra.retryAfter ? { 'Retry-After': String(e.extra.retryAfter) } : {};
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
  function leadToken(req, body) {
    const h = req.headers['x-vs-lead'];
    return typeof h === 'string' && h ? h : (body && typeof body.leadToken === 'string' ? body.leadToken : '');
  }

  /* ---------- API pública ---------- */
  async function apiConfig(req, res) {
    limit(req, 'config');
    const s = db.settings();
    sendJson(req, res, 200, {
      campaign: { active: campaignOpen(s), id: s.campaign.id, name: s.campaign.name, startsAt: s.campaign.startsAt, endsAt: s.campaign.endsAt },
      coupon: { discount: coupon.discount, minPurchase: coupon.minPurchase, validUntil: coupon.validUntil, site: coupon.site, storeUrl: coupon.storeUrl },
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
    if (age < s.minAge) throw new ApiError(403, 'underage', 'Este juego es solo para mayores de ' + s.minAge + ' años.');
    if (b.consent !== true) throw bad('consent_required', 'Hace falta aceptar las bases y la política de privacidad.');
    const lang = b.lang === 'en' ? 'en' : 'es';
    const r = db.upsertLead({ email, name, age, lang, marketingOptIn: b.marketingOptIn === true, track: cleanTrack(b) });
    const token = db.issueLeadToken(email);
    sendJson(req, res, 200, { ok: true, leadId: r.id, created: r.created, leadToken: token });
  }

  async function apiRunStart(req, res) {
    limit(req, 'start');
    const b = await readBody(req, 8 * 1024);
    const email = cleanEmail(b.email);
    const lead = db.leadByEmail(email);
    if (!lead) throw new ApiError(404, 'lead_not_found', 'Primero hay que cargar los datos.');
    if (!(lead.age >= db.settings().minAge)) throw new ApiError(403, 'underage', 'Este juego es solo para mayores de edad.');
    const tokenHash = db.tokenMatches(email, leadToken(req, b));
    if (!tokenHash) throw new ApiError(403, 'lead_token_invalid', 'Volvé a cargar tus datos para jugar.');
    const levelId = cleanStr(b.levelId || 'efx-night', 40);
    if (!/^[a-z0-9-]{1,40}$/.test(levelId)) throw bad('invalid_level', 'Nivel inválido.');
    const ch = cleanCharacter(b.character);
    const t = Date.now();
    const runId = db.createRun({ email, levelId, vehicle: 'foot', startedAt: t, tokenHash });
    db.leadPlayed(email, ch);
    sendJson(req, res, 200, { runId, serverTime: new Date(t).toISOString() });
  }

  async function apiRunEnd(req, res) {
    limit(req, 'end');
    const b = await readBody(req, 16 * 1024);
    const runId = cleanStr(b.runId, 64);
    if (!/^[a-f0-9]{32}$/.test(runId)) throw bad('invalid_run', 'Pasada inválida.');
    const run = db.getRun(runId);
    if (!run) throw new ApiError(404, 'run_not_found', 'Pasada desconocida.');
    if (b.email !== undefined && b.email !== null && b.email !== '' && cleanEmail(b.email) !== run.email) throw new ApiError(403, 'run_email_mismatch', 'La pasada es de otro email.');
    if (!db.tokenMatches(run.email, leadToken(req, b)) || db.tokenMatches(run.email, leadToken(req, b)) !== run.token_hash) throw new ApiError(403, 'lead_token_invalid', 'Volvé a cargar tus datos desde este dispositivo.');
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

    const open = campaignOpen(s, t);
    const ok = db.endRun(run.id, { endedAt: t, status: reason ? 'rejected' : 'ended', score, time, completed, stats, rejectReason: reason });
    if (!ok) throw new ApiError(409, 'run_already_ended', 'Esta pasada ya se cerró.');
    // el cupón solo se entrega si juntó E·F·X a tiempo y la partida es válida
    const win = !reason && completed && open;
    db.leadFinished(run.email, reason ? 0 : score, win ? couponCode : null);
    if (reason) db.audit('system', 'run_rejected', { runId: run.id, email: run.email, score, time, elapsed: Math.round(elapsed), reason });
    sendJson(req, res, 200, {
      ok: !reason, rejected: !!reason, reason: reason || undefined,
      campaignActive: !!open, completed: !reason && completed,
      coupon: win ? coupon : null,
      serverTime: new Date(t).toISOString()
    });
  }

  async function api(req, res, url) {
    const p = url.pathname.replace(/\/+$/, '');
    try {
      if (p === '/api/health' && req.method === 'GET') return sendJson(req, res, 200, { ok: true });
      if (p === '/api/config' && (req.method === 'GET' || req.method === 'HEAD')) return await apiConfig(req, res);
      if (req.method === 'POST') {
        if (p === '/api/lead') return await apiLead(req, res);
        if (p === '/api/run/start') return await apiRunStart(req, res);
        if (p === '/api/run/end') return await apiRunEnd(req, res);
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
    if (DENY.has(first) || (!DEV_OK && first === 'dev')) return plain(req, res, 404, 'No encontrado', kind);
    const type = TYPES[path.extname(real).toLowerCase()];
    if (!type) return plain(req, res, 404, 'No encontrado', kind);
    fs.stat(real, (err, st) => {
      if (err || !st.isFile()) return plain(req, res, 404, 'No encontrado', kind);
      const etag = 'W/"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
      const h = Object.assign(baseHeaders(req, kind), { 'Content-Type': type, ETag: etag });
      h['Cache-Control'] = /\.(html|js|css|json|webmanifest)$/i.test(real) ? 'no-cache' : 'public, max-age=3600';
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
    const rel = pathname.replace(/^\/+/, '') || 'index.html';
    return serveFile(req, res, ROOT, rel, 'game');
  }

  function safeHandler(req, res) {
    try { handler(req, res); } catch (e) { logErr('[efx-night-run]', e); try { plain(req, res, 500, 'Error'); } catch (_) { /* nada */ } }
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
      server.on('error', e => logErr('[efx-night-run]', e.message));
      const actual = server.address().port;
      const proto = tls ? 'https' : 'http';
      log('EFX Night Run — PC: ' + proto + '://localhost:' + actual);
      if (!opts.quiet) for (const a of Object.values(os.networkInterfaces()).flat()) if (a && a.family === 'IPv4' && !a.internal) log('Wi-Fi / LAN: ' + proto + '://' + a.address + ':' + actual);
      resolve({
        server, db, port: actual, url: proto + '://127.0.0.1:' + actual, dataDir,
        close: () => new Promise(r => { limiter.stop(); server.close(() => { try { db.close(); } catch (_) { /* nada */ } r(); }); server.closeAllConnections && server.closeAllConnections(); })
      });
    });
  });
}

module.exports = { start, toCsv };

if (require.main === module) {
  start().catch(e => { console.error(e.message); process.exitCode = 1; });
}
