/* Prueba del público. ?view=row|big|banner|low  o bien  ?set=<lista de planos separados por coma>
   Todo determinístico: VSShot(nombre, {w,h}) → dibuja el plano en el lienzo. window.READY, window.STATS.
   Planos sueltos: hombro0 hombro1 hombro2 hombro3 hombro4, mano-open, mano-relax, grip-f, grip-b, edge-f, edge-b, clap, phone, phoneb, pole, cara0..cara7, body0..body9, far */
(function () {
  var Q = new URLSearchParams(location.search), T = THREE, cv = document.getElementById('c');
  function fail(m) { var e = document.getElementById('err'); e.style.display = 'block'; e.textContent += m + '\n'; window.ERR = (window.ERR || '') + m; }
  window.addEventListener('error', function (e) { fail(e.message + ' ' + e.filename + ':' + e.lineno); });
  var r = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1);
  r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.info.autoReset = true;
  r.debug.onShaderError = function (gl, p, vs, fs) { fail((gl.getShaderInfoLog(vs) || '') + (gl.getShaderInfoLog(fs) || '') + (gl.getProgramInfoLog(p) || '')); };
  var cvs = document.createElement('canvas'); cvs.width = cvs.height = 1024; var g = cvs.getContext('2d');   // cartel de prueba: sólo formas
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 1024, 1024); for (var i = 0; i < 24; i++) for (var j = 0; j < 2; j++) if ((i + j) % 2 === 0) { g.fillStyle = '#151515'; g.fillRect(i * 43, 516 + j * 10, 43, 10); } g.fillStyle = '#1f3b73'; g.fillRect(60, 544, 904, 22);
  var tex = new T.CanvasTexture(cvs); tex.colorSpace = T.SRGBColorSpace; var sm = new T.MeshLambertMaterial({ map: tex }), uv = [[0, 1 - 9 / 16], [1, 1 - 9 / 16], [1, 1 - 8 / 16], [0, 1 - 8 / 16]];
  var low = Q.get('low') === '1', sc, crowd, cam;
  function scene() { if (crowd) crowd.dispose(); sc = new T.Scene(); sc.background = new T.Color('#d9c6ac'); sc.add(new T.HemisphereLight('#cfe3f2', '#b48e6e', 2.1)); var sun = new T.DirectionalLight('#ffd9a8', 3.2); sun.position.set(-4, 8, 6); sc.add(sun); var gr = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshLambertMaterial({ color: '#8f8a80' })); gr.rotation.x = -Math.PI / 2; sc.add(gr); }
  function pole(x, z) { var m = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 3.6, 12), new T.MeshLambertMaterial({ color: '#d0d4d6' })); m.position.set(x, 1.8, z); sc.add(m); }
  function make(people, t, cheer, lo) { crowd = VS_Crowd.create({ T: T, people: people, low: lo == null ? low : lo, signMaterial: sm, signUV: uv, seed: +(Q.get('seed') || 5), groundY: function () { return 0; } }); sc.add(crowd.group); crowd.setFocus(0, 0); crowd.step(0, t, cheer || 0); crowd.setFocus(0, 3); crowd.step(0, t, cheer || 0); }
  function P(k) { return Object.assign({ x: 0, z: 0, yaw: 0, ph: 0.7, sc: 1, kind: 0 }, k); }
  function shoot(w, h, pos, look, fov) { r.setSize(w, h, false); cam = new T.PerspectiveCamera(fov || 40, w / h, 0.02, 200); cam.position.set(pos[0], pos[1], pos[2]); cam.lookAt(look[0], look[1], look[2]); cam.updateMatrixWorld(); r.render(sc, cam); var n = r.info.render; window.STATS = { draws: n.calls, tris: n.triangles - 2, s: crowd.stats }; }
  var wp = new T.Vector3();
  function one(k, t) { scene(); make([P(k)], t == null ? 1.3 : t, 0); return crowd.debug.P[0]; }
  function atWrist(s, off, w, h, dy, fov) { crowd.debug.wrist(0, s, wp); shoot(w, h, [wp.x + off[0], wp.y + off[1], wp.z + off[2]], [wp.x, wp.y + (dy || 0), wp.z], fov || 30); }
  window.VSShot = function (n, o) {
    o = o || {}; var w = o.w || 520, h = o.h || 520, m, k;
    if (n === 'row' || n === 'big' || n === 'lowrow') {
      var ppl = [], lo = n === 'lowrow', tot = lo ? 180 : 280; scene();
      for (var i = 0; i < tot; i++) { k = (i * 7 + (i / 40 | 0) * 3) % 10; var a = ((i * 73856093) >>> 0) % 1000 / 1000, b = ((i * 19349663) >>> 0) % 997 / 997; ppl.push(P({ x: (i % 40) * 0.8 - 16 + ((i / 40 | 0) % 2) * 0.4 + (a - 0.5) * 0.2, z: -(i / 40 | 0) * 0.95 - b * 0.3, yaw: (a - 0.5) * 0.6, kind: k === 0 ? 1 : (k === 3 ? 2 : 0), ph: i * 1.3, sc: 0.92 + 0.14 * b })); }
      make(ppl, o.t || 2.3, o.cheer || 0.2, lo); shoot(w, h, o.pos || [0.6, 2.1, 5.6], o.look || [0, 1.25, -2], o.fov); return;
    }
    if (n === 'banner') { scene(); pole(-2.5, 0); pole(2.5, 0); var bn = new T.Mesh(new T.PlaneGeometry(5, 1.25), new T.MeshLambertMaterial({ color: '#e9e2d2', side: 2 })); bn.position.set(0, 2.98, 0.03); sc.add(bn); make(VS_Crowd.bannerBearers({ x: 0, z: 0, rot: 0, bw: 5 }), 1.3, 0); shoot(w, h, [0, 1.8, 8], [0, 1.6, 0], 48); return; }
    if ((m = /^pole(b?)$/.exec(n))) { scene(); pole(2.5, 0); make([VS_Crowd.bannerBearers({ x: 0, z: 0, rot: 0, bw: 5 })[1]], 1.3, 0); if (m[1]) shoot(w, h, [2.1, 1.6, -1.1], [2.5, 1.32, 0], 22); else shoot(w, h, [2.3, 1.5, 1.3], [2.52, 1.32, 0], 22); return; }
    if ((m = /^cara(\d)$/.exec(n))) { k = +m[1]; one({ act: 7, woman: k % 2, skin: [0, 1, 5, 3, 7, 2, 4, 6][k], hair: [0, 1, 4, 2, 3, 8, 6, 7][k], top: [0, 0, 1, 2, 0, 3, 2, 0][k], yaw: [0, 0.35, -0.3, 0.1, 0.5, -0.5, 0.2, 0][k], ph: k * 3.1 }, 0.4); var hh = crowd.debug.P[0].sc * 1.66; shoot(w, h, [0, hh + 0.02, 1.25], [0, hh, 0], 20); return; }
    if ((m = /^perfil(\d)$/.exec(n))) { k = +m[1]; one({ act: 7, woman: k % 2, skin: [0, 1, 5, 3, 7, 2, 4, 6, 1][k], hair: k, top: [0, 0, 1, 2, 0, 3, 2, 0, 1][k], yaw: 1.15 + (k > 4 ? 1.2 : 0) }, 0.4); var h2 = crowd.debug.P[0].sc * 1.64; shoot(w, h, [0, h2 + 0.02, 1.4], [0, h2, 0], 24); return; }
    if ((m = /^hombro(\d)$/.exec(n))) { k = +m[1]; one({ act: [7, 3, 1, 4, 2][k], kind: k === 3 ? 1 : 0, woman: [0, 1, 0, 1, 0][k], top: [0, 0, 0, 3, 1][k], pat: [0, 4, 1, 0, 0][k], hair: [0, 2, 6, 5, 4][k] }); shoot(w, h, [0.55, 1.5, 1.9], [0, 1.38, 0], 32); return; }
    if ((m = /^body(\d)$/.exec(n))) { k = +m[1]; one({ act: [7, 0, 2, 1, 7, 0, 7, 2, 7, 7][k], woman: k % 2, top: [0, 0, 1, 2, 2, 3, 0, 1, 1, 0][k], leg: [0, 3, 1, 0, 2, 1, 0, 2, 0, 3][k], pat: [3, 1, 0, 0, 5, 2, 4, 0, 0, 6][k], hair: [0, 1, 4, 8, 6, 3, 7, 5, 0, 2][k], yaw: [0.2, 0, -0.2, 0.3, 0, -0.3, 0.6, 0.2, 2.8, 2.6][k], ph: k * 2.3 }); shoot(w, h, [0, 1.15, 4.2], [0, 0.95, 0], 30); return; }
    if (n === 'zapa') { one({ act: 7, woman: 0, leg: o.leg || 0, yaw: 0.6 }); shoot(w, h, [0.1, 0.45, 1.2], [0, 0.12, 0.05], 30); return; }
    if (n === 'piernas') { one({ act: 7, woman: 1, leg: 1, yaw: 0.2 }); shoot(w, h, [0.1, 0.9, 2.4], [0, 0.6, 0], 34); return; }
    if (n === 'mano-open') { one({ act: 3, woman: 0, hair: 0, skin: 2, ph: o.ph || 2 }); if (crowd.debug.P[0].fist) { one({ act: 0, woman: 0, ph: 2 }); } atWrist(crowd.debug.P[0].ws, [0.1, 0.1, 0.6], w, h, 0.07, 28); return; }
    if (n === 'mano-openb') { one({ act: 0, woman: 0, skin: 1, ph: 2 }); atWrist(crowd.debug.P[0].ws, [0.1, 0.1, -0.6], w, h, 0.07, 28); return; }
    if (n === 'mano-relax') { one({ act: 7, woman: 1, skin: 3 }); atWrist(1, [0.25, 0.12, 0.55], w, h, -0.07, 28); return; }
    if ((m = /^(grip|edge)-([fb])$/.exec(n))) { one({ act: m[1] === 'grip' ? 5 : 4, kind: 1, woman: 0, skin: m[1] === 'grip' ? 1 : 2, top: m[1] === 'grip' ? 0 : 1 }); atWrist(m[1] === 'grip' ? -1 : 1, m[2] === 'f' ? [0.25, 0.08, 0.7] : [0.3, 0.2, -0.7], w, h, 0.04, 26); return; }
    if ((m = /^sign([45])$/.exec(n))) { one({ act: +m[1], kind: 1, woman: +m[1] - 4, top: +m[1] - 4, ph: 1 }); shoot(w, h, [0.5, 1.8, 2.9], [0, 1.65, 0.1], 36); return; }
    if (n === 'clap') { one({ act: 2, woman: 1, skin: 2, top: 2 }, o.t == null ? 1.1 : o.t); shoot(w, h, [0.55, 1.4, 1.25], [0, 1.2, 0.2], 30); return; }
    if ((m = /^phone(b?)$/.exec(n))) { one({ act: 1, woman: 0, skin: 3, top: 0 }); if (m[1]) atWrist(crowd.debug.P[0].ws, [-0.15, 0.3, -0.75], w, h, 0.06, 24); else atWrist(crowd.debug.P[0].ws, [0.15, 0.1, 0.8], w, h, 0.06, 24); return; }
    if (n === 'far' || n === 'farlow') { scene(); var pp = []; for (var j = 0; j < 8; j++) pp.push(P({ x: j * 0.8 - 2.8, kind: j === 2 || j === 5 ? 1 : j === 4 ? 2 : 0, act: [7, 0, 4, 2, 3, 5, 1, 7][j], ph: j * 2 })); for (j = 0; j < 40; j++) pp.push(P({ x: 0, z: 300 + j })); make(pp, 1.3, 0.2, n === 'farlow'); crowd.setFocus(0, 320); crowd.step(0, 1.3, 0); shoot(w, h, [0, 1.5, 5], [0, 1.1, 0], 40); return; }
    throw new Error('plano desconocido ' + n);
  };
  // arma un mosaico y lo devuelve como PNG (dataURL)
  window.VSGrid = function (list, cols, w, h, o) { var rows = Math.ceil(list.length / cols), c = document.createElement('canvas'); c.width = cols * w; c.height = rows * h; var x = c.getContext('2d'); list.forEach(function (n, i) { VSShot(n, Object.assign({ w: w, h: h }, o || {})); x.drawImage(cv, (i % cols) * w, (i / cols | 0) * h); }); return c.toDataURL('image/png'); };
  window.VSSend = function (name, list, cols, w, h, o) { var d = VSGrid(list, cols, w, h, o); return fetch('/_save/' + name + '.png', { method: 'POST', body: d }).then(function () { return JSON.stringify(window.STATS) + (window.ERR || ''); }); };
  window.VSBench = function () { VSShot('big', { w: 64, h: 64 }); var t = performance.now(); for (var n = 0; n < 300; n++) crowd.step(0.016, n * 0.016, 0.3); return (performance.now() - t) / 300; };
  var set = Q.get('set'); if (set) { set = set.split(','); var c0 = Math.ceil(Math.sqrt(set.length)), im = new Image(); im.src = VSGrid(set, c0, 420, 420); im.style.cssText = 'position:fixed;inset:0;max-width:100%'; document.body.appendChild(im); } else if (!Q.get('none')) VSShot(Q.get('view') || 'big', { w: innerWidth || 1100, h: innerHeight || 650 });
  window.READY = true; document.title = 'READY';
})();
