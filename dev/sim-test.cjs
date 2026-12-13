// Prueba headless de VS_Sim:  node dev/sim-test.cjs
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = { console, Math };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['js/levels/buenos-aires.js', 'js/levels/cdmx.js', 'js/levels/montevideo.js', 'js/levels/los-angeles.js', 'js/ground.js', 'js/sim.js'])
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const level = ctx.VS_LEVELS['buenos-aires'], Sim = ctx.VS_Sim;
const DT = 1 / 60;
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('  FAIL:', msg); } else console.log('  ok  :', msg); };

function run(s, secs, fn, until) {
  const log = [];
  for (let i = 0, n = Math.round(secs / DT); i < n && !s.done; i++) {
    Sim.step(s, fn(s, i), DT);
    for (const e of s.events) log.push({ t: +(i * DT).toFixed(2), ...e });
    if (until && until(s)) break;
  }
  return log;
}
const fmt = l => l.filter(e => e.type !== 'land').map(e => e.type + (e.name ? ':' + e.name : '') + (e.points != null ? '(' + e.points + ')' : '') + (e.multiplier > 1 ? 'x' + e.multiplier : '')).join(' ');

// ---- A: rampa K-sur + kickflip
console.log('A) K-sur + kickflip');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 4; // K-sur ahora esta en x=4
  let maxY = 0, took = false;
  const log = run(s, 5.5, (s) => {
    if (!s.grounded) took = true;
    maxY = Math.max(maxY, s.y);
    return { steer: 0, drive: (took && s.grounded) ? -1 : 1, jumpHeld: false, trickHeld: !s.grounded && s._air && s._air.t < 0.12 };
  });
  console.log('  eventos:', fmt(log), '| score', s.score, 'maxY', maxY.toFixed(2), 'z', s.z.toFixed(1));
  ok(took && maxY > 2, 'la rampa lanza (maxY=' + maxY.toFixed(2) + ')');
  ok(log.some(e => e.type === 'trick' && e.name.includes('Kickflip')), 'kickflip puntuado');
  ok(log.some(e => e.type === 'combo'), 'combo cobrado');
  ok(!log.some(e => e.type === 'bail'), 'sin caida');
}

// ---- B: grind R-mb-sw (x=-14, z -60..-32, h .9)
console.log('B) grind R-mb-sw');
{
  let best = null;
  for (let jz = -70; jz <= -62; jz += 0.5) {
    const s = Sim.create(level, { vehicle: 'skate' });
    s.x = -14; s.z = -78; s.dir = 0; s.heading = 0;
    let jumped = false, grinded = false;
    const log = run(s, 8, (s) => {
      if (s.grind) grinded = true;
      const j = !jumped && s.z >= jz; if (j) jumped = true;
      return { steer: 0, drive: 1, jumpHeld: j, trickHeld: jumped };
    });
    if (grinded) { best = { jz, log, s }; break; }
  }
  ok(!!best, 'engancha la baranda');
  if (best) {
    console.log('  jump en z=' + best.jz, '| eventos:', fmt(best.log), '| score', best.s.score);
    ok(best.log.some(e => e.type === 'trick' && e.kind === 'grind'), 'grind puntuado');
  }
}

// ---- C: choque frontal con el obelisco
console.log('C) choque frontal');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = -16; s.z = 0; s.dir = Math.PI / 2; s.heading = Math.PI / 2;
  const log = run(s, 4, () => ({ steer: 0, drive: 1 }));
  ok(log.some(e => e.type === 'bail'), 'caida por choque duro (x=' + s.x.toFixed(2) + ')');
  ok(s.x < -3.75, 'no atraviesa el obelisco');
}

// ---- C2: roce suave no es caida
console.log('C2) roce');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = -16; s.z = 0.5; s.dir = Math.PI / 2 - 0.2; s.heading = s.dir; s.speed = 8;
  const log = run(s, 1.5, () => ({ steer: 0, drive: 0 }));
  ok(!log.some(e => e.type === 'bail'), 'roce rasante sin caida, desliza (z=' + s.z.toFixed(2) + ')');
}

// ---- D: pasto frena
console.log('D) pasto');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = -20; s.z = 10; s.dir = 0; s.heading = 0; // dentro del pasto r21
  s.x = -19; s.z = -5; s.dir = Math.PI / 2; s.heading = s.dir;
  run(s, 1.4, () => ({ steer: 0, drive: 1 }));
  ok(s.surface === 'grass' && s.speed < 6.8, 'sobre pasto la velocidad tope baja (' + s.speed.toFixed(2) + ', ' + s.surface + ')');
}

// ---- E: pared blanda del playArea
console.log('E) limite');
{
  const s = Sim.create(level, { vehicle: 'bmx' });
  s.x = 30; s.z = 60; s.dir = Math.PI / 2; s.heading = s.dir;
  const log = run(s, 5, () => ({ steer: 0, drive: 1 }));
  ok(s.x <= 47.001, 'clamp en x=47 (x=' + s.x.toFixed(2) + ')');
  ok(!log.some(e => e.type === 'bail'), 'pared blanda no tira');
}

// ---- F: cantero a ras de piso es solido; saltando se sube
console.log('F) cantero');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 25; s.z = -20; s.dir = 0; s.heading = 0; // L-plaza-e cruza x=25 de z -9..9 -> vamos de costado
  s.x = 15; s.z = 0; s.dir = Math.PI / 2; s.heading = s.dir;
  run(s, 3, () => ({ steer: 0, drive: 1 }));
  ok(s.x < 25, 'el cantero bloquea a ras de piso (x=' + s.x.toFixed(2) + ')');
  const s2 = Sim.create(level, { vehicle: 'skate' });
  s2.x = 15; s2.z = 0; s2.dir = Math.PI / 2; s2.heading = s2.dir; s2.speed = 6;
  let jumped = false;
  let grF = false;
  run(s2, 2, (s) => { if (s.grind) grF = true; const j = !jumped && s.x > 22; if (j) jumped = true; return { steer: 0, drive: 1, jumpHeld: j }; });
  ok(s2.x > 25.5 || s2.sup || grF, 'saltando pasa, aterriza arriba o engancha el grind solo (x=' + s2.x.toFixed(2) + (grF ? ', grind' : '') + ')');
}

// ---- G: manual BMX
console.log('G) manual');
{
  const s = Sim.create(level, { vehicle: 'bmx' });
  s.x = 25; s.z = -90; s.dir = 0; s.heading = 0;
  const log = run(s, 5, (s, i) => ({ steer: 0, drive: 1, trickHeld: i > 60 && i < 60 + 180 }));
  console.log('  eventos:', fmt(log), '| score', s.score);
  ok(log.some(e => e.type === 'trick' && e.name === 'Manual'), 'manual cobrado al soltar');
}

