'use strict';
/* Recorrido completo: cambiar el beneficio en el panel -> cargar códigos -> jugar -> elegir -> ver el código -> mail por icomm (simulado) y reintentos.
   Uso: node server/test-beneficios.cjs  (carpeta temporal, no toca data/) */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const auth = require('./auth.cjs'), { start } = require('./server.cjs');
let good = 0, bad = 0;
const ok = (c, m) => { if (c) good++; else { bad++; console.error('  FALLA: ' + m); } };
(async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vans-spot-ben-'));
  auth.setPassword(dataDir, 'clave-de-prueba-123');
  const srv = await start({ port: 0, host: '127.0.0.1', dataDir, quiet: true, trustProxy: true, admin: true });
  const ORIGIN = 'http://127.0.0.1:' + srv.port; let cookie = '', ip = 1;
  const call = async (m, p, body, h = {}) => { const r = await fetch(srv.url + p, { method: m, headers: Object.assign({ 'Content-Type': 'application/json', 'X-Forwarded-For': '10.1.0.' + ip }, h), body: body === undefined ? undefined : JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (_) { /* */ } return { s: r.status, j, h: r.headers, t }; };
  const admin = (m, p, b) => call(m, p, b, { Cookie: cookie, 'X-VS-Admin': '1', Origin: ORIGIN });
  const got = []; let mode = 'ok';
  const fake = http.createServer((q, s) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { got.push({ h: q.headers, b: JSON.parse(b), url: q.url }); if (mode === '500') { s.statusCode = 500; return s.end('caido'); } s.end(JSON.stringify({ data: { ErrorCode: mode === 'err' ? 406 : 0, Message: mode === 'err' ? 'Inactivo' : 'OK' } })); }); });
  await new Promise(r => fake.listen(0, '127.0.0.1', r)); const furl = 'http://127.0.0.1:' + fake.address().port + '/email';
  async function play(email, tier, score = 3000) {
    ip++; let r = await call('POST', '/api/lead', { name: 'Ana "Test"', email, age: 25, lang: 'es', consent: true, country: 'ar', track: {} }); const tok = r.j.leadToken || r.j.token, H = { 'X-VS-Lead': tok };
    r = await call('POST', '/api/run/start', { email, country: 'ar', levelId: 'buenos-aires', vehicle: 'skate' }, H); const runId = r.j.runId;
    await call('POST', '/api/run/end', { runId, score, time: 2, completed: false, stats: {} }, H);
    return { claim: () => call('POST', '/api/claim', { runId, tier }, H) };
  }
  try {
    let r = await call('POST', '/api/admin/login', { password: 'clave-de-prueba-123' }, { Origin: ORIGIN, 'X-VS-Admin': '1' }); cookie = (r.h.get('set-cookie') || '').split(';')[0];
    await admin('POST', '/api/admin/settings', { antiCheat: { minRunSec: 0, bonusAllowance: 10000, maxPointsPerSec: 100, maxScore: 60000, timeMarginSec: 5 } });
    await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 1, text: 'ENVIO-0001\nENVIO-0002\nENVIO-0003' });
    // mail por icomm
    r = await admin('POST', '/api/admin/settings', { mail: { provider: 'icomm', from: 'spot@vans.test', api: { url: furl, key: 'CLAVE-ICOMM' } } });
    ok(r.s === 200 && r.j.mail.api.key === '' && r.j.mail.api.hasKey === true && !r.t.includes('CLAVE-ICOMM'), 'la clave de icomm no vuelve al panel');
    const a = await play('ana@example.com', 1); r = await a.claim(); const codeA = r.j.code;
    ok(r.s === 200 && /^ENVIO-/.test(codeA) && r.j.emailSent === true && r.j.benefit.es === 'Envío gratis', 'gana, elige y ve el código: ' + r.t);
    const m = got[0]; ok(m && m.h['x-trx-api-key'] === 'CLAVE-ICOMM' && m.b.To === 'ana@example.com' && m.b.From === 'spot@vans.test' && m.b.HtmlBody.includes(codeA) && m.b.TextBody.includes(codeA) && m.b.Subject.includes('Envío gratis'), 'icomm recibe From/To/Subject/HtmlBody/TextBody con el código');
    // cambio del beneficio con códigos cargados
    const ben = [{ tier: 1, name: { es: 'Medias de regalo', en: 'Free socks' }, description: { es: 'Un par de medias', en: 'A pair of socks' }, points: 1500 }];
    r = await admin('POST', '/api/admin/countries/ar', { benefits: ben }); ok(r.s === 409 && r.j.error === 'codes_linked', 'avisa que hay códigos del beneficio anterior');
    r = await call('GET', '/api/config?country=ar'); ok(r.j.tiers[0].name.es === 'Envío gratis', 'sin confirmar no cambia nada');
    r = await admin('POST', '/api/admin/countries/ar', { benefits: ben, codesAction: 'discard' }); ok(r.s === 200, 'cambia confirmando');
    r = await call('GET', '/api/config?country=ar'); ok(r.j.tiers[0].name.es === 'Medias de regalo' && r.j.tiers[0].points === 1500, 'el juego recibe el beneficio nuevo');
    r = await admin('GET', '/api/admin/stock'); ok(r.j.rows.find(x => x.country === 'ar' && x.tier === 1).free === 0, 'los códigos viejos libres se descartaron');
    await admin('POST', '/api/admin/codes/import', { country: 'ar', tier: 1, text: 'MEDIAS-0001\nMEDIAS-0002\nMEDIAS-0003' });
    r = await admin('GET', '/api/admin/claims'); ok(r.j.rows[0].benefit === 'Envío gratis', 'lo ya entregado conserva su beneficio');
    r = await a.claim(); ok(r.j.existing && r.j.code === codeA && r.j.benefit.es === 'Envío gratis', 'quien ya ganó sigue viendo su beneficio y su código');
    const b = await play('beto@example.com', 1, 1600); r = await b.claim(); ok(/^MEDIAS-/.test(r.j.code) && r.j.benefit.es === 'Medias de regalo', 'el siguiente recibe código del beneficio nuevo');
    // sólo cambiar puntos o textos no pregunta
    r = await admin('POST', '/api/admin/countries/ar', { benefits: [{ tier: 1, name: { es: 'Medias de regalo', en: 'Free socks' }, points: 1700 }] }); ok(r.s === 200, 'cambiar puntos no pide confirmación');
    // falla el mail: el código se ve igual, queda en cola y se reintenta
    mode = '500'; const c = await play('caro@example.com', 1, 3000); r = await c.claim(); ok(r.s === 200 && /^MEDIAS-/.test(r.j.code) && r.j.emailSent === false, 'si el mail falla, el código se muestra igual');
    let row = (await admin('GET', '/api/admin/claims')).j.rows[0]; ok(row.mailTries === 1 && row.mailNext && /500/.test(row.mailError), 'queda pendiente con el error anotado');
    mode = 'err'; r = await admin('POST', '/api/admin/mail/resend', { id: row.id }); ok(r.s === 502 && /Inactivo/.test(r.j.message), 'icomm con ErrorCode se informa como error');
    mode = 'ok'; r = await admin('POST', '/api/admin/mail/resend', { id: row.id }); ok(r.s === 200, 'reenvío manual'); row = (await admin('GET', '/api/admin/claims')).j.rows[0]; ok(row.emailSent === true && !row.mailError, 'queda como enviado');
    // cualquier otro sender
    r = await admin('POST', '/api/admin/settings', { mail: { provider: 'api', api: { url: furl, headerName: 'Authorization', prefix: 'Bearer', body: '{"to":[{"email":"{para}","name":"{nombre}"}],"vars":{"cupon":"{codigo}","premio":"{beneficio}"}}' } } });
    ok(r.j.mail.api.hasKey === false, 'al cambiar de sender la clave anterior no se reutiliza');
    r = await admin('POST', '/api/admin/settings', { mail: { api: { key: 'OTRA' } } }); ok(r.s === 200 && r.j.mail.api.hasKey, 'guarda la clave nueva');
    got.length = 0; const d = await play('dani@example.com', 1, 3000); r = await d.claim();
    ok(r.j.error === 'out_of_stock' || (got[0] && got[0].h.authorization === 'Bearer OTRA' && got[0].b.to[0].name === 'Ana "Test"' && got[0].b.vars.cupon === r.j.code), 'sender genérico: cabecera, JSON propio y comillas a salvo: ' + JSON.stringify(got[0] && got[0].b) + r.t);
    r = await admin('POST', '/api/admin/settings', { mail: { provider: 'api', api: { body: '{roto' } } }); ok(r.s === 400, 'JSON roto se rechaza al guardar');
    // sin beneficios activos
    r = await admin('POST', '/api/admin/countries/ar', { benefits: [1, 2, 3].map(t => ({ tier: t, active: false })) }); r = await call('GET', '/api/config?country=ar'); ok(Array.isArray(r.j.tiers) && r.j.tiers.length === 0, 'se pueden apagar todos los beneficios');
  } catch (e) { bad++; console.error(e); } finally {
    fake.close(); await srv.close(); fs.rmSync(dataDir, { recursive: true, force: true });
    console.log((bad ? 'MAL' : 'OK') + ' — ' + good + ' controles bien, ' + bad + ' mal'); process.exit(bad ? 1 : 0);
  }
})();
