// Vistas del mundo v3 (dirección web, fachadas, boliches, tiendas, kiosco). node dev/world-v3-shots.cjs [prefijo]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, '_shots'), PFX = process.argv[2] || 'world-v3-';
const TYPES = { html: 'text/html', js: 'text/javascript', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); }).listen(4194);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERR', e.message)); p.on('console', m => { if (m.type() === 'error' || /auto/.test(m.text())) console.log(m.type(), m.text()); });
  await p.goto('http://localhost:4194/dev/noche.html?riders=1'); await p.waitForTimeout(2500);
  await p.evaluate(() => VS_UI.cbs.onPlay({ levelId: 'efx-night', character: { body: 'athletic', skin: 3, style: 'harness', accent: '#e0102a', hair: { style: 'short', color: '#222' } } }));
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const s = VS_Main.sim; s.x = -3; s.z = -80; });   // el personaje fuera de cuadro
  await p.waitForTimeout(600); await p.keyboard.press('Escape');
  const cam = async (name, px, py, pz, tx, ty, tz) => { await p.evaluate(([a, b2, c, d, e, f]) => { const C = VS_World.camera; C.position.set(a, b2, c); C.lookAt(d, e, f); }, [px, py, pz, tx, ty, tz]); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, PFX + name + '.png') }); };
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  const shots = [
    ['mural', -4, 1.7, -70, 11, 7, -50],
    ['ticker', -6, 2, -78, 11, 17, -48],
    ['store', 4, 1.7, -49, -11, 2.5, -51],
    ['store-window', -2, 1.6, -52.6, -11, 2.2, -52.6],
    ['shop-transversal', 48, 1.7, -1, 48, 2.4, -10],
    ['shop-north', 3, 1.7, 30, 11, 2.4, 30],
    ['kiosk', 5.5, 1.8, 14, 10.15, 1.5, 16.5],
    ['kiosk-wide', 3, 2.4, 8, 10, 2, 18],
    ['club-efx', 1.5, 2.0, -19, 9.4, 3, -23],
    ['pride-room', -1.5, 2.0, 19, -9.4, 3, 23],
    ['latex-bar', 54, 2.0, 1.5, 54, 3, 8.4],
    ['velvet', -1.5, 2.0, -27, -9.4, 3, -23],
    ['facades', 0, 1.8, -30, 9, 9, -2],
    ['rooftops', -2, 34, -70, 20, 16, -20],
    ['shutters', -2, 1.7, 0, -11, 2.0, -6],
  ];
  for (const [n, ...v] of shots) if (!only || only.includes(n)) await cam(n, ...v);
  // atlas de carteles (logo, esténcil, caja de luz, kiosco, mural)
  for (const [n, fn] of [['atlas-shops', 'VS_Tex.shops().map.image'], ['atlas-url', 'VS_Tex.urlAtlas().image']]) {
    if (only && !only.includes(n)) continue;
    const d = await p.evaluate((f) => { const c = eval(f); return c.toDataURL('image/png'); }, fn);
    fs.writeFileSync(path.join(OUT, PFX + n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
  }
  console.log(JSON.stringify(await p.evaluate(() => VS_World.stats)));
  await b.close(); srv.close();
})();
