// EFX Night Run · "La Cuadra" — ciudad nocturna compacta con cuatro boliches.
// Calle principal (La Noche) a lo largo de Z, cruzada en (0,0) por una transversal a lo largo de X.
// Recorrido de la misión: spawn (sur) → E en CLUB EFX (sureste) → F en PRIDE ROOM (noroeste) → X en LATEX BAR (este, sobre la transversal).
// ~160 m de recorrido: corriendo se completa en ~35–45 s de reloj (los bailes de puerta no descuentan tiempo).
// Contrato: docs/SPEC-EFX.md. rot de un boliche = hacia dónde mira su puerta: (sin rot, 0, cos rot).
window.VS_LEVELS = window.VS_LEVELS || {};
window.VS_LEVELS['efx-night'] = (function () {
  'use strict';
  var PI = Math.PI;

  // geometría base
  var ST = 7, SW = 11;        // calle principal: asfalto |x|<7, vereda hasta |x|<11
  var CT = 6, CW = 10;        // transversal: asfalto |z|<6, vereda hasta |z|<10
  var LEN = 82, CLEN = 74;    // largo jugable de cada calle

  var clubs = [
    { id: 'club-efx', name: 'CLUB EFX', music: 'techno', x: 20.5, z: -23, rot: -PI / 2, w: 26, d: 19, h: 13,
      door: { x: 9.4, z: -23 }, palette: { neon: '#ff2bd6', alt: '#7b2cff' } },
    { id: 'pride-room', name: 'PRIDE ROOM', music: 'house', x: -20.5, z: 23, rot: PI / 2, w: 26, d: 19, h: 11,
      door: { x: -9.4, z: 23 }, palette: { neon: '#ff5fb8', alt: '#2ee6ff' } },
    { id: 'latex-bar', name: 'LATEX BAR', music: 'disco', x: 54, z: 20.5, rot: PI, w: 20, d: 21, h: 10,
      door: { x: 54, z: 8.4 }, palette: { neon: '#ff2a4f', alt: '#ff2bd6' } },
    { id: 'velvet', name: 'VELVET', music: 'deep', x: -20.5, z: -23, rot: PI / 2, w: 26, d: 19, h: 15,
      door: { x: -9.4, z: -23 }, palette: { neon: '#9b5cff', alt: '#ffd1f3' } },
  ];
  // w = ancho de fachada (a lo largo de la calle), d = profundidad (hacia adentro), h = alto.

  return {
    id: 'efx-night',
    cityId: 'efx-night',
    name: { es: 'La Cuadra · Noche EFX', en: 'The Block · EFX Night' },
    theme: { sky: ['#3a1c6e', '#070a24'], fog: '#1a1036', fogDensity: 0.012, moon: '#d9d2ff', time: 'night' },
    spawn: { x: 0, z: -66, heading: 0 },
    session: { seconds: 60 },

    playArea: [
      { x1: -SW + 0.3, z1: -LEN, x2: SW - 0.3, z2: LEN },
      { x1: -CLEN, z1: -CW + 0.3, x2: CLEN, z2: CW - 0.3 },
    ],

    surfaces: [
      { type: 'sidewalk', rect: { x1: -SW, z1: -LEN - 8, x2: SW, z2: LEN + 8 } },
      { type: 'sidewalk', rect: { x1: -CLEN - 8, z1: -CW, x2: CLEN + 8, z2: CW } },
      { type: 'asphalt', rect: { x1: -ST, z1: -LEN - 8, x2: ST, z2: LEN + 8 } },
      { type: 'asphalt', rect: { x1: -CLEN - 8, z1: -CT, x2: CLEN + 8, z2: CT } },
      // sendas: dos arcoíris (pride) y dos blancas
      { type: 'crosswalk', rect: { x1: -ST, z1: 7.2, x2: ST, z2: 10.6 }, rainbow: true },
      { type: 'crosswalk', rect: { x1: -ST, z1: -10.6, x2: ST, z2: -7.2 } },
      { type: 'crosswalk', rect: { x1: 7.6, z1: -CT, x2: 11, z2: CT }, rainbow: true },
      { type: 'crosswalk', rect: { x1: -11, z1: -CT, x2: -7.6, z2: CT } },
    ],

    // edificios comunes (sólidos). Los boliches van aparte en `clubs`.
    blocks: [
      // sureste
      { x1: SW, z1: -100, x2: 30, z2: -36, h: 22, style: 'tower' },
      { x1: 30, z1: -100, x2: 96, z2: -CW, h: 18, style: 'brick' },
      // noreste
      { x1: SW, z1: CW, x2: 44, z2: 46, h: 16, style: 'brick' },
      { x1: SW, z1: 46, x2: 44, z2: 100, h: 26, style: 'tower' },
      { x1: 44, z1: 31, x2: 64, z2: 100, h: 20, style: 'deco' },
      { x1: 64, z1: CW, x2: 96, z2: 100, h: 14, style: 'brick' },
      // noroeste
      { x1: -30, z1: 36, x2: -SW, z2: 100, h: 18, style: 'deco' },
      { x1: -96, z1: CW, x2: -30, z2: 100, h: 24, style: 'tower' },
      // suroeste
      { x1: -30, z1: -100, x2: -SW, z2: -36, h: 16, style: 'brick' },
      { x1: -96, z1: -100, x2: -30, z2: -CW, h: 20, style: 'deco' },
      // remates de las calles (cierran la vista)
      { x1: -SW - 6, z1: LEN + 8, x2: SW + 6, z2: LEN + 26, h: 30, style: 'tower' },
      { x1: -SW - 6, z1: -LEN - 26, x2: SW + 6, z2: -LEN - 8, h: 24, style: 'deco' },
      { x1: CLEN + 8, z1: -CW - 6, x2: CLEN + 26, z2: CW + 6, h: 22, style: 'brick' },
      { x1: -CLEN - 26, z1: -CW - 6, x2: -CLEN - 8, z2: CW + 6, h: 22, style: 'brick' },
    ],

    clubs: clubs,

    colliders: [
      // vallas con cordón de terciopelo de las colas (la gente la dibuja world.js)
      { kind: 'box', x: 10.25, z: -16.9, w: 1.3, d: 8.6, h: 1.0, rot: 0, model: 'queue' },
      { kind: 'box', x: -10.25, z: 29.1, w: 1.3, d: 8.6, h: 1.0, rot: 0, model: 'queue' },
      { kind: 'box', x: 47.9, z: 9.25, w: 9.0, d: 1.3, h: 1.0, rot: 0, model: 'queue' },
      { kind: 'box', x: -10.25, z: -16.9, w: 1.3, d: 8.6, h: 1.0, rot: 0, model: 'queue' },
      // autos estacionados junto al cordón
      { kind: 'box', x: -5.6, z: -44, w: 1.9, d: 4.4, h: 1.45, rot: 0, model: 'car' },
      { kind: 'box', x: 5.6, z: 42, w: 1.9, d: 4.4, h: 1.45, rot: PI, model: 'car' },
      { kind: 'box', x: 5.6, z: -52, w: 1.9, d: 4.4, h: 1.45, rot: PI, model: 'taxi' },
      { kind: 'box', x: -30, z: 4.6, w: 4.4, d: 1.9, h: 1.45, rot: PI / 2, model: 'car' },
      { kind: 'box', x: 32, z: -4.6, w: 4.4, d: 1.9, h: 1.45, rot: -PI / 2, model: 'taxi' },
      // puesto de panchos / food truck en la transversal oeste
      { kind: 'box', x: -48, z: -7.6, w: 5.2, d: 2.3, h: 2.9, rot: 0, model: 'truck' },
      // bolardos de la esquina
      { kind: 'circle', x: 7.6, z: 11.6, r: 0.18, h: 0.9, model: 'bollard' },
      { kind: 'circle', x: -7.6, z: 11.6, r: 0.18, h: 0.9, model: 'bollard' },
      { kind: 'circle', x: 7.6, z: -11.6, r: 0.18, h: 0.9, model: 'bollard' },
      { kind: 'circle', x: -7.6, z: -11.6, r: 0.18, h: 0.9, model: 'bollard' },
    ],

    // Misión: E → F → X en orden. Una letra por boliche (VELVET queda sin letra).
    pickups: [
      { x: 9.4, y: 1.25, z: -23, letter: 'E', clubId: 'club-efx' },
      { x: -9.4, y: 1.25, z: 23, letter: 'F', clubId: 'pride-room' },
      { x: 54, y: 1.25, z: 8.4, letter: 'X', clubId: 'latex-bar' },
    ],

    landmarks: [],

    decor: {
      lamps: [-74, -58, -42, -10.5, 13, 40, 56, 72].map(function (z, i) { return { x: i % 2 ? 10.3 : -10.3, z: z }; })
        .concat([-74, -58, -42, -12, 40, 56, 72].map(function (z, i) { return { x: i % 2 ? -10.3 : 10.3, z: z }; }))
        .concat([-62, -36, 20, 36, 66].map(function (x, i) { return { x: x, z: i % 2 ? 9.3 : -9.3 }; })),
      trees: [
        { x: -10, z: -60, kind: 'palm' }, { x: 10, z: -66, kind: 'palm' }, { x: 10, z: 60, kind: 'palm' }, { x: -10, z: 64, kind: 'palm' },
        { x: 26, z: 9, kind: 'palm' }, { x: -26, z: -9, kind: 'palm' }, { x: -60, z: 9, kind: 'palm' }, { x: 66, z: -9, kind: 'palm' },
      ],
      billboards: [
        { x: 0, y: 36, z: LEN + 7.8, rot: PI, w: 18, h: 7, text: 'EUFORIAX' },
        { x: 30.1, y: 15, z: -60, rot: -PI / 2, w: 14, h: 6, text: 'EUFORIAX' },
        { x: -30.1, y: 15, z: 60, rot: PI / 2, w: 14, h: 6, text: 'SENTÍ LA LIBERTAD' },
        { x: -CLEN - 7.8, y: 13, z: 0, rot: PI / 2, w: 14, h: 6, text: 'EUFORIAX' },
        { x: CLEN + 7.8, y: 13, z: 0, rot: -PI / 2, w: 14, h: 6, text: 'EFX15' },
      ],
      pride: [
        { kind: 'crosswalk', x: 0, z: 8.9, rot: 0 },
        { kind: 'crosswalk', x: 9.3, z: 0, rot: PI / 2 },
        { kind: 'flag', x: -11, z: 34, rot: PI / 2 },
        { kind: 'flag', x: -11, z: 13.5, rot: PI / 2 },
        { kind: 'mural', x: -11, z: 50, rot: PI / 2, w: 22, h: 8 },
      ],
    },
  };
})();
