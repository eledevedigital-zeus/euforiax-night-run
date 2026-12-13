'use strict';
/* Exporta los leads (y su personaje) a CSV, aunque el servidor esté andando.
   Uso: node server/export-leads.cjs [archivo.csv]   (por defecto data/leads-AAAA-MM-DD.csv) */
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { toCsv } = require('./server.cjs');

const dataDir = path.resolve(process.env.VS_DATA_DIR || path.join(__dirname, '..', 'data'));
const src = path.join(dataDir, 'efx-night-run.db');
if (!fs.existsSync(src)) { console.error('No encontré la base en ' + src); process.exit(1); }
const out = path.resolve(process.argv[2] || path.join(dataDir, 'leads-' + new Date().toISOString().slice(0, 10) + '.csv'));
const db = new DatabaseSync(src, { readOnly: true });
const trackOf = s => { try { return JSON.parse(s || '{}') || {}; } catch (_) { return {}; } };
const rows = db.prepare('SELECT * FROM leads ORDER BY created_at DESC').all().map(r => { const t = trackOf(r.track); return [
  r.email, r.name, r.age, r.lang, r.marketing_opt_in ? 'si' : 'no', r.consent_at, r.created_at,
  r.char_body, r.char_skin, r.char_style, r.char_accent, r.games, r.best_score, r.coupon_code, r.last_played_at,
  t.utm_source, t.utm_medium, t.utm_campaign, t.utm_content, t.sucursal, t.src, t.ref]; });
fs.writeFileSync(out, toCsv(['email', 'nombre', 'edad', 'idioma', 'acepta_novedades', 'consentimiento', 'alta', 'cuerpo', 'piel', 'estilo', 'acento', 'partidas', 'mejor_puntaje', 'cupon', 'ultima_partida',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'sucursal', 'src', 'ref'], rows));
db.close();
console.log(rows.length + ' leads exportados a ' + out);
