/* VS_Tex — texturas de canvas de EFX Night Run (noche): fachadas con ventanas encendidas, locales, carteles de neón,
 * billboards con el wordmark EUFORIAX, bandera del orgullo, mural y calcos de brillo. Las usa js/render/world.js.
 * Todo procedural (sin imágenes externas). Las texturas con texto se repintan solas cuando cargan las fuentes.
 */
(function (root) {
  'use strict';
  const T = root.THREE, VT = root.VS_Tex = {};
  if (!T) return;
  const DISPLAY = "'Unbounded','Archivo Black','Arial Black',Impact,sans-serif";
  const BODY = "'Inter','Archivo Black',system-ui,sans-serif";
  VT.font = DISPLAY;
  const live = [];

  function rng(a) { a = a >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, o = {}) {
    const t = new T.CanvasTexture(c);
    if ('colorSpace' in t) t.colorSpace = o.linear ? (T.NoColorSpace || '') : T.SRGBColorSpace; else t.encoding = o.linear ? T.LinearEncoding : T.sRGBEncoding;
    if (o.repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = o.aniso || 4;
    return t;
  }
  function textTex(w, h, draw, o) {
    const c = canvas(w, h), g = c.getContext('2d'); draw(g, w, h);
    const t = tex(c, o); live.push(() => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
    return t;
  }
  VT.redrawAll = () => live.forEach(f => { try { f(); } catch (e) { /* nada */ } });
  if (root.document && document.fonts && document.fonts.ready) document.fonts.ready.then(() => VT.redrawAll()).catch(() => {});

  function fit(g, text, size, maxW, face = DISPLAY, weight = '900 ') {
    let s = size; for (; s > 8; s -= 2) { g.font = `${weight}${s}px ${face}`; if (g.measureText(text).width <= maxW) break; } return s;
  }
  function noise(g, w, h, n, r, a) { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * a})` : `rgba(255,255,255,${r() * a * 0.6})`; const s = 1 + r() * 3; g.fillRect(r() * w, r() * h, s, s); } }
  function shade(c, k) { const n = parseInt(c.slice(1), 16), R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255; return `rgb(${R * k | 0},${G * k | 0},${B * k | 0})`; }

  // ---------------------------------------------------------------- fachada nocturna (repetible)
  // 512x512 = 4 columnas x 4 pisos de ventanas. Tamaño en mundo: 12 m x 12.8 m (pisos de 3.2 m).
  VT.facade = function () {
    const S = 512, a = canvas(S, S), e = canvas(S, S), g = a.getContext('2d'), h = e.getContext('2d'), r = rng(9127);
    g.fillStyle = '#8c8794'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) for (let x = (y / 8) % 2 ? 0 : 12; x < S; x += 24) { g.fillStyle = `rgba(${r() < 0.5 ? '40,30,50' : '255,250,255'},${r() * 0.06})`; g.fillRect(x, y, 23, 7); }
    noise(g, S, S, 4000, r, 0.12);
    h.fillStyle = '#1e1a2a'; h.fillRect(0, 0, S, S);   // la pared apenas se ve contra el cielo
    const lit = [['#ffcf8a', 0.5], ['#ffe2b8', 0.2], ['#a8d8ff', 0.12], ['#c58cff', 0.1], ['#ff7ad9', 0.08]];
    for (let fy = 0; fy < 4; fy++) {
      g.fillStyle = 'rgba(30,22,40,.55)'; g.fillRect(0, fy * 128 + 120, S, 8);
      for (let fx = 0; fx < 4; fx++) {
        const X = fx * 128 + 30, Y = fy * 128 + 26, W = 68, H = 80;
        g.fillStyle = '#3a3542'; g.fillRect(X - 5, Y - 5, W + 10, H + 12);
        g.fillStyle = '#16141f'; g.fillRect(X, Y, W, H);
        const gr = g.createLinearGradient(X, Y, X + W, Y + H); gr.addColorStop(0, 'rgba(120,110,190,.25)'); gr.addColorStop(0.6, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(X, Y, W, H);
        g.fillStyle = '#3a3542'; g.fillRect(X + W / 2 - 2, Y, 4, H);
        if (r() < 0.36) {
          let u = r(), c = lit[0][0]; for (const [cc, p] of lit) { if (u < p) { c = cc; break; } u -= p; }
          const k = 0.55 + r() * 0.45;
          const gl = h.createLinearGradient(X, Y, X, Y + H); gl.addColorStop(0, c); gl.addColorStop(1, shade(c, 0.55));
          h.globalAlpha = k; h.fillStyle = gl; h.fillRect(X, Y, W, H); h.globalAlpha = 1;
          if (r() < 0.6) { const cw = W * (0.2 + r() * 0.3); h.fillStyle = 'rgba(0,0,0,.55)'; h.fillRect(X, Y, cw, H); h.fillRect(X + W - cw * 0.7, Y, cw * 0.7, H); }
          if (r() < 0.25) { h.fillStyle = 'rgba(0,0,0,.8)'; h.fillRect(X + 8 + r() * 30, Y + 30, 14, 50); }
          h.fillStyle = '#000'; h.fillRect(X + W / 2 - 2, Y, 4, H);
          g.fillStyle = c; g.globalAlpha = 0.35; g.fillRect(X, Y, W, H); g.globalAlpha = 1;
        } else if (r() < 0.12) { h.fillStyle = 'rgba(70,110,255,.35)'; h.fillRect(X + 6, Y + 10, W - 12, H - 20); }
        if ((fx + fy) % 3 === 0) { g.fillStyle = '#22202a'; g.fillRect(X - 10, Y + H + 2, W + 20, 6); for (let k = 0; k < 9; k++) g.fillRect(X - 8 + k * 10, Y + H - 18, 2, 20); g.fillRect(X - 10, Y + H - 20, W + 20, 3); }
      }
    }
    return { map: tex(a, { repeat: true }), emissive: tex(e, { repeat: true }) };
  };

  // ---------------------------------------------------------------- locales de planta baja (atlas 4x2, celda 256x160 ≈ 6 x 3.75 m)
  VT.SHOPS = 8;
  VT.shopUV = (i) => { const cx = i % 4, cy = Math.floor(i / 4); return [cx / 4, 1 - (cy + 1) / 2, (cx + 1) / 4, 1 - cy / 2]; };
  VT.shops = function () {
    const W = 1024, H = 320, a = canvas(W, H), e = canvas(W, H), g = a.getContext('2d'), h = e.getContext('2d'), r = rng(4242);
    h.fillStyle = '#000'; h.fillRect(0, 0, W, H);
    const cells = [
      { kind: 'shutter', tag: '#ff2bd6' }, { kind: 'shop', name: 'KIOSCO 24H', bg: '#2a2f3a', glow: '#fff1c2', sign: '#ffe14d' },
      { kind: 'bar', name: 'BAR', glow: '#ffb35c', sign: '#ff7a3d' }, { kind: 'shutter', tag: '#7b2cff' },
      { kind: 'shop', name: 'PIZZA', bg: '#3a1e1a', glow: '#ffd08a', sign: '#ff3b3b' }, { kind: 'store', name: 'EUFORIAX', glow: '#ff5fd0', sign: '#ff2bd6' },
      { kind: 'shop', name: 'TATTOO', bg: '#12121a', glow: '#99ffff', sign: '#2ee6ff' }, { kind: 'shop', name: 'FARMACIA', bg: '#e9f2ea', glow: '#e9fff0', sign: '#24d36a' },
    ];
    cells.forEach((c, i) => {
      const X = (i % 4) * 256, Y = Math.floor(i / 4) * 160;
      g.save(); g.beginPath(); g.rect(X, Y, 256, 160); g.clip(); h.save(); h.beginPath(); h.rect(X, Y, 256, 160); h.clip();
      g.fillStyle = '#2b2733'; g.fillRect(X, Y, 256, 160);
      if (c.kind === 'shutter') {
        for (let y = Y + 22; y < Y + 160; y += 6) { g.fillStyle = (y / 6) % 2 ? '#6d6c74' : '#5c5b63'; g.fillRect(X + 10, y, 236, 6); }
        g.fillStyle = '#3b3a42'; g.fillRect(X + 10, Y + 12, 236, 12);
        g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = c.tag; g.beginPath();
        for (let k = 0; k < 5; k++) { const sx = X + 40 + k * 38, sy = Y + 90 + (r() - 0.5) * 30; g.moveTo(sx, sy); g.quadraticCurveTo(sx + 20, sy - 40 * r(), sx + 30, sy + 20 * (r() - 0.5)); }
        g.stroke(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      } else {
        g.fillStyle = '#1b1922'; g.fillRect(X + 6, Y + 6, 244, 34);
        fit(g, c.name, 26, 220); g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = c.sign; g.fillText(c.name, X + 128, Y + 24);
        h.font = g.font; h.textAlign = 'center'; h.textBaseline = 'middle'; h.shadowColor = c.sign; h.shadowBlur = 12; h.fillStyle = c.sign; h.fillText(c.name, X + 128, Y + 24); h.shadowBlur = 0;
        const gx = X + 14, gy = Y + 48, gw = 228, gh = 106;
        g.fillStyle = c.bg || '#2a2030'; g.fillRect(gx, gy, gw, gh);
        const gl = h.createLinearGradient(0, gy, 0, gy + gh); gl.addColorStop(0, c.glow); gl.addColorStop(1, shade(c.glow, 0.4));
        h.globalAlpha = c.kind === 'store' ? 0.9 : 0.62; h.fillStyle = gl; h.fillRect(gx, gy, gw, gh); h.globalAlpha = 1;
        for (let k = 0; k < 6; k++) { const sx = gx + 8 + k * 37; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(sx, gy + 60 + (k % 2) * 8, 26, 40); h.fillStyle = 'rgba(0,0,0,.5)'; h.fillRect(sx, gy + 60 + (k % 2) * 8, 26, 40); }
        if (c.kind === 'store') { h.fillStyle = '#ff2bd6'; h.font = `900 30px ${DISPLAY}`; h.fillText('♥', gx + 40, gy + 34); h.fillText('♥', gx + gw - 40, gy + 34); g.fillStyle = '#ff2bd6'; g.fillRect(gx, gy, gw, 4); }
        if (c.kind === 'bar') { for (let k = 0; k < 4; k++) { h.fillStyle = '#ffcf7a'; h.beginPath(); h.arc(gx + 30 + k * 56, gy + 14, 6, 0, 7); h.fill(); } }
        if (c.name === 'FARMACIA') { h.fillStyle = '#24d36a'; h.fillRect(gx + gw - 40, gy + 10, 24, 8); h.fillRect(gx + gw - 32, gy + 2, 8, 24); }
        g.fillStyle = '#4b4654'; g.fillRect(gx + gw / 2 - 2, gy, 4, gh); h.fillStyle = '#000'; h.fillRect(gx + gw / 2 - 2, gy, 4, gh);
      }
      g.restore(); h.restore();
    });
    noise(g, W, H, 3000, r, 0.1);
    return { map: tex(a), emissive: tex(e) };
  };

  // ---------------------------------------------------------------- cartel de neón de cada boliche (atlas: fila de 1024x256 por boliche)
  // UV de la fila i (de n): [0, 1-(i+1)/n, 1, 1-i/n]
  VT.clubSigns = function (clubs) {
    const n = Math.max(1, clubs.length), W = 1024, RH = 256;
    return textTex(W, RH * n, (g) => {
      clubs.forEach((c, i) => {
        const pal = c.palette || {}, neon = pal.neon || '#ff2bd6', alt = pal.alt || '#7b2cff', name = c.name || c.id;
        g.save(); g.translate(0, i * RH);
        const s = fit(g, name, 150, W - 140);
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
        g.shadowColor = neon; g.shadowBlur = 30; g.strokeStyle = neon; g.lineWidth = Math.max(6, s * 0.09); g.strokeText(name, W / 2, RH / 2 - 4);
        g.shadowBlur = 10; g.lineWidth = Math.max(3, s * 0.04); g.strokeStyle = '#fff0fc'; g.strokeText(name, W / 2, RH / 2 - 4);
        const tw = g.measureText(name).width;
        g.shadowColor = alt; g.shadowBlur = 22; g.strokeStyle = alt; g.lineWidth = 8; g.lineCap = 'round';
        g.beginPath(); g.moveTo(W / 2 - tw / 2, RH - 30); g.lineTo(W / 2 + tw / 2, RH - 30); g.stroke();
        g.restore();
      });
    }, { aniso: 8 });
  };

  // ---------------------------------------------------------------- billboards (atlas: fila de 1024x384 por texto). 'EUFORIAX' = wordmark.
  VT.billboards = function (texts) {
    const n = Math.max(1, texts.length), W = 1024, RH = 384;
    return textTex(W, RH * n, (g) => {
      texts.forEach((txt, i) => {
        g.save(); g.translate(0, i * RH);
        const bg = g.createLinearGradient(0, 0, W, RH); bg.addColorStop(0, '#0b0614'); bg.addColorStop(1, '#1d0b2e'); g.fillStyle = bg; g.fillRect(0, 0, W, RH);
        g.strokeStyle = '#ff2bd6'; g.lineWidth = 8; g.shadowColor = '#ff2bd6'; g.shadowBlur = 18; g.strokeRect(14, 14, W - 28, RH - 28); g.shadowBlur = 0;
        g.textBaseline = 'middle';
        if (/^EUFORIA\s*X$/i.test(txt)) wordmark(g, W / 2, RH / 2 - 14, W - 140, 170);
        else { fit(g, txt, 140, W - 120); g.textAlign = 'center'; g.shadowColor = '#7b2cff'; g.shadowBlur = 24; g.fillStyle = '#ffd1f3'; g.fillText(txt, W / 2, RH / 2 - 18); g.shadowBlur = 0; }
        g.font = `600 30px ${BODY}`; g.textAlign = 'center'; g.fillStyle = 'rgba(255,209,243,.85)'; g.fillText('euforiax.com.ar', W / 2, RH - 54);
        g.restore();
      });
    }, { aniso: 8 });
  };
  function wordmark(g, cx, cy, maxW, size) {
    let s = size; for (; s > 20; s -= 4) { g.font = `900 ${s}px ${DISPLAY}`; if (g.measureText('EUFORIAX').width <= maxW) break; }
    const wa = g.measureText('EUFORIA').width, wx = g.measureText('X').width, x0 = cx - (wa + wx) / 2;
    g.textAlign = 'left'; g.shadowColor = '#ff8be6'; g.shadowBlur = 16; g.fillStyle = '#fff4fc'; g.fillText('EUFORIA', x0, cy);
    g.shadowColor = '#ff2bd6'; g.shadowBlur = 34; g.fillStyle = '#ff2bd6'; g.fillText('X', x0 + wa, cy); g.shadowBlur = 0;
  }
  VT.wordmark = wordmark;

  // ---------------------------------------------------------------- bandera del orgullo (progress) 256x160
  VT.RAINBOW = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'];
  VT.prideFlag = function () {
    const c = canvas(256, 160), g = c.getContext('2d');
    VT.RAINBOW.forEach((k, i) => { g.fillStyle = k; g.fillRect(0, i * 160 / 6, 256, 160 / 6 + 1); });
    [['#000000', 64], ['#784f17', 54], ['#5bcefa', 44], ['#f5a9b8', 34], ['#ffffff', 24]].forEach(([k, w]) => { g.fillStyle = k; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w + 56, 80); g.lineTo(w, 160); g.lineTo(0, 160); g.closePath(); g.fill(); });
    return tex(c);
  };

  // ---------------------------------------------------------------- mural LGBT+ (1024 x 384)
  VT.mural = function (lang) {
    return textTex(1024, 384, (g, W, H) => {
      const r = rng(77);
      const bg = g.createLinearGradient(0, 0, W, 0); VT.RAINBOW.forEach((k, i) => bg.addColorStop(i / 5, k)); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(20,6,30,.35)'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, s = 18 + r() * 50; g.fillStyle = ['#ff2bd6', '#ffd1f3', '#7b2cff', '#2ee6ff', '#ffffff'][i % 5]; g.globalAlpha = 0.55 + r() * 0.4; heart(g, x, y, s); }
      g.globalAlpha = 1;
      g.fillStyle = '#12061d'; profile(g, 200, 200, 1); profile(g, W - 200, 200, -1);
      const t = /^en/i.test(lang || '') ? 'LOVE IS LOVE' : 'AMOR ES AMOR';
      fit(g, t, 92, 540); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = '#12061d'; g.strokeText(t, W / 2, H / 2 - 10); g.fillStyle = '#fff'; g.fillText(t, W / 2, H / 2 - 10);
      g.font = `900 34px ${DISPLAY}`; g.fillStyle = '#ffd1f3'; g.fillText('EUFORIAX', W / 2, H - 50);
    }, { aniso: 8 });
  };
  function heart(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * 0.3); g.bezierCurveTo(x, y, x - s / 2, y, x - s / 2, y + s * 0.3); g.bezierCurveTo(x - s / 2, y + s * 0.6, x, y + s * 0.8, x, y + s); g.bezierCurveTo(x, y + s * 0.8, x + s / 2, y + s * 0.6, x + s / 2, y + s * 0.3); g.bezierCurveTo(x + s / 2, y, x, y, x, y + s * 0.3); g.fill(); }
  function profile(g, x, y, d) {
    g.beginPath(); g.moveTo(x - d * 120, y + 190); g.lineTo(x - d * 120, y - 60);
    g.bezierCurveTo(x - d * 110, y - 160, x + d * 20, y - 170, x + d * 40, y - 90);
    g.lineTo(x + d * 70, y - 40); g.lineTo(x + d * 46, y - 26); g.lineTo(x + d * 52, y); g.lineTo(x + d * 44, y + 20); g.lineTo(x + d * 40, y + 50);
    g.bezierCurveTo(x + d * 10, y + 70, x - d * 10, y + 80, x - d * 20, y + 190); g.closePath(); g.fill();
  }

  // ---------------------------------------------------------------- brillos (escala de grises: se tiñen por vértice o material)
  VT.radial = function () {
    const c = canvas(128, 128), g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.12, 'rgba(255,255,255,.85)'); q.addColorStop(0.35, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    return tex(c, { linear: true, aniso: 1 });
  };
  // atlas de calcos aditivos 256x256 (UV [u0,v0,u1,v1]); fondo negro = no suma nada
  VT.DECAL = { pool: [0, 0, 0.5, 0.5], streak: [0.5, 0, 1, 0.5], ring: [0, 0.5, 0.5, 1], beam: [0.5, 0.5, 1, 1] };
  VT.decals = function () {
    const c = canvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    // canvas y=0 arriba = v=1. pool: abajo-izq (canvas x 0..128, y 128..256)
    let q = g.createRadialGradient(64, 192, 0, 64, 192, 62); q.addColorStop(0, '#fff'); q.addColorStop(0.45, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 128, 128, 128);
    // streak: abajo-der; fuerte en v=0.5 (canvas y=128, junto a la fuente) y se apaga hacia v=0
    for (let x = 0; x < 128; x++) { const k = Math.exp(-Math.pow((x - 64) / 20, 2)); const gl = g.createLinearGradient(0, 128, 0, 256); gl.addColorStop(0, `rgba(255,255,255,${k})`); gl.addColorStop(0.45, `rgba(255,255,255,${k * 0.35})`); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(128 + x, 128, 1, 128); }
    // ring: arriba-izq
    g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke(); g.shadowBlur = 0;
    // beam: arriba-der; fuerte abajo (v=0.5) y se apaga hacia arriba
    for (let x = 0; x < 128; x++) { const k = Math.exp(-Math.pow((x - 64) / 26, 2)); const gl = g.createLinearGradient(0, 128, 0, 0); gl.addColorStop(0, `rgba(255,255,255,${k})`); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(128 + x, 0, 1, 128); }
    return tex(c, { linear: true, aniso: 4 });
  };
  // degradé fucsia → violeta (caras de las letras E F X)
  VT.letterFace = function () {
    const c = canvas(16, 256), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256);
    q.addColorStop(0, '#ffc2f2'); q.addColorStop(0.22, '#ff2bd6'); q.addColorStop(0.78, '#a52cff'); q.addColorStop(1, '#7b2cff');
    g.fillStyle = q; g.fillRect(0, 0, 16, 256);
    return tex(c, { aniso: 1 });
  };
  // reflejo para el cromo (equirectangular falso: cielo violeta, horizonte con neones, piso oscuro)
  VT.chromeEnv = function () {
    const c = canvas(512, 256), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 256);
    q.addColorStop(0, '#1a1b4a'); q.addColorStop(0.4, '#6b3aaa'); q.addColorStop(0.5, '#fff0fb'); q.addColorStop(0.54, '#ff2bd6'); q.addColorStop(0.62, '#2a1840'); q.addColorStop(1, '#0a0610');
    g.fillStyle = q; g.fillRect(0, 0, 512, 256);
    const r = rng(5); for (let i = 0; i < 40; i++) { g.fillStyle = ['#ff2bd6', '#9b5cff', '#2ee6ff', '#ffe9fb'][i % 4]; g.fillRect(r() * 512, 104 + r() * 30, 6 + r() * 30, 3 + r() * 8); }
    const t = tex(c); t.mapping = T.EquirectangularReflectionMapping; return t;
  };
})(typeof window !== 'undefined' ? window : globalThis);
