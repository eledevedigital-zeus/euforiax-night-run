// Mide cuánto "ruido a lluvia" (planicidad espectral × nivel) queda sonando de fondo. measure('../js/audio.js', surface, vehicle)
window.measure = async function (src, surface, vehicle) {
  const f = document.createElement('iframe'); document.body.appendChild(f); const w = f.contentWindow;
  const off = new OfflineAudioContext(2, 44100 * 5, 44100);
  off.resume = () => Promise.resolve(); w.AudioContext = function () { return off; };
  await new Promise((ok, no) => { const s = w.document.createElement('script'); s.src = new URL(src, location.href).href; s.onload = ok; s.onerror = no; w.document.body.appendChild(s); });
  const A = w.VS_Audio; A.init(); w.dispatchEvent(new Event('pointerdown')); w.document.dispatchEvent(new Event('pointerdown'));
  A.play({ id: 'x', playArea: [{ x1: -20, z1: -20, x2: 20, z2: 20 }] });
  for (let i = 0; i < 30; i++) A.update({ vehicle, surface, grounded: true, speed: 8, vy: 0, x: 14, z: 14, heading: 0, bail: 0 }, 0.05, 0);
  const b = await off.startRendering(), d = b.getChannelData(0).slice(44100 * 2, 44100 * 4);
  let e = 0; for (const v of d) e += v * v;
  let pg = 0, pa = 0, nb = 0; const N = 2048;
  for (let k = 20; k < 400; k += 4) { let p = 0; for (let h = 0; h < 12; h++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const v = d[h * 6000 + i] * (0.5 - 0.5 * Math.cos(6.2832 * i / N)), a = 6.28318 * k * i / N; re += v * Math.cos(a); im += v * Math.sin(a); } p += re * re + im * im; } p = p / 12 + 1e-12; pg += Math.log(p); pa += p; nb++; }
  f.remove(); return { dB: +(10 * Math.log10(e / d.length + 1e-12)).toFixed(1), alta_dB: +(10 * Math.log10(pa / nb)).toFixed(1), planicidad: +(Math.exp(pg / nb) / (pa / nb)).toFixed(3) };
};