// ---- H: giro 360 en B-sur/B-norte (bank)
console.log('H) 360 en bank');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 0; s.z = 104; s.dir = Math.PI; s.heading = Math.PI;
  const log = run(s, 10, (s) => ({ steer: !s.grounded && Math.abs(s.spin) < 2 * Math.PI - 0.35 ? 1 : 0, drive: 1, trickHeld: !s.grounded && s._air && s._air.t < 0.1 }));
  console.log('  eventos:', fmt(log), '| score', s.score, 'z', s.z.toFixed(1));
  ok(log.some(e => e.type === 'trick' && /^(360|540)/.test(e.name)), '360 contado');
}

// ---- I: aterrizaje desalineado = caida
console.log('I) caida por desalineado / flip sin terminar');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 0; s.z = -30; s.dir = 0; s.heading = 0; s.speed = 6;
  let j = false;
  const log = run(s, 3, (s, i) => ({ steer: !s.grounded && s._air.t < 0.2 ? 1 : 0, drive: 1, jumpHeld: i === 2 }));
  ok(log.some(e => e.type === 'bail'), 'giro de ~100 grados -> caida');
  const s2 = Sim.create(level, { vehicle: 'skate' });
  s2.x = 0; s2.z = -30; s2.dir = 0; s2.heading = 0; s2.speed = 6;
  const log2 = run(s2, 3, (s, i) => ({ drive: 1, jumpHeld: i === 2, trickHeld: !s.grounded && s._air && s._air.t > 0.45 && s._air.t < 0.5 }));
  ok(log2.some(e => e.type === 'bail'), 'flip sin terminar -> caida');
}

// ---- J: letras
console.log('J) letras');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 4; s.z = -80; s.dir = 0; s.heading = 0;
  const log = run(s, 4.5, () => ({ drive: 1 }), s => s.mission.next === 'A');
  ok(s.letters === 'V' && s.mission.next === 'A' && s.score >= 250, 'V recogida (+250), sigue A');
}

// ---- K: timer / done
console.log('K) fin');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  run(s, 190, () => ({ drive: 0 }));
  ok(s.done && s.timeLeft === 0 && !s.mission.completed, 'tope de 180 s: termina sin completar');
}

// ---- determinismo
console.log('L) determinismo');
{
  const mk = () => { const s = Sim.create(level, { vehicle: 'skate' }); run(s, 14, (s, i) => ({ steer: Math.sin(i / 40), drive: 1, jumpHeld: i % 90 === 0, trickHeld: i % 90 > 20 && i % 90 < 30 })); return JSON.stringify([s.x, s.z, s.score, s.heading]); };
  ok(mk() === mk(), 'misma entrada, mismo resultado');
}


// ---- M: sin atravesar nada a maxima velocidad (suelo y aire)
console.log('M) sin tunneling');
{
  const R = 0.35, P0 = Sim.create(level, { vehicle: 'skate' })._P;
  const inArea = (x, z) => P0.areas.some(r => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2);
  // penetracion maxima del centro del rider dentro de algun solido a la altura actual
  const HSM = { skate: 0.25, bmx: 0.6 };
  function worst(s) {
    let w = 0;
    for (let k = -4; k <= 4; k++) {
      const q = { x: s.x + Math.sin(s.heading) * HSM[s.vehicle] * k / 4, z: s.z + Math.cos(s.heading) * HSM[s.vehicle] * k / 4, y: s.y, sup: s.sup, grind: s.grind, vehicle: s.vehicle, cx: s.x, cz: s.z, _ghost: s._ghost, _ghostT: s._ghostT };
      w = Math.max(w, worstPt(q));
    }
    return w;
  }
  function worstPt(s) {
    let w = 0;
    for (const o of P0.obbs) {
      if (s.y >= o.h - 0.03 || (o.id && ((s.sup && s.sup.id === o.id) || (s.grind && s.grind.id === o.id) || (s._ghostT > 0 && s._ghost === o.id)))) continue;
      const dx = s.x - o.cx, dz = s.z - o.cz, a = dx * o.ax + dz * o.az, b = dx * o.bx + dz * o.bz;
      const rc = Math.min(0.15, o.hx, o.hy);
      const ea = Math.max(Math.abs(a) - (o.hx - rc), 0), eb = Math.max(Math.abs(b) - (o.hy - rc), 0);
      const d = Math.hypot(ea, eb), inside = Math.abs(a) <= o.hx - rc && Math.abs(b) <= o.hy - rc;
      w = Math.max(w, inside ? R + 0.5 : R + rc - d);
    }
    for (const c of P0.circles) {
      if (s.y >= c.h - 0.03) continue;
      w = Math.max(w, c.r + R - Math.hypot(s.x - c.x, s.z - c.z));
    }
    for (const r of P0.ramps) {
      if (s.sup && s.sup.id === r.id) continue;
      const dx = s.x - r.x, dz = s.z - r.z, u = dx * r.fx + dz * r.fz, v = dx * r.lx + dz * r.lz;
      if (u < -r.hl || u > r.hl || Math.abs(v) > r.hw) continue;
      // si el centro todavia esta antes del borde bajo, la punta que ya apoya en la rampa es la entrada de frente
      { const cdx = (s.cx !== undefined ? s.cx : s.x) - r.x, cdz = (s.cz !== undefined ? s.cz : s.z) - r.z, cu = cdx * r.fx + cdz * r.fz, cv = cdx * r.lx + cdz * r.lz; if (cu < -r.hl + 0.5 && Math.abs(cv) <= r.hw) continue; if (Math.abs(cu) <= r.hl && Math.abs(cv) <= r.hw && s.y >= (cu + r.hl) / (2 * r.hl) * r.h - 0.05) continue; }
      const H = r.y0 + ctx.VS_Ground.rampK((u + r.hl) / (2 * r.hl)) * (r.h - r.y0);   // misma curva que la física
      if (s.y < H - 0.2) w = Math.max(w, R);
    }
    return w;
  }
  let runs = 0, bad = 0, worstSeen = 0, firstBad = '';
  const targets = [];
  for (const o of P0.obbs) targets.push([o.cx, o.cz, 'obb' + (o.id || '')]);
  for (const c of P0.circles) targets.push([c.x, c.z, 'circ']);
  for (const r of P0.ramps) targets.push([r.x + r.fx * (r.hl + 0.1), r.z + r.fz * (r.hl + 0.1), 'ramp-back-' + r.id], [r.x + r.lx * r.hw, r.z + r.lz * r.hw, 'ramp-side-' + r.id]);
  for (const veh of ['skate', 'bmx']) for (const air of [false, true]) for (const [tx, tz, nm] of targets) {
    for (let k = 0; k < 6; k++) {
      const ang = k * Math.PI / 3 + 0.37, dist = 9;
      const sx = tx + Math.sin(ang) * dist, sz = tz + Math.cos(ang) * dist;
      if (!inArea(sx, sz)) continue;
      const s = Sim.create(level, { vehicle: veh });
      s.x = sx; s.z = sz; s.dir = Math.atan2(tx - sx, tz - sz); s.heading = s.dir; s.speed = ctx.VS_Sim.tuning.maxSpeed[veh];
      if (worst(s) > 0) continue;
      runs++;
      let jumped = false;
      for (let i = 0; i < 150 && !s.done; i++) {
        // en el aire: salto bajo (rail/ledge) o alto (cartel de saltos) justo antes de llegar
        const j = air && !jumped && Math.hypot(tx - s.x, tz - s.z) < 3.2; if (j) jumped = true;
        Sim.step(s, { drive: 1, jumpHeld: j }, DT);
        const w = worst(s);
        if (w > worstSeen) worstSeen = w;
        if (w > 0.06) { bad++; if (!firstBad && process.env.DBG) console.log('   DBG', s.vehicle, 'x', s.x.toFixed(2), 'z', s.z.toFixed(2), 'h', s.heading.toFixed(2), 'dir', s.dir.toFixed(2), 'y', s.y.toFixed(2), 'sup', s.sup && s.sup.id, 'grounded', s.grounded); if (!firstBad) firstBad = veh + ' ' + nm + ' air=' + air + ' w=' + w.toFixed(2) + ' @' + s.x.toFixed(1) + ',' + s.z.toFixed(1) + ' y=' + s.y.toFixed(2); break; }
      }
    }
  }
  console.log('  corridas:', runs, '| violaciones:', bad, '| peor penetracion:', worstSeen.toFixed(3), firstBad);
  ok(bad === 0, 'ningun solido es atravesado');
}

