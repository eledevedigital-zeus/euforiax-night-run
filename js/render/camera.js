/* VS_Camera — cámara en tercera persona de EFX Night Run.  v3
 * VS_Camera.create(threeCamera) -> cam;  cam.reset(simState);  cam.update(simState, dt)
 * Detrás y arriba del personaje, con foco amortiguado (sin tirones) y un poco más lejos al correr o saltar.
 * Baile de puerta (dance.kind === 'door'): pasa al FRENTE del personaje y lo orbita lento, con el cartel de neón del boliche detrás.
 * Baile libre (free1/2/3): se corre a un tres cuartos y se acerca para que se vean los pasos; al soltar vuelve atrás.
 * En pantallas verticales toma más distancia.
 */
(function (global) {
  'use strict';
  var T = global.THREE;
  if (!T) { if (global.console) console.error('[VS_Camera] THREE no está cargado'); return; }
  var PI = Math.PI, TAU = PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function sstep(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function damp(cur, target, k, dt) { return cur + (target - cur) * (1 - Math.exp(-k * dt)); }
  function angDiff(a, b) { var d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; }
  // amortiguación crítica (posición + velocidad): arranca y frena suave
  function smooth(o, key, target, time, dt) {
    var w = 2 / Math.max(1e-4, time), x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    var ch = o[key] - target, vk = key + 'V', tmp = ((o[vk] || 0) + w * ch) * dt;
    o[vk] = ((o[vk] || 0) - w * tmp) * e;
    o[key] = target + (ch + tmp) * e;
  }

  var CFG = {
    back: 3.5, up: 1.95, ahead: 1.0, lookUp: 1.2,           // seguimiento
    runBack: 0.7, airBack: 0.4, airUp: 0.3,
    doorDist: 4.3, doorUp: 0.95, doorLook: 1.32, doorSweep: 0.62, doorSide: 1,        // baile de puerta: órbita de ±doorSweep rad al frente
    freeYaw: 1.2, freeDist: 3.2, freeUp: 1.5, freeDelay: 0.35,                         // baile libre: tres cuartos
    fovBase: 52, fovRun: 57, fovDoor: 44, maxSpeed: 6
  };

  function create(camera) {
    var S = { init: false, yaw: 0, yawV: 0, fx: 0, fy: 0, fz: 0, lx: 0, ly: 0, lz: 0, spdN: 0, air: 0, door: 0, free: 0, freeT: 0, orbit: 0, side: 1, fov: CFG.fovBase, pf: 1, t: 0, doorHd: 0, ang: 0, hold: false, wasDoor: false };
    var pos = new T.Vector3(), look = new T.Vector3();
    function portraitFactor() { var a = camera.aspect || 1; return a < 1 ? clamp(1 + (1 - a) * 0.75, 1, 1.45) : 1; }

    function compute(st, dt, snap) {
      var x = st.x || 0, y = st.y || 0, z = st.z || 0, hd = st.heading || 0, dn = st.dance && st.dance.kind ? st.dance : null;
      var door = !!dn && dn.kind === 'door', free = !!dn && !door, air = st.grounded === false;
      S.t += dt;
      var spd = clamp(Math.abs(st.speed || 0) / CFG.maxSpeed, 0, 1);
      if (snap) { S.spdN = spd; S.air = air ? 1 : 0; S.door = door ? 1 : 0; S.free = 0; S.freeT = 0; }
      else {
        S.spdN = damp(S.spdN, spd, 2.5, dt); S.air = damp(S.air, air ? 1 : 0, air ? 3.2 : 2.2, dt);
        S.door = damp(S.door, door ? 1 : 0, door ? 3.4 : 2.6, dt);
        S.freeT = free ? S.freeT + dt : 0;
        S.free = damp(S.free, free && S.freeT > CFG.freeDelay ? 1 : 0, free ? 2.6 : 3.4, dt);
      }
      // baile de puerta: recuerda el rumbo (mirando a la calle) y barre de un costado al otro
      if (door) {
        if (S.door < 0.02 || snap) { S.doorHd = hd; S.side = angDiff(hd, S.yaw) >= 0 ? -1 : 1; }      // gira por el lado más corto
        var u = dn.t != null ? clamp(dn.t, 0, 1) : clamp((dn.elapsed || 0) / 3.5, 0, 1);
        S.orbit = S.side * CFG.doorSweep * (0.55 - 1.25 * sstep(0.08, 0.95, u));
      }
      // rumbo de la cámara: detrás del personaje (amortiguado); bailando no persigue el giro
      var target = hd;
      // fin del baile de puerta: la cámara queda de frente (no se mete en el local) hasta que el jugador se mueve
      if (S.wasDoor && !door && !snap) { S.yaw = S.ang; S.yawV = 0; S.hold = true; }
      S.wasDoor = door;
      if (snap || dn || st.moving || Math.abs(st.speed || 0) > 0.5 || air) S.hold = false;
      if (snap) { S.yaw = hd; S.yawV = 0; }
      else if (!dn && !S.hold) {
        var want = clamp(angDiff(S.yaw, target) * 4.2, -3.4, 3.4);
        S.yawV = damp(S.yawV, want, 10, dt); S.yaw += S.yawV * dt;
      } else S.yawV = damp(S.yawV, 0, 8, dt);

      // foco con retraso
      var lag = lerp(0.05, 0.09, S.spdN);
      if (snap) { S.fx = x; S.fy = y; S.fz = z; S.fxV = S.fyV = S.fzV = 0; }
      else { smooth(S, 'fx', x, lag, dt); smooth(S, 'fz', z, lag, dt); smooth(S, 'fy', y, air ? 0.3 : 0.16, dt); }

      S.pf = portraitFactor();
      var pf = S.pf, d = S.door, f = S.free * (1 - d);
      // ángulo desde el que mira: 0 = atrás; π = de frente
      var doorAng = door ? angDiff(S.yaw, S.doorHd + PI + S.orbit) : 0, ang = S.yaw + doorAng * d + CFG.freeYaw * S.side * f;
      var dist = lerp(lerp(CFG.back + CFG.runBack * S.spdN + CFG.airBack * S.air, CFG.freeDist, f), CFG.doorDist, d) * pf;
      var up = lerp(lerp(CFG.up + CFG.airUp * S.air + 0.15 * S.spdN, CFG.freeUp, f), CFG.doorUp, d) * (1 + (pf - 1) * 0.5);
      S.ang = ang;
      var sy = Math.sin(ang), cy = Math.cos(ang);
      pos.set(S.fx - sy * dist, S.fy + up, S.fz - cy * dist);
      if (pos.y < S.fy + 0.5) pos.y = S.fy + 0.5;

      var ahead = (CFG.ahead + S.spdN * 1.6) * (1 - d) * (1 - f), hs = Math.sin(S.yaw), hc = Math.cos(S.yaw);
      var lookY = lerp(lerp(CFG.lookUp + 0.2 * S.air, 1.1, f), CFG.doorLook, d);
      var tx = S.fx + hs * ahead, ty = S.fy + lookY, tz = S.fz + hc * ahead;
      if (snap) { S.lx = tx; S.ly = ty; S.lz = tz; S.lxV = S.lyV = S.lzV = 0; }
      else { smooth(S, 'lx', tx, 0.12, dt); smooth(S, 'ly', ty, air ? 0.22 : 0.13, dt); smooth(S, 'lz', tz, 0.12, dt); }
      look.set(S.lx, S.ly, S.lz);
      camera.position.copy(pos); camera.lookAt(look);

      var fovT = lerp(lerp(CFG.fovBase + (CFG.fovRun - CFG.fovBase) * S.spdN, CFG.fovBase - 4, f), CFG.fovDoor, d);
      S.fov = snap ? fovT : damp(S.fov, fovT, 3, dt);
      if (Math.abs(camera.fov - S.fov) > 0.02) { camera.fov = S.fov; camera.updateProjectionMatrix(); }
    }

    var cam = {
      camera: camera,
      reset: function (st) { if (!st) return; S.init = true; S.t = 0; S.side = 1; compute(st, 1 / 60, true); },
      update: function (st, dt) {
        if (!st) return;
        if (!S.init) { cam.reset(st); return; }
        dt = clamp(dt > 0 ? dt : 1 / 60, 1 / 240, 0.1);
        compute(st, dt, false);
      },
      heading: function () { return S.yaw; },
      config: CFG
    };
    return cam;
  }

  global.VS_Camera = { create: create, version: '3.0-efx' };
})(typeof window !== 'undefined' ? window : globalThis);
