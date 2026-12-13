const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, '_shots');
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' }); r.end(d); }); }).listen(4198);
(async () => {
  const b = await chromium.launch();
  const mobile = process.argv[2] === 'm';
  const p = await b.newPage(mobile ? { ...devices['Pixel 5'] } : { viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:4198/dev/noche.html' + (process.argv[3] || ''));
  await p.waitForTimeout(2000);
  for (const t of [20, 60]) { await p.evaluate((t) => { window.__t = t; }, t); }
  await p.evaluate(() => VS_UI.cbs.onPlay({ levelId: 'efx-night', character: { body: 'slim', skin: 2, style: 'fetish', accent: '#ff2bd6', hair: { style: 'short', color: '#222' } } }));
  await p.waitForTimeout(800);
  const pfx = mobile ? 'm-' : 'd-';
  const tp = async (x, z, h, name, wait = 900) => { await p.evaluate(([x, z, h]) => { const s = VS_Main.sim; s.x = x; s.z = z; s.heading = h; s.speed = 0; }, [x, z, h]); await p.waitForTimeout(wait); await p.screenshot({ path: path.join(OUT, pfx + name) }); };
  await tp(6, -33, 0.25, 'letterE.png');
  await tp(-3, 8, 0, 'letterF-off.png');
  await tp(54, -4, 0, 'letterX-off.png');
  // juntar E y ver el baile de puerta
  await p.evaluate(() => { const s = VS_Main.sim; s.x = 9.4; s.z = -23.5; });
  await p.waitForTimeout(1600); await p.screenshot({ path: path.join(OUT, pfx + 'doordance.png') });
  await p.waitForTimeout(2500);
  await tp(-3, 10, 0.4, 'letterF-on.png');
  const fps = await p.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); (function f() { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); })(); }));
  const st = await p.evaluate(() => ({ calls: VS_World.stats.drawCalls, tris: VS_World.stats.triangles, letters: VS_Main.sim.letters, fx: !!(window.VS_FX && VS_FX.on), q: VS_World.quality.level }));
  console.log(JSON.stringify({ fps, ...st })); console.log(errs.join('\n'));
  await b.close(); srv.close();
})();
