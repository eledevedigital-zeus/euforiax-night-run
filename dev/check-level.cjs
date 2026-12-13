// Valida un nivel sin navegador:  node dev/check-level.cjs [idDelNivel]   (por defecto: cdmx)
//  1) sim: sin NaN en corridas con bot (skate y BMX), letras alcanzables (suelo / baranda / rampa simulada),
//     ningún checker ni letra dentro de un sólido, todo dentro del área jugable.
//  2) mundo (con world.js cargado en node y un renderer de mentira): el nivel carga sin errores, cuenta draw calls
//     contra buenos-aires y verifica que los colliders cubran lo que dibujan los modelos y el Ángel/callejero.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const id = process.argv[2] || 'cdmx';
let fails = 0;
const ok = (c, msg, extra) => { if (!c) fails++; console.log((c ? '  ok  ' : ' FAIL ') + msg + (extra ? '  ' + extra : '')); };

// ------------------------------------------------------------------ 1) simulación
const sctx = { console, Math }; sctx.window = sctx; vm.createContext(sctx);
const load = (c, f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f });
load(sctx, `js/levels/${id}.js`); load(sctx, 'js/ground.js'); load(sctx, 'js/sim.js');
const level = sctx.VS_LEVELS[id], Sim = sctx.VS_Sim, DT = 1 / 60, C = Sim.tuning.checkerCenter;
console.log('Nivel', id, '·', level.name.es);
ok(level.cityId === id && level.id === id, 'id y cityId');
ok(level.site && level.cheer && level.cheer.es.includes('{nombre}') && level.cheer.en.includes('{nombre}'), 'site y cheer es/en', level.site);
const P0 = Sim.create(level, { vehicle: 'skate' })._P;
const R = 0.35;
function solidAt(P, x, y, z, ry, pad) {      // rider (radio R) a altura ry choca con algo?
  for (const o of P.obbs) { if (ry >= o.h - 0.03) continue; const dx = x - o.cx, dz = z - o.cz, a = dx * o.ax + dz * o.az, b = dx * o.bx + dz * o.bz;
    if (Math.hypot(Math.max(Math.abs(a) - o.hx, 0), Math.max(Math.abs(b) - o.hy, 0)) < R + pad) return 'obb'; }
  for (const c of P.circles) { if (ry >= c.h - 0.03) continue; if (Math.hypot(x - c.x, z - c.z) < c.r + R + pad) return 'circle'; }
  for (const r of P.ramps) { const dx = x - r.x, dz = z - r.z, u = dx * r.fx + dz * r.fz, v = dx * r.lx + dz * r.lz;
    if (Math.abs(u) <= r.hl + 0.3 && Math.abs(v) <= r.hw + 0.3 && ry < (Math.max(0, Math.min(1, (u + r.hl) / (2 * r.hl))) * r.h) - 0.1) return 'ramp'; }
  return null;
}
const inArea = (x, z, m) => P0.areas.some(a => x >= a.x1 + m && x <= a.x2 - m && z >= a.z1 + m && z <= a.z2 - m);
const bad = [];
level.checkers.forEach((k, i) => {
  const why = solidAt(P0, k.x, k.y, k.z, k.y - C, 0.15);
  if (why) bad.push(`#${i} (${k.x},${k.y},${k.z}) dentro de ${why}`);
  if (!inArea(k.x, k.z, 0.5)) bad.push(`#${i} (${k.x},${k.z}) fuera del área jugable`);
});
bad.forEach(b => console.log('        ' + b));
ok(!bad.length, `checkers: ${level.checkers.length} (${level.checkers.filter(k => k.gold).length} dorados), ninguno dentro de un sólido`);
ok(level.checkers.length >= 50 && level.checkers.filter(k => k.gold).length === 5, 'checkers: ~55 con 5 dorados');
const lettersOk = level.pickups.map(p => p.letter).join('') === 'VANS';
ok(lettersOk, 'letras V-A-N-S en orden');
ok(level.session.seconds === 90, 'sesión de 90 s');
ok(P0.surfaces.length > 0 && level.blocks.length >= 6 && level.features.length >= 15, 'datos básicos (superficies, manzanas, features)');

