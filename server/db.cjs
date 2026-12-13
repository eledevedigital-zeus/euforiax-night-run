'use strict';
/* Vans Spot — base de datos (node:sqlite). Todo lo persistente vive en data/vans-spot.db */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const TIERS = [1, 2, 3];

const DEFAULT_SETTINGS = {
  campaign: { id: 'vans-spot-2026', name: 'Vans Spot', active: true, startsAt: null, endsAt: null },
  antiCheat: {
    maxPointsPerSec: 100,   // puntos por segundo real de juego, como máximo
    bonusAllowance: 5100,   // margen fijo para bonus de misión (1500 + 180 s × 20)
    maxScore: 60000,        // tope absoluto
    timeMarginSec: 5,       // tolerancia entre reloj del servidor y tiempo informado
    minRunSec: 5,           // una pasada más corta que esto no cuenta
    maxRunAgeMin: 60,       // una pasada abierta hace más de esto vence
    maxGameSec: 90          // tope del reloj del juego
  },
  lowStockThreshold: 200,
  minAge: 13,
  mail: {
    provider: 'none',
    from: 'Vans Argentina <no-reply@vans.com.ar>',
    replyTo: '',
    subject: { es: 'Tu cupón Vans Spot: {beneficio}', en: 'Your Vans Spot coupon: {beneficio}' },
    body: {
      es: 'Hola {nombre}:\n\n¡Bien ahí! En Vans Spot desbloqueaste: {beneficio}.\n\nTu código es: {codigo}\n\nUsalo en {sitio} antes de que termine la campaña. Es personal y se usa una sola vez.\n\nVans · Off The Wall',
      en: 'Hi {nombre},\n\nNice! In Vans Spot you unlocked: {beneficio}.\n\nYour code: {codigo}\n\nUse it at {sitio} before the campaign ends. It is personal and single-use.\n\nVans · Off The Wall'
    },
    smtp: { host: '', port: 587, secure: false, user: '', pass: '' },
    webhook: { url: '', headerName: 'X-Webhook-Secret', secret: '' },
    api: { url: '', headerName: 'X-Trx-Api-Key', prefix: '', key: '', body: '' }
  }
};

const SEED_COUNTRIES = [
  { id: 'ar', es: 'Argentina', en: 'Argentina', site: 'www.vans.com.ar', url: 'https://www.vans.com.ar/', active: 1, sort: 1 },
  { id: 'uy', es: 'Uruguay', en: 'Uruguay', site: '', url: '', active: 0, sort: 2 },
  { id: 'mx', es: 'México', en: 'Mexico', site: '', url: '', active: 0, sort: 3 },
  { id: 'us', es: 'Estados Unidos', en: 'United States', site: 'www.vans.com', url: 'https://www.vans.com/', active: 0, sort: 4 }
];
const SEED_BENEFITS = [
  { tier: 1, es: 'Envío gratis', en: 'Free shipping', des: 'Envío gratis en tu próxima compra online.', den: 'Free shipping on your next online order.', points: 2000 },
  { tier: 2, es: '5% OFF pagando con transferencia', en: '5% OFF paying by bank transfer', des: '5% de descuento extra si pagás con transferencia.', den: 'Extra 5% off when you pay by bank transfer.', points: 4000 },
  { tier: 3, es: '10% OFF en toda la compra', en: '10% OFF your whole order', des: '10% de descuento en toda tu compra online.', den: '10% off your whole online order.', points: 6000 }
];

function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  for (const k of Object.keys(over)) {
    if (base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k])) out[k] = merge(base[k], over[k]);
    else out[k] = over[k];
  }
  return out;
}

