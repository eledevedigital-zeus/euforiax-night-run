/* Generador de códigos QR en JS puro (modo byte, corrección M, versiones 1 a 20).
   Expone VS_QR.make(texto) -> { size, get(x, y) } ; get devuelve true si el módulo es oscuro. */
(function (root) {
  'use strict';

  var ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  var BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
  var MAX_VER = 20;

  function rawModules(ver) {
    var r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver) {
    return Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK_M[ver] * BLOCKS_M[ver];
  }

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xFF;
  }
  function rsDivisor(deg) {
    var res = [], i, j;
    for (i = 0; i < deg; i++) res.push(0);
    res[deg - 1] = 1;
    var root = 1;
    for (i = 0; i < deg; i++) {
      for (j = 0; j < deg; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < deg) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 2);
    }
    return res;
  }
  function rsRemainder(data, divisor) {
    var res = divisor.map(function () { return 0; });
    data.forEach(function (b) {
      var factor = b ^ res.shift();
      res.push(0);
      divisor.forEach(function (c, i) { res[i] ^= gfMul(c, factor); });
    });
    return res;
  }

  function utf8(str) {
    var out = [];
    var enc = unescape(encodeURIComponent(str));
    for (var i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
    return out;
  }

  function buildCodewords(bytes, ver) {
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCodewords(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      data.push(v);
    }
    // bloques + Reed-Solomon + entrelazado
    var nb = BLOCKS_M[ver], eccLen = ECC_PER_BLOCK_M[ver];
    var raw = Math.floor(rawModules(ver) / 8);
    var shortCount = nb - raw % nb, shortLen = Math.floor(raw / nb);
    var div = rsDivisor(eccLen), blocks = [], k = 0;
    for (var b = 0; b < nb; b++) {
      var dlen = shortLen - eccLen + (b < shortCount ? 0 : 1);
      var dat = data.slice(k, k + dlen); k += dlen;
      var ecc = rsRemainder(dat, div);
      if (b < shortCount) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    var result = [];
    for (var x = 0; x < blocks[0].length; x++) {
      for (var y = 0; y < nb; y++) {
        if (x !== shortLen - eccLen || y >= shortCount) result.push(blocks[y][x]);
      }
    }
    return result;
  }

  function alignPositions(ver, size) {
    if (ver === 1) return [];
    var n = Math.floor(ver / 7) + 2;
    var step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    var res = [6];
    for (var pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }

  function penalty(m, size) {
    var score = 0, x, y, run, i;
    var line = function (get) {
      var s = 0, runLen = 1, prev = get(0);
      var hist = [get(0) ? 1 : 0];
      for (i = 1; i < size; i++) {
        var c = get(i);
        hist.push(c ? 1 : 0);
        if (c === prev) { runLen++; if (runLen === 5) s += 3; else if (runLen > 5) s++; }
        else { runLen = 1; prev = c; }
      }
      var a = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0], b = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
      for (i = 0; i + 11 <= size; i++) {
        var ma = true, mb = true;
        for (var j = 0; j < 11; j++) { if (hist[i + j] !== a[j]) ma = false; if (hist[i + j] !== b[j]) mb = false; }
        if (ma) s += 40;
        if (mb) s += 40;
      }
      return s;
    };
    for (y = 0; y < size; y++) score += line(function (i) { return m[y][i]; });
    for (x = 0; x < size; x++) score += line(function (i) { return m[i][x]; });
    var dark = 0;
    for (y = 0; y < size; y++) {
      for (x = 0; x < size; x++) {
        if (m[y][x]) dark++;
        if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) score += 3;
      }
    }
    var total = size * size;
    run = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    return score + Math.max(0, run) * 10;
  }

  function make(text) {
    var bytes = utf8(String(text));
    var ver = 1;
    while (ver <= MAX_VER && 4 + (ver <= 9 ? 8 : 16) + bytes.length * 8 > dataCodewords(ver) * 8) ver++;
    if (ver > MAX_VER) throw new Error('El texto es demasiado largo para este generador de QR.');
    var size = ver * 4 + 17;
    var mod = [], fn = [], y, x, i;
    for (y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function setFn(px, py, dark) {
      if (px < 0 || py < 0 || px >= size || py >= size) return;
      mod[py][px] = !!dark; fn[py][px] = true;
    }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var d = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
    function align(cx, cy) {
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) setFn(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    function formatBits(mask) {
      var data = (0 << 3) | mask; // nivel M = 0
      var rem = data;
      for (var k = 0; k < 10; k++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      var bits = ((data << 10) | rem) ^ 0x5412;
      var bit = function (n) { return ((bits >>> n) & 1) !== 0; };
      for (var a = 0; a <= 5; a++) setFn(8, a, bit(a));
      setFn(8, 7, bit(6)); setFn(8, 8, bit(7)); setFn(7, 8, bit(8));
      for (var b = 9; b < 15; b++) setFn(14 - b, 8, bit(b));
      for (var c = 0; c < 8; c++) setFn(size - 1 - c, 8, bit(c));
      for (var d = 8; d < 15; d++) setFn(8, size - 15 + d, bit(d));
      setFn(8, size - 8, true);
    }

    for (i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var ap = alignPositions(ver, size), last = ap.length - 1;
    ap.forEach(function (px, ia) {
      ap.forEach(function (py, ib) {
        if (!((ia === 0 && ib === 0) || (ia === 0 && ib === last) || (ia === last && ib === 0))) align(px, py);
      });
    });
    formatBits(0);
    if (ver >= 7) {
      var rem = ver;
      for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = (ver << 12) | rem;
      for (i = 0; i < 18; i++) {
        var col = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, b = Math.floor(i / 3);
        setFn(a, b, col); setFn(b, a, col);
      }
    }

    var cw = buildCodewords(bytes, ver);
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (var j = 0; j < 2; j++) {
          var xx = right - j, up = ((right + 1) & 2) === 0, yy = up ? size - 1 - vert : vert;
          if (!fn[yy][xx] && bi < cw.length * 8) {
            mod[yy][xx] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0;
            bi++;
          }
        }
      }
    }

    function applyMask(mask) {
      for (var py = 0; py < size; py++) for (var px = 0; px < size; px++) {
        var inv;
        switch (mask) {
          case 0: inv = (px + py) % 2 === 0; break;
          case 1: inv = py % 2 === 0; break;
          case 2: inv = px % 3 === 0; break;
          case 3: inv = (px + py) % 3 === 0; break;
          case 4: inv = (Math.floor(px / 3) + Math.floor(py / 2)) % 2 === 0; break;
          case 5: inv = px * py % 2 + px * py % 3 === 0; break;
          case 6: inv = (px * py % 2 + px * py % 3) % 2 === 0; break;
          default: inv = ((px + py) % 2 + px * py % 3) % 2 === 0;
        }
        if (!fn[py][px] && inv) mod[py][px] = !mod[py][px];
      }
    }
    var bestMask = 0, bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      applyMask(m); formatBits(m);
      var sc = penalty(mod, size);
      if (sc < bestScore) { bestScore = sc; bestMask = m; }
      applyMask(m);
    }
    applyMask(bestMask); formatBits(bestMask);

    return {
      size: size, version: ver, codewords: cw, dataBits: bi,
      get: function (px, py) { return px >= 0 && py >= 0 && px < size && py < size && mod[py][px]; }
    };
  }

  root.VS_QR = { make: make, _dataCodewords: dataCodewords, _rawModules: rawModules };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.VS_QR;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
