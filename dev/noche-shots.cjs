// Capturas de la escena nocturna: node dev/noche-shots.cjs [url-base]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, '_shots');
fs.mkdirSync(OUT, { recursive: true });
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' }); r.end(d); }); }).listen(4199);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await p.goto('http://localhost:4199/dev/noche.html' + (process.argv[2] || ''));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: path.join(OUT, 'n-menu.png') });
  await p.evaluate(() => VS_UI.cbs.onPlay({ levelId: 'efx-night', character: { body: 'slim', skin: 2, style: 'fetish', accent: '#ff2bd6', hair: { style: 'short', color: '#222' } } }));
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'n-start.png') });
  const tp = async (x, z, h, name, wait = 600) => { await p.evaluate(([x, z, h]) => { const s = VS_Main.sim; s.x = x; s.z = z; s.heading = h; }, [x, z, h]); await p.waitForTimeout(wait); await p.screenshot({ path: path.join(OUT, name) }); };
  await tp(0, -40, 0, 'n-street.png', 1200);
  await tp(0, -32, -0.9, 'n-efx.png', 1200);
  await tp(-2, 12, 0.6, 'n-pride.png', 1200);
  await tp(30, 2, -1.2, 'n-latex.png', 1200);
  await tp(8.5, -23, -Math.PI / 2, 'n-door.png', 2000);
  const st = await p.evaluate(() => ({ calls: VS_World.stats.drawCalls, tris: VS_World.stats.triangles, letters: VS_Main.sim.letters, evs: (window.EVS || []).map(e => e.type).join(',') }));
  console.log(JSON.stringify(st)); console.log(errs.slice(0, 20).join('\n'));
  await b.close(); srv.close();
})();
