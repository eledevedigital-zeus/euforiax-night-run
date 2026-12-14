// Primeros planos de los autos v2. node dev/cars-v2-shots.cjs [prefijo]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, '_shots'), PFX = process.argv[2] || 'cars-v2-';
const TYPES = { html: 'text/html', js: 'text/javascript', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); }).listen(4193);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERR', e.message)); p.on('console', m => { if (m.type() === 'error' || /auto/.test(m.text())) console.log(m.type(), m.text()); });
  await p.goto('http://localhost:4193/dev/noche.html?riders=1'); await p.waitForTimeout(2500);
  await p.evaluate(() => VS_UI.cbs.onPlay({ levelId: 'efx-night', character: { body: 'athletic', skin: 3, style: 'harness', accent: '#e0102a', hair: { style: 'short', color: '#222' } } }));
  await p.waitForTimeout(1500);
  await p.evaluate(() => { const s = VS_Main.sim; s.x = -3; s.z = -80; });   // el personaje fuera de cuadro
  await p.waitForTimeout(600); await p.keyboard.press('Escape');
  const cam = async (name, px, py, pz, tx, ty, tz) => { await p.evaluate(([a, b2, c, d, e, f]) => { const C = VS_World.camera; C.position.set(a, b2, c); C.lookAt(d, e, f); }, [px, py, pz, tx, ty, tz]); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, PFX + name + '.png') }); };
  await cam('taxi', 2.2, 1.6, -57.5, 5.6, 0.7, -52);
  await cam('hatch', -2.2, 1.5, -39.5, -5.6, 0.7, -44);
  await cam('van', 1.4, 2.0, -40.5, 5.5, 1.1, -35);
  await cam('van-rear', 2.6, 1.8, -29, 5.5, 1.2, -35);
  await cam('sedan', 2.0, 1.5, 37.5, 5.6, 0.7, 42);
  console.log(JSON.stringify(await p.evaluate(() => VS_World.stats)));
  await b.close(); srv.close();
})();
