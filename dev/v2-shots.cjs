// Capturas v2 + luminancia media + draw calls. node dev/v2-shots.cjs [prefijo] [m]
// Sirve el repo como archivos estáticos (sin server/), usa dev/noche.html con personajes (?riders=1).
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, '_shots');
const TYPES = { html: 'text/html', js: 'text/javascript', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json', css: 'text/css' };
const PORT = 4199;
const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); });
}).listen(PORT);
const PFX = process.argv[2] || 'v2-';
const mobile = process.argv[3] === 'm';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(mobile ? { ...devices['Pixel 5'], deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  await p.goto(`http://localhost:${PORT}/dev/noche.html?riders=1`);
  await p.waitForTimeout(2500);
  await p.evaluate(() => VS_UI.cbs.onPlay({ levelId: 'efx-night', character: { body: 'curvy', skin: 2, style: 'fetish', accent: '#e0102a', hair: { style: 'long', color: '#222' } } }));
  await p.waitForTimeout(2500);
  const lum = async (buf) => p.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4);
  }, buf.toString('base64'));
  const out = {};
  const shot = async (name, wait = 1200) => {
    await p.waitForTimeout(wait);
    const buf = await p.screenshot({ path: path.join(OUT, PFX + name + '.png') });
    const st = await p.evaluate(() => ({ calls: VS_World.stats.drawCalls, tris: VS_World.stats.triangles }));
    out[name] = { lum: +(await lum(buf)).toFixed(1), ...st };
  };
  const tp = (x, z, h) => p.evaluate(([x, z, h]) => { const s = VS_Main.sim; s.x = x; s.z = z; s.heading = h; s.speed = 0; s.mission.elapsed = 0; }, [x, z, h]);
  // 1) spawn (vista de arranque)
  await shot('spawn', 300);
  // 2) calle hacia el cruce
  await tp(2, -40, 0.1); await shot('street');
  // 3) vidriera de la tienda (si existe level.store)
  const store = await p.evaluate(() => VS_LEVELS['efx-night'].store || null);
  if (store) { await tp(store.window.x + 6.5, store.window.z + 1.2, -Math.PI / 2); await shot('store-window', 1600); }
  // 4) puerta de boliche (E) y baile
  await tp(6, -33, 0.25); await shot('club-door');
  // 5) vista general: cámara alta (se mueve a mano después de render)
  await tp(0, -8, 0); await p.waitForTimeout(600);
  const fps = await p.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); })(); }));
  out.fps = fps;
  // overview: pausar (Esc) y poner la cámara arriba
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const c = VS_World.camera; c.position.set(3, 20, -84); c.lookAt(-5, 1, -38); });
  await p.waitForTimeout(500);
  const buf = await p.screenshot({ path: path.join(OUT, PFX + 'overview.png') });
  out.overview = { lum: +(await lum(buf)).toFixed(1) };
  const g = ['spawn', 'street', 'club-door'].map(k => out[k].lum);
  out.gameplayMeanLum = +(g.reduce((a, b) => a + b, 0) / g.length).toFixed(1);
  out.fx = await p.evaluate(() => !!(window.VS_FX && VS_FX.on));
  console.log(JSON.stringify(out, null, 1));
  console.log(errs.slice(0, 30).join('\n'));
  await b.close(); srv.close();
})();
