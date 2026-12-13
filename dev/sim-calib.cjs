// Calibración de puntajes con bots simples:  node dev/sim-calib.cjs
// Los bots andan en una calle libre (x=30) haciendo pasadas; las letras y las rampas se estiman aparte.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/levels/buenos-aires.js', 'js/ground.js', 'js/sim.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const level = ctx.VS_LEVELS['buenos-aires'], Sim = ctx.VS_Sim, DT = 1 / 60;

function bot(name, opt) {
  const s = Sim.create(level, { vehicle: opt.vehicle || 'skate' });
  s.x = 30; s.z = -95; s.dir = 0; s.heading = 0;
  let target = 1, pass = 0, chainLeft = 0, plan = null, restUntil = 0;
  const log = [];
  for (let i = 0; i < 180 * 60 && !s.done; i++) {
    const tz = target > 0 ? -50 : -97;
    const want = Math.atan2(30 - s.x, tz - s.z);
    const err = Math.atan2(Math.sin(want - s.dir), Math.cos(want - s.dir));
    let steer = Math.max(-1, Math.min(1, err * 3)), jump = false, trick = false;
    if ((target > 0 && s.z > -52) || (target < 0 && s.z < -95)) { target = -target; pass++; chainLeft = (pass % opt.every === 0) ? opt.chain : 0; }
    if (s.grounded && chainLeft > 0 && s.speed > 6 && Math.abs(err) < 0.2 && s.z > -90 && s.z < -57 && !s.bail) {
      jump = true; chainLeft--; plan = opt.plan[(opt.k = ((opt.k || 0) + 1)) % opt.plan.length];
    }
    if (!s.grounded && s._air && plan) {
      const t = s._air.t;
      if (t > 0.05 && t < 0.3) { trick = plan.trick; if (plan.dir) steer = plan.dir; }
      if (plan.spin && Math.abs(s.spin) < (plan.turns||1)*Math.PI - 0.15) steer = plan.spin; else if (plan.spin) steer = 0;
    }
    if (opt.manual && s.grounded && !jump && s.z > -85 && s.z < -60 && target > 0) trick = true;
    Sim.step(s, { steer, drive: 1, jumpHeld: jump, trickHeld: trick }, DT);
    for (const e of s.events) log.push(e);
  }
  const tr = log.filter(e => e.type === 'trick').length, bails = log.filter(e => e.type === 'bail').length;
  console.log(name.padEnd(14), 'score', String(s.score).padStart(6), '| tricks', tr, '| bails', bails, '| combos', log.filter(e => e.type === 'combo').map(e => e.points + 'x' + e.multiplier).join(' ').slice(0, 90));
  return s.score;
}
const K = { trick: true }, H = { trick: true, dir: 1 }, S1 = { trick: true, spin: 1 }, S2 = { trick: true, spin: -1 }, S3 = { trick: true, spin: 1, turns: 2 };
bot('principiante', { every: 2, chain: 1, plan: [K] });
bot('intermedio', { every: 2, chain: 3, plan: [K, H, S1] });
bot('experto', { every: 1, chain: 5, plan: [K, S3, H, S2, S3] });
bot('experto bmx', { every: 1, chain: 4, plan: [K, S1, H, S2], vehicle: 'bmx', manual: true });
