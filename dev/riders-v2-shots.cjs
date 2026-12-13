// Capturas de personajes v2:  node dev/riders-v2-shots.cjs   (necesita un servidor estático en :8765 → python3 -m http.server 8765)
// Deja dev/_shots/riders-v2-*.png: fila de 4 cuerpos × estilos, caras, espaldas, cuadros del baile de puerta, bailes libres y cámaras del baile.
const path = require('node:path');
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node-tools/node_modules/playwright'); }
const OUT = path.join(__dirname, '_shots'), URL = (process.env.EFX_URL || 'http://localhost:8765') + '/dev/riders-v2.html?clean=1&pause=1';
const H = (st, c) => ({ style: st, color: c });
const ROW1 = [
  { body: 'curvy', style: 'fetish', skin: 0, hair: H('long', '#17110e') }, { body: 'slim', style: 'sado', skin: 1, hair: H('bob', '#a83a1e') },
  { body: 'athletic', style: 'gatubela', skin: 2, hair: H('short', '#17110e') }, { body: 'broad', style: 'raso', skin: 3, hair: H('buzz', '#17110e') },
  { body: 'athletic', style: 'harness', skin: 4, hair: H('curly', '#17110e') }, { body: 'broad', style: 'drag', skin: 1, hair: H('diva', '#17110e') },
  { body: 'curvy', style: 'raso', skin: 2, hair: H('long', '#3a2416') }, { body: 'slim', style: 'gatubela', skin: 0, hair: H('ponytail', '#d9bd72') }];
const ROW2 = [
  { body: 'curvy', style: 'drag', skin: 3, hair: H('diva', '#c8102e') }, { body: 'slim', style: 'fetish', skin: 4, hair: H('braids', '#17110e') },
  { body: 'athletic', style: 'sado', skin: 0, hair: H('short', '#3a2416'), beard: 'stubble' }, { body: 'broad', style: 'harness', skin: 1, hair: H('short', '#7a5230'), beard: 'beard' },
  { body: 'curvy', style: 'sado', skin: 4, hair: H('afro', '#17110e') }, { body: 'slim', style: 'raso', skin: 1, hair: H('bun', '#a83a1e'), accent: '#141417' },
  { body: 'athletic', style: 'fetish', skin: 3, hair: H('buzz', '#17110e') }, { body: 'broad', style: 'gatubela', skin: 2, hair: H('long', '#17110e'), accent: '#d3122f' }];
const DANCER = { body: 'curvy', style: 'fetish', skin: 1, hair: H('long', '#17110e') }, DIVA = { body: 'athletic', style: 'drag', skin: 2, hair: H('diva', '#f5b921') };
const DOOR_T = [0.35, 0.75, 1.1, 1.5, 1.8, 2.1, 2.65, 2.9, 3.15, 3.4, 3.9, 4.3, 4.8];
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1800, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); pg.on('pageerror', e => errs.push('PAGEERR ' + e.message));
  await pg.goto(URL); await pg.waitForTimeout(700);
  const shot = async (name, js, w, h) => { if (w) await pg.setViewportSize({ width: w, height: h }); const r = await pg.evaluate(js); await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(OUT, 'riders-v2-' + name + '.png') }); console.log(name, JSON.stringify(r)); };
  const J = JSON.stringify;
  await shot('lineup-1', `PV.shot({list:${J(ROW1)},anim:'idle',t:1.2,cam:'row',gap:0.9})`, 1800, 760);
  await shot('lineup-2', `PV.shot({list:${J(ROW2)},anim:'idle',t:1.2,cam:'row',gap:0.9})`, 1800, 760);
  await shot('back', `PV.shot({list:${J(ROW1)},anim:'idle',t:1.2,cam:'back',gap:0.95})`, 1800, 700);
  await shot('walk', `PV.shot({list:${J(ROW1)},anim:'walk',t:1.3,cam:'34',gap:0.95})`, 1800, 700);
  await shot('faces-1', `PV.shot({list:${J(ROW1.slice(0, 4))},anim:'idle',t:1.2,cam:'faces',gap:0.5})`, 1800, 620);
  await shot('faces-2', `PV.shot({list:${J(ROW1.slice(4))},anim:'idle',t:1.2,cam:'faces',gap:0.5})`, 1800, 620);
  await shot('door-frames', `PV.shot({list:${J(DOOR_T.map(() => DANCER))},offs:${J(DOOR_T)},anim:'door',cam:'row',t:0,gap:0.95})`, 1900, 640);
  await shot('door-frames-diva', `PV.shot({list:${J(DOOR_T.map(() => DIVA))},offs:${J(DOOR_T)},anim:'door',cam:'row',t:0,gap:1.0})`, 1900, 700);
  for (const k of ['free1', 'free2', 'free3']) await shot(k, `PV.strip(${J(DANCER)},'${k}',[0.1,0.3,0.5,0.7,0.9,1.1,1.25],'34',0)`, 1500, 600);
  // cámaras del baile de puerta (VS_Camera real): un cuadro por plano
  let n = 0; for (const t of [0.5, 1.1, 1.7, 2.2, 2.75, 3.2, 3.95, 4.8]) await shot('doorcam-' + (++n), `PV.shot({list:[${J(DANCER)}],anim:'door',t:${t},cam:'chase',hd:0})`, 900, 600);
  await shot('freecam', `PV.shot({list:[${J(DIVA)}],anim:'free2',t:2.4,cam:'chase',hd:0})`, 900, 600);
  const st = await pg.evaluate(`(function(){var out={};['curvy','slim','athletic','broad'].forEach(function(b){['fetish','sado','gatubela','raso','harness','drag'].forEach(function(s){var a=PV.shot({list:[{body:b,style:s,skin:1,hair:{style:b==='curvy'||b==='slim'?'long':'short',color:'#17110e'}}],anim:'idle',t:0.1,cam:'front'});out[b+'/'+s]=[a.calls-PV.base.calls,a.tris-PV.base.tris];});});return out;})()`);
  console.log('draw calls / triángulos por personaje (sin escenario):'); console.log(st);
  console.log('errores:', errs);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
