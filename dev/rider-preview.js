/* Prueba de riders con pose determinística.
 * URL: ?rider=skaterM|skaterF|bmx|all &trick=<nombre> &t=0..1 &cam=34|front|side|back|close|face|feet|top|chase|wide
 *      &yaw=<grados> &dist=<m> &h=<m> &seed=<n> &outfit=<id> &clean=1 &play=1
 * Cada cambio vuelve a simular desde cero hasta el instante pedido y dibuja un cuadro (sirve con la pestaña oculta).
 * Desde la consola: PV.shot({rider:'skaterF', trick:'kickflip', t:0.4, cam:'close'}), PV.stats().
 */
(function () {
  'use strict';
  var PI = Math.PI, TAU = PI * 2, STEP = 1 / 60;
  function fail(m) { var e = document.getElementById('err'); e.style.display = 'flex'; e.textContent = m; }
  if (!window.THREE) return fail('No se encontró ../three.min.js');
  if (!window.VS_Riders || !window.VS_Camera) return fail('No cargaron riders.js / camera.js');
  window.addEventListener('error', function (e) { fail('Error: ' + e.message + '\n' + (e.filename || '') + ':' + e.lineno); });

  var canvas = document.getElementById('c');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  var scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8cdb0');
  scene.fog = new THREE.FogExp2('#e8cdb0', 0.0026);
  var camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.05, 400);

  // misma luz que el juego (world.js)
  scene.add(new THREE.HemisphereLight('#cfe3f2', '#b48e6e', 2.1));
  var sun = new THREE.DirectionalLight('#ffd9a8', 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  var sc = sun.shadow.camera; sc.left = -6; sc.right = 6; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 40;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);

  var gc = document.createElement('canvas'); gc.width = gc.height = 128;
  var gx = gc.getContext('2d'); gx.fillStyle = '#8f8a86'; gx.fillRect(0, 0, 128, 128); gx.fillStyle = '#99948f'; gx.fillRect(0, 0, 64, 64); gx.fillRect(64, 64, 64, 64);
  var gtex = new THREE.CanvasTexture(gc); gtex.wrapS = gtex.wrapT = THREE.RepeatWrapping; gtex.repeat.set(200, 200); gtex.colorSpace = THREE.SRGBColorSpace;
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: gtex, roughness: 1 }));
  ground.rotation.x = -PI / 2; ground.receiveShadow = true; scene.add(ground);
  // fondo de "ciudad" para juzgar el contraste del personaje
  var city = new THREE.Group(); scene.add(city);
  (function () {
    var cols = ['#c9b8a4', '#a9b3bd', '#d8c7ae', '#8f9aa6', '#b9a48c'], i;
    for (i = 0; i < 26; i++) {
      var w = 6 + (i * 37 % 7), h = 9 + (i * 53 % 17), m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8), new THREE.MeshStandardMaterial({ color: cols[i % 5], roughness: 0.95 }));
      m.position.set((i % 2 ? 1 : -1) * (13 + (i * 7 % 5)), h / 2, -40 + i * 9); city.add(m);
    }
  })();
  var railMat = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.4, roughness: 0.4 });
  function makeRail() {
    var g = new THREE.Group();
    var bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 40, 10), railMat);
    bar.rotation.x = PI / 2; bar.position.y = 0.47; bar.castShadow = true; g.add(bar);
    for (var i = -8; i <= 8; i++) { var p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.47, 8), railMat); p.position.set(0, 0.235, i * 2.4); g.add(p); }
    g.visible = false; scene.add(g); return g;
  }

  /* ───── escenarios: simState falso en función del tiempo (s) ───── */
  var G = 22;
  function jump(s, tm, vy0, y0) { var d = 2 * vy0 / G; if (tm >= 0 && tm < d) { s.y = (y0 || 0) + vy0 * tm - 0.5 * G * tm * tm; s.vy = vy0 - G * tm; s.grounded = false; return true; } return false; }
  function airTrick(kind, name, o) {
    o = o || {};
    var vy0 = o.vy || 7.2, d = 2 * vy0 / G, td = o.td || 0.5, t0 = o.t0 == null ? 0.07 : o.t0;
    return { dur: d + 0.4, pre: 1.2, f: function (tm, s) {
      s.speed = 6.5;
      if (jump(s, tm, vy0)) {
        if (kind) { var tt = (tm - t0) / td; if (tt >= 0 && tt < 1 + 0.3 / td) s.trick = { name: name, kind: kind, t: Math.min(1, tt) }; }
        if (o.spin) { s.spin = o.spin * Math.min(1, tm / (d * 0.92)); s.heading += s.spin; }
      } else if (tm >= d && o.spin) s.heading += o.spin;
    } };
  }
  function grind(name, gtype) {
    return { dur: 2.0, pre: 1.0, rail: true, f: function (tm, s) {
      s.speed = 6;
      if (tm < 0) return;
      if (tm < 0.28) { s.y = 0.47 * Math.sin(PI / 2 * tm / 0.28) + 0.25 * Math.sin(PI * tm / 0.28); s.vy = 3 - 14 * tm; s.grounded = false; }
      else if (tm < 1.5) { s.y = 0.47; s.grinding = { featureId: 'rail1' }; s.grounded = false; s.trick = { name: name, kind: 'grind', grindType: gtype, t: Math.min(1, (tm - 0.28) / 0.25) }; }
      else if (tm < 1.82) { var a = tm - 1.5; s.y = 0.47 + 2.2 * a - 0.5 * G * a * a; s.vy = 2.2 - G * a; s.grounded = false; if (s.y < 0) { s.y = 0; s.grounded = true; s.vy = 0; } }
    } };
  }
  function bail(v0) {
    return { dur: 1.6, pre: 1.2, f: function (tm, s, mem) {
      if (tm < 0) { s.speed = v0; mem.z1 = null; return; }
      var v = Math.max(0, v0 * 0.3 - 10 * tm), dist = tm < v0 * 0.03 ? v0 * 0.3 * tm - 5 * tm * tm : (v0 * 0.3) * (v0 * 0.03) / 2;
      s.speed = tm < 1 ? v : Math.min(2.5, (tm - 1) * 4);
      s.zOverride = dist + (tm > 1 ? 2 * (tm - 1) * (tm - 1) : 0);
      s.bail = tm < 1 ? Math.max(1 / 60, tm) : 0;
    } };
  }
  var SC = {
    idle: { dur: 3, pre: 0.5, f: function (tm, s) { s.speed = 0; } },
    push: { dur: 2.4, pre: 0.6, f: function (tm, s) { s.speed = tm < 0 ? 0 : 0.6 + 2.2 * tm; } },
    cruise: { dur: 2, pre: 1.5, f: function (tm, s) { s.speed = 7.5; } },
    coast: { dur: 2.5, pre: 1.2, f: function (tm, s) { s.speed = tm < 0 ? 8 : Math.max(0.5, 8 - 1.4 * tm); } },
    brake: { dur: 1.2, pre: 1.2, f: function (tm, s) { s.speed = tm < 0 ? 8 : Math.max(0.5, 8 - 7 * tm); } },
    tictac: { dur: 2.5, pre: 0.8, f: function (tm, s) { s.speed = 2.6; if (tm > 0) { s.lean = 1; s.heading += 2.2 * tm; } } },
    carve: { dur: 2.5, pre: 1, f: function (tm, s) { s.speed = 7.5; if (tm > 0) { s.lean = Math.sin(tm * TAU / 2.5); s.heading += 0.5 * (1 - Math.cos(tm * TAU / 2.5)); } } },
    ollie: airTrick(null, 'Ollie'),
    kickflip: airTrick('kickflip', 'Kickflip'),
    heelflip: airTrick('heelflip', 'Heelflip', { td: 0.55 }),
    shuvit: airTrick('shuvit', 'Pop shove-it'),
    spin180: airTrick('spin', 'Spin 180', { spin: PI, t0: 0, td: 0.6 }),
    spin360: airTrick('spin', 'Spin 360', { spin: TAU, t0: 0, td: 0.6, vy: 7.8 }),
    spin540: airTrick('spin', 'Spin 540', { spin: PI * 3, t0: 0, td: 0.7, vy: 8.6 }),
    grind: grind('50-50', '5050'), boardslide: grind('Boardslide', 'boardslide'), grind50: grind('5-0', '50'), feeble: grind('Feeble', 'feeble'), icepick: grind('Icepick', 'icepick'),
    bail: bail(7.5), bailslow: bail(2.2),
    // BMX
    pedal: { dur: 2.4, pre: 0.6, f: function (tm, s) { s.speed = tm < 0 ? 0 : 0.6 + 2.6 * tm; } },
    hop: airTrick(null, 'Bunny hop', { vy: 6.9 }),
    barspin: airTrick('barspin', 'Barspin', { vy: 6.9, td: 0.45 }),
    tailwhip: airTrick('tailwhip', 'Tailwhip', { vy: 6.9, td: 0.55 }),
    manual: { dur: 3, pre: 1, f: function (tm, s) { s.speed = 5.5; if (tm > 0 && tm < 2.5) { s.manual = true; s.trick = { name: 'Manual', kind: 'manual', t: Math.min(1, tm / 0.35) }; } } },
    peg: grind('Peg grind', 'pegs'),
    // v2
    varial: airTrick('varial', 'Varial kickflip'), treflip: airTrick('treflip', 'Tre flip', { td: 0.6, vy: 7.8 }),
    grab: airTrick('grab', 'Indy', { td: 0.42, vy: 7.8 }),
    xup: airTrick('xup', 'X-up', { vy: 6.9 }), superman: airTrick('superman', 'Superman', { vy: 7.8, td: 0.6 }),
    nohander: airTrick('nohander', 'No-hander', { vy: 7.4, td: 0.55 }), nofooter: airTrick('nofooter', 'No-footer', { vy: 7.4, td: 0.5 }),
    chain: chainTrick(['kickflip', 'varial'], ['Kickflip', 'Kickflip + Varial']), chainbmx: chainTrick(['barspin', 'tailwhip'], ['Barspin', 'Barspin + Tailwhip'])
  };
  function chainTrick(kinds, names) {
    var vy0 = 9.6, d = 2 * vy0 / G, td = 0.42;
    return { dur: d + 0.4, pre: 1.2, f: function (tm, s) {
      s.speed = 7;
      if (jump(s, tm, vy0)) {
        var t1 = (tm - 0.06) / td, t2 = (tm - 0.06 - td * 0.88) / td;
        if (t2 >= 0) { if (t2 < 1.3) s.trick = { name: names[1], kind: kinds[1], t: Math.min(1, t2) }; }
        else if (t1 >= 0) s.trick = { name: names[0], kind: kinds[0], t: Math.min(1, t1) };
      }
    } };
  }
  var BMX_MAP = { push: 'pedal', ollie: 'hop', kickflip: 'barspin', heelflip: 'tailwhip', shuvit: 'tailwhip', grind: 'peg', boardslide: 'peg', spin540: 'spin360', varial: 'xup', treflip: 'superman', grab: 'nofooter', chain: 'chainbmx' };
  var SK_MAP = { pedal: 'push', hop: 'ollie', barspin: 'kickflip', tailwhip: 'heelflip', peg: 'grind', xup: 'varial', superman: 'treflip', nohander: 'grab', nofooter: 'grab', chainbmx: 'chain' };

  function Actor(kind, x, P, seedOver, outfitOver) {
    this.kind = kind; this.x0 = x; this.rail = makeRail();
    var bmx = kind === 'bmx', fem = kind === 'skaterF';
    var seed = seedOver != null ? seedOver : (P.seed != null ? +P.seed : (fem ? 11 : 7));
    this.vehicle = bmx ? 'bmx' : 'skate';
    this.rider = VS_Riders.create(scene, {
      helmet: P.helmet === '0' ? false : undefined,
      vehicle: this.vehicle, outfitId: outfitOver || P.outfit || (bmx ? 'sk8-hi' : (fem ? 'slip-on-checker' : 'old-skool')),
      character: bmx ? (window.VS_CONFIG && VS_CONFIG.characters && VS_CONFIG.characters.maligno) : VS_Riders.randomSkater(seed, { gender: fem ? 'female' : 'male' })
    });
    this.cam = null; this.state = null; this.z = 0; this.tm = 0; this.mem = {};
  }
  Actor.prototype.scenario = function (name) { var n = this.vehicle === 'bmx' ? (BMX_MAP[name] || name) : (SK_MAP[name] || name); return SC[n] || SC.cruise; };
  Actor.prototype.stateAt = function (sc, tm) {
    var s = { x: this.x0, y: 0, z: 0, heading: 0, speed: 6, vy: 0, pitch: 0, lean: 0, grounded: true, surface: 'asphalt', grinding: null, manual: false, trick: null, spin: 0, bail: 0, events: [] };
    sc.f(tm, s, this.mem);
    if (P.bailvar != null) s.bailVar = +P.bailvar;
    return s;
  };
  // simula desde antes del truco hasta `tEnd` (s) y deja el rider posado
  Actor.prototype.run = function (name, tEnd, chaseCam) {
    var sc = this.scenario(name), tm = -sc.pre, n = 0;
    this.rider.reset(); this.z = 0; this.mem = {};
    this.rail.visible = !!sc.rail;
    var zAt0 = null;
    while (tm <= tEnd + 1e-6) {
      var s = this.stateAt(sc, tm);
      if (s.zOverride != null) { if (zAt0 == null) zAt0 = this.z; this.z = zAt0 + s.zOverride; } else this.z += Math.max(0, s.speed) * STEP;
      s.z = this.z; this.state = s;
      this.rider.update(s, n === 0 ? 0 : STEP);
      if (chaseCam) { if (n === 0) chaseCam.reset(s); else chaseCam.update(s, STEP); }
      tm += STEP; n++;
    }
    this.tm = tEnd; this.rail.position.set(this.x0, 0, this.z);
    return sc;
  };

  /* ───── parámetros ───── */
  var RIDERS = ['all', 'skaterM', 'skaterF', 'bmx', 'lineup'];
  var TRICKS = ['idle', 'push', 'cruise', 'coast', 'brake', 'tictac', 'carve', 'ollie', 'kickflip', 'heelflip', 'shuvit', 'spin180', 'spin360', 'spin540', 'grind', 'boardslide', 'bail', 'bailslow', 'pedal', 'hop', 'barspin', 'tailwhip', 'manual', 'peg', 'grind50', 'feeble', 'icepick', 'varial', 'treflip', 'grab', 'xup', 'superman', 'nohander', 'nofooter', 'chain', 'chainbmx'];
  var CAMS = ['34', 'front', 'side', 'back', 'close', 'face', 'feet', 'top', 'wide', 'chase'];
  function readParams() {
    var q = new URLSearchParams(location.search), P = {};
    q.forEach(function (v, k) { P[k] = v; });
    P.rider = RIDERS.indexOf(P.rider) >= 0 ? P.rider : 'all';
    P.trick = TRICKS.indexOf(P.trick) >= 0 ? P.trick : 'cruise';
    P.cam = CAMS.indexOf(P.cam) >= 0 ? P.cam : '34';
    P.t = P.t == null ? 0.5 : Math.max(0, Math.min(1, +P.t));
    return P;
  }
  var P = readParams(), actors = [], chaseCam = VS_Camera.create(camera), builtKey = '';
  function build() {
    var key = P.rider + '|' + (P.seed || '') + '|' + (P.outfit || '');
    if (key === builtKey) return;
    actors.forEach(function (a) { a.rider.dispose(); scene.remove(a.rail); });
    if (P.rider === 'lineup') {
      var OUT = ['old-skool', 'slip-on-checker', 'knu-skool', 'sk8-hi'], base = P.seed != null ? +P.seed : 100, i;
      actors = [];
      for (i = 0; i < 6; i++) actors.push(new Actor(i & 1 ? 'skaterF' : 'skaterM', (i - 2.5) * 1.25, P, base + i * 13, OUT[i % 4]));
    } else actors = P.rider === 'all' ? [new Actor('skaterM', -1.5, P), new Actor('skaterF', 0, P), new Actor('bmx', 1.6, P)] : [new Actor(P.rider, 0, P)];
    builtKey = key;
  }
  function size() {
    var w = innerWidth || 1280, h = innerHeight || 720;
    renderer.setPixelRatio(Math.min(2, (devicePixelRatio || 1)) * (innerWidth ? 1 : 1));
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  var hud = document.getElementById('hud');
  function pose() {
    build();
    var main = actors[P.rider === 'all' ? 1 : (P.rider === 'lineup' ? 3 : 0)], chase = P.cam === 'chase';
    var sc = null;
    actors.forEach(function (a) { var s2 = a.run(P.trick, a.scenario(P.trick).dur * P.t, chase && a === main ? chaseCam : null); if (a === main) sc = s2; });
    var st = main.state, f = main.rider.focus, hd = st.heading;
    if (!chase) {
      var all = P.rider === 'all' || P.rider === 'lineup';
      var presets = { '34': [35, all ? 6.2 : 3.6, 1.25, 0.95], front: [0, all ? 6.2 : 3.4, 1.1, 0.95], side: [90, 3.6, 1.1, 0.95], back: [180, all ? 6.2 : 3.6, 1.5, 0.95],
        close: [28, 2.2, 1.25, 1.05], face: [22, 0.95, 0.12, 0.1], feet: [50, 1.25, 0.35, -0.72], top: [20, 3.2, 3.2, 0.6], wide: [60, 8, 2.2, 0.9] };
      var pr = presets[P.cam] || presets['34'];
      var yaw = (P.yaw != null ? +P.yaw : pr[0]) * PI / 180, dist = P.dist != null ? +P.dist : pr[1], hh = P.h != null ? +P.h : pr[2];
      var cx = all ? 0 : f.x, cz = f.z, baseY = st.y - (main.rider._state.lagY || 0);
      var ty = baseY + pr[3], cy = baseY + hh;
      if (P.cam === 'face' || P.cam === 'feet') { ty = f.y + pr[3] + (P.cam === 'face' ? 0.62 : 0); cy = ty + hh; if (P.cam === 'face') { main.rider.human.head.getWorldPosition(camera.position); ty = camera.position.y + 0.17; cy = ty + hh; cx = camera.position.x; cz = camera.position.z; } }
      // el skater va de costado: "front" mira al pecho; "face" se orienta con la cabeza
      var face = (main.vehicle === 'skate' && !all && P.rel !== '0') ? -PI / 2 : 0;
      var a = hd * (all ? 0 : 1) + face + yaw;
      if (P.cam === 'face') { var hv = new THREE.Vector3(0, 0, 1).transformDirection(main.rider.human.head.matrixWorld); a = Math.atan2(hv.x, hv.z) + yaw; }
      camera.fov = P.fov ? +P.fov : 40; camera.updateProjectionMatrix();
      camera.position.set(cx + Math.sin(a) * dist, cy, cz + Math.cos(a) * dist);
      camera.lookAt(cx, ty, cz);
    }
    sun.position.set(f.x + 6, 10, f.z + 5); sun.target.position.set(f.x, 0, f.z); sun.target.updateMatrixWorld();
    ground.position.set(0, 0, Math.round(f.z / 4) * 4);
    city.position.z = Math.round(f.z / 9) * 9;
    renderer.render(scene, camera);
    var stt = main.rider.stats();
    hud.innerHTML = '<b>' + P.rider + '</b>' + P.trick + ' · t=' + P.t.toFixed(3) + ' (' + (sc.dur * P.t).toFixed(2) + ' s) · cam ' + P.cam +
      '<br>' + stt.drawCalls + ' draw calls · ' + stt.triangles + ' triángulos (' + main.kind + ') · escena: ' + renderer.info.render.calls + ' llamadas';
    document.title = 'riders ' + P.rider + ' ' + P.trick + ' ' + P.t.toFixed(2);
  }
  function syncUI() {
    document.getElementById('sRider').value = P.rider; document.getElementById('sTrick').value = P.trick; document.getElementById('sCam').value = P.cam; document.getElementById('sT').value = P.t;
    document.body.classList.toggle('clean', P.clean === '1');
  }
  function pushURL() {
    var q = new URLSearchParams(); Object.keys(P).forEach(function (k) { if (P[k] != null && P[k] !== '') q.set(k, k === 't' ? (+P[k]).toFixed(3) : P[k]); });
    history.replaceState(null, '', location.pathname + '?' + q.toString());
  }
  function fill(id, arr) { var el = document.getElementById(id); arr.forEach(function (v) { var o = document.createElement('option'); o.value = o.textContent = v; el.appendChild(o); }); }
  fill('sRider', RIDERS); fill('sTrick', TRICKS); fill('sCam', CAMS);
  document.getElementById('sRider').onchange = function (e) { P.rider = e.target.value; pushURL(); pose(); };
  document.getElementById('sTrick').onchange = function (e) { P.trick = e.target.value; pushURL(); pose(); };
  document.getElementById('sCam').onchange = function (e) { P.cam = e.target.value; delete P.yaw; delete P.dist; delete P.h; pushURL(); pose(); };
  document.getElementById('sT').oninput = function (e) { P.t = +e.target.value; pushURL(); pose(); };
  document.getElementById('bSeed').onclick = function () { P.seed = Math.floor(Math.random() * 1e6); pushURL(); pose(); };
  var playing = false, slow = false, last = 0;
  document.getElementById('bPlay').onclick = function (e) { playing = !playing; e.target.classList.toggle('on', playing); last = performance.now(); if (playing) requestAnimationFrame(loop); };
  document.getElementById('bSlow').onclick = function (e) { slow = !slow; e.target.classList.toggle('on', slow); };
  function loop(now) {
    if (!playing) return;
    requestAnimationFrame(loop);
    var dt = Math.min(0.1, (now - last) / 1000) * (slow ? 0.25 : 1); last = now;
    var dur = actors[0].scenario(P.trick).dur;
    P.t += dt / dur; if (P.t > 1) P.t = 0;
    document.getElementById('sT').value = P.t;
    pose();
  }
  // arrastrar para orbitar, rueda para acercar
  var drag = null;
  canvas.addEventListener('pointerdown', function (e) { drag = e.clientX; });
  addEventListener('pointerup', function () { drag = null; });
  addEventListener('pointermove', function (e) { if (drag != null) { P.yaw = (+(P.yaw != null ? P.yaw : 35)) - (e.clientX - drag) * 0.4; drag = e.clientX; pose(); } });
  canvas.addEventListener('wheel', function (e) { P.dist = Math.max(0.5, Math.min(14, (+(P.dist != null ? P.dist : 3.6)) + e.deltaY * 0.003)); pose(); });
  addEventListener('resize', function () { size(); pose(); });

  window.PV = {
    shot: function (o) { if (typeof o === 'string') { var q = new URLSearchParams(o); o = {}; q.forEach(function (v, k) { o[k] = v; }); } var keep = { clean: P.clean }; P = Object.assign({ rider: P.rider, trick: P.trick, cam: P.cam, t: P.t }, keep, o || {}); P.t = +P.t; size(); syncUI(); pushURL(); pose(); return P; },
    stats: function () { return actors.map(function (a) { var s = a.rider.stats(); s.kind = a.kind; return s; }); },
    params: function () { return P; }, actors: function () { return actors; }, renderer: renderer, scene: scene, camera: camera
  };
  function start() { size(); syncUI(); pose(); if (P.play === '1') document.getElementById('bPlay').click(); }
  // esperar la tipografía de marca (logos del atlas) sin bloquear si no llega
  var started = false, go = function () { if (!started) { started = true; try { start(); } catch (e) { fail('Error: ' + e.message + '\n' + (e.stack || '')); } } };
  if (document.fonts && document.fonts.load) { Promise.all([document.fonts.load("40px 'Archivo Black'"), document.fonts.load("40px 'Anton'")]).then(go, go); setTimeout(go, 1200); } else go();
})();
