/* Personajes v2 de EFX Night Run: fila de cuerpos × estilos y cuadros de baile con pose determinística (dev/riders-v2.html).
 * URL: ?body=curvy|slim|athletic|broad|all &style=fetish|sado|gatubela|raso|harness|drag|all &skin=0..4 &hair=<estilo> &hc=<hex sin #> &accent=<hex sin #>
 *      &anim=idle|walk|run|air|door|free1|free2|free3|groove &t=<segundos> &cam=front|back|side|34|close|face|faces|feet|chase (chase = VS_Camera real) &clean=1 &pause=1
 *      Capturas: node dev/riders-v2-shots.cjs  →  dev/_shots/riders-v2-*.png
 * Consola / Playwright: PV.shot({ list:[character,...] | body, style, ..., anim, t, cam }) dibuja un cuadro exacto;  PV.stats().
 */
(function () {
  'use strict';
  var PI = Math.PI, STEP = 1 / 60;
  function fail(m) { var e = document.getElementById('err'); e.style.display = 'flex'; e.textContent = m; }
  window.addEventListener('error', function (e) { fail('Error: ' + e.message + '\n' + (e.filename || '') + ':' + e.lineno); });
  if (!window.THREE) return fail('No se encontró ../three.min.js');
  if (!window.VS_Riders) return fail('No cargó riders.js');
  var R = VS_Riders, q = new URLSearchParams(location.search);
  if (q.get('clean')) document.body.classList.add('clean');

  var canvas = document.getElementById('c');
  var stage = R._stage(canvas, { keep: true, floor: false, fov: 30 }), renderer = stage.renderer, scene = stage.scene, camera = stage.camera;
  renderer.setClearColor(0x120a0e, 1);
  scene.fog = new THREE.FogExp2(0x120a0e, 0.03);
  var gc = document.createElement('canvas'); gc.width = gc.height = 128;
  var gx = gc.getContext('2d'); gx.fillStyle = '#1c1416'; gx.fillRect(0, 0, 128, 128); gx.fillStyle = '#261a1e'; gx.fillRect(0, 0, 64, 64); gx.fillRect(64, 64, 64, 64);
  var gtex = new THREE.CanvasTexture(gc); gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(100, 100); gtex.colorSpace = THREE.SRGBColorSpace;
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.55, metalness: 0.1 }));
  ground.rotation.x = -PI / 2; scene.add(ground);
  // cartel de neón detrás (para la cámara del baile de puerta)
  var sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ color: 0xff2a3c })); sign.position.set(0, 3.0, -2.2); scene.add(sign);
  var wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ color: 0x24141c, roughness: 0.9 })); wall.position.set(0, 3, -2.4); scene.add(wall);

  var S = { list: null, body: q.get('body') || 'curvy', style: q.get('style') || 'fetish', skin: +(q.get('skin') || 1), hair: q.get('hair') || '', hc: q.get('hc') || '', accent: q.get('accent') || '',
    offs: null, hd: 0, anim: q.get('anim') || 'idle', t: q.get('t') != null ? +q.get('t') : null, cam: q.get('cam') || 'front', play: !q.get('pause'), time: 0, seed: +(q.get('seed') || 7) };
  var riders = [], states = [], cam = null;
  function chars() {
    if (S.list) return S.list;
    var bodies = S.body === 'all' ? R.BODIES : [S.body], styles = S.style === 'all' ? R.STYLES : [S.style], out = [];
    bodies.forEach(function (b, bi) { styles.forEach(function (s, si) {
      var ch = { body: b, style: s, skin: S.body === 'all' || S.style === 'all' ? (bi + si + S.skin) % 5 : S.skin, seed: S.seed + bi * 7 + si };
      if (S.hair) ch.hair = { style: S.hair, color: S.hc ? '#' + S.hc : '#2a1a12' }; else if (S.hc) ch.hair = { style: R.normalize(ch).hairStyle, color: '#' + S.hc };
      if (S.accent) ch.accent = '#' + S.accent;
      out.push(ch);
    }); });
    return out;
  }
  function rebuild() {
    riders.forEach(function (r) { r.dispose(); }); riders = []; states = [];
    var L = chars(), n = L.length, gap = S.gap || 0.8;
    L.forEach(function (ch, i) {
      riders.push(R.create(scene, { character: ch }));
      states.push({ toff: S.offs ? S.offs[i] || 0 : 0, x0: (i - (n - 1) / 2) * gap, x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0, grounded: true, dance: null, events: [] });
    });
    cam = window.VS_Camera ? VS_Camera.create(camera) : null;
    S.time = 0; simTo(S.t != null ? S.t : 0, true);
  }
  // simState falso según la animación elegida
  function fake(st, t) {
    var a = S.anim; st.x = st.x0; st.z = 0; st.y = 0; st.vy = 0; st.grounded = true; st.dance = null; st.speed = 0; st.heading = S.hd || 0;
    if (a === 'walk' || a === 'run') { st.speed = a === 'walk' ? 2.2 : 6; st.z = (S.cam === 'chase' ? st.speed * t : 0); }
    else if (a === 'air') { var T2 = 0.72, u = (t % 1.4); if (u < T2) { st.grounded = false; st.vy = 7.9 - 22 * u; st.y = Math.max(0, 7.9 * u - 11 * u * u); } }
    else if (a === 'door') { var e = t % 5.8; if (e < 5) st.dance = { kind: 'door', t: e / 5, elapsed: e, dur: 5, clubId: 'x', heading: S.hd || 0 }; else if (S.cam === 'chase') st.dance = null; }
    else if (a === 'free1' || a === 'free2' || a === 'free3' || a === 'groove') st.dance = { kind: a, t: a === 'groove' ? (t / 2) % 1 : (t / 1.3) % 1, elapsed: t, dur: 1.3 };
    else if (a === 'mix') { var m = t % 9; if (m < 2) st.speed = 2.2; else if (m < 3) st.speed = 0; else if (m < 5) st.dance = { kind: 'free' + (1 + Math.floor((m - 3) * 1.5) % 3), t: (m - 3) % 1, elapsed: m - 3 }; else if (m < 7) st.speed = 6; }
  }
  var CAMS = { front: [0, 0.95, 3.6, 0.9], back: [0, 1.2, -3.6, 0.9], side: [3.6, 1.0, 0, 0.9], '34': [2.2, 1.25, 2.9, 0.9], close: [0.5, 1.35, 1.5, 1.2], face: [0.12, 1.6, 0.75, 1.56], feet: [0.9, 0.35, 1.2, 0.2], body: [0.4, 1.2, 2.2, 1.0], row: [0.0, 1.15, 3.2, 1.0], faces: [0.2, 1.74, 1.0, 1.72], back34: [-1.8, 1.3, -2.6, 0.9] };
  function place() {
    var n = riders.length, c = CAMS[S.cam];
    if (S.cam === 'chase' && cam) return;
    if (camera.fov !== 30) { camera.fov = 30; camera.updateProjectionMatrix(); }
    if (!c) c = CAMS.front;
    var k = n > 1 ? Math.max(1, ((n - 1) * (S.gap || 0.8) + 0.75) / (2 * Math.tan(15 * PI / 180) * (canvas.clientWidth / canvas.clientHeight) * Math.hypot(c[0], c[2]))) * 1.05 : 1;
    var hs = S.cam === 'faces' ? 1 : (riders[0] ? riders[0].height / 1.75 : 1);
    camera.position.set(c[0] * k, c[1] * hs * (n > 1 ? 1 : 1), c[2] * k); camera.lookAt(0, c[3] * hs, 0);
  }
  function simTo(t, reset) {
    if (reset) { S.time = 0; states.forEach(function (st, i) { fake(st, 0); riders[i].update(st, STEP); }); if (cam && S.cam === 'chase') cam.reset(states[0]); }
    var mx = 0; states.forEach(function (st) { mx = Math.max(mx, st.toff || 0); });
    while (S.time < t + mx - 1e-6) { S.time += STEP; states.forEach(function (st, i) { if (S.time > t + (st.toff || 0) + 1e-6) return; fake(st, S.time); riders[i].update(st, STEP); }); if (cam && S.cam === 'chase') cam.update(states[0], STEP); }
    draw();
  }
  function draw() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) { renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    place(); renderer.render(scene, camera);
    document.getElementById('hud').textContent = S.anim + '  t=' + S.time.toFixed(2) + '  ' + JSON.stringify(PV.stats());
  }
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!S.play || S.t != null) return;
    var dt = last ? Math.min(0.05, (now - last) / 1000) : STEP; last = now;
    simTo(S.time + dt, false);
  }
  var PV = window.PV = {
    S: S,
    strip: function (ch, anim, times, cam, warm, hd) { var l = times.map(function () { return ch; }); return PV.shot({ list: l, offs: times, anim: anim, cam: cam || 'front', t: warm == null ? 0.6 : warm, hd: hd || 0 }); },
    shot: function (o) { o = o || {}; if (!('list' in o)) { o.list = null; o.offs = null; } if (!('hd' in o)) o.hd = 0; var k, re = false; for (k in o) { if (k !== 't' && k !== 'cam' && JSON.stringify(S[k]) !== JSON.stringify(o[k])) re = true; S[k] = o[k]; } if (o.t == null) S.t = 0; if (re || !riders.length) rebuild(); else simTo(S.t, true); return PV.stats(); },
    stats: function () { var i = renderer.info; return { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, riders: riders.length }; },
    riders: function () { return riders; }
  };
  function fill(id, arr, cur, fn) { var s = document.getElementById(id); arr.forEach(function (v) { var o = document.createElement('option'); o.value = o.textContent = v; if (String(v) === String(cur)) o.selected = true; s.appendChild(o); }); s.onchange = function () { fn(s.value); S.t = null; rebuild(); }; }
  fill('sBody', R.BODIES.concat(['all']), S.body, function (v) { S.list = null; S.body = v; });
  fill('sStyle', R.STYLES.concat(['all']), S.style, function (v) { S.list = null; S.style = v; });
  fill('sSkin', [0, 1, 2, 3, 4], S.skin, function (v) { S.skin = +v; });
  fill('sHair', [''].concat(R.HAIR_STYLES), S.hair, function (v) { S.hair = v; });
  fill('sAnim', ['idle', 'walk', 'run', 'air', 'door', 'free1', 'free2', 'free3', 'groove', 'mix'], S.anim, function (v) { S.anim = v; });
  fill('sCam', Object.keys(CAMS).concat(['chase']), S.cam, function (v) { S.cam = v; });
  document.getElementById('bPlay').onclick = function () { S.play = !S.play; S.t = null; this.textContent = S.play ? 'Pausa' : 'Reproducir'; };
  document.getElementById('bRnd').onclick = function () { S.list = [R.randomCharacter()]; S.t = null; rebuild(); };
  renderer.render(scene, camera); PV.base = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  try { rebuild(); } catch (e) { fail('Error al armar: ' + (e.stack || e)); throw e; }
  requestAnimationFrame(loop);
})();