function open(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'vans-spot.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS countries (
      id TEXT PRIMARY KEY, name_es TEXT NOT NULL, name_en TEXT NOT NULL,
      site TEXT NOT NULL DEFAULT '', store_url TEXT NOT NULL DEFAULT '',
      active INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS benefits (
      country TEXT NOT NULL REFERENCES countries(id), tier INTEGER NOT NULL,
      name_es TEXT NOT NULL, name_en TEXT NOT NULL, desc_es TEXT NOT NULL DEFAULT '', desc_en TEXT NOT NULL DEFAULT '',
      points INTEGER NOT NULL, link TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (country, tier));
    CREATE TABLE IF NOT EXISTS codes (
      id INTEGER PRIMARY KEY, country TEXT NOT NULL, tier INTEGER NOT NULL, code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'free', email TEXT, assigned_at TEXT, run_id TEXT,
      imported_at TEXT NOT NULL, batch TEXT);
    CREATE INDEX IF NOT EXISTS ix_codes_pick ON codes(country, tier, status, id);
    CREATE INDEX IF NOT EXISTS ix_codes_email ON codes(email);
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, age INTEGER, lang TEXT,
      consent INTEGER NOT NULL, consent_at TEXT, marketing_opt_in INTEGER NOT NULL DEFAULT 0,
      country TEXT, track TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, email TEXT NOT NULL, country TEXT NOT NULL, level_id TEXT, vehicle TEXT,
      started_at INTEGER NOT NULL, ended_at INTEGER, status TEXT NOT NULL DEFAULT 'started',
      score INTEGER, time REAL, completed INTEGER, stats TEXT, eligible TEXT, reject_reason TEXT, token_hash TEXT);
    CREATE TABLE IF NOT EXISTS lead_tokens (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ix_lead_tokens_email ON lead_tokens(email);
    CREATE INDEX IF NOT EXISTS ix_runs_email ON runs(email);
    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY, campaign_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT, country TEXT NOT NULL,
      tier INTEGER NOT NULL, code_id INTEGER NOT NULL REFERENCES codes(id), run_id TEXT, score INTEGER,
      track TEXT, created_at TEXT NOT NULL, email_sent INTEGER NOT NULL DEFAULT 0, token_hash TEXT, resent_at TEXT,
      UNIQUE (campaign_id, email));
    CREATE INDEX IF NOT EXISTS ix_claims_created ON claims(created_at);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ip TEXT);
  `);

  // columnas nuevas (bases creadas con versiones anteriores): el beneficio queda copiado en el cupón y el mail se reintenta
  const cols = new Set(db.prepare('PRAGMA table_info(claims)').all().map(c => c.name));
  for (const [n, t] of [['benefit_es', 'TEXT'], ['benefit_en', 'TEXT'], ['desc_es', 'TEXT'], ['desc_en', 'TEXT'], ['link', 'TEXT'], ['mail_tries', 'INTEGER NOT NULL DEFAULT 0'], ['mail_error', 'TEXT'], ['mail_next', 'TEXT']])
    if (!cols.has(n)) db.exec('ALTER TABLE claims ADD COLUMN ' + n + ' ' + t);
  // ficha del jugador (v2.5): con qué jugó, cómo armó su avatar y si vio el cupón
  const lcols = new Set(db.prepare('PRAGMA table_info(leads)').all().map(c => c.name));
  for (const [n, t] of [['vehicle', 'TEXT'], ['avatar_gender', 'TEXT'], ['avatar_sole', 'TEXT'], ['avatar_shoe', 'TEXT'], ['avatar_rider', 'TEXT'],
    ['games', 'INTEGER NOT NULL DEFAULT 0'], ['last_played_at', 'TEXT'], ['best_score', 'INTEGER'], ['coupon_code', 'TEXT'], ['coupon_shown_at', 'TEXT']])
    if (!lcols.has(n)) db.exec('ALTER TABLE leads ADD COLUMN ' + n + ' ' + t);

  const insC = db.prepare('INSERT OR IGNORE INTO countries (id,name_es,name_en,site,store_url,active,sort) VALUES (?,?,?,?,?,?,?)');
  const insB = db.prepare('INSERT OR IGNORE INTO benefits (country,tier,name_es,name_en,desc_es,desc_en,points,link,active) VALUES (?,?,?,?,?,?,?,?,1)');
  for (const c of SEED_COUNTRIES) {
    insC.run(c.id, c.es, c.en, c.site, c.url, c.active, c.sort);
    for (const b of SEED_BENEFITS) insB.run(c.id, b.tier, b.es, b.en, b.des, b.den, b.points, c.url);
  }

  const now = () => new Date().toISOString();
  const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');
  const st = {
    getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
    setSetting: db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
    audit: db.prepare('INSERT INTO audit (at,actor,action,detail) VALUES (?,?,?,?)')
  };

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { try { db.exec('ROLLBACK'); } catch (_) { /* nada */ } throw e; }
  }

  function settings() {
    const out = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      const row = st.getSetting.get(k);
      let v = null;
      if (row) { try { v = JSON.parse(row.value); } catch (_) { v = null; } }
      out[k] = v === null ? DEFAULT_SETTINGS[k] : merge(DEFAULT_SETTINGS[k], v);
    }
    return out;
  }
  function saveSetting(key, value) {
    if (!(key in DEFAULT_SETTINGS)) throw new Error('setting desconocido');
    st.setSetting.run(key, JSON.stringify(value));
  }
  function audit(actor, action, detail) {
    st.audit.run(now(), actor, action, detail ? JSON.stringify(detail) : null);
  }

  /* ---------- países y beneficios ---------- */
  function countries() {
    const cs = db.prepare('SELECT * FROM countries ORDER BY sort, id').all();
    const bs = db.prepare('SELECT * FROM benefits ORDER BY country, tier').all();
    return cs.map(c => ({
      id: c.id, name: { es: c.name_es, en: c.name_en }, site: c.site, storeUrl: c.store_url, active: !!c.active,
      benefits: bs.filter(b => b.country === c.id).map(b => ({
        tier: b.tier, name: { es: b.name_es, en: b.name_en }, description: { es: b.desc_es, en: b.desc_en },
        points: b.points, link: b.link, active: !!b.active
      }))
    }));
  }
  function country(id) { return countries().find(c => c.id === id) || null; }
  function saveCountry(c) {
    tx(() => {
      db.prepare('UPDATE countries SET name_es=?, name_en=?, site=?, store_url=?, active=? WHERE id=?')
        .run(c.name.es, c.name.en, c.site, c.storeUrl, c.active ? 1 : 0, c.id);
      const up = db.prepare(`INSERT INTO benefits (country,tier,name_es,name_en,desc_es,desc_en,points,link,active) VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(country,tier) DO UPDATE SET name_es=excluded.name_es, name_en=excluded.name_en, desc_es=excluded.desc_es,
        desc_en=excluded.desc_en, points=excluded.points, link=excluded.link, active=excluded.active`);
      for (const b of c.benefits) up.run(c.id, b.tier, b.name.es, b.name.en, b.description.es, b.description.en, b.points, b.link, b.active ? 1 : 0);
    });
  }

  /* ---------- códigos ---------- */
  function importCodes(countryId, tier, codes, batch) {
    const ins = db.prepare('INSERT OR IGNORE INTO codes (country,tier,code,status,imported_at,batch) VALUES (?,?,?,\'free\',?,?)');
    const at = now();
    return tx(() => {
      let imported = 0, duplicated = 0;
      for (const code of codes) {
        const r = ins.run(countryId, tier, code, at, batch);
        if (r.changes) imported++; else duplicated++;
      }
      return { imported, duplicated };
    });
  }
  function deleteFreeCodes(countryId, tier) {
    return db.prepare('DELETE FROM codes WHERE country=? AND tier=? AND status=\'free\'').run(countryId, tier).changes;
  }
  function stock() {
    const rows = db.prepare('SELECT country, tier, status, COUNT(*) n FROM codes GROUP BY country, tier, status').all();
    const map = {};
    for (const r of rows) {
      const k = r.country + ':' + r.tier;
      map[k] = map[k] || { country: r.country, tier: r.tier, free: 0, assigned: 0 };
      if (r.status === 'free') map[k].free = r.n; else map[k].assigned += r.n;
    }
    return map;
  }
  function freeCount(countryId, tier) {
    return db.prepare('SELECT COUNT(*) n FROM codes WHERE country=? AND tier=? AND status=\'free\'').get(countryId, tier).n;
  }

  /* ---------- leads ---------- */
  function upsertLead(l) {
    const at = now();
    const prev = db.prepare('SELECT id, created_at FROM leads WHERE email = ?').get(l.email);
    const id = prev ? prev.id : 'ld_' + crypto.randomBytes(9).toString('base64url');
    db.prepare(`INSERT INTO leads (id,email,name,age,lang,consent,consent_at,marketing_opt_in,country,track,created_at,updated_at)
      VALUES (?,?,?,?,?,1,?,?,?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET name=excluded.name, age=excluded.age, lang=excluded.lang, consent=1,
        consent_at=excluded.consent_at, marketing_opt_in=excluded.marketing_opt_in, country=COALESCE(excluded.country, leads.country),
        track=excluded.track, updated_at=excluded.updated_at`)
      .run(id, l.email, l.name, l.age, l.lang, at, l.marketingOptIn ? 1 : 0, l.country, JSON.stringify(l.track || {}), prev ? prev.created_at : at, at);
    return { id, created: !prev };
  }
  /* Cada alta de lead entrega un token de dispositivo: sin él no se puede jugar con ese email ni ver el código completo. */
  function issueLeadToken(email) {
    const token = crypto.randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO lead_tokens (token_hash,email,created_at) VALUES (?,?,?)').run(hashToken(token), email, now());
    return token;
  }
  function tokenMatches(email, token) {
    if (!token || typeof token !== 'string' || token.length > 100) return null;
    const h = hashToken(token);
    const row = db.prepare('SELECT email FROM lead_tokens WHERE token_hash=?').get(h);
    return row && row.email === email ? h : null;
  }
  function leadPlayed(email, p) {
    db.prepare(`UPDATE leads SET vehicle=?, avatar_gender=?, avatar_sole=?, avatar_shoe=?, avatar_rider=?, games=games+1, last_played_at=? WHERE email=?`)
      .run(p.vehicle, p.gender, p.sole, p.shoe, p.rider, new Date().toISOString(), email);
  }
  function leadFinished(email, score, couponCode) {
    db.prepare(`UPDATE leads SET best_score=MAX(COALESCE(best_score,0),?), coupon_code=COALESCE(coupon_code,?), coupon_shown_at=COALESCE(coupon_shown_at,?) WHERE email=?`)
      .run(score, couponCode || null, couponCode ? new Date().toISOString() : null, email);
  }
  function leadByEmail(email) { return db.prepare('SELECT * FROM leads WHERE email = ?').get(email) || null; }

  /* ---------- pasadas ---------- */
  function createRun(r) {
    const id = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO runs (id,email,country,level_id,vehicle,started_at,token_hash) VALUES (?,?,?,?,?,?,?)')
      .run(id, r.email, r.country, r.levelId, r.vehicle, r.startedAt, r.tokenHash);
    return id;
  }
  function getRun(id) { return db.prepare('SELECT * FROM runs WHERE id = ?').get(id) || null; }
  /* Cierra la pasada una sola vez: el UPDATE sólo aplica si sigue 'started'. */
  function endRun(id, data) {
    return db.prepare(`UPDATE runs SET ended_at=?, status=?, score=?, time=?, completed=?, stats=?, eligible=?, reject_reason=?
      WHERE id=? AND status='started'`)
      .run(data.endedAt, data.status, data.score, data.time, data.completed ? 1 : 0, JSON.stringify(data.stats || {}),
        JSON.stringify(data.eligible || []), data.rejectReason || null, id).changes === 1;
  }

  /* ---------- asignación de cupones ---------- */
  function claimFor(campaignId, email) {
    return db.prepare(`SELECT cl.*, c.code FROM claims cl JOIN codes c ON c.id = cl.code_id WHERE cl.campaign_id=? AND cl.email=?`).get(campaignId, email) || null;
  }
  /* Asignación atómica: o devuelve el cupón que ya tenía el email, o toma un código libre y lo marca. */
  function assign({ campaignId, email, name, countryId, tier, runId, score, track, tokenHash, benefit }) {
    return tx(() => {
      const existing = claimFor(campaignId, email);
      if (existing) return { existing: true, claim: existing };
      const pick = db.prepare('SELECT id, code FROM codes WHERE country=? AND tier=? AND status=\'free\' ORDER BY id LIMIT 1').get(countryId, tier);
      if (!pick) return { outOfStock: true };
      const at = now();
      const ch = db.prepare('UPDATE codes SET status=\'assigned\', email=?, assigned_at=?, run_id=? WHERE id=? AND status=\'free\'').run(email, at, runId, pick.id).changes;
      if (ch !== 1) throw new Error('carrera al asignar');
      const bf = benefit || {}, nm = bf.name || {}, ds = bf.description || {};
      db.prepare('INSERT INTO claims (campaign_id,email,name,country,tier,code_id,run_id,score,track,created_at,token_hash,benefit_es,benefit_en,desc_es,desc_en,link) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(campaignId, email, name, countryId, tier, pick.id, runId, score, track || '{}', at, tokenHash || null, nm.es || null, nm.en || null, ds.es || null, ds.en || null, bf.link || null);
      return { existing: false, claim: claimFor(campaignId, email) };
    });
  }
  function markEmailSent(claimId) { db.prepare('UPDATE claims SET email_sent=1, mail_error=NULL, mail_next=NULL WHERE id=?').run(claimId); }
  function claimById(id) { return db.prepare('SELECT cl.*, c.code FROM claims cl JOIN codes c ON c.id = cl.code_id WHERE cl.id=?').get(id) || null; }
  /* Mail fallido: se reintenta a los 1, 5, 15, 60 y 240 minutos. */
  const MAIL_WAIT = [1, 5, 15, 60, 240];
  function markEmailFailed(claimId, error) {
    const c = claimById(claimId); if (!c || c.email_sent) return;
    const n = c.mail_tries + 1, w = MAIL_WAIT[n - 1];
    db.prepare('UPDATE claims SET mail_tries=?, mail_error=?, mail_next=? WHERE id=?').run(n, String(error || '').slice(0, 300), w ? new Date(Date.now() + w * 60000).toISOString() : null, claimId);
  }
  function mailDue(limit) { return db.prepare('SELECT cl.*, c.code FROM claims cl JOIN codes c ON c.id = cl.code_id WHERE cl.email_sent=0 AND cl.mail_next IS NOT NULL AND cl.mail_next<=? ORDER BY cl.mail_next LIMIT ?').all(now(), limit); }
  function mailPending() { return db.prepare('SELECT COUNT(*) n FROM claims WHERE email_sent=0').get().n; }
  /* Reenvío del mail a un cupón ya entregado: como mucho uno cada 10 minutos. */
  function takeResendSlot(claimId) {
    const limit = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    return db.prepare('UPDATE claims SET resent_at=? WHERE id=? AND (resent_at IS NULL OR resent_at < ?)').run(now(), claimId, limit).changes === 1;
  }

  function listClaims({ q, limit, offset }) {
    const like = '%' + String(q || '').toLowerCase().replace(/[%_\\]/g, m => '\\' + m) + '%';
    return db.prepare(`SELECT cl.id, cl.campaign_id, cl.email, cl.name, cl.country, cl.tier, c.code, cl.created_at, cl.score, cl.track, cl.run_id, cl.email_sent, cl.mail_tries, cl.mail_error, cl.mail_next, cl.benefit_es
      FROM claims cl JOIN codes c ON c.id = cl.code_id WHERE cl.email LIKE ? ESCAPE '\\' ORDER BY cl.id DESC LIMIT ? OFFSET ?`).all(like, limit, offset);
  }
  function listLeads({ q, limit, offset }) {
    const like = '%' + String(q || '').toLowerCase().replace(/[%_\\]/g, m => '\\' + m) + '%';
    return db.prepare(`SELECT * FROM leads WHERE email LIKE ? ESCAPE '\\' OR lower(name) LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(like, like, limit, offset);
  }
  function summary() {
    const one = sql => db.prepare(sql).get().n;
    return {
      leads: one('SELECT COUNT(*) n FROM leads'),
      runs: one('SELECT COUNT(*) n FROM runs'),
      claims: one('SELECT COUNT(*) n FROM claims'),
      freeCodes: one('SELECT COUNT(*) n FROM codes WHERE status=\'free\''),
      rejectedRuns: one('SELECT COUNT(*) n FROM runs WHERE status=\'rejected\'')
    };
  }
  function recentAudit(limit) { return db.prepare('SELECT at, actor, action, detail FROM audit ORDER BY id DESC LIMIT ?').all(limit); }

  /* ---------- sesiones de admin ---------- */
  function createSession(ip, ttlMs) {
    const token = crypto.randomBytes(32).toString('base64url');
    const t = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(t);
    db.prepare('INSERT INTO sessions (token_hash,created_at,expires_at,ip) VALUES (?,?,?,?)').run(hashToken(token), t, t + ttlMs, ip);
    return token;
  }
  /* Válida si no venció y se creó después del último cambio de clave. */
  function checkSession(token, notBefore) {
    if (!token || typeof token !== 'string' || token.length > 100) return false;
    const row = db.prepare('SELECT created_at, expires_at FROM sessions WHERE token_hash=?').get(hashToken(token));
    return !!row && row.expires_at > Date.now() && row.created_at >= (notBefore || 0);
  }
  function dropSession(token) { if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hashToken(token)); }
  function dropAllSessions() { db.prepare('DELETE FROM sessions').run(); }

  return {
    raw: db, TIERS, settings, saveSetting, audit, countries, country, saveCountry,
    importCodes, deleteFreeCodes, stock, freeCount,
    upsertLead, leadByEmail, leadPlayed, leadFinished, issueLeadToken, tokenMatches, takeResendSlot, createRun, getRun, endRun,
    claimFor, claimById, assign, markEmailSent, markEmailFailed, mailDue, mailPending, listClaims, listLeads, summary, recentAudit,
    createSession, checkSession, dropSession, dropAllSessions,
    close: () => db.close()
  };
}

module.exports = { open, DEFAULT_SETTINGS, TIERS, merge };
