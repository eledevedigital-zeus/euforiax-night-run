// Salta todas las rampas de todas las ciudades, recto y con pulso imperfecto, con y sin truco: node dev/rampas-test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..'), ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
for (const f of [...fs.readdirSync(path.join(root, 'js/levels')).filter(f => f.endsWith('.js')).map(i => 'js/levels/' + i), 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const Sim = ctx.VS_Sim, G = ctx.VS_Ground; let T = 0, F = 0; const cause = {};
for (const id in ctx.VS_LEVELS) { const lv = ctx.VS_LEVELS[id]; let n = 0, bad = 0; const per = {};
  for (const r of Sim.create(lv, { vehicle: 'skate' })._P.ramps) for (const veh of ['skate', 'bmx']) for (const sp of [5, 9]) for (const off of [-0.3, 0.3]) for (const st of [0, 0.35, -0.35, 1]) for (const trick of [0, 1, 2, 3]) for (const jump of [0, 1]) {
    const s = Sim.create(lv, { vehicle: veh }); s.x = r.x - r.fx * (r.hl + 3) + r.lx * off * r.hw; s.z = r.z - r.fz * (r.hl + 3) + r.lz * off * r.hw;
    if (!s._P.areas.some(q => s.x > q.x1 && s.x < q.x2 && s.z > q.z1 && s.z < q.z2)) continue;
    s.dir = s.heading = Math.atan2(r.fx, r.fz); s.speed = sp; s.y = s._gy = G.height(lv, s.x, s.z); let took = 0, air = 0, why = '', land = 0;
    for (let i = 0; i < 260 && !land; i++) { if (s.sup && s.sup.kind === 'ramp') took = 1; if (took && !s.grounded) air++;
      const tr = trick && air > 4 && air < 10, tm = s.trick ? s.trick.t : 1, kind = s.trick && s.trick.kind;
      Sim.step(s, { drive: 1, steer: took && air && 1 ? st : 0, jumpHeld: !!jump && took && air < 3, ['trick' + (trick || 1) + 'Held']: tr }, 1 / 60);
      for (const e of s.events) { if (e.type === 'bail' && took && !why) why = 'choque'; if (e.type === 'land' && took && air > 3) { land = 1; if (!e.ok) why = tm < 0.8 ? 'truco sin terminar' : Math.abs(Math.sin(s.heading - s.dir)) > 0.94 ? 'cruzado' : 'choque'; } if (e.type === 'bail') land = 1; } }
    if (!took || !air) continue; n++; T++; if (why) {  bad++; F++; const k = st === 1 ? 'giro a propósito' : st ? 'pulso' : 'recto'; cause[why + ' / ' + k] = (cause[why + ' / ' + k] || 0) + 1; per[r.id] = (per[r.id] || 0) + 1; }
  }
  console.log(id.padEnd(13), `${bad}/${n}`, JSON.stringify(per)); }
console.log('TOTAL', F + '/' + T, JSON.stringify(cause, null, 1));
