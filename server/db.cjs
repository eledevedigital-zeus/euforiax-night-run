'use strict';
/* EFX Night Run — base de datos (node:sqlite). Todo lo persistente vive en data/efx-night-run.db */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const MIN_AGE = 18; // juego solo para mayores de edad: el servidor nunca baja de este piso

const DEFAULT_SETTINGS = {
  campaign: { id: 'efx-night-run-2026', name: 'EFX Night Run', active: true, startsAt: null, endsAt: null },
  antiCheat: {
    maxPointsPerSec: 500,   // puntos por segundo real de juego, como máximo (baile ×2 cerca de boliche × combo ×4)
    bonusAllowance: 6000,   // margen fijo: letras (3 × 500) + EFX (1500 + segundos sobrantes × 25)
    maxScore: 60000,        // tope absoluto
    timeMarginSec: 5,       // tolerancia entre reloj del servidor y tiempo informado
    minRunSec: 5,           // una pasada más corta que esto no cuenta
    maxRunAgeMin: 60,       // una pasada abierta hace más de esto vence
    maxGameSec: 90          // tope del reloj del juego (60 s de misión + margen)
  },
  minAge: MIN_AGE
};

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
  const db = new DatabaseSync(path.join(dataDir, 'efx-night-run.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, age INTEGER, lang TEXT,
      consent INTEGER NOT NULL, consent_at TEXT, marketing_opt_in INTEGER NOT NULL DEFAULT 0,
      track TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      char_body TEXT, char_skin INTEGER, char_style TEXT, char_accent TEXT,
      games INTEGER NOT NULL DEFAULT 0, last_played_at TEXT, best_score INTEGER, coupon_code TEXT, coupon_shown_at TEXT);
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, email TEXT NOT NULL, level_id TEXT, vehicle TEXT NOT NULL DEFAULT 'foot',
      started_at INTEGER NOT NULL, ended_at INTEGER, status TEXT NOT NULL DEFAULT 'started',
      score INTEGER, time REAL, completed INTEGER, stats TEXT, reject_reason TEXT, token_hash TEXT);
    CREATE INDEX IF NOT EXISTS ix_runs_email ON runs(email);
    CREATE TABLE IF NOT EXISTS lead_tokens (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ix_lead_tokens_email ON lead_tokens(email);
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT);
  `);

  const now = () => new Date().toISOString();
  const hashToken = t => crypto.createHash('sha256').update(t).digest('hex');
  const st = {
    getSetting: db.prepare('SELECT value FROM settings WHERE key = ?'),
    setSetting: db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
    audit: db.prepare('INSERT INTO audit (at,actor,action,detail) VALUES (?,?,?,?)')
  };

  function settings() {
    const out = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) {
      const row = st.getSetting.get(k);
      let v = null;
      if (row) { try { v = JSON.parse(row.value); } catch (_) { v = null; } }
      out[k] = v === null ? DEFAULT_SETTINGS[k] : merge(DEFAULT_SETTINGS[k], v);
    }
    out.minAge = Math.max(MIN_AGE, Number(out.minAge) || MIN_AGE);
    return out;
  }
  function saveSetting(key, value) {
    if (!(key in DEFAULT_SETTINGS)) throw new Error('setting desconocido');
    st.setSetting.run(key, JSON.stringify(value));
  }
  function audit(actor, action, detail) {
    st.audit.run(now(), actor, action, detail ? JSON.stringify(detail) : null);
  }

  /* ---------- leads ---------- */
  function upsertLead(l) {
    const at = now();
    const prev = db.prepare('SELECT id, created_at FROM leads WHERE email = ?').get(l.email);
    const id = prev ? prev.id : 'ld_' + crypto.randomBytes(9).toString('base64url');
    db.prepare(`INSERT INTO leads (id,email,name,age,lang,consent,consent_at,marketing_opt_in,track,created_at,updated_at)
      VALUES (?,?,?,?,?,1,?,?,?,?,?)
      ON CONFLICT(email) DO UPDATE SET name=excluded.name, age=excluded.age, lang=excluded.lang, consent=1,
        consent_at=excluded.consent_at, marketing_opt_in=excluded.marketing_opt_in,
        track=excluded.track, updated_at=excluded.updated_at`)
      .run(id, l.email, l.name, l.age, l.lang, at, l.marketingOptIn ? 1 : 0, JSON.stringify(l.track || {}), prev ? prev.created_at : at, at);
    return { id, created: !prev };
  }
  /* Cada alta de lead entrega un token de dispositivo: sin él no se puede jugar con ese email. */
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
  /* con qué personaje jugó: cuerpo, tono de piel, estilo y color de acento */
  function leadPlayed(email, p) {
    db.prepare('UPDATE leads SET char_body=?, char_skin=?, char_style=?, char_accent=?, games=games+1, last_played_at=? WHERE email=?')
      .run(p.body, p.skin, p.style, p.accent, now(), email);
  }
  function leadFinished(email, score, couponCode) {
    db.prepare('UPDATE leads SET best_score=MAX(COALESCE(best_score,0),?), coupon_code=COALESCE(coupon_code,?), coupon_shown_at=COALESCE(coupon_shown_at,?) WHERE email=?')
      .run(score, couponCode || null, couponCode ? now() : null, email);
  }
  function leadByEmail(email) { return db.prepare('SELECT * FROM leads WHERE email = ?').get(email) || null; }
  function listLeads() { return db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all(); }

  /* ---------- pasadas ---------- */
  function createRun(r) {
    const id = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO runs (id,email,level_id,vehicle,started_at,token_hash) VALUES (?,?,?,?,?,?)')
      .run(id, r.email, r.levelId, r.vehicle || 'foot', r.startedAt, r.tokenHash);
    return id;
  }
  function getRun(id) { return db.prepare('SELECT * FROM runs WHERE id = ?').get(id) || null; }
  /* Cierra la pasada una sola vez: el UPDATE sólo aplica si sigue 'started'. */
  function endRun(id, data) {
    return db.prepare(`UPDATE runs SET ended_at=?, status=?, score=?, time=?, completed=?, stats=?, reject_reason=?
      WHERE id=? AND status='started'`)
      .run(data.endedAt, data.status, data.score, data.time, data.completed ? 1 : 0, JSON.stringify(data.stats || {}), data.rejectReason || null, id).changes === 1;
  }

  function summary() {
    const one = sql => db.prepare(sql).get().n;
    return {
      leads: one('SELECT COUNT(*) n FROM leads'),
      runs: one('SELECT COUNT(*) n FROM runs'),
      completedRuns: one("SELECT COUNT(*) n FROM runs WHERE completed=1 AND status='ended'"),
      rejectedRuns: one("SELECT COUNT(*) n FROM runs WHERE status='rejected'")
    };
  }
  function recentAudit(limit) { return db.prepare('SELECT at, actor, action, detail FROM audit ORDER BY id DESC LIMIT ?').all(limit); }

  return {
    raw: db, settings, saveSetting, audit,
    upsertLead, leadByEmail, listLeads, leadPlayed, leadFinished, issueLeadToken, tokenMatches,
    createRun, getRun, endRun, summary, recentAudit,
    close: () => db.close()
  };
}

module.exports = { open, DEFAULT_SETTINGS, MIN_AGE, merge };
