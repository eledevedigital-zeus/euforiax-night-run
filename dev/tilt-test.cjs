// Inclinando el celular: saltos y trucos con ruido de mano, con y sin ayuda.  node dev/tilt-test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), ctx = { console, Math };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/levels/buenos-aires.js', 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const Sim = ctx.VS_Sim, L = ctx.VS_LEVELS['buenos-aires'];
let bad = 0;
function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function jump(veh, assist, seed, amp, slot, flick) {
  const r = rnd(seed), s = Sim.create(L, { vehicle: veh }), st = (r() * 2 - 1) * amp, ph = r() * 6.28;
  s.speed = 6; let bails = 0, lands = 0, i = 0, spin = 0;
  for (; i < 110; i++) {
    const steer = Math.max(-1, Math.min(1, st + 0.18 * Math.sin(i * 0.3 + ph)));
    const inp = { steer: flick ? (i > 24 && i < 60 ? 1 : 0) : steer, drive: 0, assist, jumpHeld: i >= 20 && i < 26 };
    if (slot) inp['trick' + slot + 'Held'] = i >= 24 && i < 30;
    Sim.step(s, inp, 1 / 60);
    if (!s.grounded) spin = Math.max(spin, Math.abs(s.spin));
    for (const e of s.events) { if (e.type === 'bail') { bails++; if (process.env.V && assist) console.log(i, s.grounded, s.x.toFixed(1), s.z.toFixed(1), s._hit, (s.heading - s.dir).toFixed(2)); } if (e.type === 'land') lands++; }
    if (lands) break;
  }
  return { bails, lands, spin };
}
for (const veh of ['skate', 'bmx']) for (const slot of [0, 1, 2, 3]) {
  const c = {};
  for (const a of [false, true]) { c[a] = 0; for (let k = 1; k <= 200; k++) c[a] += jump(veh, a, k * 7919, 0.6, slot).bails ? 1 : 0; }
  console.log(veh, 'truco', slot, 'caídas de 200: sin ayuda', c[false], '| con ayuda', c[true]);
  if (c[true] > 10) bad++;
}
for (const veh of ['skate', 'bmx']) { const j = jump(veh, true, 5, 0, 0, true); console.log(veh, 'giro a propósito:', (j.spin * 57.3).toFixed(0) + '°', 'caídas', j.bails); if (j.spin < 2.2) bad++; }
console.log(bad ? bad + ' FALLAS' : 'TODO OK');
