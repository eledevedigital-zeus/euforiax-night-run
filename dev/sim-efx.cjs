// Prueba de la sim a pie: bot que recorre E → F → X corriendo y baila al final. node dev/sim-efx.cjs
global.window = global;
require('../js/levels/efx-night.js'); require('../js/ground.js'); require('../js/sim.js');
const L = VS_LEVELS['efx-night'], S = VS_Sim.create(L, { character: {} });
const WP = [[-6, -56], [-8.6, -52], [-2, -44], [8.6, -23], 'E', [4, -10], [0, 0], [-4, 12], [-8.6, 23], 'F', [-4, 14], [0, 1], [30, 1], [50, 2], [54, 8], 'X'];
let w = 0, t = 0, evs = {}, log = [];
function inputTo(tx, tz) {
  const want = Math.atan2(tx - S.x, tz - S.z); let d = want - S.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
  return { steer: Math.max(-1, Math.min(1, d * 3)), drive: Math.abs(d) > 1.2 ? 0.3 : 1 };
}
while (!S.done && t < 80) {
  let inp = {};
  const p = WP[Math.min(w, WP.length - 1)];
  if (typeof p === 'string') { if (S.letters.includes(p)) w++; else inp = inputTo(...L.pickups.find(q => q.letter === p) ? [L.pickups.find(q => q.letter === p).x, L.pickups.find(q => q.letter === p).z] : [0, 0]); }
  else { inp = inputTo(p[0], p[1]); if (Math.hypot(S.x - p[0], S.z - p[1]) < 1.6) w++; }
  if (w >= WP.length) inp = { trick1Held: true };
  VS_Sim.step(S, inp, 1 / 60); t += 1 / 60;
  for (const e of S.events) { evs[e.type] = (evs[e.type] || 0) + 1; if (/pickup|efx|timeUp|combo|storeVisit/.test(e.type)) log.push(t.toFixed(2) + ' ' + JSON.stringify(e)); }
}
console.log(log.join('\n'));
if (S.mission.target !== null) console.log('WARN target should be null at end');
console.log('done', S.done, 'completed', S.completed, 'score', S.score, 'clock', S.mission.time.toFixed(1), 'real', t.toFixed(1), 'dist', S.stats.distance.toFixed(0), evs);
// tienda: re-entrada sin puntos
{ const R = VS_Sim.create(L, {}); const w = L.store.window, evs2 = [];
  const go = (x, z) => { R.x = x; R.z = z; VS_Sim.step(R, {}, 1 / 60); evs2.push(...R.events.filter(e => e.type === 'storeVisit')); };
  go(w.x, w.z); go(w.x + 1, w.z); go(w.x, w.z + 12); go(w.x, w.z); go(w.x, w.z + 6.5); go(w.x, w.z);
  console.log('storeVisits', JSON.stringify(evs2), 'score', R.score, 'target', JSON.stringify(R.mission.target)); }
// baile libre aislado: 5 pasos encadenados cerca de VELVET
const D = VS_Sim.create(L, {}); D.x = -8; D.z = -20; let tt = 0;
while (tt < 6) { VS_Sim.step(D, { trick2Held: true }, 1 / 60); tt += 1 / 60; for (const e of D.events) if (e.type === 'danceMove') console.log('move', e.points, e.multiplier, e.near); }
VS_Sim.step(D, {}, 1 / 60); for (let i = 0; i < 200; i++) { VS_Sim.step(D, {}, 1 / 60); for (const e of D.events) if (e.type === 'combo') console.log('combo', e); }
console.log('dance score', D.score);
// time up
const U = VS_Sim.create(L, {}); let n = 0; while (!U.done && n < 4000) { VS_Sim.step(U, {}, 1 / 60); n++; } console.log('timeUp at', (n / 60).toFixed(2), U.completed);
