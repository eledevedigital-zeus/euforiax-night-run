// EFX Night Run · VS_World — renderer, escena nocturna, ciudad procedural, boliches, letras E/F/X y decoración LGBT+.
// Three.js r15x global (solo core). Todo procedural: geometrías fusionadas por material, Points para los brillos,
// calcos aditivos para los reflejos de neón en el piso mojado. Contrato: docs/SPEC-EFX.md.
//   VS_World.init(canvas) -> {available}     VS_World.load(level)      VS_World.update(dt, simState|null)
//   VS_World.render()     VS_World.showcase(t)   VS_World.setPlayer(rider|null)   VS_World.cheer(n, clubId)
//   VS_World.scene / camera / renderer / stats {drawCalls, triangles} / beat(clubId) -> 0..1 (lo que usa el mundo)
// Pulso de luces: VS_Audio.beat(clubId) si existe; si no, 126 BPM con un desfase por boliche.
window.VS_World = (() => {
  'use strict';
  const T = window.THREE;
  const W = { available: false, scene: null, camera: null, renderer: null, stats: { drawCalls: 0, triangles: 0 } };
  if (!T) { W.init = () => ({ available: false }); W.load = W.update = W.render = W.showcase = W.setPlayer = W.cheer = () => {}; return W; }

  // ---------------------------------------------------------------- utilidades
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _p = new T.Vector3(), UP = V3(0, 1, 0);
  const colorCache = new Map();
  function col(c) { if (c && c.isColor) return c; if (!colorCache.has(c)) colorCache.set(c, new T.Color(c)); return colorCache.get(c); }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isTouch = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);
  const GFX = (() => { try { return new URLSearchParams(location.search).get('graficos') || ''; } catch (e) { return ''; } })();
  function place(M, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(w, h, d);
    const m = new T.Matrix4().compose(_p, _q, _s);
    return M ? new T.Matrix4().multiplyMatrices(M, m) : m;
  }
  function frameAt(x, z, rot, y = 0) { return new T.Matrix4().makeRotationY(rot || 0).setPosition(x, y, z); }
  function local(F, x, y, z) { return V3(x, y, z).applyMatrix4(F); }

  // ---------------------------------------------------------------- Builder (geometría fusionada con color y fase por vértice)
  class Builder {
    constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.ph = []; this.phase = -1; this.n = 0; }
    addGeo(geo, M, color, uvMap) {
      const p = geo.attributes.position, nm = geo.attributes.normal, uv = geo.attributes.uv;
      const N = new T.Matrix3().getNormalMatrix(M), c = col(color == null ? '#ffffff' : color), v = new T.Vector3(), base = this.n;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(M); this.pos.push(v.x, v.y, v.z);
        if (nm) { v.fromBufferAttribute(nm, i).applyMatrix3(N).normalize(); this.nor.push(v.x, v.y, v.z); } else this.nor.push(0, 1, 0);
        if (uv) { const u0 = uv.getX(i), v0 = uv.getY(i); this.uv.push(uvMap ? lerp(uvMap[0], uvMap[2], u0) : u0, uvMap ? lerp(uvMap[1], uvMap[3], v0) : v0); } else this.uv.push(0, 0);
        this.col.push(c.r, c.g, c.b); this.ph.push(this.phase);
      }
      if (geo.index) { const ix = geo.index.array; for (let i = 0; i < ix.length; i++) this.idx.push(ix[i] + base); }
      else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
      this.n += p.count;
    }
    // a abajo-izq, b abajo-der, c arriba-der, d arriba-izq (antihorario visto de frente)
    quad(a, b, c, d, color, uvs, colors) {
      const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, bx = d.x - a.x, by = d.y - a.y, bz = d.z - a.z;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const base = this.n, pts = [a, b, c, d], u = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let i = 0; i < 4; i++) {
        this.pos.push(pts[i].x, pts[i].y, pts[i].z); this.nor.push(nx, ny, nz); this.uv.push(u[i][0], u[i][1]);
        const cc = col(colors ? colors[i] : color); this.col.push(cc.r, cc.g, cc.b); this.ph.push(this.phase);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); this.n += 4;
    }
    tri(a, b, c, color) {
      const ax = b.x - a.x, ay = b.y - a.y, az = b.z - a.z, bx = c.x - a.x, by = c.y - a.y, bz = c.z - a.z;
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1;
      const base = this.n, cc = col(color);
      [a, b, c].forEach((p) => { this.pos.push(p.x, p.y, p.z); this.nor.push(nx / l, ny / l, nz / l); this.uv.push(0, 0); this.col.push(cc.r, cc.g, cc.b); this.ph.push(this.phase); });
      this.idx.push(base, base + 1, base + 2); this.n += 3;
    }
    // rectángulo horizontal (UV en metros / tile)
    floor(x1, z1, x2, z2, y, color, tile = 1) {
      this.quad(V3(x1, y, z2), V3(x2, y, z2), V3(x2, y, z1), V3(x1, y, z1), color, [[x1 / tile, z2 / tile], [x2 / tile, z2 / tile], [x2 / tile, z1 / tile], [x1 / tile, z1 / tile]]);
    }
    // pared vertical de (x1,z1) a (x2,z2), normal hacia la derecha del recorrido ((dz, -dx)); UV en metros / tile
    wall(x1, z1, x2, z2, y0, y1, color, tw = 1, th = 1, u0 = 0, v0 = 0) {
      const L = Math.hypot(x2 - x1, z2 - z1), u1 = u0 + L / tw;
      this.quad(V3(x2, y0, z2), V3(x1, y0, z1), V3(x1, y1, z1), V3(x2, y1, z2), color, [[u1, v0 + y0 / th], [u0, v0 + y0 / th], [u0, v0 + y1 / th], [u1, v0 + y1 / th]]);
    }
    // quad casi horizontal: lo da vuelta si quedó mirando para abajo
    hq(a, b, c, d, color, uvs, colors) {
      const ny = (b.z - a.z) * (d.x - a.x) - (b.x - a.x) * (d.z - a.z);
      if (ny >= 0) this.quad(a, b, c, d, color, uvs, colors);
      else this.quad(a, d, c, b, color, uvs && [uvs[0], uvs[3], uvs[2], uvs[1]], colors && [colors[0], colors[3], colors[2], colors[1]]);
    }
    build(material, opts = {}) {
      if (!this.n) return null;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
      g.setAttribute('phase', new T.Float32BufferAttribute(this.ph, 1));
      g.setIndex(this.n > 65535 ? new T.Uint32BufferAttribute(this.idx, 1) : new T.Uint16BufferAttribute(this.idx, 1));
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g, material);
      if (opts.renderOrder != null) mesh.renderOrder = opts.renderOrder;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      return mesh;
    }
  }
  const G = {
    box: new T.BoxGeometry(1, 1, 1),
    cyl: new T.CylinderGeometry(0.5, 0.5, 1, 10, 1),
    cyl6: new T.CylinderGeometry(0.5, 0.5, 1, 6, 1),
    cone: new T.ConeGeometry(0.5, 1, 8, 1),
    sphere: new T.SphereGeometry(0.5, 10, 7),
  };
  function box(b, M, x, y, z, w, h, d, color, ry = 0, rx = 0, rz = 0) { b.addGeo(G.box, place(M, x, y, z, w, h, d, ry, rx, rz), color); }
  function cyl(b, M, x, y, z, r, h, color, geo = G.cyl) { b.addGeo(geo, place(M, x, y, z, r * 2, h, r * 2), color); }
  function rod(b, M, a, c, r, color, geo = G.cyl6) {
    const A = V3(a[0], a[1], a[2]), C = V3(c[0], c[1], c[2]), d = C.clone().sub(A), L = d.length();
    if (L < 1e-4) return;
    const q = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
    const m = new T.Matrix4().compose(A.add(C).multiplyScalar(0.5), q, V3(r * 2, L, r * 2));
    b.addGeo(geo, M ? new T.Matrix4().multiplyMatrices(M, m) : m, color);
  }

  // ---------------------------------------------------------------- estado global
  let renderer = null, scene = null, camera = null, canvas = null, sky = null, hemi = null, moon = null;
  let lastW = 0, lastH = 0, lastDpr = 0, level = null, root = null, disposables = [], ctx = null;
  let time = 0, lastUpdateAt = 0, skipNextRender = false, lastShowT = null, player = null, cheerLv = 0;
  const uTime = { value: 0 }, uBeat = { value: new T.Vector4(0, 0, 0, 0) }, uPx = { value: 400 };
  const moonDir = V3(-0.45, 0.62, 0.64).normalize();
  const clubIndex = {};

  // ---------------------------------------------------------------- cielo nocturno
  function makeSky() {
    const mat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: { horizon: { value: new T.Color('#3a1c6e') }, zenith: { value: new T.Color('#070a24') }, glow: { value: new T.Color('#ff2bd6') }, moonDir: { value: moonDir }, uTime },
      vertexShader: 'varying vec3 vP;void main(){vP=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: [
        'uniform vec3 horizon,zenith,glow,moonDir;uniform float uTime;varying vec3 vP;',
        'float hs(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}',
        'void main(){vec3 p=normalize(vP);float h=p.y;',
        'vec3 c=mix(horizon,zenith,pow(smoothstep(-0.02,0.7,h),0.6));',
        'c+=glow*0.16*exp(-max(h,0.)*9.);',                             // resplandor de la ciudad
        'vec3 q=floor(p*220.);float s=hs(q);float tw=0.6+0.4*sin(uTime*2.+s*40.);',
        'c+=vec3(0.85,0.85,1.)*step(0.9965,s)*smoothstep(0.08,0.4,h)*tw*1.2;',
        'float d=max(dot(p,normalize(moonDir)),0.);',
        'c+=vec3(0.75,0.72,1.)*(pow(d,40.)*0.25+pow(d,400.)*0.4);c=mix(c,vec3(1.6,1.55,1.8),smoothstep(0.99955,0.9997,d));',
        'c=mix(horizon*0.55,c,smoothstep(-0.12,0.02,h));',
        'gl_FragColor=vec4(c,1.);',
        '#include <tonemapping_fragment>',
        '#include <colorspace_fragment>',
        '}',
      ].join('\n'),
    });
    const m = new T.Mesh(new T.SphereGeometry(900, 32, 16), mat);
    m.renderOrder = -1000; m.frustumCulled = false;
    return m;
  }

  function resize(force) {
    if (!renderer) return;
    const w = (canvas && canvas.clientWidth) || window.innerWidth, h = (canvas && canvas.clientHeight) || window.innerHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, isTouch() ? 1.5 : 2, Q.dprCap);
    if (!force && w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w; lastH = h; lastDpr = dpr;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    uPx.value = h * dpr * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  }
  W.resize = () => resize(true);

  W.init = function (canvasEl) {
    if (renderer) return { available: true };
    canvas = canvasEl || document.getElementById('scene');
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: !isTouch() || (window.devicePixelRatio || 1) < 2, alpha: false, powerPreference: 'high-performance', stencil: false });
    } catch (err) { console.warn('[VS_World] WebGL no disponible', err); renderer = null; return { available: false }; }
    if ('useLegacyLights' in renderer) renderer.useLegacyLights = false;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace; else renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = false;   // de noche las sombras las hacen los calcos (charcos de luz y sombra de contacto)
    scene = new T.Scene();
    scene.background = new T.Color('#1a1036');
    scene.fog = new T.FogExp2('#1a1036', 0.012);
    camera = new T.PerspectiveCamera(60, 1, 0.2, isTouch() ? 420 : 700);
    camera.position.set(0, 4, -40); camera.lookAt(0, 3, 0);
    hemi = new T.HemisphereLight('#7a68d0', '#2a1a34', 2.2); scene.add(hemi);
    moon = new T.DirectionalLight('#9a9cff', 0.55); moon.position.copy(moonDir).multiplyScalar(100); scene.add(moon);
    sky = makeSky(); scene.add(sky);
    W.scene = scene; W.camera = camera; W.renderer = renderer; W.available = true;
    if (window.VS_FX) VS_FX.init(renderer, scene, camera, { touch: isTouch(), gfx: GFX });
    resize(true);
    window.addEventListener('resize', () => resize());
    window.addEventListener('orientationchange', () => setTimeout(() => resize(true), 250));
    return { available: true };
  };
  W.tune = function (o = {}) {
    if (!renderer) return;
    if (o.exposure != null) renderer.toneMappingExposure = o.exposure;
    if (o.hemi != null) hemi.intensity = o.hemi;
    if (o.moon != null) moon.intensity = o.moon;
    if (o.fog != null) scene.fog.density = o.fog;
    if (o.bloom != null && window.VS_FX) VS_FX.bloom = o.bloom;
    if (o.lights != null && ctx) ctx.lightK = o.lights;
  };

  // ---------------------------------------------------------------- materiales
  // Fase por vértice: -1 fija, -2 parpadeo de neón viejo, 0..3 late con el boliche i, 4 baliza (titila lento).
  function pulseify(m, key, gain = 1) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uBeat = uBeat; sh.uniforms.uTime = uTime; sh.uniforms.uGain = { value: gain };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float phase;\nvarying float vPh;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPh = phase;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', [
        '#include <common>', 'uniform vec4 uBeat;uniform float uTime;uniform float uGain;varying float vPh;',
        'float vsPulse(float p){',
        ' if(p<-1.5){float n=fract(sin(floor(uTime*9.0)+p*3.1)*43758.5453);return n>0.94?0.3:1.0;}',
        ' if(p<-0.5) return 1.0;',
        ' if(p>3.5) return mix(0.15,1.6,step(0.7,fract(uTime*0.6+p)));',
        ' float b=p<0.5?uBeat.x:p<1.5?uBeat.y:p<2.5?uBeat.z:uBeat.w;',
        ' return mix(0.55,1.5,b);}',
      ].join('\n')).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vsPulse(vPh) * uGain;');
    };
    m.customProgramCacheKey = () => 'efx-pulse-' + key;
    return m;
  }
  function pointsMaterial(map) {
    return new T.ShaderMaterial({
      uniforms: { map: { value: map }, uBeat, uTime, uPx },
      vertexShader: [
        'attribute float size;attribute float phase;attribute vec3 color;uniform vec4 uBeat;uniform float uTime;uniform float uPx;varying vec3 vC;',
        'void main(){float b=phase<-0.5?1.0:phase<0.5?uBeat.x:phase<1.5?uBeat.y:phase<2.5?uBeat.z:phase<3.5?uBeat.w:step(0.7,fract(uTime*0.6+phase));',
        'float k=phase<-0.5?1.0:mix(0.45,1.35,b);vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;',
        'float d=-mv.z;gl_PointSize=clamp(size*uPx/max(d,0.5),0.,512.);vC=color*k*(1.0-smoothstep(120.,320.,d));}',
      ].join('\n'),
      fragmentShader: 'uniform sampler2D map;varying vec3 vC;void main(){float a=texture2D(map,gl_PointCoord).a;a*=a;gl_FragColor=vec4(vC*a,1.);}',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false,
    });
  }
  function loadTex(url, repeat, srgb, onload) {
    const t = new T.Texture(); t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (srgb) { if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; else t.encoding = T.sRGBEncoding; }
    const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; if (onload) onload(); }; img.src = url;
    return t;
  }

  function makeMaterials(lv) {
    const tr = (m) => { disposables.push(m); return m; }, tx = (t) => { disposables.push(t); return t; };
    const VT = window.VS_Tex, M = {};
    M.solid = tr(new T.MeshLambertMaterial({ vertexColors: true }));
    M.metal = tr(new T.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new T.Color('#7a7690') }));
    M.asphalt = tr(new T.MeshPhongMaterial({ color: '#7a7690', shininess: 70, specular: new T.Color('#6e6a88'), vertexColors: true }));
    M.asphalt.map = tx(loadTex('assets/tex/asfalto.jpg', true, true)); M.asphalt.normalMap = tx(loadTex('assets/tex/asfalto_n.jpg', true, false)); M.asphalt.normalScale = new T.Vector2(0.9, 0.9);
    M.sidewalk = tr(new T.MeshPhongMaterial({ color: '#7d7888', shininess: 30, specular: new T.Color('#2c2a38'), vertexColors: true }));
    M.sidewalk.map = tx(loadTex('assets/tex/vereda.jpg', true, true)); M.sidewalk.normalMap = tx(loadTex('assets/tex/vereda_n.jpg', true, false));
    M.paint = tr(new T.MeshLambertMaterial({ vertexColors: true, emissive: new T.Color('#140a18'), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    M.glow = tr(pulseify(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 'glow', 1.0));
    M.add = tr(pulseify(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }), 'add', 1.0));
    M.chrome = tr(new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.16, envMapIntensity: 1.35 }));
    if (VT) {
      const env = tx(VT.chromeEnv()); M.chrome.envMap = env;
      const fac = VT.facade(); tx(fac.map); tx(fac.emissive);
      M.facade = tr(new T.MeshLambertMaterial({ vertexColors: true, map: fac.map, emissiveMap: fac.emissive, emissive: new T.Color('#ffffff'), emissiveIntensity: 1.25 }));
      const sh = VT.shops(); tx(sh.map); tx(sh.emissive);
      M.shops = tr(new T.MeshLambertMaterial({ map: sh.map, emissiveMap: sh.emissive, emissive: new T.Color('#ffffff'), emissiveIntensity: 1.5 }));
      const dec = tx(VT.decals()); M.add.map = dec;
      M.signs = tr(pulseify(new T.MeshBasicMaterial({ map: tx(VT.clubSigns(lv.clubs || [])), transparent: true, depthWrite: false, toneMapped: false, color: new T.Color(1.9, 1.9, 1.9) }), 'signs', 1.0));
      const bbTexts = uniq(((lv.decor || {}).billboards || []).map(b => b.text || 'EUFORIAX'));
      ctx.bbTexts = bbTexts.length ? bbTexts : ['EUFORIAX'];
      M.billboards = tr(new T.MeshBasicMaterial({ map: tx(VT.billboards(ctx.bbTexts)), toneMapped: false, color: new T.Color(1.35, 1.35, 1.35) }));
      M.flag = tr(waveMat(new T.MeshLambertMaterial({ map: tx(VT.prideFlag()), side: T.DoubleSide, emissive: new T.Color('#ffffff'), emissiveIntensity: 0.32 })));
      M.flag.emissiveMap = M.flag.map;
      const mt = tx(VT.mural((window.VS_UI && VS_UI.lang) || 'es'));
      M.mural = tr(new T.MeshLambertMaterial({ map: mt, emissiveMap: mt, emissive: new T.Color('#ffffff'), emissiveIntensity: 0.55 }));
      M.points = tr(pointsMaterial(tx(VT.radial())));
      M.radial = M.points.uniforms.map.value;
      M.letterFace = tx(VT.letterFace());
    } else {
      M.facade = M.solid; M.shops = M.solid; M.signs = M.glow; M.billboards = M.glow; M.flag = M.solid; M.mural = M.solid;
      M.points = null;
    }
    return M;
  }
  function uniq(a) { return a.filter((x, i) => a.indexOf(x) === i); }
  function waveMat(m) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fw=uv.x;transformed.z+=sin(uTime*3.2+uv.x*6.0+position.y*0.8)*0.12*fw;transformed.y+=sin(uTime*2.3+uv.x*4.0)*0.04*fw;');
    };
    m.customProgramCacheKey = () => 'efx-wave';
    return m;
  }

  // ---------------------------------------------------------------- contexto de construcción por nivel
  const BUILDERS = {
    solid: 'solid', metal: 'metal', asphalt: 'asphalt', sidewalk: 'sidewalk', paint: 'paint', glow: 'glow', add: 'add',
    facade: 'facade', shops: 'shops', signs: 'signs', billboards: 'billboards', chrome: 'chrome', flag: 'flag', mural: 'mural',
  };
  function makeContext(lv) {
    ctx = { level: lv, rnd: rng(hash(lv.id || 'efx')), builders: {}, points: { pos: [], col: [], size: [], ph: [] }, updaters: [], lights: [], letters: [], beams: [], lightK: 1 };
    ctx.M = makeMaterials(lv);
    ctx.b = (k) => ctx.builders[k] || (ctx.builders[k] = new Builder());
    ctx.halo = (x, y, z, color, size, phase = -1) => { const c = col(color); ctx.points.pos.push(x, y, z); ctx.points.col.push(c.r, c.g, c.b); ctx.points.size.push(size); ctx.points.ph.push(phase); };
    ctx.add = (o) => { root.add(o); return o; };
    ctx.track = (d) => { disposables.push(d); return d; };
    return ctx;
  }
  function flush() {
    const order = { asphalt: 0, sidewalk: 1, paint: 2, solid: 3, metal: 4, facade: 5, shops: 6, chrome: 7, flag: 8, mural: 9, glow: 10, signs: 11, billboards: 12, add: 13 };
    Object.keys(ctx.builders).forEach((k) => {
      const mat = ctx.M[BUILDERS[k] || k]; if (!mat) return;
      const mesh = ctx.builders[k].build(mat, { renderOrder: k === 'add' ? 5 : k === 'signs' ? 6 : undefined });
      if (!mesh) return;
      mesh.name = 'efx-' + k; mesh.userData.order = order[k];
      disposables.push(mesh.geometry); root.add(mesh);
    });
    const P = ctx.points;
    if (ctx.M.points && P.size.length) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(P.pos, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(P.col, 3));
      g.setAttribute('size', new T.Float32BufferAttribute(P.size, 1));
      g.setAttribute('phase', new T.Float32BufferAttribute(P.ph, 1));
      const pts = new T.Points(g, ctx.M.points); pts.frustumCulled = false; pts.renderOrder = 7; pts.name = 'efx-halos';
      disposables.push(g); root.add(pts);
    }
  }

  function disposeLevel() {
    if (ctx && ctx.crowd) { try { ctx.crowd.dispose(); } catch (e) { /* nada */ } }
    if (root) { scene.remove(root); root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); }
    for (const d of disposables) { try { d.dispose(); } catch (e) { /* nada */ } }
    disposables = []; root = null; ctx = null;
    for (const k in clubIndex) delete clubIndex[k];
  }

  // ---------------------------------------------------------------- piso: asfalto mojado, veredas, sendas (arcoíris), cordones
  const GRD = () => window.VS_Ground || null;
  function gh(lv, x, z) { const g = GRD(); return g ? g.height(lv, x, z) : 0; }
  function norm4(r) { return { x1: Math.min(r.x1, r.x2), z1: Math.min(r.z1, r.z2), x2: Math.max(r.x1, r.x2), z2: Math.max(r.z1, r.z2) }; }
  function clipFar(r, F) { return { x1: Math.max(r.x1, -F), z1: Math.max(r.z1, -F), x2: Math.min(r.x2, F), z2: Math.min(r.z2, F) }; }
  // resta de rectángulos: r - huecos -> lista de rectángulos
  function subtract(r, holes) {
    let out = [r];
    for (const h of holes) {
      const next = [];
      for (const a of out) {
        if (h.x1 >= a.x2 || h.x2 <= a.x1 || h.z1 >= a.z2 || h.z2 <= a.z1) { next.push(a); continue; }
        if (h.z1 > a.z1) next.push({ x1: a.x1, z1: a.z1, x2: a.x2, z2: h.z1 });
        if (h.z2 < a.z2) next.push({ x1: a.x1, z1: h.z2, x2: a.x2, z2: a.z2 });
        const z1 = Math.max(a.z1, h.z1), z2 = Math.min(a.z2, h.z2);
        if (h.x1 > a.x1) next.push({ x1: a.x1, z1, x2: h.x1, z2 });
        if (h.x2 < a.x2) next.push({ x1: h.x2, z1, x2: a.x2, z2 });
      }
      out = next;
    }
    return out.filter(q => q.x2 - q.x1 > 0.01 && q.z2 - q.z1 > 0.01);
  }
  function buildGround(lv) {
    const g = GRD(), D = g ? g.DEPTH : 0, FAR = 240;
    const layers = g ? g.layers(lv) : (lv.surfaces || []).map(s => ({ type: s.type, r: s.rect && norm4(s.rect), low: /asphalt|crosswalk/.test(s.type) }));
    // base: asfalto bajo todo (lejos), para que nunca se vea el vacío
    ctx.b('asphalt').floor(-FAR, -FAR, FAR, FAR, -D - 0.02, '#3a3846', 4);
    layers.forEach((q, i) => {
      if (!q.r) return;
      const r = clipFar(q.r, FAR); if (r.x2 <= r.x1 || r.z2 <= r.z1) return;
      if (q.low) { if (q.type !== 'crosswalk') ctx.b('asphalt').floor(r.x1, r.z1, r.x2, r.z2, -D, '#ffffff', 4); return; }
      const holes = []; for (let k = i + 1; k < layers.length; k++) if (layers[k].low && layers[k].r) holes.push(clipFar(layers[k].r, FAR));
      for (const p of subtract(r, holes)) ctx.b('sidewalk').floor(p.x1, p.z1, p.x2, p.z2, 0, '#ffffff', 3);
    });
    (lv.surfaces || []).forEach((s) => { if (s.type === 'crosswalk' && s.rect) crosswalk(lv, norm4(s.rect), !!s.rainbow); });
    // cordones (vertical + borde de piedra) a partir de VS_Ground.curbs: física y dibujo coinciden
    if (g) {
      const C = g.curbs(lv), cb = ctx.b('solid');
      for (const p of C.pieces) {
        const len = Math.hypot(p.x2 - p.x1, p.z2 - p.z1); if (len < 0.05 || Math.abs(p.x1) > FAR || Math.abs(p.z1) > FAR) continue;
        // normal (nx,nz) apunta al lado bajo: la cara vertical mira hacia ahí
        let a = V3(p.x1, 0, p.z1), b = V3(p.x2, 0, p.z2);
        const dx = b.x - a.x, dz = b.z - a.z; if (dz * p.nx - dx * p.nz < 0) { const t = a; a = b; b = t; }
        cb.quad(V3(a.x, -D, a.z), V3(b.x, -D, b.z), V3(b.x, 0.012, b.z), V3(a.x, 0.012, a.z), '#8a8594');
        const ox = -p.nx * 0.16, oz = -p.nz * 0.16;
        cb.quad(V3(a.x, 0.012, a.z), V3(b.x, 0.012, b.z), V3(b.x + ox, 0.012, b.z + oz), V3(a.x + ox, 0.012, a.z + oz), '#a29cae');
      }
      for (const w of C.wedges) {
        const e0 = w.end, e1 = w.end + w.dir * g.CUT, s = w.side;
        const P = (al, y) => w.alongX ? V3(al, y, s) : V3(s, y, al);
        const A = P(e0, 0), B = P(e0, -D), Cc = P(e1, -D);
        const n = new T.Vector3().crossVectors(B.clone().sub(A), Cc.clone().sub(A)), out = w.alongX ? V3(0, 0, w.sn) : V3(w.sn, 0, 0);
        if (n.dot(out) < 0) cb.tri(A, Cc, B, '#8a8594'); else cb.tri(A, B, Cc, '#8a8594');
      }
    }
  }
  // senda peatonal con rebajes (sigue VS_Ground.height) y franjas blancas o arcoíris
  function crosswalk(lv, r, rainbow) {
    const alongX = (r.x2 - r.x1) >= (r.z2 - r.z1), L0 = alongX ? r.x1 : r.z1, L1 = alongX ? r.x2 : r.z2, W0 = alongX ? r.z1 : r.x1, W1 = alongX ? r.z2 : r.x2;
    const P = (al, wd, dy) => { const x = alongX ? al : wd, z = alongX ? wd : al; return V3(x, gh(lv, x, z) + dy, z); };
    const step = 0.3, n = Math.max(2, Math.ceil((L1 - L0) / step)), ab = ctx.b('asphalt');
    for (let i = 0; i < n; i++) {
      const a0 = L0 + (L1 - L0) * i / n, a1 = L0 + (L1 - L0) * (i + 1) / n;
      const q = [P(a0, W1, 0), P(a1, W1, 0), P(a1, W0, 0), P(a0, W0, 0)];
      if (alongX) ab.hq(q[3], q[2], q[1], q[0], '#ffffff', [[a0 / 4, W0 / 4], [a1 / 4, W0 / 4], [a1 / 4, W1 / 4], [a0 / 4, W1 / 4]]);
      else ab.hq(q[0], q[1], q[2], q[3], '#ffffff', [[W1 / 4, a0 / 4], [W1 / 4, a1 / 4], [W0 / 4, a1 / 4], [W0 / 4, a0 / 4]]);
    }
    // franjas a lo largo de la dirección de cruce (barras), repartidas a lo ancho de la calle
    const bw = 0.55, gap = 0.45, pb = ctx.b('paint'), RB = (window.VS_Tex && VS_Tex.RAINBOW) || ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'];
    let k = 0;
    for (let a = L0 + 0.35; a + bw <= L1 - 0.2; a += bw + gap, k++) {
      const c = rainbow ? RB[k % RB.length] : '#e8e4ee';
      const segs = 3;
      for (let s = 0; s < segs; s++) {
        const w0 = W0 + 0.25 + (W1 - W0 - 0.5) * s / segs, w1 = W0 + 0.25 + (W1 - W0 - 0.5) * (s + 1) / segs;
        const q = [P(a, w0, 0.012), P(a + bw, w0, 0.012), P(a + bw, w1, 0.012), P(a, w1, 0.012)];
        pb.hq(q[0], q[1], q[2], q[3], c);
      }
      if (rainbow) addDecal(alongX ? a + bw / 2 : (W0 + W1) / 2, alongX ? (W0 + W1) / 2 : a + bw / 2, alongX ? bw * 1.6 : (W1 - W0), alongX ? (W1 - W0) : bw * 1.6, 0, c, 0.10, 'pool', -1);
    }
  }
  // calco aditivo horizontal que sigue la altura del piso. kind: pool | streak | ring. (x,z) centro, w a lo ancho, d a lo largo (eje local z rotado rot)
  function addDecal(x, z, w, d, rot, color, k, kind = 'pool', phase = -1, segs = 6) {
    const D = (window.VS_Tex && VS_Tex.DECAL[kind]) || [0, 0, 1, 1], lv = ctx.level, b = ctx.b('add'), c = col(color).clone().multiplyScalar(k);
    const cr = Math.cos(rot), sr = Math.sin(rot), Pw = (lx, lz) => { const X = x + lx * cr + lz * sr, Z = z - lx * sr + lz * cr; return V3(X, gh(lv, X, Z) + 0.03, Z); };
    b.phase = phase;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, z0 = -d / 2 + d * t0, z1 = -d / 2 + d * t1;
      // v del atlas: v1 en el borde "cercano" (lz = -d/2) para el reflejo alargado
      const v0 = lerp(D[3], D[1], t0), v1 = lerp(D[3], D[1], t1);
      b.hq(Pw(-w / 2, z1), Pw(w / 2, z1), Pw(w / 2, z0), Pw(-w / 2, z0), c, [[D[0], v1], [D[2], v1], [D[2], v0], [D[0], v0]]);
    }
    b.phase = -1;
  }

  // ---------------------------------------------------------------- edificios comunes
  const STYLE = { brick: ['#b0786c', '#a06a62', '#94675e'], tower: ['#8a96ae', '#7c88a0', '#96a0b4'], deco: ['#c0a898', '#b49c90', '#c8b4a4'] };
  function streetFacing(lv, x, z) {
    for (const r of lv.playArea || []) { const q = norm4(r); if (x >= q.x1 - 1.5 && x <= q.x2 + 1.5 && z >= q.z1 - 1.5 && z <= q.z2 + 1.5) return true; }
    return false;
  }
  function buildBlocks(lv) {
    const fb = ctx.b('facade'), sb = ctx.b('shops'), so = ctx.b('solid'), gl = ctx.b('glow'), rnd = ctx.rnd, VT = window.VS_Tex;
    let shopN = 0;
    (lv.blocks || []).forEach((bk, bi) => {
      const r = norm4(bk), h = bk.h || 18, tint = (STYLE[bk.style] || STYLE.brick)[bi % 3];
      const sides = [   // recorrido con la normal hacia afuera: wall(x1,z1,x2,z2) mira a (dz,-dx)
        [r.x1, r.z1, r.x2, r.z1, 0, -1], [r.x2, r.z1, r.x2, r.z2, 1, 0], [r.x2, r.z2, r.x1, r.z2, 0, 1], [r.x1, r.z2, r.x1, r.z1, -1, 0]];
      const u0 = Math.floor(rnd() * 8) / 4, v0 = Math.floor(rnd() * 4) / 4;
      for (const [x1, z1, x2, z2, nx, nz] of sides) {
        const L = Math.hypot(x2 - x1, z2 - z1), mx = (x1 + x2) / 2 + nx * 2, mz = (z1 + z2) / 2 + nz * 2;
        const street = streetFacing(lv, mx, mz) || (L > 30 && (streetFacing(lv, lerp(x1, x2, 0.2) + nx * 2, lerp(z1, z2, 0.2) + nz * 2) || streetFacing(lv, lerp(x1, x2, 0.8) + nx * 2, lerp(z1, z2, 0.8) + nz * 2)));
        const base = street ? 3.75 : 0;
        fb.wall(x1, z1, x2, z2, base, h, tint, 12, 12.8, u0, v0 - base / 12.8);
        if (!street) continue;
        // planta baja: locales de ~6 m
        const n = Math.max(1, Math.round(L / 6)), dx = (x2 - x1) / n, dz = (z2 - z1) / n;
        for (let i = 0; i < n; i++) {
          const ax = x1 + dx * i, az = z1 + dz * i, bx = ax + dx, bz = az + dz;
          let cell = (bi * 7 + i * 3 + shopN) % 8; if (cell === 5 && shopN % 3) cell = 2;   // la tienda EUFORIAX aparece de vez en cuando
          shopN++;
          const uv = VT ? VT.shopUV(cell) : [0, 0, 1, 1];
          sb.quad(V3(bx + nx * 0.02, 0, bz + nz * 0.02), V3(ax + nx * 0.02, 0, az + nz * 0.02), V3(ax + nx * 0.02, 3.75, az + nz * 0.02), V3(bx + nx * 0.02, 3.75, bz + nz * 0.02), '#ffffff', [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
          // pilar entre locales
          box(so, null, ax + nx * 0.12, 1.9, az + nz * 0.12, Math.abs(nz) * 0.0 + 0.32, 3.8, 0.32, '#3b3546');
          // reflejo de la vidriera en la vereda mojada (sólo las encendidas)
          if (cell !== 0 && cell !== 3) addDecal((ax + bx) / 2 + nx * 1.6, (az + bz) / 2 + nz * 1.6, 4.4, 3.2, Math.atan2(nx, nz), ['#ffd08a', '#fff1c2', '#ffb35c', '#ffd08a', '#ffd08a', '#ff5fd0', '#99ffff', '#e9fff0'][cell], 0.16, 'streak', -1, 3);
        }
        // marquesina corrida sobre los locales
        const cs = new T.Vector3(x2 - x1, 0, z2 - z1).normalize();
        const m0 = V3(x1 + nx * 0.05, 3.78, z1 + nz * 0.05), m1 = V3(x2 + nx * 0.05, 3.78, z2 + nz * 0.05), m2 = V3(x2 + nx * 0.9, 3.95, z2 + nz * 0.9), m3 = V3(x1 + nx * 0.9, 3.95, z1 + nz * 0.9);
        so.quad(m0, m1, m2, m3, '#2a2532'); so.quad(m0, m3, m2, m1, '#2a2532');
        void cs;
      }
      // techo, parapeto y cosas de azotea
      so.floor(r.x1, r.z1, r.x2, r.z2, h, '#1c1824');
      const pc = '#2c2636';
      box(so, null, (r.x1 + r.x2) / 2, h + 0.5, r.z1 + 0.2, r.x2 - r.x1, 1, 0.4, pc); box(so, null, (r.x1 + r.x2) / 2, h + 0.5, r.z2 - 0.2, r.x2 - r.x1, 1, 0.4, pc);
      box(so, null, r.x1 + 0.2, h + 0.5, (r.z1 + r.z2) / 2, 0.4, 1, r.z2 - r.z1, pc); box(so, null, r.x2 - 0.2, h + 0.5, (r.z1 + r.z2) / 2, 0.4, 1, r.z2 - r.z1, pc);
      const nProps = Math.min(6, Math.floor((r.x2 - r.x1) * (r.z2 - r.z1) / 300) + 1);
      for (let k = 0; k < nProps; k++) {
        const px = lerp(r.x1 + 3, r.x2 - 3, rnd()), pz = lerp(r.z1 + 3, r.z2 - 3, rnd());
        if (rnd() < 0.5) box(so, null, px, h + 0.7, pz, 2.2, 1.4, 1.6, '#3a3446');
        else { cyl(so, null, px, h + 2.2, pz, 1.1, 2.0, '#4a4252'); for (const [ox, oz] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) box(so, null, px + ox, h + 0.6, pz + oz, 0.12, 1.2, 0.12, '#2a2432'); }
      }
      // antena con baliza roja
      if (h > 20) { const ax = lerp(r.x1, r.x2, 0.7), az = lerp(r.z1, r.z2, 0.3); box(so, null, ax, h + 3, az, 0.12, 6, 0.12, '#55505e'); gl.phase = 4.3; box(gl, null, ax, h + 6.1, az, 0.25, 0.25, 0.25, '#ff2030'); gl.phase = -1; ctx.halo(ax, h + 6.1, az, '#ff3040', 2.2, 4.3); }
      // ventanas que sangran luz (halos tenues en la fachada que da a la calle)
    });
  }

  // ---------------------------------------------------------------- boliches
  function clubFrame(c) { return frameAt(c.x, c.z, c.rot || 0); }
  function buildClubs(lv) {
    (lv.clubs || []).forEach((c, i) => { clubIndex[c.id] = i; buildClub(lv, c, i); });
  }
  function buildClub(lv, c, i) {
    const F = clubFrame(c), so = ctx.b('solid'), gl = ctx.b('glow'), me = ctx.b('metal'), sg = ctx.b('signs');
    const pal = c.palette || {}, neon = col(pal.neon || '#ff2bd6'), alt = col(pal.alt || '#7b2cff');
    const w = c.w, d = c.d, h = c.h, fz = d / 2;           // fachada en z local = d/2
    const body = { 'club-efx': '#140c1e', 'pride-room': '#1a1224', 'latex-bar': '#170709', velvet: '#160a22' }[c.id] || '#151020';
    box(so, F, 0, h / 2, 0, w, h, d, body);
    box(so, F, 0, h + 0.4, fz - 0.3, w, 0.8, 0.6, '#0e0a14');
    // zócalo brillante y vereda frente a la puerta (alfombra)
    box(me, F, 0, 0.35, fz + 0.02, w, 0.7, 0.08, '#0a0a10');
    const carpet = { 'club-efx': '#3a0a3a', 'pride-room': '#2a0a40', 'latex-bar': '#5a0610', velvet: '#3a0a52' }[c.id] || '#300a30';
    so.hq(local(F, -1.3, 0.015, fz), local(F, 1.3, 0.015, fz), local(F, 1.3, 0.015, fz + 3.2), local(F, -1.3, 0.015, fz + 3.2), carpet);
    gl.phase = i;
    // contorno de neón de la fachada
    const inset = 0.45, tz = fz + 0.08, t = 0.13;
    box(gl, F, 0, h - inset, tz, w - inset * 2, t, t, neon); box(gl, F, 0, inset + 0.6, tz, w - inset * 2, t, t, alt);
    box(gl, F, -w / 2 + inset, (h + 0.6) / 2, tz, t, h - 0.6 - inset * 2, t, neon); box(gl, F, w / 2 - inset, (h + 0.6) / 2, tz, t, h - 0.6 - inset * 2, t, neon);
    // puerta: hueco oscuro, luz interior y marco de neón
    const dw = 2.4, dh = 3.0;
    box(so, F, 0, dh / 2, fz - 0.15, dw + 0.4, dh + 0.3, 0.4, '#050308');
    gl.phase = -1; box(gl, F, 0, dh / 2, fz - 0.05, dw, dh, 0.05, alt.clone().multiplyScalar(0.55)); gl.phase = i;
    box(gl, F, -dw / 2 - 0.08, dh / 2, tz, 0.1, dh, 0.1, neon); box(gl, F, dw / 2 + 0.08, dh / 2, tz, 0.1, dh, 0.1, neon); box(gl, F, 0, dh + 0.08, tz, dw + 0.26, 0.1, 0.1, neon);
    // marquesina con línea de luces
    box(so, F, 0, 3.55, fz + 0.9, 5.4, 0.32, 1.8, '#0c0912');
    box(gl, F, 0, 3.38, fz + 1.79, 5.4, 0.07, 0.05, neon);
    for (let k = -4; k <= 4; k++) { const p = local(F, k * 0.6, 3.36, fz + 1.5); ctx.halo(p.x, p.y, p.z, '#ffe6c8', 0.28, i); }
    // cartel con el nombre
    const sw = Math.min(w * 0.72, 13), sh = sw / 4, sy = 4.15 + sh / 2, n = Math.max(1, (lv.clubs || []).length);
    const uv = [0, 1 - (i + 1) / n, 1, 1 - i / n];
    sg.phase = i;
    sg.quad(local(F, -sw / 2, sy - sh / 2, fz + 0.22), local(F, sw / 2, sy - sh / 2, fz + 0.22), local(F, sw / 2, sy + sh / 2, fz + 0.22), local(F, -sw / 2, sy + sh / 2, fz + 0.22), '#ffffff', [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
    sg.phase = -1;
    box(so, F, 0, sy, fz + 0.1, sw + 0.4, sh + 0.3, 0.14, '#08060c');
    for (let k = -2; k <= 2; k++) { const p = local(F, k * sw / 5, sy, fz + 0.9); ctx.halo(p.x, p.y, p.z, neon.clone().multiplyScalar(0.45), sh * 1.1, i); }
    // detalles por boliche
    if (c.id === 'pride-room') {
      const RB = (window.VS_Tex && VS_Tex.RAINBOW) || [];
      RB.forEach((k, j) => { box(gl, F, 0, sy + sh / 2 + 0.7 + (5 - j) * 0.34, tz, w - 1.6, 0.22, 0.08, k); });
    } else if (c.id === 'latex-bar') {
      for (let k = 0; k < 6; k++) { const x = -w / 2 + 1.6 + k * (w - 3.2) / 5; if (Math.abs(x) < 3) continue; box(gl, F, x, (h + 1) / 2 + 0.3, tz, 0.12, h - 2.4, 0.12, k % 2 ? neon : alt); }
      // labios de neón
      lips(gl, F, 0, sy + sh / 2 + 1.6, tz, 1.4, neon);
    } else if (c.id === 'velvet') {
      // cortinas de terciopelo a los costados de la puerta
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) box(so, F, s * (dw / 2 + 0.35 + k * 0.12), dh / 2 + 0.1, fz + 0.12, 0.13, dh + 0.2, 0.12 + (k % 2) * 0.06, k % 2 ? '#4a0e6a' : '#3a0a55');
      for (let k = 0; k < 4; k++) box(gl, F, 0, 6.5 + k * 2.1, tz, w * (0.82 - k * 0.15), 0.1, 0.1, k % 2 ? neon : alt);
    } else {
      // CLUB EFX: rombos de neón y franjas verticales
      for (let k = 0; k < 4; k++) { const x = (k - 1.5) * w / 4.6; box(gl, F, x, sy + sh / 2 + 2.2, tz, 0.12, 2.6, 0.12, alt, 0, 0, Math.PI / 4); box(gl, F, x, sy + sh / 2 + 2.2, tz, 0.12, 2.6, 0.12, neon, 0, 0, -Math.PI / 4); }
    }
    gl.phase = -1;
    // ventanas angostas que laten arriba
    gl.phase = i;
    for (let k = 0; k < 3; k++) { const x = (k - 1) * w / 3.4; if (c.id === 'pride-room') continue; box(gl, F, x, h - 2.4, tz - 0.04, 1.4, 0.18, 0.05, alt.clone().multiplyScalar(0.8)); }
    gl.phase = -1;
    // reflejos en el piso mojado: puerta, cartel y contorno
    const dp = local(F, 0, 0, fz + 0.2);
    addDecal(dp.x, dp.z, 3.6, 9, (c.rot || 0) + Math.PI, alt, 0.42, 'streak', i);
    addDecal(dp.x, dp.z, sw * 0.9, 12, (c.rot || 0) + Math.PI, neon, 0.32, 'streak', i);
    const pp = local(F, 0, 0, fz + 2.2); addDecal(pp.x, pp.z, 7, 6, c.rot || 0, neon, 0.28, 'pool', i);
    for (const s of [-1, 1]) { const e = local(F, s * (w / 2 - inset), 0, fz + 0.2); addDecal(e.x, e.z, 1.4, 7, (c.rot || 0) + Math.PI, neon, 0.3, 'streak', i); }
    // halo grande de la puerta y luz real (late)
    const hp = local(F, 0, 2.2, fz + 0.6); ctx.halo(hp.x, hp.y, hp.z, alt.clone().multiplyScalar(0.6), 3.2, i);
    const L = new T.PointLight(neon.getHex(), 1, 26, 2); const lp = local(F, 0, 3.0, fz + 2.6); L.position.copy(lp); ctx.add(L);
    ctx.lights.push({ light: L, i, base: 160 });
    // reflectores en la azotea (haces que barren el cielo con la niebla)
    if (c.id === 'club-efx' || c.id === 'latex-bar') for (const s of [-1, 1]) { const p = local(F, s * w * 0.3, h + 0.8, 0); ctx.beams.push({ x: p.x, y: p.y, z: p.z, color: s > 0 ? neon : alt, ph: i * 1.7 + (s > 0 ? 0 : 2.4), i }); box(me, null, p.x, p.y - 0.3, p.z, 0.9, 0.6, 0.9, '#222028'); }
    // cola de gente: valla de cromo + cordón
    buildQueueRope(lv, c, i);
  }
  function lips(b, F, x, y, z, s, color) {
    const N = 10;
    for (let k = 0; k < N; k++) {
      const a0 = Math.PI * k / N, a1 = Math.PI * (k + 1) / N;
      const up = (a) => [Math.cos(a) * s, Math.sin(a) * s * 0.45 + Math.abs(Math.sin(a * 2)) * s * 0.12];
      const dn = (a) => [Math.cos(a) * s, -Math.sin(a) * s * 0.5];
      for (const fn of [up, dn]) { const p = fn(a0), q = fn(a1); rod(b, F, [x + p[0], y + p[1], z], [x + q[0], y + q[1], z], 0.06, color); }
    }
  }
  function queueOf(lv, c) {
    const door = c.door || { x: c.x, z: c.z };
    let best = null, bd = 9;
    for (const q of lv.colliders || []) if (q.model === 'queue') { const d = Math.hypot(q.x - door.x, q.z - door.z); if (d < bd + Math.max(q.w, q.d) / 2) { if (!best || d < bd) { best = q; bd = d; } } }
    return best;
  }
  function buildQueueRope(lv, c, i) {
    const q = queueOf(lv, c); if (!q) return;
    const ch = ctx.b('chrome'), so = ctx.b('solid'), n = V3(Math.sin(c.rot || 0), 0, Math.cos(c.rot || 0));
    const alongX = q.w > q.d, L = Math.max(q.w, q.d), y0 = gh(lv, q.x, q.z);
    const ropeC = { 'latex-bar': '#9a0a1a', 'pride-room': '#7a1aa0', velvet: '#6a1290' }[c.id] || '#a01060';
    const posts = Math.max(2, Math.round(L / 1.4) + 1), off = 0.45;   // valla del lado de la calle
    const pts = [];
    for (let k = 0; k < posts; k++) {
      const a = -L / 2 + L * k / (posts - 1), px = q.x + (alongX ? a : 0) + n.x * off, pz = q.z + (alongX ? 0 : a) + n.z * off;
      cyl(ch, null, px, y0 + 0.5, pz, 0.035, 1.0, '#ffffff'); cyl(ch, null, px, y0 + 0.02, pz, 0.16, 0.04, '#ffffff'); ch.addGeo(G.sphere, place(null, px, y0 + 1.03, pz, 0.1, 0.1, 0.1), '#ffffff');
      pts.push([px, y0 + 0.92, pz]);
    }
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], m = 6;
      for (let s = 0; s < m; s++) { const t0 = s / m, t1 = (s + 1) / m, sag = (t) => -0.16 * Math.sin(t * Math.PI); rod(so, null, [lerp(a[0], b[0], t0), a[1] + sag(t0), lerp(a[2], b[2], t0)], [lerp(a[0], b[0], t1), a[1] + sag(t1), lerp(a[2], b[2], t1)], 0.03, ropeC); }
    }
    ctx.queues = ctx.queues || []; ctx.queues.push({ q, club: c, i, n, alongX, L });
  }

  // ---------------------------------------------------------------- gente (VS_Crowd): colas, patovica y grupitos que bailan
  function buildCrowd(lv) {
    if (!window.VS_Crowd || !VS_Crowd.create) return;
    const people = [], rnd = rng(hash('gente-' + lv.id));
    for (const Q of ctx.queues || []) {
      const { q, club, n, alongX, L } = Q, door = club.door || { x: club.x, z: club.z };
      // la cola va del extremo cercano a la puerta hacia afuera; mira a la puerta
      const a0 = alongX ? Math.sign(door.x - q.x) : Math.sign(door.z - q.z), count = Math.floor(L / 0.78);
      for (let k = 0; k < count; k++) {
        const a = a0 * (L / 2 - 0.4 - k * 0.78), x = q.x + (alongX ? a : 0) - n.x * 0.2 + (rnd() - 0.5) * 0.12, z = q.z + (alongX ? 0 : a) - n.z * 0.2 + (rnd() - 0.5) * 0.12;
        const toDoor = Math.atan2(door.x - x, door.z - z), chat = rnd() < 0.35;
        people.push({ x, z, yaw: chat ? toDoor + (rnd() < 0.5 ? 1.4 : -1.4) : toDoor + (rnd() - 0.5) * 0.4, act: chat ? (rnd() < 0.5 ? 0 : 7) : rnd() < 0.3 ? 1 : (rnd() < 0.5 ? 7 : 2), ph: rnd() * 6 });
      }
      // patovica al otro lado de la puerta, mirando a la calle
      const side = alongX ? -a0 : -a0, bx = door.x + (alongX ? side * 1.9 : 0) - n.x * 0.6, bz = door.z + (alongX ? 0 : side * 1.9) - n.z * 0.6;
      people.push({ x: bx, z: bz, yaw: club.rot || 0, act: 0, woman: 0, sc: 1.08, bouncer: true, ph: 0 });
    }
    // grupitos bailando contra la pared, lejos de la puerta
    for (const c of lv.clubs || []) {
      const F = clubFrame(c), fz = c.d / 2;
      for (const s of [-1, 1]) {
        if (queueOf(lv, c) && s > 0) continue;
        for (let k = 0; k < 3; k++) {
          const p = local(F, s * (c.w / 2 - 2.2 - k * 0.9), 0, fz + 0.9 + (k % 2) * 0.7);
          people.push({ x: p.x, z: p.z, yaw: (c.rot || 0) + (rnd() - 0.5) * 2.4, act: 3, ph: rnd() * 6 });
        }
      }
    }
    try {
      const crowd = VS_Crowd.create({ T, people, low: isTouch(), seed: 31, groundY: (x, z) => gh(lv, x, z) });
      ctx.crowd = crowd; root.add(crowd.group);
    } catch (e) { console.warn('[VS_World] VS_Crowd', e); }
  }

  // ---------------------------------------------------------------- faroles, árboles, autos, bolardos
  function buildLamps(lv) {
    const me = ctx.b('metal'), gl = ctx.b('glow');
    for (const L of (lv.decor || {}).lamps || []) {
      const y0 = gh(lv, L.x, L.z), hgt = 5.6;
      // el brazo apunta hacia la calle más cercana
      const toX = Math.abs(L.x) > 12 ? 0 : -Math.sign(L.x), toZ = Math.abs(L.x) > 12 ? -Math.sign(L.z) : 0;
      cyl(me, null, L.x, y0 + hgt / 2, L.z, 0.08, hgt, '#2a2834'); cyl(me, null, L.x, y0 + 0.3, L.z, 0.16, 0.6, '#22202a');
      const hx = L.x + toX * 1.3, hz = L.z + toZ * 1.3;
      rod(me, null, [L.x, y0 + hgt - 0.1, L.z], [hx, y0 + hgt + 0.15, hz], 0.05, '#2a2834');
      box(me, null, hx, y0 + hgt + 0.1, hz, 0.7, 0.16, 0.38, '#1e1c26', Math.atan2(toX, toZ));
      gl.phase = -1; box(gl, null, hx, y0 + hgt, hz, 0.55, 0.04, 0.28, '#ffd9a8', Math.atan2(toX, toZ));
      ctx.halo(hx, y0 + hgt - 0.05, hz, '#ffcf96', 1.5);
      addDecal(hx, hz, 8, 8, 0, '#ffb870', 0.42, 'pool', -1, 4);
      addDecal(hx + toX * 2.6, hz + toZ * 2.6, 1.6, 5.5, Math.atan2(toX, toZ), '#ffcf96', 0.3, 'streak', -1, 3);
    }
  }
  function buildTrees(lv) {
    const so = ctx.b('solid'), gl = ctx.b('glow');
    for (const t of (lv.decor || {}).trees || []) {
      const y0 = gh(lv, t.x, t.z), rnd = rng(hash(t.x + ':' + t.z)), H = 6 + rnd() * 2, lean = (rnd() - 0.5) * 0.5;
      box(so, null, t.x, y0 + 0.25, t.z, 1.1, 0.5, 1.1, '#2a2632');
      let px = t.x, pz = t.z, py = y0 + 0.4;
      for (let k = 0; k < 7; k++) { const nx = t.x + Math.sin(k / 6 * 1.2) * lean, ny = y0 + 0.4 + (H - 0.4) * (k + 1) / 7; rod(so, null, [px, py, pz], [nx, ny, t.z], 0.17 - k * 0.012, k % 2 ? '#4a3a34' : '#55443c'); px = nx; py = ny; }
      for (let k = 0; k < 9; k++) {
        const a = k / 9 * Math.PI * 2 + rnd(), L = 2.6 + rnd() * 0.8, ex = px + Math.sin(a) * L, ez = pz + Math.cos(a) * L;
        rod(so, null, [px, py, pz], [lerp(px, ex, 0.55), py + 0.35, lerp(pz, ez, 0.55)], 0.09, '#1f4a3a');
        rod(so, null, [lerp(px, ex, 0.55), py + 0.35, lerp(pz, ez, 0.55)], [ex, py - 0.9, ez], 0.07, '#1a3f32');
      }
      // luz violeta desde el cantero hacia la copa
      gl.phase = -1; box(gl, null, t.x, y0 + 0.52, t.z, 0.3, 0.04, 0.3, '#b070ff');
      ctx.halo(t.x, y0 + 1.2, t.z, '#9b5cff', 1.6);
      addBeamQuad(t.x, y0 + 0.5, t.z, 0.9, H * 0.9, '#7b2cff', 0.12);
    }
  }
  // haz vertical (dos planos cruzados) con el calco 'beam'
  function addBeamQuad(x, y, z, w, h, color, k, phase = -1) {
    const D = (window.VS_Tex && VS_Tex.DECAL.beam) || [0, 0, 1, 1], b = ctx.b('add'), c = col(color).clone().multiplyScalar(k);
    b.phase = phase;
    for (const a of [0, Math.PI / 2]) {
      const dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2;
      b.quad(V3(x - dx, y, z - dz), V3(x + dx, y, z + dz), V3(x + dx, y + h, z + dz), V3(x - dx, y + h, z - dz), c, [[D[0], D[1]], [D[2], D[1]], [D[2], D[3]], [D[0], D[3]]]);
      b.quad(V3(x + dx, y, z + dz), V3(x - dx, y, z - dz), V3(x - dx, y + h, z - dz), V3(x + dx, y + h, z + dz), c, [[D[0], D[1]], [D[2], D[1]], [D[2], D[3]], [D[0], D[3]]]);
    }
    b.phase = -1;
  }
  function buildProps(lv) {
    const me = ctx.b('metal'), gl = ctx.b('glow'), ch = ctx.b('chrome'), so = ctx.b('solid');
    for (const o of lv.colliders || []) {
      const y0 = gh(lv, o.x, o.z);
      if (o.model === 'car' || o.model === 'taxi') {
        const F = frameAt(o.x, o.z, o.rot || 0, y0), taxi = o.model === 'taxi', rnd = rng(hash(o.x + '/' + o.z));
        const bodyC = taxi ? '#111114' : ['#6a1a3a', '#1e2a4a', '#2a2a30', '#d8d4dc'][Math.floor(rnd() * 4)], L = Math.max(o.w, o.d), Wd = Math.min(o.w, o.d);
        box(me, F, 0, 0.62, 0, Wd, 0.62, L, bodyC);
        box(me, F, 0, 1.15, -0.25, Wd * 0.86, 0.5, L * 0.5, taxi ? '#e8c21a' : bodyC);
        box(me, F, 0, 1.15, -0.25, Wd * 0.88, 0.36, L * 0.46, '#0c0e18');
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) so.addGeo(G.cyl, new T.Matrix4().multiplyMatrices(F, place(null, sx * (Wd / 2 - 0.05), 0.33, sz * (L / 2 - 0.75), 0.66, 0.24, 0.66, 0, 0, Math.PI / 2)), '#111');
        gl.phase = -1;
        for (const s of [-1, 1]) { box(gl, F, s * (Wd / 2 - 0.25), 0.7, L / 2 + 0.01, 0.35, 0.12, 0.04, '#fff4e0'); box(gl, F, s * (Wd / 2 - 0.22), 0.75, -L / 2 - 0.01, 0.3, 0.1, 0.04, '#ff2030'); }
        const tl = local(F, 0, 0.75, -L / 2 - 0.2); ctx.halo(tl.x, tl.y, tl.z, '#ff2030', 1.2);
        if (taxi) { box(gl, F, 0, 1.47, -0.25, 0.5, 0.14, 0.22, '#ffe14d'); }
      } else if (o.model === 'truck') {
        const F = frameAt(o.x, o.z, o.rot || 0, y0);
        box(me, F, 0, 1.55, 0, o.w, 2.5, o.d, '#f2e8f0'); box(me, F, 0, 0.35, 0, o.w * 0.9, 0.3, o.d * 0.9, '#222');
        box(gl, F, 0.2, 1.75, o.d / 2 + 0.01, o.w * 0.55, 0.9, 0.04, '#ffd9a0');
        box(gl, F, 0, 2.85, o.d / 2 + 0.02, o.w * 0.9, 0.22, 0.04, '#ff2bd6');
        for (let k = -3; k <= 3; k++) { const p = local(F, k * 0.7, 2.6, o.d / 2 + 0.4); ctx.halo(p.x, p.y, p.z, '#ffe6c8', 0.5); }
        const fp = local(F, 0, 0, o.d / 2 + 1.6); addDecal(fp.x, fp.z, 4.5, 3, o.rot || 0, '#ffd9a0', 0.22, 'pool', -1, 2);
      } else if (o.model === 'bollard') {
        cyl(ch, null, o.x, y0 + (o.h || 0.9) / 2, o.z, o.r, o.h || 0.9, '#ffffff');
        gl.phase = -2; cyl(gl, null, o.x, y0 + (o.h || 0.9) - 0.12, o.z, o.r + 0.01, 0.06, '#ff2bd6'); gl.phase = -1;
      }
    }
  }

  // ---------------------------------------------------------------- billboards y guiños LGBT+
  function buildBillboards(lv) {
    const bb = ctx.b('billboards'), me = ctx.b('metal'), gl = ctx.b('glow'), texts = ctx.bbTexts || ['EUFORIAX'], n = texts.length;
    for (const B of (lv.decor || {}).billboards || []) {
      const F = frameAt(B.x, B.z, B.rot || 0, B.y), w = B.w || 12, h = B.h || 5, i = Math.max(0, texts.indexOf(B.text || 'EUFORIAX'));
      const uv = [0, 1 - (i + 1) / n, 1, 1 - i / n];
      bb.quad(local(F, -w / 2, -h / 2, 0.25), local(F, w / 2, -h / 2, 0.25), local(F, w / 2, h / 2, 0.25), local(F, -w / 2, h / 2, 0.25), '#ffffff', [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]);
      box(me, F, 0, 0, 0.1, w + 0.5, h + 0.5, 0.28, '#14121a');
      for (let k = -1; k <= 1; k++) { const p = local(F, k * w / 3, h / 2 + 0.5, 0.9); rod(me, F, [k * w / 3, h / 2 + 0.25, 0.3], [k * w / 3, h / 2 + 0.55, 0.95], 0.04, '#222'); gl.phase = -1; box(gl, null, p.x, p.y, p.z, 0.35, 0.12, 0.35, '#fff0f8'); ctx.halo(p.x, p.y - 0.2, p.z, '#ffd1f3', 1.2); }
      const c = local(F, 0, 0, 2.5); ctx.halo(c.x, c.y, c.z, col('#ff2bd6').clone().multiplyScalar(0.35), Math.max(w, h) * 0.8, -1);
      if (B.y > 25) for (const s of [-1, 1]) box(me, F, s * w * 0.3, -B.y / 2 + 1, -0.6, 0.3, 4, 0.3, '#1a1820');
    }
  }
  function buildPride(lv) {
    const fl = ctx.b('flag'), me = ctx.b('metal'), mu = ctx.b('mural'), gl = ctx.b('glow');
    for (const p of (lv.decor || {}).pride || []) {
      if (p.kind === 'flag') {
        // mástil saliendo de la pared a 35°, bandera colgando ondulante
        const F = frameAt(p.x, p.z, p.rot || 0), base = local(F, 0, 5.4, 0.1), tip = local(F, 0, 7.3, 2.6);
        rod(me, null, [base.x, base.y, base.z], [tip.x, tip.y, tip.z], 0.05, '#c8c4d4');
        const fw = 2.4, fh = 1.5, segs = 8;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs, t1 = (s + 1) / segs;
          const a0 = new T.Vector3().lerpVectors(base, tip, 0.12 + 0.86 * t0), a1 = new T.Vector3().lerpVectors(base, tip, 0.12 + 0.86 * t1);
          // la bandera cuelga del mástil: u a lo largo del mástil (desde la pared), v hacia abajo
          fl.quad(V3(a0.x, a0.y - fh, a0.z), V3(a1.x, a1.y - fh, a1.z), a1, a0, '#ffffff', [[t0, 0], [t1, 0], [t1, 1], [t0, 1]]);
        }
        void fw;
        const sp = local(F, 0, 4.6, 1.2); ctx.halo(sp.x, sp.y, sp.z, '#ffffff', 1.4);
      } else if (p.kind === 'mural') {
        const F = frameAt(p.x, p.z, p.rot || 0), w = p.w || 18, h = p.h || 7, y0 = 4.4;
        mu.quad(local(F, -w / 2, y0, 0.06), local(F, w / 2, y0, 0.06), local(F, w / 2, y0 + h, 0.06), local(F, -w / 2, y0 + h, 0.06), '#ffffff');
        for (const s of [-0.3, 0.3]) { const q = local(F, s * w, y0 - 0.3, 0.5); gl.phase = -1; box(gl, null, q.x, q.y, q.z, 0.4, 0.15, 0.4, '#fff4ff'); ctx.halo(q.x, q.y + 0.4, q.z, '#ffd1f3', 2.2); }
        const c = local(F, 0, 0, 2.2); addDecal(c.x, c.z, w * 0.8, 4, p.rot || 0, '#ff8be6', 0.12, 'pool', -1, 2);
      }
    }
  }

  // ---------------------------------------------------------------- letras E F X 3D
  const LETTER_PATHS = {
    E: [[0, 0], [1.1, 0], [1.1, 0.34], [0.36, 0.34], [0.36, 0.63], [0.95, 0.63], [0.95, 0.97], [0.36, 0.97], [0.36, 1.26], [1.1, 1.26], [1.1, 1.6], [0, 1.6]],
    F: [[0, 0], [0.36, 0], [0.36, 0.63], [0.95, 0.63], [0.95, 0.97], [0.36, 0.97], [0.36, 1.26], [1.1, 1.26], [1.1, 1.6], [0, 1.6]],
    X: [[0, 0], [0.4, 0], [0.65, 0.52], [0.9, 0], [1.3, 0], [0.87, 0.8], [1.3, 1.6], [0.9, 1.6], [0.65, 1.08], [0.4, 1.6], [0, 1.6], [0.43, 0.8]],
  };
  function letterGeometry(ch) {
    const pts = LETTER_PATHS[ch] || LETTER_PATHS.X, sh = new T.Shape();
    pts.forEach((p, i) => i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1])); sh.closePath();
    const g = new T.ExtrudeGeometry(sh, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 1 });
    g.computeBoundingBox(); const bb = g.boundingBox; g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  }
  function buildLetters(lv) {
    const M = ctx.M;
    for (const p of lv.pickups || []) {
      const g = ctx.track(letterGeometry(p.letter));
      const face = ctx.track(new T.MeshBasicMaterial({ map: M.letterFace || null, color: new T.Color(1.7, 1.7, 1.7), toneMapped: false, transparent: true }));
      if (face.map) { face.map.repeat.set(1, 1 / 1.6); face.map.offset.set(0, 0); }
      const chrome = ctx.track(new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.12, envMap: M.chrome.envMap || null, envMapIntensity: 1.6, transparent: true }));
      const mesh = new T.Mesh(g, [face, chrome]);
      const grp = new T.Group(); grp.position.set(p.x, gh(lv, p.x, p.z) + (p.y || 1.25) + 0.15, p.z); grp.add(mesh);
      let glow = null, ring = null, beam = null;
      if (M.radial) {
        const gm = ctx.track(new T.SpriteMaterial({ map: M.radial, color: '#ff2bd6', transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
        glow = new T.Sprite(gm); glow.scale.set(4.2, 4.2, 1); glow.renderOrder = 8; grp.add(glow);
        const rm = ctx.track(new T.MeshBasicMaterial({ map: M.add.map, color: '#ff2bd6', transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
        const rg = ctx.track(new T.PlaneGeometry(3.2, 3.2)); const D = (window.VS_Tex && VS_Tex.DECAL.ring) || [0, 0, 1, 1];
        const uv = rg.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, lerp(D[0], D[2], uv.getX(k)), lerp(D[1], D[3], uv.getY(k)));
        ring = new T.Mesh(rg, rm); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, gh(lv, p.x, p.z) + 0.04, p.z); ring.renderOrder = 6; root.add(ring);
        // columna de luz para encontrar la letra activa desde lejos
        const bmat = ctx.track(new T.MeshBasicMaterial({ map: M.add.map, color: '#ff2bd6', transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: T.DoubleSide }));
        const bgeo = new T.BufferGeometry(), B = (window.VS_Tex && VS_Tex.DECAL.beam) || [0, 0, 1, 1], pos = [], uvs = [], idx = [];
        for (const a of [0, Math.PI / 3, 2 * Math.PI / 3]) {
          const dx = Math.cos(a) * 0.9, dz = Math.sin(a) * 0.9, o = pos.length / 3;
          pos.push(-dx, 0, -dz, dx, 0, dz, dx, 34, dz, -dx, 34, -dz); uvs.push(B[0], B[1], B[2], B[1], B[2], B[3], B[0], B[3]); idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
        bgeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bgeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); bgeo.setIndex(idx); ctx.track(bgeo);
        beam = new T.Mesh(bgeo, bmat); beam.position.set(p.x, gh(lv, p.x, p.z), p.z); beam.renderOrder = 6; beam.frustumCulled = false; root.add(beam);
      }
      root.add(grp);
      ctx.letters.push({ p, grp, mesh, face, chrome, glow, ring, beam, pop: 0, state: '' , spin: hash(p.letter) % 7 });
    }
  }
  function stepLetters(dt, s) {
    const next = s ? (s.mission && s.mission.next) : null, got = s ? (s.letters || '') : '';
    for (const L of ctx.letters) {
      const ch = L.p.letter, collected = got.indexOf(ch) >= 0, active = s ? next === ch : ch === 'E';
      const b = beatFor(L.p.clubId);
      if (collected) {
        if (L.state !== 'got') { L.state = 'got'; L.pop = 0.0001; }
        if (L.pop > 0 && L.pop < 1) {
          L.pop = Math.min(1, L.pop + dt * 1.6); const k = L.pop;
          L.grp.scale.setScalar(1 + k * 1.6); L.grp.position.y += dt * 2.2; L.grp.rotation.y += dt * 12;
          L.face.opacity = L.chrome.opacity = 1 - k; if (L.glow) L.glow.material.opacity = 1 - k;
          L.grp.visible = true;
        } else L.grp.visible = false;
        if (L.ring) L.ring.visible = false; if (L.beam) L.beam.visible = false;
        continue;
      }
      L.state = active ? 'on' : 'off';
      L.grp.visible = true; L.grp.scale.setScalar(active ? 1 + b * 0.09 : 0.85);
      L.grp.rotation.y += dt * (active ? 1.6 : 0.5);
      const by = gh(ctx.level, L.p.x, L.p.z) + (L.p.y || 1.25) + 0.15;
      L.grp.position.y = by + Math.sin(time * 2 + L.spin) * (active ? 0.16 : 0.08);
      L.face.opacity = active ? 1 : 0.22; L.chrome.opacity = active ? 1 : 0.18;
      L.face.color.setScalar(active ? 1.0 + b * 0.55 : 0.7); L.face.depthWrite = active; L.chrome.depthWrite = active;
      if (L.glow) { L.glow.visible = active; L.glow.material.opacity = 0.55 + b * 0.45; L.glow.scale.setScalar(3.6 + b * 1.2); }
      if (L.ring) { L.ring.visible = active; L.ring.material.opacity = 1; L.ring.scale.setScalar(1 + ((time * 0.8) % 1) * 0.6); L.ring.material.color.setRGB(1, 0.17, 0.84).multiplyScalar(1.2 - ((time * 0.8) % 1)); }
      if (L.beam) { L.beam.visible = active; L.beam.material.color.setRGB(1, 0.17, 0.84).multiplyScalar(0.55 + b * 0.35); L.beam.rotation.y += dt * 0.3; }
    }
  }

  // ---------------------------------------------------------------- haces de reflectores (InstancedMesh, 1 llamada)
  function buildBeams() {
    if (!ctx.beams.length || !ctx.M.add.map) return;
    const D = (window.VS_Tex && VS_Tex.DECAL.beam) || [0, 0, 1, 1];
    const g = new T.CylinderGeometry(1.8, 0.18, 1, 12, 1, true); g.translate(0, 0.5, 0);
    const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, lerp(D[0], D[2], 0.5 + 0.35 * Math.sin(uv.getX(k) * Math.PI * 2)), lerp(D[1], D[3], uv.getY(k)));
    const m = new T.MeshBasicMaterial({ map: ctx.M.add.map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, fog: false, side: T.DoubleSide, vertexColors: false });
    const im = new T.InstancedMesh(g, m, ctx.beams.length); im.frustumCulled = false; im.renderOrder = 4;
    ctx.beams.forEach((b, k) => im.setColorAt(k, col(b.color).clone().multiplyScalar(0.22)));
    ctx.track(g); ctx.track(m); root.add(im); ctx.beamMesh = im;
  }
  const _bm = new T.Matrix4(), _bq = new T.Quaternion(), _be = new T.Euler(), _bp = new T.Vector3(), _bs = new T.Vector3();
  function stepBeams() {
    const im = ctx.beamMesh; if (!im) return;
    ctx.beams.forEach((b, k) => {
      const a = time * 0.45 + b.ph, tilt = 0.45 + 0.25 * Math.sin(time * 0.31 + b.ph * 2);
      _be.set(Math.cos(a) * tilt, 0, Math.sin(a) * tilt, 'XYZ'); _bq.setFromEuler(_be);
      _bm.compose(_bp.set(b.x, b.y, b.z), _bq, _bs.set(1, 60, 1)); im.setMatrixAt(k, _bm);
    });
    im.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sombra de contacto del jugador
  function buildBlob() {
    if (!ctx.M.radial) return;
    const m = ctx.track(new T.MeshBasicMaterial({ map: ctx.M.radial, color: '#000000', transparent: true, opacity: 0.55, depthWrite: false }));
    const g = ctx.track(new T.PlaneGeometry(1.3, 1.3)); g.rotateX(-Math.PI / 2);
    const mesh = new T.Mesh(g, m); mesh.renderOrder = 3; mesh.visible = false; root.add(mesh); ctx.blob = mesh;
  }

  // ---------------------------------------------------------------- carga del nivel
  W.load = function (lv) {
    if (!renderer || !lv) return;
    if (level === lv && root) { resetDynamic(); return; }
    disposeLevel();
    level = lv; root = new T.Group(); root.name = 'efx-level'; scene.add(root);
    makeContext(lv);
    const th = lv.theme || {};
    if (th.fog) { scene.fog.color.set(th.fog); scene.background.set(th.fog); }
    if (th.fogDensity) scene.fog.density = th.fogDensity;
    if (th.sky) { sky.material.uniforms.horizon.value.set(th.sky[0]); sky.material.uniforms.zenith.value.set(th.sky[1]); }
    const steps = [buildGround, buildBlocks, buildClubs, buildLamps, buildTrees, buildProps, buildBillboards, buildPride, buildLetters];
    for (const f of steps) { try { f(lv); } catch (e) { console.error('[VS_World] ' + f.name, e); } }
    try { buildBeams(); buildBlob(); flush(); buildCrowd(lv); } catch (e) { console.error('[VS_World] flush', e); }
    computeOrbit(lv);
    resetDynamic();
  };
  function resetDynamic() { cheerLv = 0; if (ctx) for (const L of ctx.letters) { L.state = ''; L.pop = 0; L.grp.scale.setScalar(1); L.grp.visible = true; L.face.opacity = L.chrome.opacity = 1; if (L.glow) L.glow.material.opacity = 1; } }

  W.setPlayer = function (r) { player = r && r.root ? r : (r && r.isObject3D ? { root: r } : null); };
  W.cheer = function (n) { cheerLv = Math.max(cheerLv, n || 0.6); };

  // ---------------------------------------------------------------- pulso
  const BPM = 126;
  function beatFor(id) {
    const i = clubIndex[id] != null ? clubIndex[id] : 0;
    return uBeat.value.getComponent(Math.min(3, i));
  }
  W.beat = beatFor;
  function stepBeat() {
    const A = window.VS_Audio, cl = (level && level.clubs) || [];
    for (let i = 0; i < 4; i++) {
      let b = null; const c = cl[i];
      if (c && A && typeof A.beat === 'function') { try { const v = A.beat(c.id); if (typeof v === 'number' && isFinite(v)) b = clamp(v, 0, 1); } catch (e) { b = null; } }
      if (b == null) { const ph = time * BPM / 60 + i * 0.37; b = Math.pow(1 - (ph - Math.floor(ph)), 2.4); }
      uBeat.value.setComponent(i, b);
    }
  }

  // ---------------------------------------------------------------- update / render
  function animate(dt, s) {
    time += dt; uTime.value = time;
    stepBeat();
    if (!ctx) return;
    for (const L of ctx.lights) L.light.intensity = L.base * ctx.lightK * (0.45 + 0.75 * uBeat.value.getComponent(Math.min(3, L.i)));
    stepLetters(dt, s);
    stepBeams();
    cheerLv = Math.max(0, cheerLv - dt * 0.25);
    if (ctx.crowd) {
      const fx = s ? s.x : camera.position.x, fz = s ? s.z : camera.position.z;
      ctx.crowd.setFocus(fx, fz);
      try { ctx.crowd.step(dt, time, 0.35 + cheerLv * 0.65); } catch (e) { console.warn('[VS_World] crowd.step', e); ctx.crowd = null; }
    }
    if (ctx.blob) {
      if (s && !player) { ctx.blob.visible = true; const g0 = gh(level, s.x, s.z); ctx.blob.position.set(s.x, g0 + 0.035, s.z); const k = clamp(1 - (s.y - g0) * 0.4, 0.4, 1); ctx.blob.scale.setScalar(0.7 + 0.3 * k); ctx.blob.material.opacity = 0.55 * k; }
      else ctx.blob.visible = false;
    }
  }
  W.update = function (dt, s) {
    lastUpdateAt = performance.now();
    animate(clamp(dt || 0, 0, 0.1), s || null);
  };
  W.render = function () {
    if (!renderer) return;
    if (skipNextRender) { skipNextRender = false; return; }
    draw();
  };
  // calidad adaptativa: si el cuadro promedio pasa 22 ms durante ~2 s, baja la resolución y apaga el bloom
  const Q = W.quality = { level: 0, ms: 16, slow: 0, last: 0, t0: 0, dprCap: 9 };
  function qualityTick(now) {
    if (Q.last && now - lastUpdateAt < 300 && now - Q.t0 > 2500) {
      const dt = now - Q.last;
      if (dt < 250) {
        Q.ms += (dt - Q.ms) * 0.08;
        if (Q.ms > 22) { Q.slow += dt; if (Q.slow > 2000 && Q.level < 3) { Q.level++; Q.slow = 0; Q.ms = 17; applyQuality(); } } else Q.slow = 0;
      }
    } else if (!Q.t0) Q.t0 = now;
    Q.last = now;
  }
  function applyQuality() {
    if (Q.level >= 1 && window.VS_FX && VS_FX.on) VS_FX.disable();
    Q.dprCap = Q.level >= 3 ? 0.85 : Q.level >= 2 ? 1 : 1.25;
    resize(true);
  }
  function draw() {
    qualityTick(performance.now());
    resize();
    sky.position.copy(camera.position);
    if (window.VS_FX) VS_FX.render(); else renderer.render(scene, camera);
    const info = renderer.info.render; W.stats.drawCalls = info.calls; W.stats.triangles = info.triangles;
  }

  // Fondo de menús: la cámara recorre la calle de los boliches y mira a las fachadas.
  let orbit = null;
  function computeOrbit(lv) {
    const cl = lv.clubs || [], pa = (lv.playArea || []).map(norm4);
    const main = pa.slice().sort((a, b) => (b.z2 - b.z1) - (a.z2 - a.z1))[0] || { x1: -8, x2: 8, z1: -60, z2: 60 };
    orbit = { cx: (main.x1 + main.x2) / 2, half: Math.max(1, (main.x2 - main.x1) / 2 - 2.5), z1: main.z1 + 12, z2: main.z2 - 12, clubs: cl };
  }
  W.showcase = function (t) {
    if (!renderer) return;
    t = t || 0;
    if (performance.now() - lastUpdateAt > 120) { const dt = lastShowT == null ? 0 : clamp(t - lastShowT, 0, 0.1); animate(dt, null); }
    lastShowT = t;
    if (!orbit) computeOrbit(level || {});
    const span = Math.min(42, (orbit.z2 - orbit.z1) / 2), mid = (orbit.z1 + orbit.z2) / 2;
    const u = t * 0.05, cz = mid + Math.sin(u) * span, dir = Math.cos(u);
    const cx = orbit.cx + Math.sin(t * 0.13) * orbit.half * 0.8, tall = camera.aspect < 1;
    camera.position.set(cx, 3.2 + Math.sin(t * 0.21) * 0.8 + (tall ? 1.2 : 0), cz);
    // mira hacia adelante y, cuando frena para dar la vuelta, gira hacia las fachadas
    const side = Math.sin(t * 0.07) >= 0 ? 1 : -1, look = 1 - Math.min(1, Math.abs(dir) * 1.4);
    const lx = cx + side * 14 * look, lz = cz + Math.sign(dir || 1) * 20 * (1 - look) + 4 * look;
    camera.lookAt(lx, 4.2 + look * 1.5, lz);
    draw(); skipNextRender = true;
  };

  return W;
})();
