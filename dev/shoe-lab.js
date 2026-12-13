(function () {
  'use strict';
  var q = new URLSearchParams(location.search), only = q.get('only'), plat = q.get('platform') === '1';
  var MODELS = [
    { id: 'old-skool', photo: '../assets/ads/modelo-old-skool.jpg', o: { color: '#141414', accent: '#f4f1ea' } },
    { id: 'slip-on-checker', photo: '../assets/ads/slip-on-checker-lateral.png', o: {} },
    { id: 'sk8-hi', photo: '../assets/ads/modelo-sk8-hi.jpg', o: { color: '#141414', accent: '#f4f1ea' } },
    { id: 'knu-skool', photo: '../assets/ads/knu-skool-lateral.png', o: { color: '#141414', accent: '#f4f1ea' } }
  ];
  if (only) MODELS = MODELS.filter(function (m) { return m.id === only; });
  var W = 640, H = 480;
  var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  var scene = new THREE.Scene(); scene.background = new THREE.Color('#ece8e0');
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a6', 2.4));
  var sun = new THREE.DirectionalLight('#fff4e4', 2.6); sun.position.set(2, 3, 2.5); scene.add(sun);
  var cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 20);
  var grid = document.getElementById('grid'), cells = [];
  function cell(label) { var d = document.createElement('div'); d.className = 'cell'; var s = document.createElement('span'); s.textContent = label; d.appendChild(s); grid.appendChild(d); return d; }
  function shot(model, o, yawDeg, pitch, platform) {
    var g = VS_Riders.buildShoe(model, Object.assign({ scale: 1, platform: platform, detail: q.get('detail') || 'high' }, o));
    scene.add(g);
    var a = yawDeg * Math.PI / 180, d = 0.92, cy = 0.075 + (model === 'sk8-hi' ? 0.03 : 0);
    cam.position.set(Math.sin(a) * d, cy + pitch * d, 0.04 + Math.cos(a) * d); cam.lookAt(0, cy, 0.04);
    renderer.render(scene, cam);
    var c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(renderer.domElement, 0, 0);
    scene.remove(g); g.traverse(function (n) { if (n.geometry) n.geometry.dispose(); });
    return c;
  }
  function build() {
    grid.innerHTML = '';
    MODELS.forEach(function (m) {
      var c0 = cell(m.id + ' · foto'); var im = new Image(); im.src = m.photo; c0.appendChild(im);
      var yaw = q.get('yaw') != null ? +q.get('yaw') : 90;
      cell(m.id + (plat ? ' platform' : '') + ' · costado').appendChild(shot(m.id, m.o, yaw, 0.02, plat));
      cell(m.id + (plat ? ' platform' : '') + ' · 3/4').appendChild(shot(m.id, m.o, 52, 0.28, plat));
    });
  }
  window.LAB = { build: build };
  var done = false, go = function () { if (!done) { done = true; build(); setTimeout(build, 900); } };   // segunda pasada: logo oficial ya cargado
  if (document.fonts && document.fonts.load) { document.fonts.load("40px 'Archivo Black'").then(go, go); setTimeout(go, 1200); } else go();
})();
