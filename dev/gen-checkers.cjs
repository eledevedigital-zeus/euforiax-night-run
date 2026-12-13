// Genera level.checkers siguiendo trayectorias reales del sim:  node dev/gen-checkers.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), lf = path.join(root, 'js/levels/buenos-aires.js');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/levels/buenos-aires.js', 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const level = ctx.VS_LEVELS['buenos-aires'], Sim = ctx.VS_Sim, DT = 1 / 60, C = Sim.tuning.checkerCenter;
const P = Sim.create(level, {})._P, R = 0.35;
const out = [];
const r2 = v => Math.round(v * 10) / 10;
function solidHit(x, y, z) { // rider en (x, y-C, z) choca con algo?
  const ry = y - C;
  for (const o of P.obbs) { if (ry >= o.h - 0.03) continue; const dx = x - o.cx, dz = z - o.cz, a = dx * o.ax + dz * o.az, b = dx * o.bx + dz * o.bz;
    if (Math.hypot(Math.max(Math.abs(a) - o.hx, 0), Math.max(Math.abs(b) - o.hy, 0)) < R + 0.15) return true; }
  for (const c of P.circles) { if (ry >= c.h - 0.03) continue; if (Math.hypot(x - c.x, z - c.z) < c.r + R + 0.15) return true; }
  for (const r of P.ramps) { const dx = x - r.x, dz = z - r.z, u = dx * r.fx + dz * r.fz, v = dx * r.lx + dz * r.lz;
    if (Math.abs(u) <= r.hl + 0.3 && Math.abs(v) <= r.hw + 0.3 && ry < (Math.max(0, Math.min(1, (u + r.hl) / (2 * r.hl))) * r.h) - 0.1 ) return true; }
  return false;
}
function add(x, y, z) {
  x = r2(x); y = r2(y); z = r2(z);
  if (!P.areas.some(a => x >= a.x1 + 0.5 && x <= a.x2 - 0.5 && z >= a.z1 + 0.5 && z <= a.z2 - 0.5)) return false;
  if (solidHit(x, y, z)) return false;
  if (out.some(o => Math.hypot(o.x - x, o.y - y, o.z - z) < 5)) return false;
  out.push({ x, y, z }); return true;
}
// trayectoria real hacia una rampa
for (const f of level.features.filter(f => f.type === 'ramp')) {
  const fx = Math.sin(f.rot), fz = Math.cos(f.rot), hl = f.len / 2;
  const s = Sim.create(level, { vehicle: 'skate' });
  const d0 = 8 + hl;
  s.x = f.x - fx * d0; s.z = f.z - fz * d0; s.dir = f.rot; s.heading = f.rot;
  let last = null, after = 0, flew = false;
  for (let i = 0; i < 240; i++) {
    Sim.step(s, { drive: 1 }, DT);
    if (!s.grounded) flew = true;
    if (flew && s.grounded) after++;
    if (after > 20) break;
    const p = [s.x, s.y + C, s.z];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) >= 8.5) { if (add(p[0], p[1], p[2])) last = p; else last = p; }
  }
  if (f.h >= 2) add(s.x * 0 + f.x + fx * (hl + 3), f.h + 3.4, f.z + fz * (hl + 3)); // escondida: alto sobre el bank
}
// barandas y canteros a altura de grind
for (const g of P.grinds) {
  if (g.type === 'ledge' && g.len < 20) continue;
  const n = g.type === 'rail' ? 1 : 0;
  for (let i = 0; i <= n; i++) { const a = n ? 1 + (g.len - 2) * i / n : g.len / 2; add(g.x1 + g.ux * a, g.h + C, g.z1 + g.uz * a); }
}
// sendas entre letras (polilineas a nivel de piso)
function trail(pts, step) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step));
    for (let k = 0; k <= n; k++) add(ax + (bx - ax) * k / n, C, az + (bz - az) * k / n);
  }
}
trail([[4, -36], [30, -30], [30, 0], [30, 20], [14, 22]], 22);          // K-sur -> baranda A
trail([[14, 64], [30, 62], [30, 14], [42, 4], [56, 1.5]], 22);          // baranda A -> Corrientes N
trail([[66, 1.5], [46, 4], [34, 14], [30, 50], [22, 98], [6, 102]], 22);  // N -> bank norte S
// anillo de la plaza
for (let k = 0; k < 2; k++) { const a = k * Math.PI + Math.PI / 4; add(Math.sin(a) * 28.5, C, Math.cos(a) * 28.5); }
// Corrientes
for (const sgn of [-1, 1]) for (const x of [72]) { add(sgn * x, C, 2.6); if (sgn > 0) add(sgn * x, C + 2.2, 2.6); }
// avenida: carril central en cada tramo


// doradas (turbo): un poco fuera de la linea principal
for (const [x, z] of [[10, -27], [38, 23], [62, 6], [27, 74], [-9, 99], [-22, 66]]) { if (add(x, C, z)) out[out.length - 1].gold = true; }
console.log('checkers:', out.length, '| doradas:', out.filter(o => o.gold).length);
const body = '  // <checkers>\n  // Damiselas Vans: sendas que enseñan lineas (generadas con dev/gen-checkers.cjs a partir de trayectorias reales).\n  checkers: [\n' +
  out.map(o => `    { x: ${o.x}, y: ${o.y}, z: ${o.z}${o.gold ? ', gold: true' : ''} },`).join('\n') + '\n  ],\n  // </checkers>';
let t = fs.readFileSync(lf, 'utf8');
t = t.replace(/  \/\/ <checkers>[\s\S]*?\/\/ <\/checkers>/, body);
fs.writeFileSync(lf, t);