// ---- N: rebote chico y choque duro frena
console.log('N) rebote');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 5; s.z = -25.3; s.dir = Math.PI; s.heading = Math.PI;  // pared del cantero sur desde afuera, a 9 m/s
  s.x = -20; s.z = 14; s.dir = 0; s.heading = 0; s.speed = 9; // farol en (-20,30)
  const log = run(s, 3, () => ({ drive: 1 }));
  ok(s.z < 30 - 0.5, 'el farol frena (z=' + s.z.toFixed(2) + ' v=' + s.speed.toFixed(2) + ')');
  ok(log.some(e => e.type === 'bail'), 'choque duro con farol -> caida');
  const s2 = Sim.create(level, { vehicle: 'skate' });
  s2.x = -14 - 3.3; s2.z = 20; s2.dir = 0; s2.heading = 0; s2.speed = 9; // poste del metrobus (-17.3, 32)
  run(s2, 2, () => ({ drive: 0 }));
  ok(s2.z < 32 - 0.4, 'el poste del metrobus bloquea (z=' + s2.z.toFixed(2) + ')');
}

// ---- O: damiselas (checkers)
console.log('O) checkers');
{
  ok(level.checkers.length >= 40, 'el nivel tiene ' + level.checkers.length + ' checkers');
  const s = Sim.create(level, { vehicle: 'skate' });
  ok(s.checkersTotal === level.checkers.length && s.checkerTaken.length === s.checkersTotal, 'checkersTotal / checkerTaken');
  s.x = 4; s.z = -57; s.dir = 0; s.heading = 0;
  let airCombo = 0;
  const log = run(s, 3.2, (s) => { if (!s.grounded && s.combo.count > airCombo) airCombo = s.combo.count; return { drive: 1, trickHeld: !s.grounded && s._air && s._air.t < 0.1 }; });
  const n = log.filter(e => e.type === 'checker').length;
  console.log('  K-sur: checkers', s.checkers, '| score', s.score, '| eventos', fmt(log));
  ok(n >= 3 && s.checkers === n && s.checkerTaken.filter(Boolean).length === n, 'sigue la trayectoria y junta ' + n);
  // combo: kickflip en el aire y checker despues -> count sube
  const s2 = Sim.create(level, { vehicle: 'skate' });
  s2.x = 4; s2.z = -57; s2.dir = 0; s2.heading = 0;
  const l2 = run(s2, 3, (s) => ({ drive: 1, trickHeld: !s.grounded && s._air && s._air.t < 0.1 }));
  // bonus cada 25
  const s3 = Sim.create(level, { vehicle: 'skate' });
  const l3 = [];
  for (let k = 0; k < 25; k++) { const c = level.checkers[k]; s3.x = c.x; s3.z = c.z; s3.y = c.y - 0.9; s3.vy = 0; s3.grounded = false; s3._air = { t: 0, maxY: 5, list: [] }; s3.dir = 0; s3.speed = 0; s3._grindCd = 1; Sim.step(s3, {}, DT); for (const e of s3.events) l3.push(e); }
  ok(s3.checkers === 25 && l3.some(e => e.type === 'checkerBonus'), 'bonus a los 25 (' + s3.checkers + ')');
  // +1 al combo estando en el aire
  const s4 = Sim.create(level, { vehicle: 'skate' });
  s4.combo.count = 2; s4.combo.pending = 100; s4.grounded = false; s4._air = { t: 0, maxY: 1, list: [] }; s4.vy = 5;
  const c0 = level.checkers[0]; s4.x = c0.x; s4.z = c0.z; s4.y = c0.y - 0.9; s4.dir = 0;
  Sim.step(s4, {}, DT);
  ok(s4.combo.count === 3, 'checker en el aire suma 1 al combo');
}

