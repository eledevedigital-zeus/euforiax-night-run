'use strict';
/* Prueba de punta a punta del servidor de EFX Night Run. Uso: node server/test.cjs
   Levanta el servidor en un puerto al azar con una carpeta de datos temporal y la borra al final. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { start, toCsv } = require('./server.cjs');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; } else { failed++; console.error('  FALLA: ' + msg); }
}

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'efx-night-run-test-'));
  const srv = await start({ port: 0, host: '127.0.0.1', dataDir, quiet: true, trustProxy: true });
  const base = srv.url;

  async function call(method, p, { body, ip = '10.0.0.1', headers = {}, raw } = {}) {
    const h = Object.assign({ 'X-Forwarded-For': ip }, headers);
    if (body !== undefined && !raw) h['Content-Type'] = h['Content-Type'] || 'application/json';
    const res = await fetch(base + p, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* no es JSON */ }
    return { status: res.status, json, text, headers: res.headers };
  }

  try {
    /* ---------- archivos y cabeceras ---------- */
    const idx = await call('GET', '/');
    ok(idx.status === 200 && /<canvas id="scene"/.test(idx.text), 'sirve index.html');
    ok(/EuforiaX/.test(idx.text) && !/Vans/i.test(idx.text), 'index.html es de EuforiaX y no menciona Vans');
    ok(/script-src 'self'/.test(idx.headers.get('content-security-policy') || ''), 'CSP en el juego');
    ok(idx.headers.get('x-content-type-options') === 'nosniff', 'nosniff');
    ok(!!idx.headers.get('referrer-policy'), 'Referrer-Policy');
    for (const p of ['/data/efx-night-run.db', '/DATA/efx-night-run.db', '/data./x', '/server/db.cjs', '/server/server.cjs', '/docs/SPEC-EFX.md',
      '/%2e%2e/%2e%2e/Windows/win.ini', '/..%5c..%5cwindows/win.ini', '/admin/', '/admin/index.html', '/.git/config', '/js/../data/efx-night-run.db']) {
      const r = await call('GET', p);
      ok(r.status === 404 || r.status === 400, 'no sirve ' + p + ' (dio ' + r.status + ')');
    }
    const rawGet = p => new Promise(res => {
      const q = http.request({ host: '127.0.0.1', port: srv.port, path: p, method: 'GET' }, s => { let b = ''; s.on('data', c => b += c); s.on('end', () => res({ status: s.statusCode, body: b })); });
      q.on('error', () => res({ status: 0, body: '' })); q.end();
    });
    for (const p of ['/../data/efx-night-run.db', '/%2e%2e/data/efx-night-run.db', '/js/%2e%2e/data/efx-night-run.db', '/..\\data\\x', '/data%00.js', '/Data/efx-night-run.db', '/server/%2e%2e/server/db.cjs']) {
      const r = await rawGet(p);
      ok(r.status === 404 || r.status === 400, 'ruta cruda bloqueada ' + p + ' (dio ' + r.status + ')');
      ok(!/SQLite format|DatabaseSync/.test(r.body), 'sin fuga en ' + p);
    }
    const post = await call('POST', '/index.html', { body: {} });
    ok(post.status === 405, 'POST a archivo = 405');
    let r = await call('GET', '/api/admin/summary');
    ok(r.status === 404, 'no hay API de administración');

    /* ---------- config pública ---------- */
    r = await call('GET', '/api/config');
    ok(r.status === 200 && r.json.campaign.active === true && r.json.minAge === 18, 'config: campaña activa y edad mínima 18');
    ok(r.json.coupon && r.json.coupon.discount === '15%' && r.json.coupon.minPurchase === '$50.000' && r.json.coupon.site === 'euforiax.com.ar', 'config trae los datos del cupón');
    ok(!/EFX15/.test(r.text), 'config no publica el código del cupón');

    /* ---------- lead ---------- */
    const L = { name: 'Ana Test', email: 'Ana@Example.com', age: 25, lang: 'es', consent: true, marketingOptIn: true, track: { utm_source: 'ig', sucursal: 'Palermo', otro: 'x' } };
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { consent: false }) });
    ok(r.status === 400 && r.json.error === 'consent_required', 'sin consentimiento = 400');
    for (const age of [9, 13, 17]) {
      r = await call('POST', '/api/lead', { body: Object.assign({}, L, { age }) });
      ok(r.status === 403 && r.json.error === 'underage', 'edad ' + age + ' = 403 underage');
    }
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { age: 18 }) });
    ok(r.status === 200, 'edad 18 entra');
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { age: 'abc' }) });
    ok(r.status === 400 && r.json.error === 'invalid_age', 'edad no numérica = 400');
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { email: 'no-es-mail' }) });
    ok(r.status === 400 && r.json.error === 'invalid_email', 'email inválido = 400');
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { name: 'Ana' }) });
    ok(r.status === 400 && r.json.error === 'invalid_name', 'sin apellido = 400');
    r = await call('POST', '/api/lead', { raw: JSON.stringify(L), headers: { 'Content-Type': 'text/plain' } });
    ok(r.status === 415, 'Content-Type no JSON = 415');
    r = await call('POST', '/api/lead', { raw: JSON.stringify(Object.assign({}, L, { name: 'x'.repeat(20000) })), headers: { 'Content-Type': 'application/json' } });
    ok(r.status === 413, 'cuerpo grande = 413');
    r = await call('POST', '/api/lead', { raw: '{malo', headers: { 'Content-Type': 'application/json' } });
    ok(r.status === 400 && r.json.error === 'bad_json', 'JSON roto = 400');
    r = await call('POST', '/api/lead', { body: L });
    ok(r.status === 200 && r.json.leadToken && r.json.leadId, 'lead ok');
    const tokA = r.json.leadToken;
    const lead = srv.db.leadByEmail('ana@example.com');
    ok(lead && lead.age === 25 && lead.marketing_opt_in === 1 && lead.name === 'Ana Test', 'lead guardado');
    ok(JSON.parse(lead.track).sucursal === 'Palermo' && !('otro' in JSON.parse(lead.track)), 'solo se guardan las claves de origen conocidas');

    /* ---------- pasada ---------- */
    const CH = { body: 'curvy', skin: 2, style: 'gatubela', accent: '#ff2bd6', hair: { style: 'long', color: '#111111' } };
    const startRun = (email, tok, ip, character) => call('POST', '/api/run/start', { body: { email, levelId: 'efx-night', character: character === undefined ? CH : character }, ip, headers: tok ? { 'X-VS-Lead': tok } : {} });
    r = await startRun('ana@example.com', null);
    ok(r.status === 403 && r.json.error === 'lead_token_invalid', 'run/start sin token = 403');
    r = await startRun('nadie@example.com', tokA);
    ok(r.status === 404 && r.json.error === 'lead_not_found', 'run/start de email sin lead = 404');
    r = await startRun('ana@example.com', tokA, '10.0.0.1', { body: 'martian' });
    ok(r.status === 400 && r.json.error === 'invalid_character', 'cuerpo inválido = 400');
    r = await startRun('ana@example.com', tokA, '10.0.0.1', { style: 'vans' });
    ok(r.status === 400 && r.json.error === 'invalid_character', 'estilo inválido = 400');
    r = await startRun('ana@example.com', tokA, '10.0.0.1', { accent: 'rojo' });
    ok(r.status === 400 && r.json.error === 'invalid_character', 'acento inválido = 400');
    r = await startRun('ana@example.com', tokA);
    ok(r.status === 200 && /^[a-f0-9]{32}$/.test(r.json.runId), 'run/start ok');
    const run1 = r.json.runId;
    const l2 = srv.db.leadByEmail('ana@example.com');
    ok(l2.char_body === 'curvy' && l2.char_skin === 2 && l2.char_style === 'gatubela' && l2.char_accent === '#ff2bd6' && l2.games === 1, 'el lead guarda el personaje (cuerpo, piel, estilo, acento)');
    ok(srv.db.getRun(run1).vehicle === 'foot', 'la pasada es a pie');

    const end = (runId, score, time, tok, extra) => call('POST', '/api/run/end', { body: Object.assign({ runId, score, time, completed: false, stats: { letters: 'EF' } }, extra || {}), headers: tok ? { 'X-VS-Lead': tok } : {} });
    r = await end(run1, 3000, 2, tokA);
    ok(r.status === 200 && r.json.rejected === true && r.json.reason === 'too_fast' && r.json.coupon === null, 'una pasada de menos de 5 s no cuenta (too_fast)');
    srv.db.saveSetting('antiCheat', { minRunSec: 0 }); // para las pruebas siguientes (sin esperar tiempo real)
    r = await startRun('ana@example.com', tokA);
    const run1b = r.json.runId;
    r = await end(run1b, 3000, 2, tokA, { email: 'otra@example.com' });
    ok(r.status === 403 && r.json.error === 'run_email_mismatch', 'run de otro email = 403');
    r = await end(run1b, 3000, 2, null);
    ok(r.status === 403 && r.json.error === 'lead_token_invalid', 'run/end sin token = 403');
    r = await end(run1b, 3000, 2, tokA);
    ok(r.status === 200 && !r.json.rejected && r.json.completed === false && r.json.coupon === null, 'sin completar EFX no hay cupón: ' + JSON.stringify(r.json));
    r = await end(run1b, 3000, 2, tokA);
    ok(r.status === 409 && r.json.error === 'run_already_ended', 'segundo run/end = 409');

    r = await startRun('ana@example.com', tokA);
    const run2 = r.json.runId;
    r = await end(run2, 5200, 3, tokA, { completed: true });
    ok(r.status === 200 && r.json.completed === true && r.json.coupon && r.json.coupon.code === 'EFX15' && r.json.coupon.discount === '15%' && r.json.coupon.minPurchase === '$50.000' && r.json.coupon.validUntil === '28/02/2027', 'completar EFX entrega el cupón EFX15: ' + JSON.stringify(r.json));
    const l3 = srv.db.leadByEmail('ana@example.com');
    ok(l3.coupon_code === 'EFX15' && l3.best_score === 5200 && l3.games === 3, 'el lead guarda cupón, mejor puntaje y partidas');

    // trampas
    const cheat = async (score, time, label, expect) => {
      const s = await startRun('ana@example.com', tokA);
      const e = await end(s.json.runId, score, time, tokA, { completed: true });
      ok(e.json.rejected === true && e.json.reason === expect && e.json.coupon === null, label + ': ' + JSON.stringify(e.json && e.json.reason));
    };
    await cheat(999999, 1, 'puntaje sobre el tope', 'score_cap');
    await cheat(20000, 1, 'demasiados puntos por segundo', 'score_rate');
    await cheat(3000, 120, 'tiempo informado mayor al real', 'time_mismatch');
    r = await call('POST', '/api/run/end', { body: { runId: 'f'.repeat(32), score: 1, time: 1 } });
    ok(r.status === 404, 'run inexistente = 404');
    r = await call('POST', '/api/run/end', { body: { runId: '../../x', score: 1, time: 1 } });
    ok(r.status === 400, 'runId mal formado = 400');

    // otro dispositivo (otro token) no puede cerrar la pasada de la primera
    r = await call('POST', '/api/lead', { body: L, ip: '10.0.0.9' });
    const tokA2 = r.json.leadToken;
    const sx = await startRun('ana@example.com', tokA);
    r = await end(sx.json.runId, 100, 1, tokA2);
    ok(r.status === 403 && r.json.error === 'lead_token_invalid', 'otro token no cierra una pasada ajena');

    /* ---------- CSV ---------- */
    const csv = toCsv(['a', 'b'], [['=cmd', 'x;y']]);
    ok(csv.includes("'=cmd") && csv.includes('"x;y"'), 'CSV evita fórmulas y escapa separadores');

    /* ---------- límites por IP ---------- */
    let limited = false;
    for (let i = 0; i < 620 && !limited; i++) { const x = await call('GET', '/api/config', { ip: '10.9.9.9' }); if (x.status === 429) limited = x.headers.get('retry-after') !== null; }
    ok(limited, 'límite por IP en /api/config con Retry-After');

    /* ---------- campaña cerrada ---------- */
    srv.db.saveSetting('campaign', { id: 'x', name: 'x', active: false, startsAt: null, endsAt: null });
    r = await call('GET', '/api/config', { ip: '10.8.8.8' });
    ok(r.json.campaign.active === false, 'campaña pausada en config');
    const s5 = await startRun('ana@example.com', tokA);
    r = await end(s5.json.runId, 3000, 3, tokA, { completed: true });
    ok(r.json.campaignActive === false && r.json.coupon === null, 'campaña pausada: sin cupón');
    // la edad mínima nunca baja de 18, aunque alguien la toque en la base
    srv.db.saveSetting('minAge', 13);
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { age: 15 }), ip: '10.8.8.9' });
    ok(r.status === 403 && r.json.error === 'underage', 'minAge no baja de 18 ni con ajuste en la base');
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log((failed ? 'FALLÓ' : 'OK') + ' — ' + passed + ' controles bien, ' + failed + ' mal');
  process.exitCode = failed ? 1 : 0;
}

main().catch(e => { console.error(e); process.exitCode = 1; });
