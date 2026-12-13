(function () {
  'use strict';
  var T = window.THREE, q = new URLSearchParams(location.search);
  var mode = q.get('mode') || 'sheet', detail = q.get('detail') || 'high', sheet = q.get('sheet') || '1', foot = q.get('foot') || 'R';
  var PLAT = !!q.get('platform'), info = document.getElementById('info');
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

  var LOGO = '../assets/brand/vans-off-the-wall-blanco.svg', shoe = window.VS_Shoe.knuSkool({ platform: PLAT, detail: detail, foot: foot, logoUrl: LOGO });
  scene.add(shoe);
  info.textContent = detail + ' - ' + shoe.userData.tris + ' triangulos (' + shoe.children.length + ' mallas)';
  window.__shoe = shoe;
  if (q.get('only')) { var on = q.get('only').split(','); shoe.children.forEach(function (m) { m.visible = on.indexOf(m.name) >= 0; }); }
  if (q.get('hide')) { var hd = q.get('hide').split(','); shoe.children.forEach(function (m) { if (hd.indexOf(m.name) >= 0) m.visible = false; }); }
  if (q.get('noshadow')) { shoe.children.forEach(function (m) { m.castShadow = false; m.receiveShadow = false; }); }

  var cam = new T.PerspectiveCamera(30, 1, 0.02, 10), tgt = new T.Vector3(0, 0.05, 0);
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
    /* cada vista usa el mismo pie, angulo y encuadre que su foto: rec = [x,y,ancho,alto] en px de la foto (800x800) */
    var DY = PLAT ? 0.010 : 0, views = [
      { n: '1 lateral', foot: 'L', az: 90, el: 0, d: 6, t: [0, 0.06318, 0.00021], h: 0.33473, ph: 'lat', rec: [0, 100, 800, 600] },
      { n: '2 3/4', foot: 'R', az: -57, el: 22, d: 2.2, t: [0, 0.058, 0], h: 0.27, ph: PLAT ? 'spar' : 'par', rec: PLAT ? [20, 170, 720, 540] : [20, 200, 640, 480] },
      { n: '3 frente', foot: 'R', az: 0, el: 14, d: 1.2, t: [0, 0.062, 0], h: 0.24, ph: PLAT ? 'spar' : 'par', rec: [0, 100, 800, 600], ng: 1 },
      { n: '4 3/4 atras', foot: 'L', az: 145, el: 24, d: 1.4, t: [0, 0.058, 0], h: 0.31, ph: PLAT ? 'satr' : 'atr', rec: [0, 0, 351, 352], ng: 1 },
      { n: '5 talon', foot: 'R', az: 180, el: 4, d: 2.2, t: [0, 0.066, -0.15], h: PLAT ? 0.185 : 0.165, ph: PLAT ? 'satr' : 'atr', rec: PLAT ? [0, 0, 344, 408] : [0, 0, 351, 352] },
      { n: '6 arriba', foot: 'R', az: 0, el: 89.9, d: 1.5, t: [0, 0.05, 0], h: 0.335, ph: PLAT ? 'sarr' : 'arr', rec: [0, 0, 270, 512], up: -1, roll: 0.06 },
      { n: '7 suela', foot: 'L', az: 180, el: -89.9, d: 1.5, t: [0, 0, 0], h: 0.335, ph: PLAT ? 'ssue' : 'sue', rec: [0, 0, 256, 512], roll: 0.04, hideGround: true },
      { n: '8 lado interno', foot: 'L', az: -90, el: 0, d: 6, t: [0, 0.06318, 0.00021], h: 0.33473, ph: 'lat', rec: [0, 100, 800, 600], mirror: true, ng: 2 },
      { n: '9 boca', foot: 'R', az: 0, el: 80, d: 2, t: [0, 0.06, -0.06], h: 0.18, ph: PLAT ? 'sarr' : 'arr', rec: [60, 10, 230, 260], up: -1, roll: 0.06 },
      { n: '10 banda inflada', foot: 'L', az: 90, el: 0, d: 6, t: [0, 0.0591, -0.0021], h: 0.33473, ph: 'lat', rec: [270, 320, 270, 180] }
    ];
    if (PLAT) views.forEach(function (v) { if (v.n[0] !== '7') v.t = [v.t[0], v.t[1] + DY, v.t[2]]; });
    if (q.get('cam')) { var cc = q.get('cam').split(',').map(Number); views = [{ n: 'cam ' + q.get('cam'), foot: foot, az: cc[0], el: cc[1], d: cc[2], t: [cc[4] || 0, cc[5] === undefined ? 0.05 : cc[5], cc[6] || 0], h: cc[3] || 0.3, ph: 'lat', rec: [0, 100, 800, 600] }]; sheet = ''; }
    var sel = sheet === '2' ? views.slice(4) : views;
    if (q.get('view')) sel = views.filter(function (v) { return v.n.indexOf(q.get('view')) === 0; });
    var grid = document.getElementById('grid'), contact = scene.getObjectByName('contact'), feet = {}, CW = 600, CH = 450;
    feet[foot] = shoe; renderer.setPixelRatio(1);
    function shoot(v, w, h, bare) { /* render determinista de una vista */
      ['L', 'R'].forEach(function (f) { if (!feet[f] && v.foot === f) { feet[f] = window.VS_Shoe.knuSkool({ platform: PLAT, detail: detail, foot: f, logoUrl: LOGO }); scene.add(feet[f]); } if (feet[f]) feet[f].visible = v.foot === f; });
      var kp = key.position.clone(), fp = fill.position.clone(); if (v.hideGround) { key.position.set(0.35, -0.8, 0.7); fill.position.set(-0.4, -0.9, 0.1); }
      renderer.setSize(w, h, false); ground.visible = contact.visible = !v.hideGround && !bare;
      var az = v.az * Math.PI / 180, el = v.el * Math.PI / 180; cam.fov = 2 * Math.atan(v.h / 2 / v.d) * 180 / Math.PI; cam.aspect = w / h; cam.near = v.d / 20; cam.updateProjectionMatrix();
      cam.position.set(v.t[0] + v.d * Math.sin(az) * Math.cos(el), v.t[1] + v.d * Math.sin(el), v.t[2] + v.d * Math.cos(az) * Math.cos(el)); cam.up.set(0, 1, 0);
      if (v.up) cam.up.set(0, 0, v.up); if (v.hideGround) cam.up.set(0, 0, 1); cam.lookAt(v.t[0], v.t[1], v.t[2]); if (v.roll) cam.rotateZ(v.roll); renderer.render(scene, cam); cam.up.set(0, 1, 0); key.position.copy(kp); fill.position.copy(fp);
      return renderer.domElement;
    }
    /* ?bare=lista,de,vistas: solo los renders, para comparar contra la foto. '40' y '41' = mismo encuadre 800x800 que la foto */
    var CAL = { lat: views[0] };
    window.__CAL = CAL; window.__cam = cam; window.__T = T;
    function showBare(list, w, h) { grid.style.cssText = 'display:block;padding:0;width:auto'; document.getElementById('bar').style.display = 'none'; list.forEach(function (v) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.style.cssText = 'display:inline-block;vertical-align:top;width:' + w + 'px;height:' + h + 'px'; c.getContext('2d').drawImage(shoot(v, w, h, true), 0, 0); grid.appendChild(c); }); }
    window.__shoot = shoot; window.__views = views;
    function cell(txt, p) { var c = document.createElement('div'); c.className = 'c' + (p ? ' p' : ''); var v = document.createElement('canvas'); v.width = CW; v.height = CH; c.appendChild(v); var s = document.createElement('span'); s.textContent = txt; c.appendChild(s); grid.appendChild(c); return v; }
    var PH = { lat: 'assets/ads/knu-skool-lateral.png', par: 'assets/ads/knu-skool-lateral.png', spar: 'assets/ads/knu-skool-lateral.png', sue: 'assets/ads/vistas/knu-skool-suela.png', arr: 'assets/ads/vistas/knu-skool-arriba.png', sarr: 'assets/ads/vistas/knu-stack-arriba.png', ssue: 'assets/ads/vistas/knu-stack-suela.png', atr: 'assets/ads/vistas/knu-skool-atras.png', satr: 'assets/ads/vistas/knu-stack-atras.png' }, PK = Object.keys(PH);
    function photo(n) { return new Promise(function (r) { var im = new Image(); im.onload = function () { r(im); }; im.onerror = function () { r(document.createElement('canvas')); }; im.src = '../' + PH[n]; }); }
    Promise.all(PK.map(photo).concat([shoe.userData.ready])).then(function (a) {
      var br = q.get('bare');
      if (br) { document.body.style.background = '#e9e6df'; showBare(CAL[br] ? [CAL[br]] : sel, CAL[br] ? 800 : +(q.get('w') || 800), CAL[br] ? 800 : +(q.get('hh') || 600)); document.title = 'ready'; window.__done = true; return; }
      if (q.get('full')) { var fc = document.createElement('style'); fc.textContent = '#bar{display:none}'; document.head.appendChild(fc); }
      var ph = {}; PK.forEach(function (k, i) { ph[k] = a[i]; });
      /* todas las celdas comparten la escala de la foto: el alto de la foto visible = v.rec[3] */
      var all = document.createElement('canvas'), n = sel.length, rows = Math.ceil(n / 2); all.width = 4 * CW + 20; all.height = rows * (CH + 4) + 4; var g = all.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, all.width, all.height);
      sel.forEach(function (v, k) {
        var c = cell(v.n + ' (3D)'), p = cell((v.ng ? 'foto ' + v.ph + ' (referencia, otro angulo)' : 'foto ' + v.ph), 1), x = p.getContext('2d'), r = v.rec, s = Math.min(CW / r[2], CH / r[3]), dw = r[2] * s, dh = r[3] * s;
        c.getContext('2d').drawImage(shoot({ foot: v.foot, az: v.az, el: v.el, d: v.d, t: v.t, h: v.ph === 'lat' ? v.h * r[3] / 800 : v.h, roll: v.roll, up: v.up, hideGround: v.hideGround }, CW * 2, CH * 2), 0, 0, CW, CH);
        x.fillStyle = '#e9e6df'; x.fillRect(0, 0, CW, CH); if (v.mirror) { x.translate(CW, 0); x.scale(-1, 1); } x.drawImage(ph[v.ph], r[0], r[1], r[2], r[3], (CW - dw) / 2, (CH - dh) / 2, dw, dh);
        [c, p].forEach(function (q, m) { g.drawImage(q, (k % 2 * 2 + m) * (CW + 4) + 4, Math.floor(k / 2) * (CH + 4) + 4); g.fillStyle = m ? '#b5121b' : '#222'; var X = (k % 2 * 2 + m) * (CW + 4) + 4, Y = Math.floor(k / 2) * (CH + 4) + 4, t = m ? (v.ng ? 'foto ' + v.ph + (v.ng === 2 ? ' (espejada)' : ' (otro angulo)') : 'foto ' + v.ph) : v.n + ' 3D'; g.font = '16px sans-serif'; g.fillRect(X, Y, g.measureText(t).width + 12, 22); g.fillStyle = '#fff'; g.fillText(t, X + 6, Y + 16); });
      });
      if (q.get('full')) { grid.innerHTML = ''; grid.style.cssText = 'display:block;padding:0'; all.style.display = 'block'; grid.appendChild(all); }
      window.__sheet = all; document.title = 'ready'; window.__done = true;
    });
  }
})();