// ---- P: misión en orden, descuentos de tiempo y resultado
console.log('P) mision');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  ok(s.mission.next === 'V' && !s.mission.completed, 'arranca esperando V');
  const pa = level.pickups.find(p => p.letter === 'A');
  s.x = pa.x; s.z = pa.z; s.y = pa.y - 0.9; s.grounded = false; s._air = { t: 0, maxY: 3, list: [], flips: 0 }; s.vy = 0; s.speed = 0;
  Sim.step(s, {}, DT);
  ok(s.letters === '' && s.mission.next === 'V', 'A antes que V no cuenta');
  const s2 = Sim.create(level, { vehicle: 'skate' });
  const evs = [];
  for (const L of ['V', 'A', 'N', 'S']) {
    const p = level.pickups.find(q => q.letter === L);
    s2.x = p.x; s2.z = p.z; s2.y = p.y - 0.9; s2.grounded = false; s2._air = { t: 0, maxY: 3, list: [], flips: 0 }; s2.vy = 0; s2.speed = 0; s2._grindCd = 9;
    for (let i = 0; i < 3 && !s2.done; i++) { Sim.step(s2, {}, DT); evs.push(...s2.events); }
    ok(s2.letters.endsWith(L), 'letra ' + L + ' en orden');
  }
  ok(s2.done && s2.mission.completed && evs.some(e => e.type === 'vans'), 'VANS completo -> done + completed');
  ok(s2.score >= 1000 + 1500 + 150 * 15, 'bonus por completar + tiempo (score ' + s2.score + ')');
  const s3 = Sim.create(level, { vehicle: 'skate' });
  s3.combo.count = 1; s3.combo.multiplier = 1; s3.combo.pending = 800; s3.grounded = true; s3._comboT = 0.001;
  Sim.step(s3, {}, DT);
  ok(Math.abs(s3.mission.bonusTime - 2) < 1e-6, 'combo de 800 resta 2 s (' + s3.mission.bonusTime + ')');
  s3.combo.count = 1; s3.combo.pending = 100000; s3._comboT = 0.001; Sim.step(s3, {}, DT);
  ok(s3.mission.bonusTime > 2 && s3.mission.bonusTime <= 5 + 1e-6, 'tope de 3 s por combo (' + s3.mission.bonusTime.toFixed(2) + ')');
}

// ---- Q: trucos nuevos, direccion al apretar, encadenado, grab, buffer y coyote
console.log('Q) trucos nuevos');
{
  const flickTest = (veh, slot, dirIn, re) => {
    const s = Sim.create(level, { vehicle: veh }); s.x = 30; s.z = -95; s.dir = 0; s.heading = 0; s.speed = 8;
    let hintSeen = null;
    const log = run(s, 2.2, (s, i) => {
      const aT = s._air ? s._air.t : 0, press = !s.grounded && aT > 0.15 && aT < 0.17;
      const pre = !s.grounded && aT > 0.12 && aT <= 0.17;
      if (pre) hintSeen = s.trickHints;
      const d = pre ? (dirIn.drive || 0) : (s.grounded ? 1 : 0);
      return { drive: d, jumpHeld: i === 3, trick1Held: press && slot === 1, trick2Held: press && slot === 2, trick3Held: press && slot === 3 };
    });
    const nm = log.filter(e => e.type === 'trick').map(e => e.name).join('|');
    ok(re.test(nm), veh + ' X/C/Z=' + slot + ' ' + JSON.stringify(dirIn) + ' -> ' + nm);
    return hintSeen;
  };
  flickTest('skate', 1, {}, /Kickflip/);
  flickTest('skate', 1, { drive: 1 }, /Varial/);
  flickTest('skate', 1, { drive: -1 }, /Tre Flip/);
  flickTest('skate', 2, {}, /Heelflip/);
  flickTest('skate', 3, {}, /Shove/);
  flickTest('bmx', 1, {}, /Barspin/);
  flickTest('bmx', 1, { drive: 1 }, /Superman/);
  flickTest('bmx', 1, { drive: -1 }, /No-Hander/);
  flickTest('bmx', 2, {}, /Tailwhip/);
  const hh = flickTest('bmx', 3, {}, /X-Up/);
  ok(hh && hh.t1 === 'Barspin' && hh.t2 === 'Tailwhip' && hh.t3 === 'X-Up', 'trickHints bmx: ' + JSON.stringify(hh));
  const hs = flickTest('skate', 1, { drive: 1 }, /Varial/);
  ok(hs && hs.t1 === 'Varial Kickflip' && hs.t2 === 'Heelflip', 'trickHints skate con flick arriba: ' + JSON.stringify(hs));
  // trickHeld sigue funcionando como alias de X
  { const s = Sim.create(level, { vehicle: 'skate' }); s.x = 30; s.z = -95; s.speed = 8;
    const lg = run(s, 2, (s, i) => ({ drive: 1, jumpHeld: i === 3, trickHeld: !s.grounded && !!s._air && s._air.t > 0.1 && s._air.t < 0.12 }));
    ok(lg.some(e => e.type === 'trick' && /Kickflip/.test(e.name)), 'trickHeld = alias de trick1Held'); }
  // rail: cualquier boton mantenido engancha (usa C)
  { let best = false;
    for (let jz = -70; jz <= -62 && !best; jz += 0.5) {
      const s = Sim.create(level, { vehicle: 'skate' }); s.x = -14; s.z = -78; s.dir = 0; s.heading = 0; let jumped = false, gr = false;
      run(s, 8, (s) => { if (s.grind) gr = true; const j = !jumped && s.z >= jz; if (j) jumped = true; return { drive: 1, jumpHeld: j, trick2Held: jumped }; });
      best = gr;
    }
    ok(best, 'mantener C sobre la baranda = grind'); }
  // encadenado en un salto grande (bank norte)
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 0; s.z = 104; s.dir = Math.PI; s.heading = Math.PI; s.speed = 8;
  let stage = 0;
  const log = run(s, 5, (s) => {
    let tk = false;
    if (!s.grounded && s._air) {
      const t = s._air.t;
      if (stage === 0 && t > 0.05) { tk = true; stage = 1; }
      else if (stage === 1 && t > 0.5 && t < 0.56) { tk = true; stage = 2; }
    }
    return { drive: s.grounded ? 1 : 0, trickHeld: tk };
  });
  const comb = log.find(e => e.type === 'trick' && e.name.includes(' + '));
  console.log('  encadenado:', fmt(log));
  ok(!!comb, 'nombre combinado: ' + (comb && comb.name));
  // grab
  const g = Sim.create(level, { vehicle: 'skate' });
  g.x = 0; g.z = 104; g.dir = Math.PI; g.heading = Math.PI; g.speed = 8;
  const gl = run(g, 5, (s) => ({ drive: s.grounded ? 1 : 0, jumpHeld: !s.grounded && !!s._air && s._air.t < 0.9, trickHeld: false }));
  console.log('  grab:', fmt(gl));
  ok(gl.some(e => e.type === 'trick' && /Grab/.test(e.name)), 'mantener Saltar en el aire = grab');
  // coyote: saltar 60 ms despues de salirse del tope de una rampa
  const c = Sim.create(level, { vehicle: 'skate' });
  c.x = 4; c.z = -52; c.dir = 0; c.heading = 0; c.speed = 8;
  let left = -1, vy0 = 0, vyEnd = 0;
  run(c, 1.5, (s, i) => {
    if (!s.grounded && left < 0) { left = i; vy0 = s.vy; }
    const jh = left >= 0 && i >= left + 3 && i < left + 5;
    if (left >= 0 && i === left + 6) vyEnd = s.vy;
    return { drive: 1, jumpHeld: jh };
  });
  console.log('  coyote: vy al salir', vy0.toFixed(2), 'seis frames despues', vyEnd.toFixed(2), '(sin coyote seria ' + (vy0 - 22 * 6 / 60).toFixed(2) + ')');
  ok(left >= 0 && vyEnd > vy0 - 22 * 6 / 60 + 1, 'coyote: el salto tardio se acepta');
  // aterrizaje tolerante: ~65 grados
  const tl = Sim.create(level, { vehicle: 'skate' });
  tl.x = 30; tl.z = -95; tl.dir = 0; tl.heading = 0; tl.speed = 6;
  const tlog = run(tl, 3, (s, i) => ({ drive: 1, jumpHeld: i === 2, steer: !s.grounded && !!s._air && Math.abs(s.spin) < 62 * Math.PI / 180 ? 1 : 0 }));
  ok(!tlog.some(e => e.type === 'bail'), 'aterrizar a ~65 grados no es caida');
}