// sin NaN: bot recorriendo la ruta, skate y BMX, con trucos y saltos
function finiteState(s) { return ['x', 'y', 'z', 'speed', 'vy', 'dir', 'heading', 'score', 'pitch', 'lean'].every(k => Number.isFinite(s[k])); }
const ROUTE = [[4, -53], [4, -40], [30, -30], [30, 20], [11.5, 28], [11.5, 33, 'grind'], [11.5, 66], [30, 62], [30, 14], [42, 4], [70, 1.5], [46, 4], [34, 14], [30, 50], [30, 96], [8, 102], [0, 96], [0, 78]];
function bot(vehicle, wild) {
  const s = Sim.create(level, { vehicle });
  let wp = 0, nan = false, jumped = false, rnd = 12345;
  const rn = () => (rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 100 * 60 && !s.done; i++) {
    const [wx, wz, act] = ROUTE[Math.min(wp, ROUTE.length - 1)];
    if (Math.hypot(wx - s.x, wz - s.z) < 3.5 && wp < ROUTE.length - 1) wp++;
    const err = Math.atan2(Math.sin(Math.atan2(wx - s.x, wz - s.z) - s.dir), Math.cos(Math.atan2(wx - s.x, wz - s.z) - s.dir));
    let steer = Math.max(-1, Math.min(1, err * 3)), jump = false, t1 = false;
    if (act === 'grind' && !jumped && s.z > 29.5 && Math.abs(s.x - 11.5) < 1) { jump = true; jumped = true; }
    if (jumped && (s.grind || !s.grounded) && s.z < 64) t1 = true;
    if (!s.grounded && s._air && s._air.t > 0.08 && s._air.t < 0.1) t1 = true;
    if (wild) { steer = rn() * 2 - 1; jump = rn() < 0.05; t1 = rn() < 0.1; }
    Sim.step(s, { steer, drive: wild ? (rn() < 0.7 ? 1 : -1) : 1, jumpHeld: jump, trickHeld: t1, trick1Held: t1 }, DT);
    if (!finiteState(s)) { nan = true; break; }
  }
  return { nan, s };
}
for (const v of ['skate', 'bmx']) {
  const a = bot(v, false), b = bot(v, true);
  ok(!a.nan && !b.nan, `sin NaN (${v}): ruta y corrida caótica`, `ruta: ${a.s.letters || '-'} · score ${a.s.score} · checkers ${a.s.checkers}/${a.s.checkersTotal}`);
}

// letras alcanzables: desde el piso, o con la trayectoria simulada de cada rampa / baranda
const T = Sim.tuning;
const reach = level.pickups.map(() => null);
const hit = (p, s) => Math.hypot(s.x - p.x, s.z - p.z) <= T.pickupRadius && Math.abs(p.y - (s.y + T.pickupCenter)) <= T.pickupVTol;
level.pickups.forEach((p, i) => {
  const why = solidAt(P0, p.x, p.y, p.z, Math.max(0, p.y - 1), 0.0);
  if (why && p.y < 3) reach[i] = null;
  if (p.y - T.pickupCenter <= T.pickupVTol && !why) reach[i] = 'piso';
});
const samples = [];
for (const f of level.features.filter(f => f.type === 'ramp')) {
  const fx = Math.sin(f.rot), fz = Math.cos(f.rot);
  for (const veh of ['skate', 'bmx']) for (const lateral of [-1, 0, 1]) for (const jumpAtLip of [false, true]) {
    const s = Sim.create(level, { vehicle: veh });
    const d0 = 12 + f.len / 2, off = lateral * f.w * 0.25;
    s.x = f.x - fx * d0 + fz * off * -1; s.z = f.z - fz * d0 + fx * off; s.dir = f.rot; s.heading = f.rot;
    let flew = false, landed = 0;
    for (let i = 0; i < 300; i++) {
      const u = (s.x - f.x) * fx + (s.z - f.z) * fz;
      Sim.step(s, { drive: 1, jumpHeld: jumpAtLip && u > f.len / 2 - 0.6 && u < f.len / 2 + 0.2 && s.grounded }, DT);
      if (!Number.isFinite(s.x)) break;
      samples.push({ x: s.x, y: s.y, z: s.z, from: f.id });
      if (!s.grounded) flew = true; else if (flew && ++landed > 20) break;
    }
  }
}
level.pickups.forEach((p, i) => {
  if (reach[i]) return;
  const m = samples.find(s => hit(p, s)); if (m) reach[i] = 'rampa ' + m.from;
});
level.pickups.forEach((p, i) => ok(!!reach[i], `letra ${p.letter} alcanzable`, reach[i] || '(sin forma de llegar)'));

