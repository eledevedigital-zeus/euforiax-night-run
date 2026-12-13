'use strict';
/* Prueba de punta a punta del servidor. Uso: node server/test.cjs
   Levanta el servidor en un puerto al azar con una carpeta de datos temporal y la borra al final. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const auth = require('./auth.cjs');
const { start, parseCodes } = require('./server.cjs');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; } else { failed++; console.error('  FALLA: ' + msg); }
}
const bodies = []; // todo lo que devolvió el servidor, para revisar que no se filtren códigos libres

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vans-spot-test-'));
  const PASSWORD = 'clave-de-prueba-123';
  auth.setPassword(dataDir, PASSWORD);
  const srv = await start({ port: 0, host: '127.0.0.1', dataDir, quiet: true, trustProxy: true, admin: true });
  const base = srv.url;
  const ORIGIN = 'http://127.0.0.1:' + srv.port;

  async function call(method, p, { body, ip = '10.0.0.1', headers = {}, raw } = {}) {
    const h = Object.assign({ 'X-Forwarded-For': ip }, headers);
    if (body !== undefined && !raw) h['Content-Type'] = h['Content-Type'] || 'application/json';
    const res = await fetch(base + p, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const text = await res.text();
    bodies.push(text);
    let json = null;
    try { json = JSON.parse(text); } catch (_) { /* no es JSON */ }
    return { status: res.status, json, text, headers: res.headers };
  }
  let cookie = '';
  const admin = (method, p, body, extra = {}) => call(method, p, { body, ip: '10.0.0.1', headers: Object.assign({ Cookie: cookie, 'X-VS-Admin': '1', Origin: ORIGIN }, extra) });

  try {
    /* ---------- archivos y cabeceras ---------- */
    const idx = await call('GET', '/');
    ok(idx.status === 200 && /<canvas id="scene"/.test(idx.text), 'sirve index.html');
    ok(/script-src 'self'/.test(idx.headers.get('content-security-policy') || ''), 'CSP en el juego');
    ok(idx.headers.get('x-content-type-options') === 'nosniff', 'nosniff');
    ok(!!idx.headers.get('referrer-policy'), 'Referrer-Policy');
    for (const p of ['/data/vans-spot.db', '/data/config.json', '/DATA/config.json', '/data./config.json', '/server/db.cjs', '/server/server.cjs',
      '/docs/SPEC.md', '/_original/x', '/%2e%2e/%2e%2e/Windows/win.ini', '/..%5c..%5cwindows/win.ini', '/servidor.cjs', '/admin/../data/config.json', '/.git/config', '/js/../data/config.json']) {
      const r = await call('GET', p);
      ok(r.status === 404 || r.status === 400, 'no sirve ' + p + ' (dio ' + r.status + ')');
    }
    // rutas crudas, sin que el cliente las normalice
    const rawGet = p => new Promise(res => {
      const q = http.request({ host: '127.0.0.1', port: srv.port, path: p, method: 'GET' }, s => { let b = ''; s.on('data', c => b += c); s.on('end', () => { bodies.push(b); res({ status: s.statusCode, body: b }); }); });
      q.on('error', () => res({ status: 0, body: '' })); q.end();
    });
    for (const p of ['/../data/config.json', '/js/../../Cursos/vans-spot/data/config.json', '/%2e%2e/data/config.json', '/js/%2e%2e/data/vans-spot.db',
      '/..\\data\\config.json', '/js/..%5c..%5cdata%5cconfig.json', '/data%00.js', '/Data/vans-spot.db', '/admin/../server/db.cjs', '/admin/%2e%2e/data/config.json']) {
      const r = await rawGet(p);
      ok(r.status === 404 || r.status === 400, 'ruta cruda bloqueada ' + p + ' (dio ' + r.status + ')');
      ok(!/scrypt|SQLite format/.test(r.body), 'sin fuga en ' + p);
    }
    const adm = await call('GET', '/admin/');
    ok(adm.status === 200 && /frame-ancestors 'none'/.test(adm.headers.get('content-security-policy') || ''), 'panel con CSP propia');
    const post = await call('POST', '/index.html', { body: {} });
    ok(post.status === 405, 'POST a archivo = 405');

    /* ---------- parseo de códigos ---------- */
    const pc = parseCodes('id;Código;otro\n1;AAA111;x\n2;"BBB222";y\n3;AAA111;z\n4;mal código;w\n');
    ok(pc.codes.length === 2 && pc.inFileDup === 1 && pc.invalid === 1, 'parseCodes con columna código');

    /* ---------- login admin: CSRF y bloqueo ---------- */
    let r = await call('POST', '/api/admin/login', { body: { password: PASSWORD }, headers: { Origin: ORIGIN } });
    ok(r.status === 403 && r.json.error === 'csrf', 'login sin cabecera X-VS-Admin = 403');
    r = await call('POST', '/api/admin/login', { body: { password: PASSWORD }, headers: { Origin: 'https://evil.example', 'X-VS-Admin': '1' } });
    ok(r.status === 403 && r.json.error === 'csrf', 'login desde otro origen = 403');
    for (let i = 0; i < 5; i++) {
      r = await call('POST', '/api/admin/login', { body: { password: 'mala-' + i }, ip: '10.0.0.66', headers: { Origin: ORIGIN, 'X-VS-Admin': '1' } });
      ok(i < 4 ? r.status === 401 : r.status === 429, 'intento fallido ' + (i + 1) + ' -> ' + r.status);
    }
    r = await call('POST', '/api/admin/login', { body: { password: PASSWORD }, ip: '10.0.0.66', headers: { Origin: ORIGIN, 'X-VS-Admin': '1' } });
    ok(r.status === 429 && r.json.error === 'locked', 'bloqueado tras 5 fallos aunque la clave sea buena');
    r = await call('POST', '/api/admin/login', { body: { password: PASSWORD }, headers: { Origin: ORIGIN, 'X-VS-Admin': '1' } });
    ok(r.status === 200, 'login correcto');
    const sc = r.headers.get('set-cookie') || '';
    ok(/HttpOnly/i.test(sc) && /SameSite=Strict/i.test(sc) && /Max-Age=28800/.test(sc), 'cookie HttpOnly + SameSite=Strict + 8 h');
    cookie = sc.split(';')[0];
    r = await call('GET', '/api/admin/summary');
    ok(r.status === 401, 'sin cookie no entra');
    r = await call('POST', '/api/admin/settings', { body: { minAge: 13 }, headers: { Cookie: cookie, Origin: ORIGIN } });
    ok(r.status === 403 && r.json.error === 'csrf', 'cambio sin X-VS-Admin = 403 aunque tenga cookie');
    r = await call('POST', '/api/admin/settings', { body: { minAge: 13 }, headers: { Cookie: cookie, Origin: 'https://evil.example', 'X-VS-Admin': '1' } });
    ok(r.status === 403, 'cambio desde otro origen = 403');
    r = await admin('GET', '/api/admin/me');
    ok(r.json && r.json.authed === true, 'me = authed');

    /* ---------- ajustes para la prueba ---------- */
    r = await admin('POST', '/api/admin/settings', { antiCheat: { minRunSec: 0, bonusAllowance: 10000, maxPointsPerSec: 100, maxScore: 60000, timeMarginSec: 5 } });
    ok(r.status === 200 && r.json.antiCheat.minRunSec === 0, 'guardar ajustes antitrampa');
    r = await admin('POST', '/api/admin/settings', { mail: { provider: 'nada' } });
    ok(r.status === 400, 'proveedor inválido = 400');

    /* ---------- importar códigos ---------- */
    const t1 = ['T1AAAA01', 'T1AAAA02', 'T1AAAA03', 'T1AAAA04'];
    r = await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 1, text: 'codigo\n' + t1.join('\n') + '\nT1AAAA01\n¡¡malo!!\n', fileName: 'lote1.csv' });
    ok(r.status === 200 && r.json.imported === 4 && r.json.duplicated === 1 && r.json.invalid === 1, 'importa nivel 1: ' + JSON.stringify(r.json));
    r = await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 1, text: t1.join('\n') });
    ok(r.json.imported === 0 && r.json.duplicated === 4, 'reimportar = todos duplicados');
    const t2 = ['T2BBBB01', 'T2BBBB02'];
    r = await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 2, text: t2.join('\r\n') });
    ok(r.json.imported === 2, 'importa nivel 2');
    r = await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 3, text: 'T3CCCC01\n' });
    r = await admin('POST', '/api/admin/codes/delete-free', { country: 'ar', tier: 3, confirm: true });
    ok(r.json.deleted === 1, 'borra libres de nivel 3');
    r = await admin('GET', '/api/admin/stock');
    const row1 = r.json.rows.find(x => x.country === 'ar' && x.tier === 1);
    ok(row1 && row1.free === 4 && row1.assigned === 0 && row1.low === true, 'stock nivel 1 = 4 libres, stock bajo');

    /* ---------- público: config y lead ---------- */
    r = await call('GET', '/api/config?country=ar');
    ok(r.status === 200 && r.json.campaign.active === true && r.json.tiers.length === 3 && r.json.tiers[0].points === 2000, 'config AR con 3 beneficios');
    ok(r.json.tiers[1].name.es === '5% OFF pagando con transferencia', 'beneficio 2 por defecto');
    r = await call('GET', '/api/config?country=uy');
    ok(r.json.campaign.active === false && r.json.tiers.length === 0, 'UY inactivo');
    r = await call('GET', '/api/config?country=zz');
    ok(r.status === 404, 'país desconocido = 404');

    const L = { name: 'Ana Test', email: 'Ana@Example.com', age: 25, lang: 'es', consent: true, marketingOptIn: true, country: 'ar', track: { utm_source: 'ig', sucursal: 'Palermo', otro: 'x' } };
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { consent: false }) });
    ok(r.status === 400 && r.json.error === 'consent_required', 'sin consentimiento = 400');
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { age: 9 }) });
    ok(r.status === 403 && r.json.error === 'underage', 'menor de edad = 403');
    r = await call('POST', '/api/lead', { body: Object.assign({}, L, { email: 'no-es-mail' }) });
    ok(r.status === 400 && r.json.error === 'invalid_email', 'email inválido = 400');
    r = await call('POST', '/api/lead', { raw: JSON.stringify(L), headers: { 'Content-Type': 'text/plain' } });
    ok(r.status === 415, 'Content-Type no JSON = 415');
    r = await call('POST', '/api/lead', { raw: JSON.stringify(Object.assign({}, L, { name: 'x'.repeat(20000) })), headers: { 'Content-Type': 'application/json' } });
    ok(r.status === 413, 'cuerpo grande = 413');
    r = await call('POST', '/api/lead', { raw: '{malo', headers: { 'Content-Type': 'application/json' } });
    ok(r.status === 400 && r.json.error === 'bad_json', 'JSON roto = 400');
    r = await call('POST', '/api/lead', { body: L });
    ok(r.status === 200 && r.json.leadToken && r.json.leadId, 'lead ok');
    const tokA = r.json.leadToken;

    /* ---------- pasada + cupón ---------- */
    const startRun = (email, tok, ip) => call('POST', '/api/run/start', { body: { email, country: 'ar', levelId: 'buenos-aires', vehicle: 'skate' }, ip, headers: tok ? { 'X-VS-Lead': tok } : {} });
    r = await startRun('ana@example.com', null);
    ok(r.status === 403 && r.json.error === 'lead_token_invalid', 'run/start sin token = 403');
    r = await startRun('nadie@example.com', tokA);
    ok(r.status === 404 && r.json.error === 'lead_not_found', 'run/start de email sin lead = 404');
    r = await startRun('ana@example.com', tokA);
    ok(r.status === 200 && /^[a-f0-9]{32}$/.test(r.json.runId), 'run/start ok');
    const run1 = r.json.runId;
    const end = (runId, score, time, tok, extra) => call('POST', '/api/run/end', { body: Object.assign({ runId, score, time, completed: false, stats: { checkers: 3 } }, extra || {}), headers: tok ? { 'X-VS-Lead': tok } : {} });
    r = await call('POST', '/api/claim', { body: { runId: run1, tier: 1 }, headers: { 'X-VS-Lead': tokA } });
    ok(r.status === 409 && r.json.error === 'run_not_ended', 'claim antes de terminar = 409');
    r = await end(run1, 3000, 2, tokA, { email: 'otra@example.com' });
    ok(r.status === 403 && r.json.error === 'run_email_mismatch', 'run de otro email = 403');
    r = await end(run1, 3000, 2, tokA);
    ok(r.status === 200 && !r.json.rejected && JSON.stringify(r.json.eligibleTiers) === '[1]' && r.json.claimed === null, 'run/end 3000 pts -> nivel 1: ' + JSON.stringify(r.json));
    ok(r.json.tiers.find(x => x.tier === 1).available === true && r.json.tiers.find(x => x.tier === 3).available === false, 'run/end informa disponibilidad');
    r = await end(run1, 3000, 2, tokA);
    ok(r.status === 409 && r.json.error === 'run_already_ended', 'segundo run/end = 409');
    r = await call('POST', '/api/claim', { body: { runId: run1, tier: 2 }, headers: { 'X-VS-Lead': tokA } });
    ok(r.status === 403 && r.json.error === 'tier_not_eligible', 'nivel no alcanzado = 403');
    r = await call('POST', '/api/claim', { body: { runId: run1, tier: 1 } });
    ok(r.status === 403, 'claim sin token de dispositivo = 403');
    r = await call('POST', '/api/claim', { body: { runId: run1, tier: 1 }, headers: { 'X-VS-Lead': tokA } });
    ok(r.status === 200 && t1.includes(r.json.code) && r.json.tier === 1 && r.json.emailSent === true && r.json.existing === false, 'claim nivel 1: ' + JSON.stringify(r.json));
    ok(r.json.benefit && r.json.benefit.es === 'Envío gratis', 'claim devuelve beneficio');
    const codeA = r.json.code;
    const mailLog = fs.readFileSync(path.join(dataDir, 'mail.log'), 'utf8');
    ok(mailLog.includes(codeA) && mailLog.includes('ana@example.com') && mailLog.includes('Ana Test'), 'mail registrado en mail.log');
    r = await call('POST', '/api/claim', { body: { runId: run1, tier: 1 }, headers: { 'X-VS-Lead': tokA } });
    ok(r.status === 200 && r.json.existing === true && r.json.code === codeA, 'repetir claim = mismo código');

    // nueva pasada con más puntos: sigue siendo un solo cupón por email
    r = await startRun('ana@example.com', tokA);
    const run2 = r.json.runId;
    r = await end(run2, 5500, 3, tokA);
    ok(JSON.stringify(r.json.eligibleTiers) === '[1,2]' && r.json.claimed && r.json.claimed.code === codeA && r.json.claimed.masked === false, 'run/end muestra el cupón que ya tenía');
    r = await call('POST', '/api/claim', { body: { runId: run2, tier: 2 }, headers: { 'X-VS-Lead': tokA } });
    ok(r.json.existing === true && r.json.code === codeA && r.json.tier === 1, 'un solo cupón por email aunque alcance otro nivel');

    // mismo email desde otro dispositivo: el código no se muestra completo
    r = await call('POST', '/api/lead', { body: L, ip: '10.0.0.9' });
    const tokA2 = r.json.leadToken;
    r = await startRun('ana@example.com', tokA2, '10.0.0.9');
    const run3 = r.json.runId;
    r = await end(run3, 3000, 2, tokA2);
    ok(r.json.claimed && r.json.claimed.masked === true && r.json.claimed.code !== codeA, 'otro dispositivo: código enmascarado en run/end');
    r = await call('POST', '/api/claim', { body: { runId: run3, tier: 1 }, headers: { 'X-VS-Lead': tokA2 }, ip: '10.0.0.9' });
    ok(r.json.existing === true && r.json.masked === true && !r.text.includes(codeA) && r.json.emailSent === true, 'otro dispositivo: reenvía el mail, no muestra el código');

    // trampas
    const cheat = async (score, time, label, expect) => {
      const s = await startRun('ana@example.com', tokA);
      const e = await end(s.json.runId, score, time, tokA);
      ok(e.json.rejected === true && e.json.reason === expect && e.json.eligibleTiers.length === 0, label + ': ' + JSON.stringify(e.json && e.json.reason));
      const c = await call('POST', '/api/claim', { body: { runId: s.json.runId, tier: 1 }, headers: { 'X-VS-Lead': tokA } });
      ok(c.status === 403 && c.json.error === 'run_rejected', label + ': claim rechazado');
    };
    await cheat(999999, 1, 'puntaje sobre el tope', 'score_cap');
    await cheat(20000, 1, 'demasiados puntos por segundo', 'score_rate');
    await cheat(3000, 120, 'tiempo informado mayor al real', 'time_mismatch');
    r = await call('POST', '/api/run/end', { body: { runId: 'f'.repeat(32), score: 1, time: 1 } });
    ok(r.status === 404, 'run inexistente = 404');
    r = await call('POST', '/api/run/end', { body: { runId: '../../x', score: 1, time: 1 } });
    ok(r.status === 400, 'runId mal formado = 400');

    // agotar el stock del nivel 1 con otros emails
    const got = [codeA];
    let outOfStock = false;
    for (let i = 0; i < 5; i++) {
      const em = 'jugador' + i + '@example.com';
      const lr = await call('POST', '/api/lead', { body: Object.assign({}, L, { email: em, name: 'Jugador ' + i }), ip: '10.0.1.' + i });
      const sr = await startRun(em, lr.json.leadToken, '10.0.1.' + i);
      await end(sr.json.runId, 2600, 2, lr.json.leadToken);
      const cr = await call('POST', '/api/claim', { body: { runId: sr.json.runId, tier: 1 }, headers: { 'X-VS-Lead': lr.json.leadToken }, ip: '10.0.1.' + i });
      if (cr.status === 200) got.push(cr.json.code); else if (cr.status === 409 && cr.json.error === 'out_of_stock') outOfStock = true;
    }
    ok(new Set(got).size === 4 && got.every(c => t1.includes(c)), 'cada email recibe un código distinto');
    ok(outOfStock, 'sin stock = 409 out_of_stock');

    /* ---------- admin: asignaciones, leads, exportes ---------- */
    r = await admin('GET', '/api/admin/claims?q=ana');
    ok(r.json.rows.length === 1 && r.json.rows[0].code === codeA && r.json.rows[0].track.sucursal === 'Palermo', 'buscar asignación por email');
    r = await admin('GET', '/api/admin/claims.csv');
    ok(r.status === 200 && /text\/csv/.test(r.headers.get('content-type')) && r.text.includes(codeA) && r.text.includes('Palermo') && r.text.includes('Envío gratis'), 'exporta asignaciones CSV');
    r = await admin('GET', '/api/admin/leads.csv');
    ok(r.status === 200 && r.text.includes('ana@example.com') && !r.text.includes('"otro"'), 'exporta leads CSV');
    r = await admin('GET', '/api/admin/summary');
    ok(r.json.leads === 6 && r.json.claims === 4 && r.json.freeCodes === 2 && r.json.rejectedRuns === 3, 'resumen: ' + JSON.stringify({ l: r.json.leads, c: r.json.claims, f: r.json.freeCodes, x: r.json.rejectedRuns }));

    /* ---------- países y beneficios ---------- */
    r = await admin('POST', '/api/admin/countries/ar', { benefits: [{ tier: 1, points: 6000 }] });
    ok(r.status === 400 && r.json.error === 'points_order', 'puntos fuera de orden = 400');
    r = await admin('POST', '/api/admin/countries/ar', { benefits: [{ tier: 1, name: { es: 'Envío gratis', en: 'Free shipping' }, points: 2000, link: 'javascript:alert(1)' }] });
    ok(r.status === 400 && r.json.error === 'invalid_url', 'link javascript: = 400');
    r = await admin('POST', '/api/admin/countries/uy', { active: true, site: 'www.vans.com.uy', storeUrl: 'https://www.vans.com.uy/' });
    ok(r.status === 200 && r.json.country.active === true, 'activar UY');
    r = await call('GET', '/api/config?country=uy');
    ok(r.json.campaign.active === true && r.json.tiers.length === 3, 'UY activo en config');

    /* ---------- campaña cerrada ---------- */
    await admin('POST', '/api/admin/settings', { campaign: { active: false } });
    r = await call('GET', '/api/config?country=ar');
    ok(r.json.campaign.active === false, 'campaña pausada en config');
    r = await startRun('ana@example.com', tokA);
    const run4 = r.json.runId;
    r = await end(run4, 9000, 3, tokA);
    ok(r.json.campaignActive === false && r.json.eligibleTiers.length === 0, 'campaña pausada: sin niveles');
    await admin('POST', '/api/admin/settings', { campaign: { active: true, endsAt: '2000-01-01T00:00:00Z', startsAt: '1999-01-01T00:00:00Z' } });
    r = await call('GET', '/api/config?country=ar');
    ok(r.json.campaign.active === false, 'campaña vencida por fecha');
    await admin('POST', '/api/admin/settings', { campaign: { startsAt: null, endsAt: null } });

    /* ---------- mail: webhook y SMTP ---------- */
    const hooks = [];
    const hook = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { hooks.push({ headers: q.headers, body: JSON.parse(b) }); s.end('ok'); }); });
    await new Promise(res => hook.listen(0, '127.0.0.1', res));
    r = await admin('POST', '/api/admin/settings', { mail: { provider: 'webhook', webhook: { url: 'http://127.0.0.1:' + hook.address().port + '/hook', headerName: 'X-Secreto', secret: 's3cr3t' } } });
    ok(r.status === 200 && r.json.mail.webhook.secret === '' && r.json.mail.webhook.hasSecret === true, 'el secreto no vuelve al panel');
    r = await admin('POST', '/api/admin/mail/test', { to: 'prueba@example.com' });
    ok(r.status === 200 && hooks.length === 1 && hooks[0].body.to === 'prueba@example.com' && hooks[0].body.code === 'PRUEBA-1234' && hooks[0].headers['x-secreto'] === 's3cr3t', 'webhook recibe {to,code,...} con cabecera secreta');
    ok(['to', 'name', 'code', 'benefit', 'site', 'lang'].every(k => k in hooks[0].body), 'webhook con todos los campos');
    hook.close();
    r = await admin('POST', '/api/admin/settings', { mail: { webhook: { url: 'http://ejemplo.com/hook' } } });
    ok(r.status === 400, 'webhook http (no local) = 400');
    let hasNodemailer = true; try { require.resolve('nodemailer'); } catch (_) { hasNodemailer = false; }
    if (!hasNodemailer) {
      await admin('POST', '/api/admin/settings', { mail: { provider: 'smtp', smtp: { host: 'smtp.example.com' } } });
      r = await admin('POST', '/api/admin/mail/test', { to: 'prueba@example.com' });
      ok(r.status === 502 && /nodemailer/.test(r.json.message), 'SMTP sin nodemailer: mensaje claro');
    }
    await admin('POST', '/api/admin/settings', { mail: { provider: 'none' } });

    /* ---------- límites por IP ---------- */
    let limited = false;
    for (let i = 0; i < 620 && !limited; i++) { const x = await call('GET', '/api/config?country=ar', { ip: '10.9.9.9' }); if (x.status === 429) limited = x.headers.get('retry-after') !== null; }
    ok(limited, 'límite por IP en /api/config con Retry-After');

    /* ---------- nunca se exponen códigos libres ---------- */
    const assigned = new Set(srv.db.raw.prepare("SELECT code FROM codes WHERE status='assigned'").all().map(x => x.code));
    const free = srv.db.raw.prepare("SELECT code FROM codes WHERE status='free'").all().map(x => x.code);
    ok(free.length === 2, 'quedan 2 libres (nivel 2)');
    const leaked = free.filter(c => bodies.some(b => b.includes(c)));
    ok(leaked.length === 0, 'ningún código libre apareció en una respuesta: ' + leaked.join(','));
    ok(assigned.size === 4, '4 asignados');

    /* ---------- sesión: logout y cambio de clave ---------- */
    r = await admin('POST', '/api/admin/logout', {});
    r = await admin('GET', '/api/admin/summary');
    ok(r.status === 401, 'logout cierra la sesión');
    r = await call('POST', '/api/admin/login', { body: { password: PASSWORD }, headers: { Origin: ORIGIN, 'X-VS-Admin': '1' } });
    cookie = (r.headers.get('set-cookie') || '').split(';')[0];
    await new Promise(res => setTimeout(res, 20));
    auth.setPassword(dataDir, 'otra-clave-nueva-456');
    r = await admin('GET', '/api/admin/summary');
    ok(r.status === 401, 'cambiar la clave cierra las sesiones abiertas');
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
  console.log((failed ? 'FALLÓ' : 'OK') + ' — ' + passed + ' controles bien, ' + failed + ' mal');
  process.exitCode = failed ? 1 : 0;
}

main().catch(e => { console.error(e); process.exitCode = 1; });
