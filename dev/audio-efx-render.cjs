// Renderiza audio offline de js/audio.js (OfflineAudioContext en chromium), exporta WAV y analiza niveles/espectro.
// uso: node dev/audio-efx-render.cjs [segundos=20] [salida=dev/_shots]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const DUR = +(process.argv[2] || 20), OUT = path.resolve(process.argv[3] || path.join(__dirname, '_shots'));
const SR = 44100;
const level = { store: { window: { x: 30, z: 40 } }, clubs: [
  { id: 'club-efx', music: 'techno', x: 0, z: 0, door: { x: 0, z: 0 } },
  { id: 'pride-room', music: 'house', x: 60, z: 0, door: { x: 60, z: 0 } },
  { id: 'latex-bar', music: 'disco', x: 120, z: 0, door: { x: 120, z: 0 } },
  { id: 'velvet', music: 'deep', x: 180, z: 0, door: { x: 180, z: 0 } } ] };
const STEMS = process.env.STEMS ? process.env.STEMS.split(',') : null;
const ALLP = ['kick', 'bass', 'hats', 'clap', 'pad', 'keys'];
const jobs = STEMS ? STEMS.flatMap(st => ALLP.map(p => ({ name: st + '-solo-' + p, sim: { x: ({techno:0,house:60,disco:120,deep:180})[st] || 0, z: 0 }, menu: st === 'menu', startBar: 8, vol: { amb: 0, crowd: 0 }, mute: Object.fromEntries(ALLP.filter(q => q !== p).map(q => [q, 1])) }))) : [
  { name: 'techno', sim: { x: 0, z: 0 }, startBar: 8 }, { name: 'house', sim: { x: 60, z: 0 }, startBar: 8 },
  { name: 'disco', sim: { x: 120, z: 0 }, startBar: 8 }, { name: 'deep', sim: { x: 180, z: 0 }, startBar: 8 },
  { name: 'techno-break', sim: { x: 0, z: 0 }, startBar: 13 }, { name: 'house-lejos15m', sim: { x: 60, z: 15 }, startBar: 8 },
{ name: 'v2-lejos', file: 'v2-audio-far', sim: { x: 30, z: 40 }, startBar: 8 },
  { name: 'v2-puerta', file: 'v2-audio-door', sim: { x: 0, z: 0 }, startBar: 8 },
  { name: 'v2-20m', file: 'v2-audio-20m', sim: { x: 0, z: 20 }, startBar: 8 },
  { name: 'v2-baile-puerta', file: 'v2-audio-dancedoor', sim: { x: 0, z: 3, dance: { kind: 'door', clubId: 'club-efx' } }, startBar: 8 },
  { name: 'v2-lounge', file: 'v2-audio-lounge', sim: { x: 30, z: 45 }, startBar: 8, store: true },
  { name: 'menu', menu: true, startBar: 8 },
  { name: 'eventos', sim: { x: 30, z: 40 }, startBar: 8, events: [
    { at: 0.5, ev: { type: 'pickup', letter: 'E' } }, { at: 2.0, ev: { type: 'pickup', letter: 'F' } }, { at: 3.5, ev: { type: 'pickup', letter: 'X' } },
    { at: 5.0, ev: { type: 'efx' } }, { at: 9.0, ev: { type: 'danceMove', kind: 'free1', points: 60, multiplier: 1 } }, { at: 9.5, ev: { type: 'danceMove', kind: 'free1', points: 60, multiplier: 1.25 } },
    { at: 10.0, ev: { type: 'combo', points: 100, multiplier: 1.5 } }, { at: 11, ev: { type: 'jump' } }, { at: 11.5, ev: { type: 'land' } }, { at: 13, ev: { type: 'timeUp' } } ] }
];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage();
  await pg.goto('file://' + path.resolve(__dirname, '../index.html').replace('index.html', 'dev/audio-efx.html'));
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[4] ? process.argv[4].split(',') : null;
  for (const j of jobs) {
    if (only && !only.includes(j.name)) continue;
    const dur = j.name === 'eventos' ? 16 : DUR;
    const t0 = Date.now();
    const res = await pg.evaluate(async ({ j, level, dur, SR }) => {
      if (j.mute) { /* stems */ }
      const oc = new OfflineAudioContext(2, SR * dur, SR);
      VS_Audio.__offline(oc, { level: j.store ? level : { clubs: level.clubs }, sim: j.sim, menu: j.menu, dur, startBar: j.startBar, events: j.events, heading: 0, mute: j.mute, vol: j.vol });
      const buf = await oc.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, pcm = new Int16Array(n * 2);
      for (let i = 0; i < n; i++) { pcm[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u8 = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
      return btoa(s);
    }, { j, level, dur, SR });
    const pcm = Buffer.from(res, 'base64'), n = pcm.length / 4, f = new Int16Array(pcm.buffer, pcm.byteOffset, n * 2);
    // WAV
    const hdr = Buffer.alloc(44); hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVEfmt ', 8); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22);
    hdr.writeUInt32LE(SR, 24); hdr.writeUInt32LE(SR * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(path.join(OUT, (j.file || 'efx-audio-' + j.name) + '.wav'), Buffer.concat([hdr, pcm]));
    // análisis: mono, pico, RMS, energía por banda (FFT 4096 promediada)
    const mono = new Float32Array(n); let pk = 0, e = 0;
    for (let i = 0; i < n; i++) { const l = f[2 * i] / 32768, r = f[2 * i + 1] / 32768; mono[i] = (l + r) / 2; pk = Math.max(pk, Math.abs(l), Math.abs(r)); e += (l * l + r * r) / 2; }
    const N = 4096, spec = new Float64Array(N / 2); let frames = 0;
    for (let off = SR; off + N < n; off += N) { // salta el primer segundo
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = mono[off + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      fft(re, im); for (let k = 0; k < N / 2; k++) spec[k] += re[k] * re[k] + im[k] * im[k]; frames++;
    }
    const band = (a, c) => { let s = 0; for (let k = Math.floor(a * N / SR); k < Math.floor(c * N / SR); k++) s += spec[k]; return s; };
    const tot = band(20, 20000), pr = (a, c) => (100 * band(a, c) / tot).toFixed(1);
    const clip = (() => { let c = 0; for (let i = 0; i < f.length; i++) if (Math.abs(f[i]) >= 32760) c++; return c; })();
    console.log(j.name.padEnd(16), 'pico', (20 * Math.log10(pk + 1e-9)).toFixed(1) + 'dBFS', 'rms', (10 * Math.log10(e / n + 1e-12)).toFixed(1) + 'dB',
      'clip', clip, '| % energia  <120:', pr(20, 120), ' 120-500:', pr(120, 500), ' 500-2.5k:', pr(500, 2500), ' 2.5-5k:', pr(2500, 5000), ' 5-10k:', pr(5000, 10000), ' >10k:', pr(10000, 20000), `(${Date.now() - t0}ms)`);
  }
  await b.close();
})();
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, c = i + k + len / 2, xr = re[c] * cr - im[c] * ci, xi = re[c] * ci + im[c] * cr; re[c] = re[a] - xr; im[c] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