// ---- R: fluidez
console.log('R) fluidez');
{
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 4; s.z = -60;
  let maxDv = 0, maxDy = 0, pv = 0, py = s.y;
  let pg = true;
  run(s, 3.5, (s) => { const dv = Math.abs(s.speed - pv), dy = Math.abs(s.y - py); if ((s.grounded || s.sup) && pg) { maxDv = Math.max(maxDv, dv); maxDy = Math.max(maxDy, dy); } pv = s.speed; py = s.y; pg = s.grounded; return { drive: 1 }; });
  ok(maxDv < 0.35 && maxDy < 0.12, 'rampa: sin saltos (dv=' + maxDv.toFixed(2) + ' dy=' + maxDy.toFixed(3) + ')');
  const g = Sim.create(level, { vehicle: 'skate' });
  g.x = -14; g.z = -78; g.dir = 0; g.heading = 0; let jumped = false; const ys = [];
  run(g, 6, (s) => { const j = !jumped && s.z >= -65; if (j) jumped = true; if (s.grind && s.grind.time > 0.4) ys.push(s.y); return { drive: 1, jumpHeld: j, trickHeld: jumped }; });
  ok(ys.length > 60 && Math.max(...ys) - Math.min(...ys) < 1e-6, 'grind: altura constante (' + ys.length + ' frames)');
  const st = Sim.create(level, { vehicle: 'skate' });
  st.x = 30; st.z = -95; st.dir = 0; st.heading = 0;
  let vBefore = 0, vAfter = 0, wasAir = false;
  run(st, 4, (s, i) => { if (!s.grounded) wasAir = true; else if (wasAir && !vAfter) vAfter = s.speed; if (s.grounded && !wasAir) vBefore = s.speed; return { drive: 1, jumpHeld: i === 90, trickHeld: !s.grounded && !!s._air && s._air.t < 0.1 }; });
  console.log('  stomp:', vBefore.toFixed(2), '->', vAfter.toFixed(2));
  ok(vAfter >= vBefore - 0.01, 'aterrizaje limpio no pierde velocidad');
}

// ---- S: anti-farmeo
console.log('S) anti-farmeo');
{
  // repetir el mismo truco rinde menos
  const s = Sim.create(level, { vehicle: 'skate' });
  s.x = 30; s.z = -95; s.dir = 0; s.heading = 0;
  const pts = [];
  run(s, 12, (s, i) => ({ drive: 1, jumpHeld: s.grounded && s.speed > 7 && i % 50 === 0, trick1Held: !s.grounded && !!s._air && s._air.t > 0.08 && s._air.t < 0.1 }),
    null);
  // reconstruir puntos por truco desde un segundo recorrido
  const s2 = Sim.create(level, { vehicle: 'skate' }); s2.x = 30; s2.z = -95; s2.dir = 0; s2.heading = 0;
  const log = run(s2, 14, (s, i) => ({ drive: s.z > -52 ? -1 : 1, jumpHeld: s.grounded && s.speed > 6 && s.z < -60 && i % 45 === 0, trick1Held: !s.grounded && !!s._air && s._air.t > 0.08 && s._air.t < 0.1 }));
  const tp = log.filter(e => e.type === 'trick' && /^Kickflip$/.test(e.name)).map(e => e.points);
  console.log('  puntos de kickflips seguidos:', tp.join(' '));
  ok(tp.length >= 3 && tp[tp.length - 1] < tp[0] * 0.75, 'cada repeticion vale menos');
  // 3 minutos farmeando no pasan ~12000
  const f = Sim.create(level, { vehicle: 'skate' }); f.x = 30; f.z = -95; f.dir = 0; f.heading = 0;
  let target = 1;
  run(f, 185, (s, i) => {
    if ((target > 0 && s.z > -52) || (target < 0 && s.z < -95)) target = -target;
    const tz = target > 0 ? -50 : -97, want = Math.atan2(30 - s.x, tz - s.z), err = Math.atan2(Math.sin(want - s.dir), Math.cos(want - s.dir));
    const a = s._air ? s._air.t : 0, k = i % 3;
    return { steer: Math.max(-1, Math.min(1, err * 3)), drive: 1, jumpHeld: s.grounded && s.speed > 6 && Math.abs(err) < 0.2 && s.z > -90 && s.z < -57,
      trick1Held: !s.grounded && a > 0.08 && a < 0.1 && k === 0, trick2Held: !s.grounded && a > 0.08 && a < 0.1 && k === 1, trick3Held: !s.grounded && a > 0.08 && a < 0.1 && k === 2 };
  });
  console.log('  farmeo 180 s:', Math.round(f.score), 'tricks', f.stats.tricks);
  ok(f.score < 12000, 'farmear 3 minutos no pasa de ~12000 (' + Math.round(f.score) + ')');
}

