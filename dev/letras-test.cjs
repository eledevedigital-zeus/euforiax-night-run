// Cada letra tiene que agarrarse llegando rodando desde casi cualquier lado, sin saltar ni chocar: node dev/letras-test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..'), ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
const ids = fs.readdirSync(path.join(root, 'js/levels')).filter(f => f.endsWith('.js'));
for (const f of [...ids.map(i => 'js/levels/' + i), 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const Sim = ctx.VS_Sim, G = ctx.VS_Ground; let bad = 0;
for (const id in ctx.VS_LEVELS) { const lv = ctx.VS_LEVELS[id]; (lv.pickups || []).forEach((p, k) => {
  const r = {};
  for (const veh of ['skate', 'bmx']) { let n = 0, ok = 0, hit = 0;
    for (let a = 0; a < 24; a++) { const h = a * Math.PI / 12, s = Sim.create(lv, { vehicle: veh });
      s.x = p.x - Math.sin(h) * 8; s.z = p.z - Math.cos(h) * 8; if (!s._P.areas.some(q => s.x > q.x1 && s.x < q.x2 && s.z > q.z1 && s.z < q.z2)) continue;
      s.dir = s.heading = h; s.speed = 6; s.y = s._gy = G.height(lv, s.x, s.z); n++; let got = 0, ht = 0;
      for (let i = 0; i < 110 && !got; i++) { Sim.step(s, { drive: 0.6 }, 1 / 60); if (s._hit) ht = 1; const cy = s.y + 0.9; if (Math.hypot(s.x - p.x, s.z - p.z) < Sim.tuning.pickupRadius && Math.abs(p.y - cy) <= Sim.tuning.pickupVTol) got = 1; }
      ok += got; hit += ht && !got; }
    r[veh] = `${ok}/${n} (choques ${hit})`; if (ok / n < 0.7) bad++; }
  console.log(id.padEnd(13), p.letter, 'y', p.y, r.skate, '|', r.bmx); }); }
console.log(bad ? bad + ' FALLAS' : 'TODO OK');
