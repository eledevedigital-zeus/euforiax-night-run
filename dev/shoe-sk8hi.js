(function () {
  'use strict';
  var T = window.THREE, q = new URLSearchParams(location.search);
  var mode = q.get('mode') || 'sheet', detail = q.get('detail') || 'high', sheet = q.get('sheet') || '1', foot = q.get('foot') || 'R';
  var info = document.getElementById('info');
  var renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  if (T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace; else renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  var scene = new T.Scene();

  /* fondo degradado de estudio */
  (function () {
    var c = document.createElement('canvas'); c.width = 8; c.height = 256; var x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#ece9e2'); g.addColorStop(0.6, '#e9e6df'); g.addColorStop(1, '#e4e1d9'); x.fillStyle = g; x.fillRect(0, 0, 8, 256);
    var t = new T.CanvasTexture(c); if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding; scene.background = t;
  })();
  /* entorno: cuarto con softboxes, via PMREM */
  (function () {
    var env = new T.Scene(), room = new T.Mesh(new T.BoxGeometry(6, 4, 6), new T.MeshBasicMaterial({ color: 0x55534f, side: T.BackSide }));
    room.position.y = 1.2; env.add(room);
    function box(w, h, x, y, z, i) { var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(1, 0.98, 0.95).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.3, 0); env.add(m); }
    box(2.4, 1.6, -2.4, 2.4, 2.2, 7); box(1.6, 2.2, 2.6, 1.4, 1.0, 3.2); box(2.4, 0.8, 0, 3.7, 0, 5); box(2, 1.4, 0.4, 1.8, -2.8, 4.5);
    var pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.035).texture; pm.dispose();
  })();
  /* luces: key suave con sombra, relleno, contraluz */
  var key = new T.DirectionalLight(0xfff3e6, 1.9); key.position.set(-0.5, 0.9, 0.7); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -0.3; key.shadow.camera.right = 0.3; key.shadow.camera.top = 0.3; key.shadow.camera.bottom = -0.3; key.shadow.camera.near = 0.1; key.shadow.camera.far = 3; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.0015; key.shadow.radius = 5;
  var fill = new T.DirectionalLight(0xdfe8ff, 0.6); fill.position.set(0.8, 0.4, 0.5);
  var rim = new T.DirectionalLight(0xffffff, 1.2); rim.position.set(0.2, 0.6, -0.9);
  scene.add(key, fill, rim, new T.HemisphereLight(0xffffff, 0xd8d6d0, 0.75));
  /* piso: sombra suave + sombra de contacto */
  var ground = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShadowMaterial({ opacity: 0.22 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.0006; ground.receiveShadow = true; scene.add(ground);
  (function () {
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.5, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    var m = new T.Mesh(new T.PlaneGeometry(0.2, 0.36), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(0, -0.0004, 0); m.name = 'contact'; scene.add(m);
  })();

  function mk(f) { return window.VS_Shoe.sk8Hi({ detail: detail, foot: f, logoUrl: LOGO, accent: q.get('accent') ? '#' + q.get('accent') : undefined, platform: !!q.get('platform') }); }
  var LOGO = '../assets/brand/vans-off-the-wall-blanco.svg', shoe = mk(foot);
  scene.add(shoe);
  info.textContent = detail + ' - ' + shoe.userData.tris + ' triangulos (' + shoe.children.length + ' mallas)';
  window.__shoe = shoe;
  if (q.get('only')) { var on = q.get('only').split(','); shoe.children.forEach(function (m) { m.visible = on.indexOf(m.name) >= 0; }); }
  if (q.get('hide')) { var hd = q.get('hide').split(','); shoe.children.forEach(function (m) { if (hd.indexOf(m.name) >= 0) m.visible = false; }); }
  if (q.get('noshadow')) { shoe.children.forEach(function (m) { m.castShadow = false; m.receiveShadow = false; }); }

  var cam = new T.PerspectiveCamera(30, 1, 0.02, 10), tgt = new T.Vector3(0, 0.08, 0);
  function setCam(v, w, h) {
    cam.fov = v.fov; cam.aspect = w / h; cam.updateProjectionMatrix();
    var az = v.az * Math.PI / 180, el = v.el * Math.PI / 180;
    cam.position.set(tgt.x + v.d * Math.sin(az) * Math.cos(el), tgt.y + v.d * Math.sin(el), tgt.z + v.d * Math.cos(az) * Math.cos(el));
    cam.lookAt(tgt);
  }

  if (mode === 'studio') {
    var st = document.getElementById('stage'); st.hidden = false; document.getElementById('grid').hidden = true; st.appendChild(renderer.domElement);
    var V = { az: 35, el: 20, d: 0.75, fov: 30 }, paused = false, last = 0, ptr = {}, pinch0 = 0, d0 = 0;
    var draw = function () { setCam(V, st.clientWidth, st.clientHeight); renderer.render(scene, cam); };
    var size = function () { renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(st.clientWidth, st.clientHeight, false); draw(); };
    var el = renderer.domElement;
    el.addEventListener('pointerdown', function (e) { el.setPointerCapture(e.pointerId); ptr[e.pointerId] = [e.clientX, e.clientY]; var k = Object.keys(ptr); if (k.length === 2) { pinch0 = Math.hypot(ptr[k[0]][0] - ptr[k[1]][0], ptr[k[0]][1] - ptr[k[1]][1]); d0 = V.d; } });
    el.addEventListener('pointermove', function (e) {
      if (!ptr[e.pointerId]) return; var k = Object.keys(ptr), p = ptr[e.pointerId];
      if (k.length === 1) { V.az -= (e.clientX - p[0]) * 0.4; V.el = Math.max(-85, Math.min(88, V.el + (e.clientY - p[1]) * 0.3)); }
      ptr[e.pointerId] = [e.clientX, e.clientY];
      if (k.length === 2) { var d = Math.hypot(ptr[k[0]][0] - ptr[k[1]][0], ptr[k[0]][1] - ptr[k[1]][1]); V.d = Math.max(0.25, Math.min(2.2, d0 * pinch0 / Math.max(10, d))); }
      draw();
    });
    var up = function (e) { delete ptr[e.pointerId]; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', function (e) { e.preventDefault(); V.d = Math.max(0.25, Math.min(2.2, V.d * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });
    var ctl = document.getElementById('ctl'), b = document.createElement('button'); b.textContent = 'Pausar giro'; ctl.appendChild(b);
    b.onclick = function () { paused = !paused; b.textContent = paused ? 'Girar' : 'Pausar giro'; };
    var b2 = document.createElement('button'); b2.textContent = 'Reiniciar vista'; b2.onclick = function () { V.az = 35; V.el = 20; V.d = 0.75; draw(); }; ctl.appendChild(b2);
    window.addEventListener('resize', size); size();
    var loop = function (t) { if (!paused && Object.keys(ptr).length === 0) { V.az += (t - last) * 0.012; draw(); } last = t; requestAnimationFrame(loop); };
    requestAnimationFrame(function (t) { last = t; loop(t); });
    window.__studio = { V: V, draw: draw };
  } else {
    /* cada vista con el encuadre de su foto */
    var A = '../assets/ads/', DR = '../docs/referencias/productos/', PX = 0.3 / 510, TZ = 0.075;
    var views = [
      { n: '1 lateral', foot: 'R', az: -90, el: 0, d: 6, t: [0, 124 * PX, 0.15 - 259 * PX], h: 400 * PX, asp: 1.6, ph: A + 'modelo-sk8-hi.jpg', rec: [0, 0, 640, 400] },
      { n: '2 3/4', foot: 'R', az: -62, el: 25, d: 1.2, t: [0, 0.066, 0], h: 0.275, ph: DR + 'sk8-hi-skate-par.png', rec: [20, 180, 660, 495] },
      { n: '3 frente', foot: 'R', az: 0, el: 14, d: 1.2, t: [0, TZ, 0], h: 0.24 },
      { n: '4 3/4 atras', foot: 'R', az: -145, el: 22, d: 1.4, t: [0, TZ, 0], h: 0.30 },
      { n: '5 talon', foot: 'L', az: 180, el: 6, d: 1.0, t: [0, 0.076, 0], h: 0.225, ph: A + 'vistas/sk8-hi-atras.png', rec: [0, 0, 346, 512] },
      { n: '6 arriba', foot: 'L', az: 0, el: 89.9, d: 1.6, t: [0, 0.06, 0], h: 0.345, ph: A + 'vistas/sk8-hi-arriba.png', rec: [0, 0, 216, 512], up: -1, roll: -0.09 },
      { n: '7 suela', foot: 'L', az: 180, el: -89.9, d: 2, t: [0, 0, 0], h: 0.335, ph: A + 'vistas/sk8-hi-suela.png', rec: [0, 0, 218, 512], roll: -0.06, hideGround: true },
      { n: '8 lado interno', foot: 'R', az: 90, el: 0, d: 6, t: [0, 124 * PX, 0.15 - 259 * PX], h: 400 * PX, asp: 1.6 },
      { n: '9 boca y lengueta', foot: 'R', az: -62, el: 25, d: 1.2, t: [0, 0.112, -0.055], h: 0.145, ph: DR + 'sk8-hi-skate-par.png', rec: [60, 190, 340, 255] },
      { n: '10 materiales', foot: 'R', az: -90, el: 0, d: 6, t: [0, 104 * PX, 0.15 - 340 * PX], h: 130 * PX, asp: 170 / 130, ph: A + 'modelo-sk8-hi.jpg', rec: [215, 155, 170, 130] }
    ];
    if (q.get('cam')) views = q.get('cam').split('_').map(function (s) { var c = s.split(',').map(Number); return { n: 'cam ' + s, foot: foot, az: c[0], el: c[1], d: c[2], h: c[3] || 0.3, t: [c[4] || 0, c[5] === undefined ? TZ : c[5], c[6] || 0], hideGround: c[1] < 0 }; });
    var sel = q.get('v') ? q.get('v').split(',').map(function (k) { return views[k - 1]; }) : views;
    var grid = document.getElementById('grid'), contact = scene.getObjectByName('contact'), feet = {};
    feet[foot] = shoe; renderer.setPixelRatio(1);
    function shoot(v, w, h, bare) { /* render determinista */
      ['L', 'R'].forEach(function (f) { if (!feet[f] && v.foot === f) { feet[f] = mk(f); scene.add(feet[f]); } if (feet[f]) feet[f].visible = v.foot === f; });
      var kp = key.position.clone(), fp = fill.position.clone(); if (v.hideGround) { key.position.set(0.35, -0.8, 0.7); fill.position.set(-0.4, -0.9, 0.1); }
      renderer.setSize(w, h, false); ground.visible = contact.visible = !v.hideGround && !bare;
      var az = v.az * Math.PI / 180, el = v.el * Math.PI / 180; cam.fov = 2 * Math.atan(v.h / 2 / v.d) * 180 / Math.PI; cam.aspect = w / h; cam.near = v.d / 20; cam.updateProjectionMatrix();
      cam.position.set(v.t[0] + v.d * Math.sin(az) * Math.cos(el), v.t[1] + v.d * Math.sin(el), v.t[2] + v.d * Math.cos(az) * Math.cos(el)); cam.up.set(0, 1, 0);
      if (v.up) cam.up.set(0, 0, v.up); if (v.hideGround) cam.up.set(0, 0, 1); cam.lookAt(v.t[0], v.t[1], v.t[2]); if (v.roll) cam.rotateZ(v.roll); renderer.render(scene, cam); cam.up.set(0, 1, 0); key.position.copy(kp); fill.position.copy(fp);
      return renderer.domElement;
    }
    window.__shoot = shoot; if (q.get('log')) console.warn(shoe.children.map(function (m) { return m.name + ':' + m.geometry.index.count / 3; }).join(' ') + ' = ' + shoe.userData.tris); window.__views = views;
    function photo(u) { return new Promise(function (r) { if (!u) return r(null); var im = new Image(); im.onload = function () { r(im); }; im.onerror = function () { r(null); }; im.src = u; }); }
    /* ?bare=1: renders sin piso ni foto. ?full=1: lamina 3D | foto, con mid, low y plataforma al final */
    var bare = !!q.get('bare'), CW = +(q.get('w') || 600), CH = +(q.get('hh') || 450), cols = +(q.get('cols') || 2), cells = [], extra = !bare && !q.get('v') && !q.get('cam') ? [['mid', 0], ['low', 0], ['high', 1]] : [];
    function canvas() { var c = document.createElement('canvas'); c.width = CW; c.height = CH; var g = c.getContext('2d'); g.fillStyle = '#e9e6df'; g.fillRect(0, 0, CW, CH); return c; }
    function draw3(v) { var c = canvas(), w = CW, h = CH; if (v.asp) { h = w / v.asp; if (h > CH) { h = CH; w = h * v.asp; } } c.getContext('2d').drawImage(shoot(v, Math.round(w * 2), Math.round(h * 2), bare), (CW - w) / 2, (CH - h) / 2, w, h); return c; }
    function drawP(im, r) { var c = canvas(); if (im) { var s = Math.min(CW / r[2], CH / r[3]); c.getContext('2d').drawImage(im, r[0], r[1], r[2], r[3], (CW - r[2] * s) / 2, (CH - r[3] * s) / 2, r[2] * s, r[3] * s); } return c; }
    Promise.all([shoe.userData.ready].concat(sel.map(function (v) { return photo(v.ph); }))).then(function (a) {
      sel.forEach(function (v, k) { cells.push([draw3(v), v.n + ' 3D', '#222']); if (!bare && !q.get('cam')) cells.push([drawP(a[k + 1], v.rec), a[k + 1] ? 'foto' : 'sin foto de este angulo', '#b5121b']); });
      var chain = Promise.resolve();
      extra.forEach(function (e) {
        chain = chain.then(function () {
          ['L', 'R'].forEach(function (f) { if (feet[f]) scene.remove(feet[f]); feet[f] = window.VS_Shoe.sk8Hi({ detail: e[0], foot: f, logoUrl: LOGO, platform: !!e[1] }); scene.add(feet[f]); });
          return feet.R.userData.ready;
        }).then(function () { (e[1] ? [1, 4] : [0, 1]).forEach(function (k) { var v = views[k], u = {}; for (var z in v) u[z] = v[z]; if (e[1] && k === 1) { u.t = [0, 0.08, 0]; u.h = 0.33; } if (e[1] && k === 4) { u.t = [0, 0.088, 0]; u.h = 0.245; } cells.push([draw3(u), (e[1] ? 'plataforma ' : e[0] + ' ') + feet.R.userData.tris + ' tris / ' + feet.R.children.length + ' draws', '#14508c']); }); });
      });
      chain.then(function () { return extra.length ? Promise.all([photo(DR + 'sk8-hi-stackform-par.webp'), photo(A + 'vistas/sk8-hi-stackform-atras.png')]) : null; }).then(function (im) {
        if (im) { cells.push([drawP(im[0], [30, 180, 560, 420]), 'foto', '#b5121b'], [drawP(im[1], [0, 0, 295, 512]), 'foto', '#b5121b']); }
        var nc = cols * (bare || q.get('cam') ? 1 : 2), all = document.createElement('canvas'), g; all.width = nc * CW; all.height = Math.ceil(cells.length / nc) * CH; g = all.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, all.width, all.height);
        cells.forEach(function (c, k) { var X = (k % nc) * CW, Y = Math.floor(k / nc) * CH; g.drawImage(c[0], X, Y); if (q.get('nolabel')) return; g.font = '16px sans-serif'; g.fillStyle = c[2]; g.fillRect(X, Y, g.measureText(c[1]).width + 12, 22); g.fillStyle = '#fff'; g.fillText(c[1], X + 6, Y + 16); });
        if (q.get('full') || bare || q.get('cam')) document.getElementById('bar').style.display = 'none';
        grid.style.cssText = 'display:block;padding:0;width:auto'; all.style.cssText = 'display:block;' + (q.get('full') || bare || q.get('cam') ? '' : 'width:100%'); grid.appendChild(all); window.__sheet = all; document.title = 'ready'; window.__done = true;
      });
    });
  }
})();