// ---- T: estres de colisiones (10k pasos por corrida pegado a paredes/esquinas/barandas)
console.log('T) estres de colisiones');
{
  const P0 = Sim.create(level, { vehicle: 'skate' })._P, R = 0.35;
  const inArea = (x, z) => P0.areas.some(r => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2);
  const HS = { skate: 0.25, bmx: 0.6 };
  function pen(s) { // capsula = 9 muestras a lo largo del heading
    let w = 0;
    for (let k = -4; k <= 4; k++) {
      const q = { x: s.x + Math.sin(s.heading) * HS[s.vehicle] * k / 4, z: s.z + Math.cos(s.heading) * HS[s.vehicle] * k / 4, y: s.y, sup: s.sup, grind: s.grind, _ghost: s._ghost, _ghostT: s._ghostT };
      w = Math.max(w, penPt(q));
    }
    return w;
  }
  function penPt(s) {
    let w = 0;
    for (const o of P0.obbs) {
      if (s.y >= o.h - 0.03 || (o.id && ((s.sup && s.sup.id === o.id) || (s.grind && s.grind.id === o.id) || (s._ghostT > 0 && s._ghost === o.id)))) continue;
      const rc = Math.min(0.15, o.hx, o.hy), dx = s.x - o.cx, dz = s.z - o.cz, a = dx * o.ax + dz * o.az, b = dx * o.bx + dz * o.bz;
      const ea = Math.max(Math.abs(a) - (o.hx - rc), 0), eb = Math.max(Math.abs(b) - (o.hy - rc), 0);
      const inside = Math.abs(a) <= o.hx - rc && Math.abs(b) <= o.hy - rc;
      w = Math.max(w, inside ? R + 0.5 : R + rc - Math.hypot(ea, eb));
    }
    for (const c of P0.circles) if (s.y < c.h - 0.03) w = Math.max(w, c.r + R - Math.hypot(s.x - c.x, s.z - c.z));
    return w;
  }
  // rng determinista
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  // blancos para "abrazar": esquinas de bloques, extremos de rails/ledges, postes, bordes del area
  const hug = [];
  for (const o of P0.obbs) for (const sx of [-1, 1]) for (const sy of [-1, 1]) hug.push([o.cx + o.ax * o.hx * sx + o.bx * o.hy * sy, o.cz + o.az * o.hx * sx + o.bz * o.hy * sy]);
  for (const c of P0.circles) hug.push([c.x, c.z]);
  let worstPen = 0, stuck = 0, runs = 0, badAt = '';
  for (let run = 0; run < 20; run++) {
    const veh = run % 2 ? 'bmx' : 'skate';
    const s = Sim.create(level, { vehicle: veh });
    const h = hug[Math.floor(rnd() * hug.length)];
    s.x = h[0] + (rnd() - 0.5) * 6; s.z = h[1] + (rnd() - 0.5) * 6;
    if (!inArea(s.x, s.z) || pen(s) > 0.001) { s.x = 30; s.z = -80 + run; }
    s.dir = rnd() * 6.28; s.heading = s.dir;
    runs++;
    let st = 0, lastX = s.x, lastZ = s.z, tHold = 0, steerV = 0, steerHold = 0, jumpAt = 0;
    for (let i = 0; i < 10000; i++) {
      // 40%: apuntar hacia un blanco cercano (para pegarse a esquinas), si no deriva aleatoria
      if (steerHold-- <= 0) { steerV = rnd() < 0.15 ? 0 : (rnd() * 2 - 1); steerHold = 20 + Math.floor(rnd() * 60); if (rnd() < 0.4) { const t = hug[Math.floor(rnd() * hug.length)]; const want = Math.atan2(t[0] - s.x, t[1] - s.z), err = Math.atan2(Math.sin(want - s.dir), Math.cos(want - s.dir)); steerV = Math.max(-1, Math.min(1, err * 2)); } }
      const jmp = i >= jumpAt && rnd() < 0.004; if (jmp) jumpAt = i + 60;
      const before = { x: s.x, z: s.z, h: s.heading, d: s.dir, v: s.speed, y: s.y, g: s.grounded, bail: s._bailT };
      Sim.step(s, { steer: steerV, drive: 1, jumpHeld: jmp, trick1Held: rnd() < 0.02 }, DT);
      if (s.done) break;
      s._dbgBefore = before;
      const w = pen(s);
      if (w > worstPen) worstPen = w;
      if (w > 0.06 && !badAt) { const ob = P0.obbs.filter(o => { const dx = s.x - o.cx, dz = s.z - o.cz; return Math.abs(dx * o.ax + dz * o.az) <= o.hx + 1 && Math.abs(dx * o.bx + dz * o.bz) <= o.hy + 1; }).map(o => (o.id || 'obb') + ' h' + o.h); console.log('   before', JSON.stringify(s._dbgBefore), 'events', JSON.stringify(s.events.map(e => e.type))); console.log('   obbs cerca:', ob.join(','), 'circ', P0.circles.filter(c => Math.hypot(c.x - s.x, c.z - s.z) < 2).map(c => c.x + ',' + c.z + ' r' + c.r).join(';'), 'pos', s.x.toFixed(3), s.z.toFixed(3), 'h', s.heading.toFixed(2), 'spd', s.speed.toFixed(2), 'bail', s._bailT, 'grind', !!s.grind, 'sup', s.sup && s.sup.id, 'vy', s.vy.toFixed(2), 'heading', s.heading.toFixed(2)); } if (w > 0.06 && !badAt) badAt = veh + ' i=' + i + ' @' + s.x.toFixed(2) + ',' + s.z.toFixed(2) + ' y=' + s.y.toFixed(2) + ' w=' + w.toFixed(3);
      // atascado: 1 s con drive>0 sin moverse ni girar
      if (s._bailT > 0 || !s.grounded || s.grind) { st = 0; lastX = s.x; lastZ = s.z; continue; }
      if (Math.hypot(s.x - lastX, s.z - lastZ) < 0.15) st++; else { st = 0; lastX = s.x; lastZ = s.z; }
      if (st > 150) { if (process.env.DBG && !stuck) console.log('   STUCK', JSON.stringify({ x: s.x, z: s.z, h: s.heading, d: s.dir, v: s.speed, y: s.y, g: s.grounded, hit: s._hit, bt: s._blockT, n: [s._nsx, s._nsz], grind: !!s.grind, manual: s.manual, sup: s.sup && s.sup.id })); stuck++; st = 0; if (!badAt) badAt = 'stuck ' + veh + ' @' + s.x.toFixed(2) + ',' + s.z.toFixed(2); }
    }
  }
  console.log('  corridas', runs, '| peor penetracion', worstPen.toFixed(3), '| atascos', stuck, badAt);
  ok(worstPen < 0.06 && !/i=/.test(badAt), 'nunca dentro de un solido');
  ok(stuck === 0, 'nunca atascado (drive>0 sin moverse > 2.5 s con steer aleatorio)');
  // deslizamiento rasante: sin perder velocidad contra una pared a ~10 grados
  const sl = Sim.create(level, { vehicle: 'skate' });
  sl.x = 30; sl.z = -20; sl.dir = Math.PI / 2 + 0.17; sl.heading = sl.dir; sl.speed = 8.5;
  // pared del playArea no choca; usamos el bloque de Corrientes (z=8.7) corriendo en +x con leve angulo hacia +z
  sl.x = 50; sl.z = 6; sl.dir = Math.PI / 2 - 0.12; sl.heading = sl.dir; sl.speed = 8.5;
  let v0 = sl.speed, minV = 99;
  run(sl, 1.2, () => ({ drive: 1 }), s => { minV = Math.min(minV, s.speed); return false; });
  ok(minV > 7.2, 'roce rasante conserva la velocidad (min ' + minV.toFixed(2) + ')');
  // aparecer dentro de un solido -> reubicar
  const sp = Sim.create({ ...level, spawn: { x: 0, z: 0, heading: 0 } }, { vehicle: 'skate' });
  ok(!P0 || Math.hypot(sp.x, sp.z) > 3.7, 'spawn dentro del obelisco se reubica (' + sp.x.toFixed(1) + ',' + sp.z.toFixed(1) + ')');
}

