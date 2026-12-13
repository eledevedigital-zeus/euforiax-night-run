// Calibración de la misión V-A-N-S con un bot que sigue la ruta:  node dev/sim-mission.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/levels/buenos-aires.js', 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const level = ctx.VS_LEVELS['buenos-aires'], Sim = ctx.VS_Sim, DT = 1 / 60;

const ROUTE = [[4, -53], [4, -40], [30, -30], [30, 18], [14, 22], [14, 27, 'grind'], [14, 66], [30, 62], [30, 14], [42, 4], [70, 1.5],
  [46, 4], [34, 14], [30, 50], [22, 98], [0, 103], [0, 96], [0, 78]];

function bot(name, o) {
  const s = Sim.create(level, { vehicle: o.vehicle || 'skate' });
  let wp = 0, jumpedRail = false, t = 0, flips = 0, groundTricks = 0, nextGround = 6;
  const log = [];
  for (let i = 0; i < 190 * 60 && !s.done; i++) {
    const [wx, wz, act] = ROUTE[Math.min(wp, ROUTE.length - 1)];
    if (Math.hypot(wx - s.x, wz - s.z) < 3.5 && wp < ROUTE.length - 1) wp++;
    const want = Math.atan2(wx - s.x, wz - s.z);
    const err = Math.atan2(Math.sin(want - s.dir), Math.cos(want - s.dir));
    let steer = Math.max(-1, Math.min(1, err * 3)), jump = false, trick = false;
    // rail: saltar antes del inicio y mantener Truco mientras dura
    if (act === 'grind' && !jumpedRail && s.z > 24.5 && Math.abs(s.x - 14) < 1) { jump = true; jumpedRail = true; }
    if (jumpedRail && (s.grind || !s.grounded) && s.z < 64) trick = true;
    // aire: trucos segun nivel
    if (!s.grounded && s._air && !s.grind && o.tricks) {
      const a = s._air.t;
      if (a > 0.08 && a < 0.1) trick = true;
      if (o.chain && a > 0.58 && a < 0.62) trick = true;
      if (o.spin && Math.abs(s.spin) < Math.PI - 0.15 && a > 0.05) steer = 1;
    }
    // trucos en plano cada tanto (experto)
    if (o.flat && s.grounded && !s.sup && s.speed > 7 && i / 60 > nextGround && Math.abs(err) < 0.1 && s.z < 90) { jump = true; nextGround = i / 60 + o.flat; }
    Sim.step(s, { steer, drive: 1, jumpHeld: jump, trickHeld: trick }, DT);
    for (const e of s.events) { log.push(e); if (e.type === 'vans') console.log('   vans', JSON.stringify(e), 'score', s.score); }
  }
  const tr = log.filter(e => e.type === 'trick').length, bails = log.filter(e => e.type === 'bail').length;
  const m = s.mission;
  console.log(name.padEnd(12), m.completed ? 'COMPLETO' : 'sin completar', '| letras', s.letters || '-', '| tiempo', m.time.toFixed(1) + 's (raw ' + m.elapsed.toFixed(1) + ', -' + m.bonusTime.toFixed(1) + ')',
    '| score', s.score, '| trucos', tr, '| caidas', bails, '| checkers', s.checkers + '/' + s.checkersTotal);
}
bot('principiante', { tricks: false });
bot('intermedio', { tricks: true });
bot('bueno', { tricks: true, chain: true, spin: true, flat: 9 });
bot('bueno bmx', { tricks: true, chain: true, vehicle: 'bmx', flat: 9 });