// ------------------------------------------------------------------ 2) mundo con renderer de mentira
function stubWorld() {
  const sb = { console, Math, performance: { now: () => Date.now() }, setTimeout, clearTimeout };
  sb.window = sb; sb.self = sb; sb.devicePixelRatio = 1; sb.innerWidth = 1280; sb.innerHeight = 720; sb.addEventListener = () => {};
  const noop = () => {};
  const g2d = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 10 }) : (/^create/.test(String(k)) ? () => g2d() : noop))), set: (t, k, v) => { t[k] = v; return true; } });
  sb.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => g2d(), addEventListener: noop }), getElementById: () => ({ clientWidth: 1280, clientHeight: 720 }), createElementNS: () => ({}) };
  vm.createContext(sb);
  load(sb, 'three.min.js');
  const TH = sb.THREE;
  TH.WebGLRenderer = function () { return new Proxy({ shadowMap: {}, capabilities: { getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, info: { render: { calls: 0 } }, domElement: {} }, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } }); };
  load(sb, 'js/ground.js'); load(sb, 'js/render/world.js');
  return sb;
}
function renderables(W) { let n = 0, tris = 0; W.scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.visible) { n++; } }); return n; }

let sb;
try { sb = stubWorld(); } catch (e) { console.log(' (mundo no verificable en node: ' + e.message + ')'); }
if (sb) {
  const W = sb.VS_World, errors = [], origErr = console.error;
  const cityFile = path.join(root, `js/render/cities/${id}.js`);
  // referencia: buenos-aires sin tocar
  load(sb, 'js/levels/buenos-aires.js');
  W.init({}); W.load(sb.VS_LEVELS['buenos-aires']);
  const baN = renderables(W);
  // el nivel nuevo + su archivo de ciudad
  if (fs.existsSync(cityFile)) load(sb, `js/render/cities/${id}.js`);
  load(sb, `js/levels/${id}.js`);
  console.error = (...a) => { errors.push(a.map(String).join(' ')); };
  let probe = null;
  W.models.__probe = (c) => { probe = probe || c; };
  W.load(sb.VS_LEVELS[id]);
  const N = renderables(W);
  console.error = origErr;
  errors.forEach(e => console.log('        ' + e.slice(0, 200)));
  ok(!errors.length, 'world.load sin errores');
  ok(N - baN <= 40, `draw calls: ${N} (buenos-aires ${baN}, diferencia ${N - baN}, tope +40)`);
  ok(!!(W.landmarks['angel-independencia'] && W.landmarks['cdmx-callejero']), 'landmarks registrados');

  // cobertura de colliders: re-ejecuta cada modelo con un ctx real y compara lo dibujado con el collider
  W.load({ id: 'probe', cityId: 'probe', theme: {}, spawn: { x: 0, z: 0, heading: 0 }, playArea: [{ x1: -20, z1: -20, x2: 20, z2: 20 }], surfaces: [], blocks: [], colliders: [{ kind: 'circle', x: 0, z: 0, r: 0.1, h: 1, model: '__probe' }], features: [], landmarks: [], decor: {}, checkers: [], pickups: [] });
  if (probe) {
    const c = probe, KEYS = ['solid', 'metal', 'glow', 'landmark', 'decal', 'signs', 'shows', 'promo', 'flat'];
    const snap = () => { const o = {}; KEYS.forEach(k => { o[k] = c.b(k).pos.length; }); const st = c.__cdmx; o.atlas = st ? st.ab.pos.length : 0; return o; };
    const newVerts = (n0) => { const out = []; KEYS.forEach(k => { const p = c.b(k).pos; for (let i = n0[k]; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]); }); if (c.__cdmx) { const p = c.__cdmx.ab.pos; for (let i = n0.atlas; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]); } return out; };
    const lvl = sb.VS_LEVELS[id];
    const inside = (k, v, tol) => {
      if (k.kind === 'circle') return Math.hypot(v[0] - k.x, v[2] - k.z) <= k.r + tol;
      const r = k.rot || 0, sn = Math.sin(r), cs = Math.cos(r), dx = v[0] - k.x, dz = v[2] - k.z, a = dx * cs - dz * sn, b = dx * sn + dz * cs;
      return Math.abs(a) <= k.w / 2 + tol && Math.abs(b) <= k.d / 2 + tol;
    };
    // a) modelos con collider: todo lo que dibujan (a nivel de piso y por debajo de la altura del collider) cae dentro de su huella
    const MODELS = ['metrobus-bus', 'pesero', 'puesto-tacos', 'carrito-elote', 'ecobici'];
    for (const k of lvl.colliders.filter(k => MODELS.includes(k.model))) {
      const n0 = snap(); W.models[k.model](c, k);
      const vs = newVerts(n0).filter(v => v[1] > 0.05 && v[1] < k.h);
      const out = vs.filter(v => !inside(k, v, 0.35));
      ok(out.length === 0, `collider cubre '${k.model}' en (${k.x},${k.z})`, out.length ? `${out.length} vértices afuera, p. ej. ${out[0].map(v => v.toFixed(2))}` : `${vs.length} vértices`);
    }
    // b) el Ángel entero dentro de su plataforma
    {
      const ang = lvl.colliders.find(k => k.model === 'angel-base'), n0 = snap();
      W.landmarks['angel-independencia'](c, lvl.landmarks.find(l => l.id === 'angel-independencia'));
      const vs = newVerts(n0), out = vs.filter(v => !inside(ang, v, 0.05));
      const top = Math.max.apply(null, vs.map(v => v[1]));
      ok(out.length === 0, 'collider cubre el Ángel', out.length ? `${out.length} afuera, p. ej. ${out[0].map(v => v.toFixed(2))}` : `${vs.length} vértices, altura ${top.toFixed(1)} m`);
      ok(top >= 40 && top <= 48, 'Ángel: altura total ~43 m (columna ~36 m + Victoria)', top.toFixed(1));
    }
    // c) callejero: nada sólido entre 0,05 y 2 m de altura fuera de un collider (techos, papel picado y carteles están más arriba)
    {
      const n0 = snap(); W.landmarks['cdmx-callejero'](c, lvl.landmarks.find(l => l.id === 'cdmx-callejero'));
      const vs = newVerts(n0).filter(v => v[1] > 0.05 && v[1] < 2.0);
      const out = vs.filter(v => !lvl.colliders.some(k => inside(k, v, 0.3)) && !lvl.features.some(f => f.type !== 'ramp' && Math.hypot(v[0] - (f.x1 + f.x2) / 2, v[2] - (f.z1 + f.z2) / 2) < 40));
      ok(out.length === 0, 'colliders cubren los sólidos del callejero (<2 m)', out.length ? `${out.length} afuera, p. ej. ${out[0].map(v => v.toFixed(2))}` : `${vs.length} vértices`);
    }
  } else console.log(' (no se pudo capturar el contexto del mundo)');
}
console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK');
process.exit(fails ? 1 : 0);