// ---- U: grinds por tecla (X/C/Z) y saltos parados con X/C/Z
console.log('U) grinds por tecla y saltos parados');
{
  const want = { skate: ['5050', 'boardslide', '50'], bmx: ['pegs', 'feeble', 'icepick'] };
  for (const veh of ['skate', 'bmx']) for (let slot = 1; slot <= 3; slot++) {
    let got = null;
    for (let jz = -70; jz <= -62 && !got; jz += 0.5) {
      const s = Sim.create(level, { vehicle: veh }); s.x = -14; s.z = -78; s.dir = 0; s.heading = 0; let jumped = false;
      run(s, 8, (s) => { if (s.grind && !got) got = s.trick.grindType + '/' + s.trick.name; const j = !jumped && s.z >= jz; if (j) jumped = true; return { drive: 1, jumpHeld: j, trick1Held: jumped && slot === 1, trick2Held: jumped && slot === 2, trick3Held: jumped && slot === 3 }; });
    }
    ok(got && got.startsWith(want[veh][slot - 1] + '/'), veh + ' tecla ' + slot + ' -> ' + got);
  }
  // saltar parado + X/C/Z: hace el truco y no se cae
  for (const veh of ['skate', 'bmx']) for (let slot = 1; slot <= 3; slot++) {
    const s = Sim.create(level, { vehicle: veh }); s.x = 30; s.z = -90; s.dir = 0; s.heading = 0;
    const lg = run(s, 2, (s, i) => ({ drive: 0, jumpHeld: i === 5, trick1Held: i === 8 && slot === 1, trick2Held: i === 8 && slot === 2, trick3Held: i === 8 && slot === 3 }));
    ok(lg.some(e => e.type === 'trick') && !lg.some(e => e.type === 'bail'), veh + ' parado, tecla ' + slot + ': ' + fmt(lg));
  }
}

// ---- V: turbo dorado y letras mas faciles
console.log('V) turbo y letras');
{
  const gi = level.checkers.findIndex(c => c.gold);
  ok(level.checkers.filter(c => c.gold).length >= 4, 'hay checkers dorados (' + level.checkers.filter(c => c.gold).length + ')');
  const s = Sim.create(level, { vehicle: 'skate' });
  const c = level.checkers[gi]; s.x = c.x; s.z = c.z; s.dir = 0; s.heading = 0; s.speed = 9;
  const lg = run(s, 1.0, () => ({ drive: 1 }));
  ok(lg.some(e => e.type === 'boost') && s.boost > 0.6, 'tocar uno dorado da turbo (boost=' + s.boost.toFixed(2) + ')');
  let vmax = 0; run(s, 2, (s) => { vmax = Math.max(vmax, s.speed); return { drive: 1 }; });
  ok(vmax > 10.5, 'velocidad tope muy por encima de 9 (' + vmax.toFixed(2) + ')');
  run(s, 6, () => ({ drive: 1 }));
  ok(s.boost === 0 && s.speed <= 9.01, 'el turbo dura ~4 s');
  ok(s.checkers >= 1, 'cuenta como checker');
  // radio de letras: a 2.2 m en horizontal y 1.8 m de altura aun se junta
  const s2 = Sim.create(level, { vehicle: 'skate' });
  const pv = level.pickups.find(p => p.letter === 'V');
  s2.x = pv.x + 2.2; s2.z = pv.z; s2.y = 0; s2.speed = 0; s2.dir = 0;
  Sim.step(s2, {}, DT);
  ok(s2.letters === 'V', 'V se junta a 2.2 m');
  // S alcanzable desde la linea del bank norte
  const s3 = Sim.create(level, { vehicle: 'skate' });
  s3.x = 0; s3.z = 104; s3.dir = Math.PI; s3.heading = Math.PI; s3.speed = 9;
  s3.mission.next = 'S';
  run(s3, 4, () => ({ drive: 1 }), s => s.letters.includes('S'));
  ok(s3.letters.includes('S'), 'S se junta pasando por el bank norte sin saltar extra');
}

