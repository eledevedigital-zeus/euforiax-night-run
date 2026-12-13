// Todos los puntos de todos los cordones (no "alguno"): node dev/curb-stat.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
const ids = ['buenos-aires', 'cdmx', 'montevideo', 'los-angeles'];
for (const f of [...ids.map(i => `js/levels/${i}.js`), 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
if (process.env.PLANO) { const h = ctx.VS_Ground.height; ctx.VS_Ground = Object.assign({}, ctx.VS_Ground, { height: () => 0 }); }
const G = ctx.VS_Ground, Sim = ctx.VS_Sim;
for (const id of ids) { const lv = ctx.VS_LEVELS[id]; for (const veh of ['skate', 'bmx']) {
  const R = {}, ex = {};
  const pr = Sim.create(lv, { vehicle: veh });
  for (const q of G.curbs(lv).pieces) { if (q.circle) continue;
    const L = Math.hypot(q.x2 - q.x1, q.z2 - q.z1), ux = (q.x2 - q.x1) / L, uz = (q.z2 - q.z1) / L;
    for (let t = 1; t < L - 1; t += 3) { const mx = q.x1 + ux * t, mz = q.z1 + uz * t;
      const inA = sd => pr._P.areas.some(a => mx + q.nx * sd > a.x1 + 1 && mx + q.nx * sd < a.x2 - 1 && mz + q.nz * sd > a.z1 + 1 && mz + q.nz * sd < a.z2 - 1);
      if (!inA(4) || !inA(-4)) continue;
      const go = (nm, side, ang, sp, drive) => {
        const dx = -side * q.nx, dz = -side * q.nz, a = Math.atan2(dx, dz) + ang, d = 2.5, s = Sim.create(lv, { vehicle: veh });
        s.x = mx + side * q.nx * d; s.z = mz + side * q.nz * d; s.dir = s.heading = a; s.speed = sp; s.y = s._gy = G.height(lv, s.x, s.z);
        const x0 = s.x, z0 = s.z; let bail = 0, hit = 0, dy = 0, py = s.y, air = 0;
        for (let i = 0; i < 75; i++) { Sim.step(s, { drive }, 1 / 60); if (s._hit) hit = 1; if (!s.grounded) air++; dy = Math.max(dy, Math.abs(s.y - py)); py = s.y; for (const e of s.events) if (e.type === 'bail') bail = 1; }
        const r = R[nm] = R[nm] || { n: 0, choqueObjeto: 0, caida: 0, noCruza: 0, dyMax: 0 }; r.n++;
        if (hit) { r.choqueObjeto++; return; }
        if (bail) { r.caida++; ex[nm] = ex[nm] || [mx.toFixed(1), mz.toFixed(1)]; }
        const cross = ((s.x - mx) * q.nx + (s.z - mz) * q.nz) * side;
        if (nm !== 'lento' && cross > 0) { r.noCruza++; ex[nm + '!'] = ex[nm + '!'] || [mx.toFixed(1), mz.toFixed(1), s.x.toFixed(1), s.z.toFixed(1), s.speed.toFixed(1)]; }
        r.dyMax = Math.max(r.dyMax, +dy.toFixed(3)); };
      go('sube', 1, 0, 6, 1); go('baja', -1, 0, 6, 1); go('subeDiag', 1, 0.8, 6, 1); go('bajaDiag', -1, -0.8, 6, 1); go('lento', 1, 0, 1.2, 1);
    } }
  console.log(id, veh); for (const k in R) console.log('  ', k.padEnd(9), JSON.stringify(R[k]), ex[k] || '', ex[k + '!'] || '');
} }