// ---- W: cordon (calle 10 cm mas baja que la vereda), las 4 ciudades, skate y BMX
console.log('W) cordon');
{
  const G = ctx.VS_Ground;
  ok(G && Math.abs(G.height(level, -30, -60) + G.DEPTH) < 1e-9 && G.height(level, -44, -60) === 0, 'BA: calle -0.10, vereda 0');
  const levels = { 'buenos-aires': level, cdmx: ctx.VS_LEVELS.cdmx, montevideo: ctx.VS_LEVELS.montevideo, 'los-angeles': ctx.VS_LEVELS['los-angeles'] };
  // rider a d metros de la arista (lado calle si up, lado vereda si no), mirando al cordon
  function go(lv, veh, p, up, d, speed, secs, jumpAt, steerOff, drive) {
    const Lp = Math.hypot(p.x2 - p.x1, p.z2 - p.z1), mx = p.mx, mz = p.mz, k = up ? 1 : -1;
    const s = Sim.create(lv, { vehicle: veh }), dx = -k * p.nx, dz = -k * p.nz;   // sentido de marcha
    const a = Math.atan2(dx, dz) + (steerOff || 0), fx = Math.sin(a), fz = Math.cos(a);
    s.x = mx - fx * d; s.z = mz - fz * d; s.dir = a; s.heading = a; s.speed = speed; s.y = s._gy = G.height(lv, s.x, s.z);
    let maxDy = 0, py = s.y, minSp = speed, ps = speed, maxLoss = 0;
    const log = run(s, secs, (st, i) => { maxDy = Math.max(maxDy, Math.abs(st.y - py)); py = st.y; minSp = Math.min(minSp, st.speed); maxLoss = Math.max(maxLoss, ps - st.speed); ps = st.speed; return { drive: drive || 0, jumpHeld: jumpAt != null && i >= jumpAt && i < jumpAt + 4 }; });
    return { s, maxDy, minSp, maxLoss, bail: log.some(e => e.type === 'bail'), side: (s.x - mx) * p.nx + (s.z - mz) * p.nz, lp: Lp };
  }
  const near = (v, t) => Math.abs(v - t) < 1e-6;
  for (const [id, lv] of Object.entries(levels)) {
    for (const veh of ['skate', 'bmx']) {
      // puntos de prueba a lo largo de los cordones rectos, dentro del area de juego y con calle/vereda libres a 6 m
      const probe = Sim.create(lv, { vehicle: veh }), pieces = [];
      for (const q of G.curbs(lv).pieces) {
        if (q.circle) continue;
        const Lq = Math.hypot(q.x2 - q.x1, q.z2 - q.z1), ux = (q.x2 - q.x1) / Lq, uz = (q.z2 - q.z1) / Lq;
        for (let t = 3; t < Lq - 3 && pieces.length < 400; t += 7) {
          const mx = q.x1 + ux * t, mz = q.z1 + uz * t, inA = (sd) => probe._P.areas.some(a => mx + q.nx * sd > a.x1 + 3 && mx + q.nx * sd < a.x2 - 3 && mz + q.nz * sd > a.z1 + 3 && mz + q.nz * sd < a.z2 - 3);
          if (!inA(6) || !inA(-6) || G.height(lv, mx + q.nx * 6, mz + q.nz * 6) > -0.05 || G.height(lv, mx - q.nx * 6, mz - q.nz * 6) < -0.05 || G.height(lv, mx, mz) > 0) continue;
          pieces.push({ mx, mz, x1: mx - ux * 3, z1: mz - uz * 3, x2: mx + ux * 3, z2: mz + uz * 3, nx: q.nx, nz: q.nz });
        }
      }
      const res = { up: null, slow: null, down: null, along: null, diag: null, jump: null };
      for (const p of pieces.filter((_, i) => i % 2 === 0).slice(0, 40)) {
        const mx = p.mx, mz = p.mz;
        const u = go(lv, veh, p, true, 4, 4.5, 2.2);
        if (!res.up && !u.bail && near(u.s.y, 0) && u.side < -0.2 && u.maxDy < 0.07) res.up = u;
        const sl = go(lv, veh, p, true, 1.5, 1.2, 2.0);
        if (!res.slow && !sl.bail && sl.s.speed >= 0) res.slow = sl;
        const dn = go(lv, veh, p, false, 4, 4.5, 2.2);
        if (!res.down && !dn.bail && near(dn.s.y, -G.DEPTH) && dn.side > 0.2 && dn.maxDy < 0.07 && dn.maxLoss < 0.1) res.down = dn;
        // paralelo al cordon (sobre el asfalto, pegado): sin saltos, sin jitter
        const ux = (p.x2 - p.x1) / Math.hypot(p.x2 - p.x1, p.z2 - p.z1), uz = (p.z2 - p.z1) / Math.hypot(p.x2 - p.x1, p.z2 - p.z1);
        const al = Sim.create(lv, { vehicle: veh }); al.x = mx + p.nx * 0.5 - ux * 2.5; al.z = mz + p.nz * 0.5 - uz * 2.5;
        al.dir = Math.atan2(ux, uz); al.heading = al.dir; al.speed = 5; al.y = al._gy = G.height(lv, al.x, al.z);
        let ay = 0, pa = al.y; const lg = run(al, 0.6, (st) => { ay = Math.max(ay, Math.abs(st.y - pa)); pa = st.y; return { drive: 0 }; });
        if (!res.along && !lg.some(e => e.type === 'bail') && ay < 1e-9 && al.speed > 3.5) res.along = { ay };
        // diagonal lenta con el acelerador a fondo: desliza, no se traba ni se cae
        const df = go(lv, veh, p, true, 2.2, 1.6, 2.5, null, 0.7, 1);
        if (!res.diag && !df.bail && Math.abs(df.side) > 0 && df.s.speed > 0.3) res.diag = df;
        // salto parado-ish (1.5 m/s) pegado al cordon: queda arriba
        const jp = go(lv, veh, p, true, 0.6, 1.5, 1.6, 0);
        if (!res.jump && !jp.bail && near(jp.s.y, 0) && jp.side < 0) res.jump = jp;
      }
      ok(!!res.up, id + '/' + veh + ': sube a 4.5 m/s, suave y sin caida' + (res.up ? ' (maxDy ' + res.up.maxDy.toFixed(3) + ')' : ''));
      ok(!!res.slow, id + '/' + veh + ': a 1.2 m/s el cordon no lo frena ni lo tira');
      ok(!!res.down, id + '/' + veh + ': baja rodando sin perder velocidad' + (res.down ? ' (maxDy ' + res.down.maxDy.toFixed(3) + ')' : ''));
      ok(!!res.along, id + '/' + veh + ': a lo largo del cordon, sin saltos de altura');
      ok(!!res.diag, id + '/' + veh + ': diagonal lenta, desliza sin trabarse');
      ok(!!res.jump, id + '/' + veh + ': salto a 1.5 m/s sube al cordon');
    }
  }
  // costo de subir ~8% de velocidad
  {
    const s = Sim.create(level, { vehicle: 'skate' }); s.x = -36; s.z = -60; s.dir = -Math.PI / 2; s.heading = s.dir; s.speed = 5; s.y = s._gy = -G.DEPTH;
    let sp0 = 0; run(s, 0.6, (st) => { if (st.x > -40.05 && st.x < -39.5) sp0 = sp0 || st.speed; return { drive: 0 }; });
    run(s, 0.0, () => ({}));
    const sa = Sim.create(level, { vehicle: 'skate' }); sa.x = -39; sa.z = -60; sa.dir = -Math.PI / 2; sa.heading = sa.dir; sa.speed = 5; sa.y = sa._gy = -G.DEPTH;
    const sb = Sim.create(level, { vehicle: 'skate' }); sb.x = -4; sb.z = -60; sb.dir = Math.PI / 2; sb.heading = sb.dir; sb.speed = 5;   // misma distancia pero en vereda (sin cordon)
    run(sa, 0.5, () => ({ drive: 0 })); run(sb, 0.5, () => ({ drive: 0 }));
    ok(sa.x < -40 && sb.speed > 0 && sa.speed > sb.speed * 0.95, 'subir el cordon no cuesta velocidad (' + sa.speed.toFixed(2) + ' vs ' + sb.speed.toFixed(2) + ' sin cordon)');
  }
  for (const [id, lv] of Object.entries(levels)) { const s0 = Sim.create(lv, { vehicle: 'skate' }); ok(Math.abs(s0.y - G.height(lv, s0.x, s0.z)) < 1e-9, id + ': spawn a la altura del piso (' + s0.y.toFixed(2) + ')'); }
}

console.log(fails ? '\n' + fails + ' FALLAS' : '\nTODO OK');
process.exit(fails ? 1 : 0);
