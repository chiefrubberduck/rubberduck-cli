'use strict';

// chief rubber duck — a meditating duck rendered in truecolor quadrant blocks.
// zero dependencies. the duck is drawn procedurally (ellipses + light),
// so it can breathe, blink, tilt, stretch, spin, and be squeezed.

const { randomWisdom } = require('./wisdom');
const stateLib = require('./state');
const fs = require('fs');
const path = require('path');

const ESC = '\x1b[';
const COLORS = {
  reset: `${ESC}0m`,
  yellow: `${ESC}93m`,
  gold: `${ESC}33m`,
  orange: `${ESC}38;5;208m`,
  water: `${ESC}36m`,
  dim: `${ESC}2m`,
  bold: `${ESC}1m`,
};

function paint(enabled, color, text) {
  return enabled ? `${color}${text}${COLORS.reset}` : text;
}

// ---------- color helpers ----------
const _hexCache = {};
const hex = (h) => _hexCache[h] || (_hexCache[h] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const mix = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// deterministic hash -> [0,1)
const hash = (x, y) => {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// ---------- scenes ----------
// sky: [top, horizon], water: [surface, deep], hill, glow (sun/moon), stars 0..1
const SCENES = {
  dawn:  { sky: ['#1d2748', '#c97e4a'], water: ['#8a5a44', '#1e2c42'], hill: '#2a3350', hillFar: '#3d4468', orb: '#e8b96e', orbY: 0.54, stars: 0.5, fireflies: 0, rain: 0, fog: 0.5, label: 'dawn' },
  pond:  { sky: ['#3f5a5c', '#a8a58c'], water: ['#47655c', '#1c2f33'], hill: '#2e463c', hillFar: '#4a6455', orb: '#e6d9ae', orbY: 0.16, stars: 0, fireflies: 0, rain: 0, fog: 0.4, label: 'pond' },
  dusk:  { sky: ['#2a2145', '#a85a4e'], water: ['#6e4250', '#1f2440'], hill: '#2c2547', hillFar: '#453a5e', orb: '#dda06a', orbY: 0.56, stars: 0.45, fireflies: 0.5, rain: 0, fog: 0.4, label: 'dusk' },
  night: { sky: ['#070d22', '#16233f'], water: ['#1c3049', '#081426'], hill: '#0e1830', hillFar: '#1a2947', orb: '#e8e2cc', orbY: 0.18, stars: 1, fireflies: 1, rain: 0, fog: 0.45, label: 'night' },
  storm: { sky: ['#232c36', '#4c5a63'], water: ['#36484e', '#16242b'], hill: '#1f2a31', hillFar: '#33424c', orb: '#aebfc4', orbY: 0.2, stars: 0, fireflies: 0, rain: 1, fog: 0.7, label: 'storm' },
};
const SCENE_ORDER = ['dawn', 'pond', 'dusk', 'night', 'storm'];
// waterline low in the frame: the duck gets the sky, more cells = more pixels
const WATER_FRAC = 0.76;

// four ways the chief appears, in the same pond: 'pilgrim' (the
// animated SVG henro from pilgrimapp.org/walk — kasa hat, staff, lantern
// — the default), 'chief' (the still icon, copied pixel for pixel),
// 'matte' (the classic meditating duck in matte gold), and 'spirit'
// (pond spirit of light and mist). same moonlit pond for all.
const STYLES = ['pilgrim', 'chief', 'matte', 'spirit'];
const normStyle = (v) => (STYLES.includes(v) ? v : 'pilgrim');

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
function seasonForDate(d = new Date()) {
  const m = d.getMonth();
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

function sceneForHour(h) {
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'pond';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

// ---------- the duck, procedurally ----------
// not a toy. not a cartoon. a pond spirit: the swan-master in duck form,
// ferrying souls across the ocean of maya. only the posture is borrowed —
// front-facing, seated on water, eyes closed, wings folded in prayer at
// the chest, head slightly bowed. everything else is dreamed up:
//
//   form     one continuous teardrop / enso-seed silhouette, head and body
//            flowing together through a gentle neck curve. no stacked
//            spheres, no outline, no bill — the smallest shadow of a beak.
//   material warm light and mist: pale gold luminous against indigo-teal
//            darkness, edges dissolving into the pond air, risograph grain.
//   halo     the moon itself, a pale disc directly behind the head, so
//            the duck sits in eclipse. (drawn in renderPixels)
//   ripples  concentric enso rings expanding from the base, thin and quiet.
//
// returns [r,g,b,alpha] if pixel (x,y) is duck, else null.
// st: {cx, waterY, s, facing, squash, breath, tilt, wing, tailWag, eyes, spinX, golden, time}

// half-width of the silhouette at height v (waterline = 0, crown ~ 29.5).
// one flowing form: wide seated base, narrowing through the neck curve,
// a gentle head swell, then tapering to a soft point like a flame / seed.
const PROFILE = [
  [-1.5, 9.2], [0, 11.6], [3, 12.6], [6, 12.3], [9, 11.3], [12, 9.8],
  [14.5, 8.2], [16.5, 7.1], [18.5, 7.5], [20.5, 8.0], [22.5, 7.9],
  [24.5, 7.0], [26.5, 5.4], [28, 3.5], [29.2, 1.5], [29.9, 0.0],
];
function profileWidth(v) {
  if (v <= PROFILE[0][0] || v >= PROFILE[PROFILE.length - 1][0]) return 0;
  for (let i = 1; i < PROFILE.length; i++) {
    if (v < PROFILE[i][0]) {
      const [v0, w0] = PROFILE[i - 1], [v1, w1] = PROFILE[i];
      const t = (v - v0) / (v1 - v0);
      const s2 = t * t * (3 - 2 * t);
      return w0 + (w1 - w0) * s2;
    }
  }
  return 0;
}

function spiritPixel(x, y, st) {
  // local coords: origin at waterline under duck center, +u right, +v up.
  let u = (x - st.cx) / (st.s * Math.max(0.12, Math.abs(st.spinX)));
  let v = (st.waterY - y) / (st.s * (1 - 0.26 * st.squash));
  u /= 1 + 0.2 * st.squash; // squeezed spirit bulges, gently
  // whole-body sway / lean, pivoting at the waterline
  const lean = (st.tilt || 0) * 0.9;
  if (lean) {
    const c = Math.cos(lean), s2 = Math.sin(lean);
    const tu = u * c - v * s2; v = u * s2 + v * c; u = tu;
  }
  const breath = 1 + 0.018 * (st.breath || 0);
  const ellipse = (cu, cv, ru, rv, rot = 0) => {
    let du = u - cu, dv = v - cv;
    if (rot) { const c = Math.cos(rot), s2 = Math.sin(rot); const tu = du * c - dv * s2; dv = du * s2 + dv * c; du = tu; }
    return (du * du) / (ru * ru) + (dv * dv) / (rv * rv); // <1 inside
  };

  // --- the form: one teardrop, breathing ---
  const w = profileWidth(v) * (v < 15 ? breath : 1 + (breath - 1) * 0.4);
  if (w <= 0) {
    // wing-stretch: wisps of light flare at the sides, nothing solid
    if (st.wing > 0.03) {
      const q = Math.min(ellipse(-12.5, 10 + st.wing * 2.5, 3.6, 1.7, 0.55),
                         ellipse(12.5, 10 + st.wing * 2.5, 3.6, 1.7, -0.55));
      if (q < 1) return [...hex('#e8cf96'), (1 - q) * 0.32 * st.wing];
    }
    return null;
  }
  const edge = w - Math.abs(u); // approx distance inside the silhouette
  // seated base: the form settles into the water, corners rounding under
  const baseV = -0.6 + 2.6 * Math.pow(Math.min(1, Math.abs(u) / 11.5), 2.2);
  let alpha = smooth(-1.1, 1.0, edge) * smooth(baseV - 1.1, baseV + 0.9, v);
  if (alpha <= 0.003) return null;
  // edges dissolve into mist rather than ending: alpha never quite 1
  // at the boundary, and a faint luminous haze clings just inside it.
  alpha *= 0.97;

  const golden = st.golden;

  // --- material: warm light and mist ---
  // vertical falloff: deep amber at the water, pale gold at the crown
  let col = mix(hex('#8a5a24'), hex('#d9a84f'), smooth(0, 15, v));
  col = mix(col, hex('#f0d894'), smooth(15, 27, v) * 0.75);
  // inner light: the heart-seed at the chest, and a quieter light in the face.
  // the duck is lit from within, not by a lamp — no hotspot, no gloss.
  const heartD = Math.hypot(u, (v - 10.5) * 1.15);
  col = mix(col, hex(golden ? '#ffedb8' : '#f7e3ac'), Math.exp(-heartD * heartD / 55) * (golden ? 0.62 : 0.44));
  const faceD = Math.hypot(u, (v - 21) * 1.1);
  col = mix(col, hex('#f4e0aa'), Math.exp(-faceD * faceD / 60) * 0.34);
  // form shading: light wraps the left, the right falls into indigo shade
  col = mix(col, hex('#f7e7bb'), Math.exp(-Math.pow(u + w * 0.72, 2) / 16) * 0.3);
  col = mix(col, hex('#4c4464'), smooth(0, w, u) * 0.16);
  col = mix(col, hex('#6e4a20'), clamp01((7 - v) * 0.055)); // deepens to the water
  // rim of light where the form turns away — eclipse edge against the moon
  col = mix(col, hex('#faedc4'), Math.exp(-edge * edge / 1.5) * (golden ? 0.62 : 0.44));
  // risograph grain: pigment speckle, light and dark
  const g1 = hash(Math.round(u * 2.6), Math.round(v * 2.6));
  const grain = (g1 - 0.5) * 0.045 + (g1 > 0.96 ? -0.05 : g1 < 0.03 ? 0.04 : 0);
  col = [col[0] * (1 + grain), col[1] * (1 + grain), col[2] * (1 + grain * 0.6)];

  // --- prayer wings: a heart/seed of negative space at the chest ---
  // two curved shadow strokes meet at top and bottom, enclosing a seed of
  // brighter light. no wing shapes, no feathers — just the gesture.
  if (v > 4.6 && v < 15.6) {
    const seedT = (v - 4.6) / 11;
    const seedW = 4.7 * Math.pow(Math.sin(Math.PI * Math.pow(seedT, 0.82)), 0.72);
    const dSeed = Math.abs(Math.abs(u) - seedW);
    col = mix(col, hex('#f9e9bc'), smooth(seedW, seedW * 0.25, Math.abs(u)) * 0.16); // inner light
    col = mix(col, hex('#6e4a20'), Math.exp(-dSeed * dSeed / 0.8) * 0.19); // the fold stroke
    // center seam where the wings meet, barely a whisper
    col = mix(col, hex('#7d5526'), Math.exp(-(u * u) / 0.14) * 0.3 * Math.sin(Math.PI * (v - 4.6) / 11));
  }

  // --- face: almost nothing. two arcs, a shadow where a beak would be. ---
  // beak: a soft horizontal shadow lozenge, head bowed over it
  const bq = Math.pow(Math.abs(u / 2.55), 2.6) + Math.pow(Math.abs((v - 17.9) / 0.95), 2.6);
  if (bq < 1.25) {
    col = mix(col, hex('#7d5026'), smooth(1.25, 0.45, bq) * 0.3);
    col = mix(col, hex('#5e3c1c'), Math.exp(-Math.pow(v - 17.75, 2) / 0.07) * smooth(1.1, 0.3, bq) * 0.4);
  }
  for (const sgn of [-1, 1]) {
    const eu = sgn * 3.55, ev = 20.9;
    if (st.eyes === 'open') {
      // open: two small dark pools, no bead shine — the spirit looks back
      if (ellipse(eu, ev, 0.62, 0.9) < 1) col = mix(col, hex('#2c2438'), 0.85);
    } else {
      const d = Math.hypot(u - eu, v - (ev + 1.05));
      if (v < ev + 0.65 && Math.abs(u - eu) < 2.1) {
        col = mix(col, hex('#3a2c1c'), Math.exp(-Math.pow(Math.abs(d - 2.0), 2) / 0.11) * 0.78);
      }
    }
  }
  return [...col, alpha];
}

// ---------- the matte duck ----------
// the classic chief: front-facing meditating duck, big round head with a
// tiny tuft, wings folded like prayer hands. matte muted golds, diffuse
// warm light from the upper left, no gloss, no blush, no black outline —
// only a soft warm-brown darkening where the form turns away.
function mattePixel(x, y, st) {
  let u = (x - st.cx) / (st.s * Math.max(0.12, Math.abs(st.spinX)));
  let v = (st.waterY - y) / (st.s * (1 - 0.26 * st.squash));
  u /= 1 + 0.2 * st.squash;
  const lean = (st.tilt || 0) * 0.9;
  if (lean) {
    const c = Math.cos(lean), s2 = Math.sin(lean);
    const tu = u * c - v * s2; v = u * s2 + v * c; u = tu;
  }
  const breath = 1 + 0.018 * (st.breath || 0);
  const ellipse = (cu, cv, ru, rv, rot = 0) => {
    let du = u - cu, dv = v - cv;
    if (rot) { const c = Math.cos(rot), s2 = Math.sin(rot); const tu = du * c - dv * s2; dv = du * s2 + dv * c; du = tu; }
    return (du * du) / (ru * ru) + (dv * dv) / (rv * rv);
  };

  // silhouette: seated body + neck blend + big round head + tiny tuft
  const bodyQ = ellipse(0, 6.2, 12.9 * breath, 7.6);
  const neckQ = ellipse(0, 13.8, 8.3, 5.6);
  const headQ = ellipse(0, 20.6, 8.7, 8.3);
  let q = Math.min(bodyQ, neckQ, headQ);
  // tuft: a small soft flame leaning right at the crown
  const tuftV = v - 28.2;
  if (tuftV > 0 && tuftV < 2.6) {
    const tuftC = 0.4 + tuftV * 0.55;
    const tuftW = 1.15 * (1 - tuftV / 2.9);
    if (Math.abs(u - tuftC) < tuftW) q = Math.min(q, 0.55 + Math.abs(u - tuftC) / Math.max(0.2, tuftW) * 0.4);
  }
  if (q >= 1.12) {
    // wing stretch: the folded wings flare out, matte and solid-ish
    if (st.wing > 0.03) {
      const wq = Math.min(ellipse(-13.2, 9.5 + st.wing * 2.2, 3.8, 1.9, 0.5),
                          ellipse(13.2, 9.5 + st.wing * 2.2, 3.8, 1.9, -0.5));
      if (wq < 1) return [...hex('#c99a45'), (1 - wq) * 0.85 * st.wing];
    }
    return null;
  }
  const edgeD = (1 - Math.sqrt(Math.max(0, q))) * 7.5; // approx units inside
  let alpha = smooth(-0.75, 0.75, edgeD);
  // base settles into the water
  alpha *= smooth(-1.6, 0.4, v + 1.8 * Math.pow(Math.min(1, Math.abs(u) / 12.5), 2));
  if (alpha <= 0.003) return null;

  const golden = st.golden;
  // matte gold, diffuse warm light upper-left, amber shadow low/right
  let col = mix(hex('#9a6a28'), hex('#c99a45'), smooth(-1, 14, v));
  col = mix(col, hex('#dfba6b'), smooth(14, 27, v) * 0.7);
  const lightD = Math.hypot(u + 4.5, (v - 24) * 1.15);
  col = mix(col, hex(golden ? '#f4dc9a' : '#ecd28e'), Math.exp(-lightD * lightD / 90) * (golden ? 0.55 : 0.4));
  col = mix(col, hex('#7d5526'), smooth(2, 12, u) * 0.22); // right side into shade
  col = mix(col, hex('#6e4a20'), clamp01((5 - v) * 0.06)); // deepens to water
  // faint warm rim on the lit (left) edge
  col = mix(col, hex('#f0d894'), Math.exp(-Math.pow(edgeD - 0.7, 2) / 0.8) * (u < 0 ? 0.35 : 0.12));
  // soft warm-brown darkening at the silhouette edge — never an outline
  col = mix(col, hex('#5e3f1e'), smooth(1.5, 0.05, edgeD) * 0.55);
  // neck crease: soft occlusion where head meets body
  const crease = Math.exp(-Math.pow(v - (13.1 - 0.045 * u * u), 2) / 0.55) * smooth(8.6, 5.5, Math.abs(u));
  col = mix(col, hex('#7d5526'), crease * 0.32);
  // pigment grain
  const g1 = hash(Math.round(u * 2.6), Math.round(v * 2.6));
  const grain = (g1 - 0.5) * 0.045 + (g1 > 0.96 ? -0.05 : g1 < 0.03 ? 0.04 : 0);
  col = [col[0] * (1 + grain), col[1] * (1 + grain), col[2] * (1 + grain * 0.6)];

  // prayer wings: two folded wings meeting at the center seam,
  // white highlight arcs along their upper curves
  for (const sgn of [-1, 1]) {
    const wq = ellipse(sgn * 4.3, 7.1, 5.0, 3.5, sgn * -0.52);
    if (wq < 1.1 && v < 13.4) {
      col = mix(col, hex('#dcb264'), smooth(1.05, 0.55, wq) * 0.18); // wing a touch lighter
      // fold stroke along the wing's edge (soft brown, not outline)
      col = mix(col, hex('#6e4a20'), Math.exp(-Math.pow(Math.sqrt(wq) - 0.97, 2) / 0.012) * 0.26);
      // highlight arc just inside the upper curve
      if (v > 8.6) col = mix(col, hex('#f6ecd2'),
        Math.exp(-Math.pow(Math.sqrt(wq) - 0.8, 2) / 0.01) * smooth(8.6, 10.4, v) * 0.32);
    }
  }
  // center seam where the wings meet
  if (v > 3.8 && v < 11.8) {
    col = mix(col, hex('#6e4a20'),
      Math.exp(-(u * u) / 0.12) * 0.42 * Math.sin(Math.PI * (v - 3.8) / 8));
  }
  // belly shadow under the wings
  col = mix(col, hex('#8a5a24'), smooth(4.6, 0.5, v) * 0.3);

  // wide muted-terracotta beak, feathered edge, quiet mouth line
  const bq = Math.pow(Math.abs(u / 4.15), 2.7) + Math.pow(Math.abs((v - 18.1) / 1.95), 2.7);
  if (bq < 1.3) {
    let beak = mix(hex('#a85f38'), hex('#cf8a52'), clamp01(0.55 + (v - 18.1) * 0.3));
    beak = mix(beak, hex('#e0aa72'), Math.exp(-Math.pow(u + 1.6, 2) / 6 - Math.pow(v - 18.9, 2) / 1.2) * 0.5);
    col = mix(col, beak, smooth(1.3, 0.72, bq) * 0.94);
    // mouth line, curving gently down at the corners
    const mouthV = 17.85 - 0.045 * u * u;
    col = mix(col, hex('#6e3f22'), Math.exp(-Math.pow(v - mouthV, 2) / 0.06) * smooth(1.15, 0.4, bq) * 0.55);
    // lower beak shade
    col = mix(col, hex('#8a4f2e'), smooth(17.8, 16.4, v) * smooth(1.2, 0.5, bq) * 0.35);
  }

  // serene closed-eye arcs (thinner, soft dark brown) / open pools
  for (const sgn of [-1, 1]) {
    const eu = sgn * 3.7, ev = 21.7;
    if (st.eyes === 'open') {
      if (ellipse(eu, ev, 0.66, 0.95) < 1) col = mix(col, hex('#33241a'), 0.88);
    } else {
      const d = Math.hypot(u - eu, v - (ev + 1.1));
      if (v < ev + 0.7 && Math.abs(u - eu) < 2.2) {
        col = mix(col, hex('#4a3420'), Math.exp(-Math.pow(Math.abs(d - 2.1), 2) / 0.07) * 0.8);
      }
    }
  }
  return [...col, alpha];
}

// ---------- the chief himself ----------
// frank asked to copy the duck from pilgrimapp.org/walk — so this one
// is not drawn, it is copied: the actual icon pixels (front-facing,
// closed eyes, prayer wings, bold dark outline, glossy golden
// gradient, ripple strokes), baked into lib/chief-duck-data.js and
// sampled bilinearly (premultiplied, so edges composite cleanly over
// the pond). the duck stays faithful; only the pond moves around it —
// bobbing, a breathing swell, squeeze squash, spin, enso rings.
let _chiefImg = null;
function chiefImage() {
  if (_chiefImg) return _chiefImg;
  const zlib = require('zlib');
  const data = require('./chief-duck-data');
  _chiefImg = { ...data, px: zlib.inflateSync(Buffer.from(data.data, 'base64')) };
  return _chiefImg;
}

function chiefSample(u, v) {
  const img = chiefImage();
  const ix = img.cx + u * img.k;
  const iy = img.waterY - v * img.k;
  if (ix < -1 || iy < -1 || ix > img.w || iy > img.h) return null;
  const x0 = Math.floor(ix), y0 = Math.floor(iy);
  const fx = ix - x0, fy = iy - y0;
  let r = 0, g = 0, b = 0, a = 0;
  for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
    const xx = x0 + dx, yy = y0 + dy;
    if (xx < 0 || yy < 0 || xx >= img.w || yy >= img.h) continue;
    const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
    if (!w) continue;
    const i = (yy * img.w + xx) * 4;
    const pa = img.px[i + 3] / 255;
    r += img.px[i] * pa * w; g += img.px[i + 1] * pa * w;
    b += img.px[i + 2] * pa * w; a += pa * w;
  }
  if (a <= 0.003) return null;
  return [r / a, g / a, b / a, a];
}

function chiefPixel(x, y, st) {
  let u = (x - st.cx) / (st.s * Math.max(0.12, Math.abs(st.spinX)));
  let v = (st.waterY - y) / (st.s * (1 - 0.26 * st.squash));
  u /= 1 + 0.2 * st.squash; // squeezed chief bulges, like the real one would
  const lean = (st.tilt || 0) * 0.9;
  if (lean) {
    const c = Math.cos(lean), s2 = Math.sin(lean);
    const tu = u * c - v * s2; v = u * s2 + v * c; u = tu;
  }
  // breathing: a subtle swell from the waterline, the icon stays itself
  const breath = st.breath || 0;
  u /= 1 + 0.011 * breath;
  v /= 1 + 0.015 * breath;
  const ellipse = (cu, cv, ru, rv, rot = 0) => {
    let du = u - cu, dv = v - cv;
    if (rot) { const c = Math.cos(rot), s2 = Math.sin(rot); const tu = du * c - dv * s2; dv = du * s2 + dv * c; du = tu; }
    return (du * du) / (ru * ru) + (dv * dv) / (rv * rv);
  };

  const c = chiefSample(u, v);
  if (!c) return null;
  let col = [c[0], c[1], c[2]];
  if (st.golden) { // radiance: warm the gold, lift it a little
    col = mix(col, hex('#ffd76e'), 0.28);
    col = [Math.min(255, col[0] * 1.07), Math.min(255, col[1] * 1.05), col[2]];
  }
  return [...col, c[3]];
}

// ---------- the pilgrim duck ----------
// frank corrected which duck: not the still icon, but the animated SVG
// pilgrim from pilgrimapp.org/walk — the walk-duck-root element, a henro
// with straw kasa hat, staff with bell, swinging paper lantern, gassho
// prayer wings, tabi feet. rasterized here from the same paths and
// gradients (594-unit grid, center x=299), sampled at supersample like
// everything else. it bobs, breathes, the lantern swings, the bell
// sways, and now and then the closed eyes peek open, like the site.
const INK = '#2b1a0e';

// path mini-language: M x y, L x y, C x1 y1 x2 y2 x y, Q x1 y1 x y, Z.
// returns a polygon (array of [x,y]); open=true keeps it a polyline.
function svgPath(cmds) {
  const pts = [];
  let cur = null, start = null;
  for (const c of cmds) {
    if (c[0] === 'M') { cur = [c[1], c[2]]; start = cur; pts.push(cur); }
    else if (c[0] === 'L') { cur = [c[1], c[2]]; pts.push(cur); }
    else if (c[0] === 'C') {
      const [x0, y0] = cur, [, x1, y1, x2, y2, x3, y3] = c;
      for (let i = 1; i <= 18; i++) {
        const t = i / 18, mt = 1 - t;
        pts.push([
          mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3,
          mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3,
        ]);
      }
      cur = [x3, y3];
    } else if (c[0] === 'Q') {
      const [x0, y0] = cur, [, x1, y1, x2, y2] = c;
      for (let i = 1; i <= 14; i++) {
        const t = i / 14, mt = 1 - t;
        pts.push([mt * mt * x0 + 2 * mt * t * x1 + t * t * x2,
                  mt * mt * y0 + 2 * mt * t * y1 + t * t * y2]);
      }
      cur = [x2, y2];
    } else if (c[0] === 'Z') { cur = start; }
  }
  return pts;
}
const ellipsePoly = (cx, cy, rx, ry, rotDeg = 0) => {
  const pts = [], rot = rotDeg * Math.PI / 180;
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2;
    const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
    pts.push([cx + ex * Math.cos(rot) - ey * Math.sin(rot),
              cy + ex * Math.sin(rot) + ey * Math.cos(rot)]);
  }
  return pts;
};
const rectPoly = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function polyBBox(pts, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}
function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distToPoly(x, y, pts, closed) {
  let best = 1e18;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    // prune: segment bbox already farther than the best distance found
    const bdx = x < ax && x < bx ? Math.min(ax, bx) - x : x > ax && x > bx ? x - Math.max(ax, bx) : 0;
    const bdy = y < ay && y < by ? Math.min(ay, by) - y : y > ay && y > by ? y - Math.max(ay, by) : 0;
    if (bdx * bdx + bdy * bdy >= best) continue;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((x - ax) * dx + (y - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const ddx = x - (ax + dx * t), ddy = y - (ay + dy * t);
    const d = ddx * ddx + ddy * ddy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// gradients from walk-duck.js: radial focal + stops, or linear vertical.
const PILGRIM_GRADS = {
  body: { cx: 0.34, cy: 0.3, r: 0.85, box: [138, 318, 460, 497], stops: [[0, '#fff3a0'], [0.35, '#ffd51f'], [0.78, '#f7b400'], [1, '#e08d00']] },
  head: { cx: 0.33, cy: 0.26, r: 0.82, box: [177, 104, 421, 340], stops: [[0, '#fff7b8'], [0.32, '#ffdc2e'], [0.8, '#f9bd00'], [1, '#e79a00']] },
  wing: { cx: 0.4, cy: 0.25, r: 0.9, box: [150, 334, 448, 454], stops: [[0, '#ffef7a'], [0.6, '#ffd21a'], [1, '#f2ab00']] },
  bill: { linear: true, box: [236, 239, 362, 293], stops: [[0, '#ff9a3c'], [0.55, '#f2661c'], [1, '#d8481c']] },
  hat: { linear: true, box: [150, 52, 448, 172], stops: [[0, '#e9d6a6'], [1, '#bf9f62']] },
};
function gradColor(name, x, y) {
  const g = PILGRIM_GRADS[name];
  const [bx0, by0, bx1, by1] = g.box;
  let t;
  if (g.linear) t = clamp01((y - by0) / (by1 - by0));
  else {
    const fx = bx0 + g.cx * (bx1 - bx0), fy = by0 + g.cy * (by1 - by0);
    t = clamp01(Math.hypot(x - fx, y - fy) / (g.r * Math.max(bx1 - bx0, by1 - by0)));
  }
  const stops = g.stops;
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
      return mix(hex(c0), hex(c1), (t - t0) / Math.max(1e-6, t1 - t0));
    }
  }
  return hex(stops[stops.length - 1][1]);
}

let _pilgrimShapes = null;
function pilgrimShapes() {
  if (_pilgrimShapes) return _pilgrimShapes;
  const S = [];
  // shape: {pts, fill: '#hex'|gradName|null, alpha, strokeW, stroke, strokeAlpha,
  //         open, group: 'staff'|'lantern'|'head'|null, when: 'winter'|'open'|'shut'|null}
  const add = (pts, o = {}) => {
    const pad = (o.strokeW || 0) / 2 + 2;
    S.push({ pts, bbox: polyBBox(pts, pad), ...o });
  };
  const line = (w, col = INK, alpha = 1) => ({ strokeW: w, stroke: col, strokeAlpha: alpha });

  // water ripples both sides (pale ink on the indigo pond)
  add(svgPath([['M',110,462],['C',130,455,150,470,175,462],['Q',196,457,222,470]]),
    { open: true, ...line(7, '#d8cfae', 0.55) });
  add(svgPath([['M',118,486],['C',140,480,165,494,200,486]]),
    { open: true, ...line(7, '#d8cfae', 0.45) });
  add(svgPath([['M',488,462],['C',468,455,448,470,423,462],['Q',402,457,376,470]]),
    { open: true, ...line(7, '#d8cfae', 0.55) });
  add(svgPath([['M',480,486],['C',458,480,433,494,398,486]]),
    { open: true, ...line(7, '#d8cfae', 0.45) });
  // soft shadow
  add(ellipsePoly(299, 500, 140, 12), { fill: INK, alpha: 0.18 });
  // tabi feet
  add(svgPath([['M',245,482],['C',235,500,232,512,250,514],['C',262,515,276,512,282,500],['L',276,482],['Z']]),
    { fill: '#f28a2a', ...line(7) });
  add(svgPath([['M',353,482],['C',363,500,366,512,348,514],['C',336,515,322,512,316,500],['L',322,482],['Z']]),
    { fill: '#f28a2a', ...line(7) });
  // staff with bell (sways)
  add(svgPath([['M',440,236],['L',452,540]]), { open: true, group: 'staff', ...line(10, '#7a4e25') });
  add(svgPath([['M',436,226],['L',444,212],['L',452,226],['L',444,236],['Z']]),
    { group: 'staff', fill: '#5b3a1c', ...line(4) });
  add(ellipsePoly(448, 262, 7, 7), { group: 'staff', fill: '#d6ae3a', ...line(4) });
  // body + gloss
  add(svgPath([['M',205,318],['C',160,335,138,380,145,420],['C',152,470,215,497,299,497],
               ['C',383,497,446,470,453,420],['C',460,380,438,335,393,318],['Z']]),
    { fill: 'body', ...line(10) });
  add(ellipsePoly(188, 405, 15, 32, 14), { fill: '#ffffff', alpha: 0.4 });
  // side wings, then gassho prayer wings over them
  add(svgPath([['M',168,352],['C',150,380,152,420,178,440],['C',200,452,222,440,226,418],
               ['C',230,392,205,362,168,352],['Z']]), { fill: 'wing', ...line(10) });
  add(svgPath([['M',430,352],['C',448,380,446,420,420,440],['C',398,452,376,440,372,418],
               ['C',368,392,393,362,430,352],['Z']]), { fill: 'wing', ...line(10) });
  add(svgPath([['M',184,342],['C',194,372,214,398,248,414]]), { open: true, ...line(9) });
  add(svgPath([['M',414,342],['C',404,372,384,398,350,414]]), { open: true, ...line(9) });
  add(svgPath([['M',299,334],['C',288,344,256,366,248,396],['C',240,428,268,450,299,454],
               ['C',330,450,358,428,350,396],['C',342,366,310,344,299,334],['Z']]),
    { fill: 'wing', ...line(10) });
  add(svgPath([['M',299,342],['L',299,450]]), { open: true, ...line(6) });
  // lantern (swings): glow, cord, paper lamp
  add(ellipsePoly(150, 462, 90, 90), { group: 'lantern', fill: 'glow' });
  add(svgPath([['M',176,430],['L',150,430],['L',150,438]]), { open: true, group: 'lantern', ...line(6) });
  add(rectPoly(134, 438, 32, 6), { group: 'lantern', fill: '#3a2a1a' });
  add(svgPath([['M',136,444],['C',126,458,126,476,136,490],['L',164,490],
               ['C',174,476,174,458,164,444],['Z']]),
    { group: 'lantern', fill: '#f7e3b6', ...line(5) });
  add(svgPath([['M',131,458],['L',169,458]]), { open: true, group: 'lantern', ...line(3, '#c27a3e') });
  add(svgPath([['M',129,472],['L',171,472]]), { open: true, group: 'lantern', ...line(3, '#c27a3e') });
  add(rectPoly(134, 490, 32, 6), { group: 'lantern', fill: '#3a2a1a' });
  // head group (tilts, breathes)
  const H = { group: 'head' };
  add(ellipsePoly(299, 222, 122, 118), { ...H, fill: 'head', ...line(10) });
  add(svgPath([['M',276,116],['C',282,98,290,88,298,85],['C',307,90,313,101,318,116],['Z']]),
    { ...H, fill: '#ffd51f' });
  add(svgPath([['M',276,112],['C',282,96,290,88,298,85],['C',307,90,313,101,318,112]]),
    { ...H, open: true, ...line(9) });
  add(ellipsePoly(246, 150, 34, 15, -24), { ...H, fill: '#ffffff', alpha: 0.38 });
  add(svgPath([['M',226,183],['Q',239,171,252,183]]), { ...H, open: true, ...line(6) });
  add(svgPath([['M',344,183],['Q',357,171,370,183]]), { ...H, open: true, ...line(6) });
  // closed eyes; occasionally the pilgrim peeks
  add(svgPath([['M',206,227],['Q',233,249,262,229]]), { ...H, open: true, when: 'shut', ...line(9) });
  add(svgPath([['M',334,229],['Q',363,249,390,227]]), { ...H, open: true, when: 'shut', ...line(9) });
  add(ellipsePoly(234, 228, 13, 17), { ...H, when: 'open', fill: INK });
  add(ellipsePoly(362, 228, 13, 17), { ...H, when: 'open', fill: INK });
  add(ellipsePoly(239, 222, 4.5, 4.5), { ...H, when: 'open', fill: '#ffffff' });
  add(ellipsePoly(367, 222, 4.5, 4.5), { ...H, when: 'open', fill: '#ffffff' });
  // bill: lower, upper, shine
  add(svgPath([['M',258,278],['C',278,286,320,286,340,278],['C',335,298,316,308,299,308],
               ['C',282,308,263,298,258,278],['Z']]), { ...H, fill: '#c8401f', ...line(10) });
  add(svgPath([['M',238,263],['C',248,241,275,239,299,251],['C',323,239,350,241,360,263],
               ['C',362,279,345,291,299,293],['C',253,291,236,279,238,263],['Z']]),
    { ...H, fill: 'bill', ...line(10) });
  add(svgPath([['M',262,258],['C',270,252,282,252,290,257]]),
    { ...H, open: true, ...line(5, '#ffd2a8', 0.85) });
  // snow cap in winter, under the hat brim
  add(svgPath([['M',205,132],['C',222,100,262,84,300,86],['C',340,88,376,104,394,134],
               ['C',372,126,352,132,336,126],['C',318,120,302,130,284,124],
               ['C',262,118,244,128,226,126],['C',216,125,210,128,205,132],['Z']]),
    { ...H, when: 'winter', fill: '#fbfdff', ...line(4, '#b9c6d8') });
  // straw kasa hat + weave
  add(svgPath([['M',150,150],['C',210,120,260,62,299,52],['C',338,62,388,120,448,150],
               ['C',400,168,350,172,299,172],['C',248,172,198,168,150,150],['Z']]),
    { ...H, fill: 'hat', ...line(10) });
  for (const [ex, ey] of [[210,152],[250,166],[299,171],[348,166],[388,152]]) {
    add(svgPath([['M',299,58],['L',ex,ey]]), { ...H, open: true, ...line(4, '#8f6a33', 0.7) });
  }
  add(svgPath([['M',196,158],['C',230,176,368,176,402,158]]),
    { ...H, open: true, ...line(4, '#8f6a33', 0.7) });
  S.forEach((sh, i) => {
    sh.layer = sh.group || (i < 7 ? 'back' : 'body');
  });
  _pilgrimShapes = S;
  return S;
}


// the pilgrim, baked: shapes rasterized once per (eyes, season, golden)
// into layer sprites on a 1.5-unit grid over the svg canvas, then sampled
// bilinearly (premultiplied) each frame — the lantern can swing and the
// staff sway without re-rasterizing paths at 11fps.
const SPRITE = { x0: 45, y0: 35, step: 1.5, w: 344, h: 356 };
const _pilgrimSpriteCache = new Map();
function pilgrimSprites(st) {
  const key = (st.eyes === 'open' ? 4 : 0) | (st.season === 'winter' ? 2 : 0) | (st.golden ? 1 : 0);
  if (_pilgrimSpriteCache.has(key)) return _pilgrimSpriteCache.get(key);
  const layers = {};
  for (const name of ['back', 'staff', 'body', 'lantern', 'head']) {
    layers[name] = new Float32Array(SPRITE.w * SPRITE.h * 4);
  }
  const { x0: SX, y0: SY, step, w: SW, h: SH } = SPRITE;
  for (const sh of pilgrimShapes()) {
    if (sh.when === 'winter' && st.season !== 'winter') continue;
    if (sh.when === 'open' && st.eyes !== 'open') continue;
    if (sh.when === 'shut' && st.eyes === 'open') continue;
    const buf = layers[sh.layer];
    const over = (idx, col, a) => {
      if (a <= 0.003) return;
      const oa = buf[idx + 3];
      const na = a + oa * (1 - a);
      buf[idx] = (col[0] * a + buf[idx] * oa * (1 - a)) / na;
      buf[idx + 1] = (col[1] * a + buf[idx + 1] * oa * (1 - a)) / na;
      buf[idx + 2] = (col[2] * a + buf[idx + 2] * oa * (1 - a)) / na;
      buf[idx + 3] = na;
    };
    const fillCol = (px, py) => {
      let col = PILGRIM_GRADS[sh.fill] ? gradColor(sh.fill, px, py) : hex(sh.fill);
      if (st.golden && (sh.fill === 'body' || sh.fill === 'head' || sh.fill === 'wing')) {
        col = mix(col, hex('#ffd76e'), 0.25);
      }
      return col;
    };

    // fill: scanline spans (even-odd), one row of texels at a time.
    // edge texels get fractional coverage from the span ends, so the
    // silhouette antialiases instead of stair-stepping.
    if (!sh.open && sh.fill) {
      const pts = sh.pts;
      const gy0 = Math.max(0, Math.floor((sh.bbox[1] - SY) / step));
      const gy1 = Math.min(SH - 1, Math.ceil((sh.bbox[3] - SY) / step));
      const baseA = sh.alpha === undefined ? 1 : sh.alpha;
      for (let gy = gy0; gy <= gy1; gy++) {
        const py = SY + gy * step;
        const xs = [];
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > py) !== (yj > py)) xs.push((xj - xi) * (py - yi) / (yj - yi) + xi);
        }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const gx0 = Math.max(0, Math.floor((xs[k] - SX) / step));
          const gx1 = Math.min(SW - 1, Math.ceil((xs[k + 1] - SX) / step));
          for (let gx = gx0; gx <= gx1; gx++) {
            const px = SX + gx * step;
            const idx = (gy * SW + gx) * 4;
            if (sh.fill === 'glow') {
              const d = Math.hypot(px - 150, py - 462) / 90;
              const a = d < 0.4 ? 0.5 : Math.max(0, (1 - d) * 0.55);
              over(idx, mix(hex('#ffb85a'), hex('#ffd98a'), clamp01(1 - d)), a * 0.9);
            } else {
              // coverage: texel center distance to span ends, in texels
              const cov = clamp01(Math.min(px - xs[k], xs[k + 1] - px) / step + 0.5);
              over(idx, fillCol(px, py), baseA * cov);
            }
          }
        }
      }
    }

    // stroke: stamp each segment's distance field into a local grid,
    // then composite where the nearest segment is within the stroke.
    if (sh.strokeW) {
      const half = sh.strokeW / 2;
      const reach = half + step; // antialiasing fringe
      const [bx0, by0, bx1, by1] = sh.bbox;
      const gx0 = Math.max(0, Math.floor((bx0 - SX) / step));
      const gx1 = Math.min(SW - 1, Math.ceil((bx1 - SX) / step));
      const gy0 = Math.max(0, Math.floor((by0 - SY) / step));
      const gy1 = Math.min(SH - 1, Math.ceil((by1 - SY) / step));
      const gw = gx1 - gx0 + 1, gh = gy1 - gy0 + 1;
      const dist = new Float32Array(gw * gh).fill(1e9);
      const pts = sh.pts;
      const nSeg = sh.open ? pts.length - 1 : pts.length;
      for (let i = 0; i < nSeg; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
        const sgx0 = Math.max(gx0, Math.floor((Math.min(ax, bx) - reach - SX) / step));
        const sgx1 = Math.min(gx1, Math.ceil((Math.max(ax, bx) + reach - SX) / step));
        const sgy0 = Math.max(gy0, Math.floor((Math.min(ay, by) - reach - SY) / step));
        const sgy1 = Math.min(gy1, Math.ceil((Math.max(ay, by) + reach - SY) / step));
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy || 1;
        for (let gy = sgy0; gy <= sgy1; gy++) {
          const py = SY + gy * step;
          for (let gx = sgx0; gx <= sgx1; gx++) {
            const px = SX + gx * step;
            let t = ((px - ax) * dx + (py - ay) * dy) / len2;
            t = Math.max(0, Math.min(1, t));
            const ddx = px - (ax + dx * t), ddy = py - (ay + dy * t);
            const d2 = ddx * ddx + ddy * ddy;
            const di = (gy - gy0) * gw + (gx - gx0);
            if (d2 < dist[di]) dist[di] = d2;
          }
        }
      }
      const strokeCol = hex(sh.stroke || INK);
      const sAlpha = sh.strokeAlpha === undefined ? 1 : sh.strokeAlpha;
      for (let gy = gy0; gy <= gy1; gy++) {
        for (let gx = gx0; gx <= gx1; gx++) {
          const d = Math.sqrt(dist[(gy - gy0) * gw + (gx - gx0)]);
          if (d < reach) {
            over((gy * SW + gx) * 4, strokeCol,
              smooth(half + step * 0.8, half - step * 0.8, d) * sAlpha);
          }
        }
      }
    }
  }
  _pilgrimSpriteCache.set(key, layers);
  while (_pilgrimSpriteCache.size > 3) { // each variant is ~10MB of sprites
    _pilgrimSpriteCache.delete(_pilgrimSpriteCache.keys().next().value);
  }
  return layers;
}
function sampleSprite(buf, px, py) {
  const ix = (px - SPRITE.x0) / SPRITE.step;
  const iy = (py - SPRITE.y0) / SPRITE.step;
  if (ix < -1 || iy < -1 || ix > SPRITE.w || iy > SPRITE.h) return null;
  const x0 = Math.floor(ix), y0 = Math.floor(iy);
  const fx = ix - x0, fy = iy - y0;
  let r = 0, g = 0, b = 0, a = 0;
  for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
    const xx = x0 + dx, yy = y0 + dy;
    if (xx < 0 || yy < 0 || xx >= SPRITE.w || yy >= SPRITE.h) continue;
    const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
    if (!w) continue;
    const i = (yy * SPRITE.w + xx) * 4;
    const pa = buf[i + 3];
    r += buf[i] * pa * w; g += buf[i + 1] * pa * w; b += buf[i + 2] * pa * w; a += pa * w;
  }
  if (a <= 0.003) return null;
  return [r / a, g / a, b / a, a];
}

// svg-space bounds of each baked layer, so sampling skips empty layers
const PILGRIM_LAYERS = ['back', 'staff', 'body', 'lantern', 'head'];
const PILGRIM_LAYER_BOX = {
  back: [100, 445, 498, 524], staff: [424, 202, 464, 550],
  body: [128, 308, 470, 507], lantern: [52, 364, 248, 560],
  head: [140, 42, 458, 350],
};

function sampleSpriteNearest(buf, px, py) {
  const gx = Math.round((px - SPRITE.x0) / SPRITE.step);
  const gy = Math.round((py - SPRITE.y0) / SPRITE.step);
  if (gx < 0 || gy < 0 || gx >= SPRITE.w || gy >= SPRITE.h) return null;
  const i = (gy * SPRITE.w + gx) * 4;
  const a = buf[i + 3];
  return a <= 0.003 ? null : [buf[i], buf[i + 1], buf[i + 2], a];
}

function pilgrimPixel(x, y, st) {
  let u = (x - st.cx) / (st.s * Math.max(0.12, Math.abs(st.spinX)));
  let v = (st.waterY - y) / (st.s * (1 - 0.26 * st.squash));
  u /= 1 + 0.2 * st.squash; // squeezed pilgrim bulges, bell and all
  const lean = (st.tilt || 0) * 0.9;
  if (lean) {
    const c = Math.cos(lean), s2 = Math.sin(lean);
    const tu = u * c - v * s2; v = u * s2 + v * c; u = tu;
  }
  const breath = st.breath || 0;
  u /= 1 + 0.008 * breath;
  v /= 1 + 0.012 * breath;
  // local units -> svg grid (center 299, waterline 497, 13.5 units per duck-unit)
  const sx = 299 + u * 13.5;
  const sy = 497 - v * 13.5;
  const t = st.time || 0;
  // sample the baked layer sprites (see pilgrimSprites): back, staff
  // (swaying), body, lantern (swinging), head (tilting) — painter order.
  // subgroup motion is an inverse rotation of the sample point, computed
  // lazily only for layers whose bounds the point is near.
  let out = null;
  const over = (col, a) => {
    if (a <= 0.003) return;
    if (!out) { out = [col[0], col[1], col[2], a]; return; }
    const oa = a + out[3] * (1 - a);
    out = [
      (col[0] * a + out[0] * out[3] * (1 - a)) / oa,
      (col[1] * a + out[1] * out[3] * (1 - a)) / oa,
      (col[2] * a + out[2] * out[3] * (1 - a)) / oa,
      oa,
    ];
  };
  const sprites = pilgrimSprites(st);
  const sample = st.fastSample ? sampleSpriteNearest : sampleSprite;
  for (const layer of PILGRIM_LAYERS) {
    const bb = PILGRIM_LAYER_BOX[layer];
    if (sx < bb[0] - 26 || sx > bb[2] + 26 || sy < bb[1] - 26 || sy > bb[3] + 26) continue;
    let px = sx, py = sy;
    if (layer === 'staff' || layer === 'lantern' || layer === 'head') {
      const [cx, cy, ang] = layer === 'staff' ? [446, 400, Math.sin(t * 1.45) * 0.035]
        : layer === 'lantern' ? [176, 430, Math.sin(t * 1.9 + 0.6) * 0.09]
        : [299, 330, Math.sin(t * 0.42) * 0.02 + (st.eyes === 'open' ? 0.045 : 0)];
      const c = Math.cos(ang), s2 = Math.sin(ang);
      const dx = sx - cx, dy = sy - cy;
      px = cx + dx * c + dy * s2; py = cy - dx * s2 + dy * c;
      if (px < bb[0] || px > bb[2] || py < bb[1] || py > bb[3]) continue;
    }
    const c = sample(sprites[layer], px, py);
    if (c) over(c, c[3]);
  }

  return out;
}

function duckPixel(x, y, st) {
  if (st.style === 'pilgrim') return pilgrimPixel(x, y, st);
  if (st.style === 'chief') return chiefPixel(x, y, st);
  return st.style === 'matte' ? mattePixel(x, y, st) : spiritPixel(x, y, st);
}

// ---------- scene rendering ----------
// st carries duck state + time + scene name + ripples + particles seed.
function renderPixels(W, H, st) {
  const sc = SCENES[st.scene] || SCENES.night;
  const waterY = Math.floor(H * WATER_FRAC);
  const t = st.time;
  const px = new Array(W * H);
  const duckSt = { ...st, waterY: waterY + st.bobPx };
  const reflSt = { ...duckSt, fastSample: true };

  // orb position (sun/moon) + reflection column
  const orbX = duckSt.cx, orbY = H * sc.orbY, orbR = Math.max(3, H * 0.085);
  const clouds = [0, 1, 2].map((i) => ({
    x: ((hash(i, 7) * W + t * (1.2 + i * 0.5)) % (W + 40)) - 20,
    y: H * (0.1 + i * 0.09),
    r: W * (0.1 + hash(i, 3) * 0.07),
  }));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let col;
      if (y < waterY) {
        // sky gradient
        col = mix(hex(sc.sky[0]), hex(sc.sky[1]), Math.pow(y / waterY, 1.25));
        // stars
        if (sc.stars > 0) {
          const hsh = hash(x, y);
          if (hsh > 0.986) {
            const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.3 + hsh * 40));
            col = mix(col, hex('#e8e2cc'), sc.stars * tw * (1 - y / waterY) * (hsh > 0.997 ? 0.95 : 0.45));
          }
        }
        // clouds
        for (const c of clouds) {
          const q = ((x - c.x) ** 2) / (c.r * c.r) + ((y - c.y) ** 2) / ((c.r * 0.32) ** 2);
          if (q < 1) col = mix(col, mix(hex(sc.sky[1]), hex('#8a90a8'), 0.45), (1 - q) * (st.scene === 'night' ? 0.12 : 0.22));
        }
        // layered hills, far range paler with distance haze
        const hillFarY = waterY - 2 - (Math.sin(x * 0.03 + 4.1) * 0.5 + Math.sin(x * 0.011 + 1) * 0.5 + 1) * H * 0.085;
        if (y > hillFarY) col = mix(col, hex(sc.hillFar), smooth(hillFarY, hillFarY + 4, y) * 0.75);
        const hillY = waterY - 2 - (Math.sin(x * 0.045 + 1.7) * 0.5 + Math.sin(x * 0.013) * 0.5 + 1) * H * 0.045;
        if (y > hillY) col = mix(col, hex(sc.hill), smooth(hillY, hillY + 3, y) * 0.92);
        // fog bank drifting along the horizon
        const fogBand = Math.exp(-Math.pow((y - (waterY - H * 0.035)) / (H * 0.05), 2));
        const fogDrift = 0.6 + 0.4 * Math.sin(x * 0.02 + t * 0.11 + Math.sin(x * 0.005 - t * 0.05) * 2);
        col = mix(col, mix(hex(sc.sky[1]), hex('#9aa2b4'), 0.5), fogBand * fogDrift * (sc.fog || 0) * 0.4);
        // rain
        if (sc.rain) {
          const rx = (x + Math.floor(t * 26) + y * 2) % 13;
          if (rx === 0 && hash(x >> 2, y >> 2) > 0.35) col = mix(col, hex('#9fb4bc'), 0.26);
        }
        // shooting star, now and then, at dusk/night
        if ((st.scene === 'night' || st.scene === 'dusk') && (t % 29) < 1.3) {
          const p = (t % 29) / 1.3;
          const sx = W * (0.15 + p * 0.55), sy = H * (0.08 + p * 0.2);
          const along = (x - sx) * 0.94 + (y - sy) * 0.34;
          const perp = Math.abs(-(x - sx) * 0.34 + (y - sy) * 0.94);
          if (along < 0 && along > -W * 0.16 && perp < 1.1) {
            col = mix(col, hex('#e8e2cc'), (1 + along / (W * 0.16)) * 0.7);
          }
        }
        // reeds at the edges, bending in the wind
        const reedZone = x < W * 0.055 || x > W * 0.945;
        if (reedZone && y > waterY - H * 0.24) {
          const sway = Math.sin(t * 1.3 + x * 1.7) * 1.6 + (sc.rain ? Math.sin(t * 4 + x) * 1.4 : 0);
          const rx = x + sway * ((waterY - y) / (H * 0.24));
          if (hash(Math.round(rx), 5) > 0.72 && (Math.round(rx) % 3 === 0)) {
            col = mix(col, hex(st.season === 'autumn' ? '#8a6f3e' : '#2e4a3a'), 0.42);
          }
        }
      } else {
        // water gradient + moving ripple light
        const depth = (y - waterY) / Math.max(1, H - waterY);
        col = mix(hex(sc.water[0]), hex(sc.water[1]), Math.pow(depth, 0.8));
        const wave = Math.sin(x * 0.32 + t * 2.1 + Math.sin(y * 0.9 - t * 1.3) * 1.6)
                   + Math.sin(x * 0.11 - t * 1.2 + y * 0.55);
        if (wave > 1.45) col = mix(col, hex('#d8dcc8'), (wave - 1.45) * 0.22 * (1 - depth));
        // horizontal brush strokes, like pigment dragged across paper
        const brush = hash(Math.floor(y / 2), Math.floor((x + t * 3) / 26));
        col = [col[0] * (0.96 + brush * 0.08), col[1] * (0.96 + brush * 0.08), col[2] * (0.97 + brush * 0.06)];
        // mist lying on the water near the far shore
        col = mix(col, mix(hex(sc.sky[1]), hex('#9aa2b4'), 0.5),
          Math.exp(-depth * 5.5) * (sc.fog || 0) * 0.3 * (0.7 + 0.3 * Math.sin(x * 0.015 - t * 0.09)));
        // orb reflection shimmer
        const shim = Math.exp(-Math.abs(x - orbX + Math.sin(y * 1.3 + t * 2.4) * 2.2) / 3.2);
        col = mix(col, hex(sc.orb), shim * 0.15 * (1 - depth * 0.7));
        // duck reflection (mirrored, wobbled, dimmed)
        const wob = Math.sin(y * 1.15 + t * 2.6) * 1.4;
        const refl = (x > duckSt.cx - duckSt.s * 19 && x < duckSt.cx + duckSt.s * (duckSt.style === 'pilgrim' ? 13 : 19) && y - waterY < duckSt.s * 34)
          ? duckPixel(x + wob, waterY - (y - waterY) * 0.92, reflSt) : null;
        if (refl) col = mix(col, refl, 0.19 * refl[3] * (1 - depth * 0.8));
        // expanding ripple rings
        for (const r of st.ripples) {
          const age = t - r.t0;
          if (age < 0 || age > 3.2) continue;
          const rad = 3 + age * W * 0.055;
          const d = Math.hypot((x - r.x) * 1.0, (y - r.y) * 2.6);
          const ring = Math.exp(-Math.abs(d - rad) * 0.85) * (1 - age / 3.2);
          col = mix(col, hex('#cfd4c2'), ring * 0.3);
        }
        // lily pads + lotus
        for (const pad of st.pads) {
          const q = ((x - pad.x) ** 2) / (pad.r * pad.r) + ((y - pad.y) ** 2) / ((pad.r * 0.34) ** 2);
          if (q < 1 && !(x > pad.x && Math.abs(y - pad.y) < 0.8)) {
            col = mix(hex('#2c4638'), hex('#4a6350'), clamp01(0.5 + (pad.y - y) * 0.2));
            if (pad.lotus) {
              const lq = ((x - pad.x) ** 2) / 9 + ((y - pad.y + 2.4) ** 2) / 5.3;
              if (lq < 1) col = mix(hex('#a86a72'), hex('#d9b8ac'), clamp01((pad.y - y) * 0.3));
            }
          }
        }
      }

      // the halo is the moon: a pale disc directly behind the head, so the
      // duck sits in eclipse. corona breathes; the radiant duck brightens it.
      const headX = duckSt.cx;
      const headY = duckSt.waterY - (duckSt.style === 'chief' ? 19.8 : duckSt.style === 'pilgrim' ? 20.4 : 20.8) * duckSt.s;
      const moonR = duckSt.s * (12.6 + st.haloPulse * 0.35);
      const dMoon = Math.hypot(x - headX, y - headY);
      const corona = Math.exp(-Math.pow(dMoon / (moonR * 1.9), 2) * 1.6)
        * (st.golden ? 0.42 : 0.2) * (0.78 + 0.32 * st.haloPulse);
      if (corona > 0.004) col = mix(col, hex('#e8cf96'), corona);
      if (dMoon < moonR * 1.06) {
        const moonCol = mix(hex(sc.orb), hex('#f2ead2'), 0.5 + 0.16 * hash(x >> 3, y >> 3) + 0.08 * Math.sin(x * 0.05 + y * 0.03));
        const moonA = smooth(moonR * 1.05, moonR * 0.9, dMoon) * (st.golden ? 0.94 : 0.85) * smooth(waterY + 2, waterY - duckSt.s * 2.5, y);
        col = mix(col, moonCol, moonA);
      }

      // rising aura particles around the duck
      // (cheap: seeded points drifting up, wrapping)
      // handled below via st.particles drawn after main pass for speed

      // the duck itself — luminous form dissolving at the edges
      const dc = (x > duckSt.cx - duckSt.s * 19 && x < duckSt.cx + duckSt.s * (duckSt.style === 'pilgrim' ? 13 : 19) && y > duckSt.waterY - duckSt.s * 37 && y < duckSt.waterY + duckSt.s * 4.5)
        ? duckPixel(x, y, duckSt) : null;
      if (dc) col = mix(col, dc, dc[3]);
      // enso rings: concentric, thin, quiet, expanding from the base
      if (y >= waterY - 1) {
        for (let i = 0; i < 3; i++) {
          const phase = (t * 0.14 + i / 3) % 1;
          const rr = duckSt.s * (13.5 + phase * 11);
          const q = Math.hypot((x - duckSt.cx) / rr, (y - waterY - duckSt.s * 0.7) / (rr * 0.3));
          const ring = Math.exp(-Math.pow(Math.abs(q - 1) * rr, 2) / 1.6) * (1 - phase) * 0.26;
          if (ring > 0.004) col = mix(col, hex('#e3d9b8'), ring * (1 - (dc ? dc[3] : 0)));
        }
      }

      px[y * W + x] = col;
    }
  }

  // seasonal weather: petals / leaves / snow drifting down (summer = fireflies, already)
  if (st.season && st.season !== 'summer') {
    const conf = {
      spring: { n: 34, colors: ['#c99aa0', '#d9c2b4', '#b98a92'], speed: 3.2, sway: 5 },
      autumn: { n: 30, colors: ['#b06a34', '#96503a', '#c29a4e'], speed: 4.4, sway: 7 },
      winter: { n: 52, colors: ['#dfe4e2', '#c9d2d4', '#e8eae4'], speed: 2.6, sway: 3 },
    }[st.season];
    if (conf) {
      for (let i = 0; i < conf.n; i++) {
        const fx = (hash(i, 11) * W + Math.sin(t * 0.9 + i * 1.7) * conf.sway + t * 1.1) % W;
        const fy = (hash(i, 13) * H + t * conf.speed * (0.6 + hash(i, 17) * 0.8)) % H;
        const ix = Math.round((fx + W) % W), iy = Math.round(fy);
        if (ix < 0 || ix >= W || iy < 0 || iy >= H) continue;
        const idx = iy * W + ix;
        px[idx] = mix(px[idx], hex(conf.colors[i % conf.colors.length]), st.season === 'winter' ? 0.75 : 0.62);
        if (st.season !== 'winter' && ix + 1 < W) px[idx + 1] = mix(px[idx + 1], hex(conf.colors[i % conf.colors.length]), 0.45);
      }
    }
  }

  // the duckling follower: small, earnest, bobbing in the wake
  if (st.duckling !== false) {
    const dk = {
      ...duckSt,
      cx: duckSt.cx - duckSt.facing * duckSt.s * 19,
      waterY: waterY + Math.sin(t * 1.9 + 1.3) * 1.3,
      s: duckSt.s * 0.38, golden: false, eyes: 'closed',
      squash: 0, spinX: 1, wing: 0, tailWag: Math.sin(t * 5) * 0.8,
      tilt: Math.sin(t * 0.9) * 0.08, fastSample: true,
    };
    const x0 = Math.max(0, Math.floor(dk.cx - dk.s * 20)), x1 = Math.min(W - 1, Math.ceil(dk.cx + dk.s * 20));
    const y0 = Math.max(0, Math.floor(dk.waterY - dk.s * 37)), y1 = Math.min(H - 1, Math.ceil(dk.waterY + dk.s * 4.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = duckPixel(x, y, dk);
      if (c) px[y * W + x] = mix(px[y * W + x], mix(c, hex('#e6d3a0'), 0.25), c[3] * 0.92); // smaller spirit, paler
    }
  }

  // the frog friend: visits the lotus pad now and then, says nothing, wisely
  const frogCycle = t % 47;
  const frogIn = st.frog !== undefined ? st.frog : (frogCycle > 30 && frogCycle < 43 ? Math.min(1, (frogCycle - 30) / 1.5, (43 - frogCycle) / 1.5) : 0);
  if (frogIn > 0.02 && st.pads && st.pads[0]) {
    const pad = st.pads[0];
    const fs2 = Math.max(0.5, duckSt.s * 0.5) * (0.6 + 0.4 * frogIn);
    const fx = pad.x + pad.r * 0.45, fy = pad.y - 1;
    const x0 = Math.max(0, Math.floor(fx - 8 * fs2)), x1 = Math.min(W - 1, Math.ceil(fx + 8 * fs2));
    const y0 = Math.max(0, Math.floor(fy - 10 * fs2)), y1 = Math.min(H - 1, Math.ceil(fy + 2));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = (x - fx) / fs2, v = (fy - y) / fs2;
      const bodyQ = (u * u) / 30 + ((v - 2.2) ** 2) / 8.4;
      const headQ = (u * u) / 17 + ((v - 4.6) ** 2) / 5.8;
      let c = null;
      // a dark mound of a silhouette; the pond does the rest
      if (bodyQ < 1 || headQ < 1) c = (st.style === 'matte' || st.style === 'pilgrim' || st.style === 'chief')
        ? mix(hex('#2c4230'), hex('#4d6b48'), clamp01(0.35 + v * 0.08))
        : mix(hex('#16241f'), hex('#2c4238'), clamp01(0.35 + v * 0.08));
      for (const sgn of [-1, 1]) { // two pale eye-points above the waterline
        const pq = ((u - sgn * 2.3) ** 2) / 0.3 + ((v - 6.4) ** 2) / 0.3;
        if (pq < 1) c = hex('#cfd6ae');
      }
      if (c) px[y * W + x] = mix(px[y * W + x], c, frogIn);
    }
  }

  // pigment grain + vignette: the whole frame is a painting, edges fall off
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const g = (hash(x * 3 + 1, y * 3 + 7) - 0.5) * 0.045;
    const vx = (x / W - 0.5) * 2, vy = (y / H - 0.52) * 2;
    const vig = 1 - Math.max(0, Math.hypot(vx, vy) - 0.72) * 0.34;
    const c = px[i];
    px[i] = [c[0] * vig * (1 + g), c[1] * vig * (1 + g), c[2] * vig * (1 + g * 0.7)];
  }

  // aura particles + fireflies (sparse, drawn over)
  for (const p of st.particles) {
    const pxX = Math.round(p.x), pxY = Math.round(p.y);
    if (pxX < 0 || pxX >= W || pxY < 0 || pxY >= H) continue;
    const i = pxY * W + pxX;
    px[i] = mix(px[i], hex(p.color), p.alpha);
    if (pxX + 1 < W) px[i + 1] = mix(px[i + 1], hex(p.color), p.alpha * 0.4);
  }
  return px;
}

// ---------- pixel -> terminal rows ----------
function quantize256([r, g, b]) {
  const q = (v) => Math.round(clamp01(v / 255) * 5);
  return 16 + 36 * q(r) + 6 * q(g) + q(b);
}

function pixelsToRows(px, W, H, colorMode) {
  const rows = [];
  const shade = ' .:-=+*#%@';
  for (let ry = 0; ry < H / 2; ry++) {
    let line = '';
    let lastFg = null, lastBg = null;
    for (let x = 0; x < W; x++) {
      const top = px[(ry * 2) * W + x];
      const bot = px[(ry * 2 + 1) * W + x];
      if (colorMode === 'none') {
        const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
        const l = (lum(top) + lum(bot)) / 2;
        line += shade[Math.min(shade.length - 1, Math.floor(l * shade.length))];
      } else if (colorMode === '256') {
        const fg = quantize256(top), bg = quantize256(bot);
        if (fg !== lastFg) { line += `${ESC}38;5;${fg}m`; lastFg = fg; }
        if (bg !== lastBg) { line += `${ESC}48;5;${bg}m`; lastBg = bg; }
        line += '▀';
      } else {
        // quantize to steps of 7: near-invisible, merges runs + shrinks diffs
        const q14 = (v) => Math.min(255, Math.round(v / 7) * 7);
        const fg = `${q14(top[0])};${q14(top[1])};${q14(top[2])}`;
        const bg = `${q14(bot[0])};${q14(bot[1])};${q14(bot[2])}`;
        if (fg !== lastFg) { line += `${ESC}38;2;${fg}m`; lastFg = fg; }
        if (bg !== lastBg) { line += `${ESC}48;2;${bg}m`; lastBg = bg; }
        line += '▀';
      }
    }
    rows.push(colorMode === 'none' ? line.replace(/\s+$/, '') : line + `${ESC}0m`);
  }
  return rows;
}

// quadrant blocks: each cell carries a 2x2 subpixel grid (fg/bg two-color
// limit), doubling horizontal resolution over half-blocks at the same cell
// size. fed directly from the 2x supersample grid: each quadrant subpixel
// averages a 1x2 column of supersamples. per cell we pick the fg/bg pair
// (from the four subpixel colors) minimizing squared error.
const QUAD_CHARS = [' ', '▘', '▝', '▀', '▖', '▌', '▞', '▛', '▗', '▚', '▐', '▜', '▄', '▙', '▟', '█'];
function pixelsToQuadrantRows(px2, W2, H2, colorMode) {
  const W = W2 / 2, R = H2 / 4;
  const rows = [];
  const avg2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  for (let ry = 0; ry < R; ry++) {
    let line = '', lastFg = null, lastBg = null;
    for (let x = 0; x < W; x++) {
      const y0 = ry * 4, x0 = x * 2;
      const sub = [
        avg2(px2[y0 * W2 + x0], px2[(y0 + 1) * W2 + x0]),         // TL
        avg2(px2[y0 * W2 + x0 + 1], px2[(y0 + 1) * W2 + x0 + 1]), // TR
        avg2(px2[(y0 + 2) * W2 + x0], px2[(y0 + 3) * W2 + x0]),   // BL
        avg2(px2[(y0 + 2) * W2 + x0 + 1], px2[(y0 + 3) * W2 + x0 + 1]), // BR
      ];
      let best = null;
      for (let fi = 0; fi < 4; fi++) for (let bi = 0; bi < 4; bi++) {
        const fg = sub[fi], bg = sub[bi];
        let err = 0, mask = 0;
        for (let i = 0; i < 4; i++) {
          const c = sub[i];
          const dFg = (c[0]-fg[0])**2 + (c[1]-fg[1])**2 + (c[2]-fg[2])**2;
          const dBg = (c[0]-bg[0])**2 + (c[1]-bg[1])**2 + (c[2]-bg[2])**2;
          if (dFg <= dBg) { err += dFg; mask |= (1 << i); } else err += dBg;
        }
        if (!best || err < best.err) best = { err, mask, fg, bg };
      }
      let { mask, fg, bg } = best;
      if (mask === 0) { mask = 15; fg = bg; }
      if (mask === 15) bg = fg;
      if (colorMode === '256') {
        const f = quantize256(fg), b = quantize256(bg);
        if (f !== lastFg) { line += `${ESC}38;5;${f}m`; lastFg = f; }
        if (b !== lastBg) { line += `${ESC}48;5;${b}m`; lastBg = b; }
      } else {
        const q7 = (v) => Math.min(255, Math.round(v / 7) * 7);
        const f = `${q7(fg[0])};${q7(fg[1])};${q7(fg[2])}`;
        const b = `${q7(bg[0])};${q7(bg[1])};${q7(bg[2])}`;
        if (f !== lastFg) { line += `${ESC}38;2;${f}m`; lastFg = f; }
        if (b !== lastBg) { line += `${ESC}48;2;${b}m`; lastBg = b; }
      }
      line += QUAD_CHARS[mask];
    }
    rows.push(line + `${ESC}0m`);
  }
  return rows;
}

// ---------- speech bubble ----------
function bubbleLines(text, color = true, width = 44) {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  const w = Math.max(...lines.map((l) => l.length));
  const top = '╭' + '─'.repeat(w + 2) + '╮';
  const bottom = '╰' + '─'.repeat(w + 2) + '╯';
  const body = lines.map((l) => '│ ' + l.padEnd(w) + ' │');
  return [top, ...body, bottom].map((l) => paint(color, COLORS.gold, l));
}

// overlay bubble text rows onto scene rows (centered, near top)
function overlayBubble(rows, text, colorMode, W) {
  if (!text) return rows;
  const plain = bubbleLines(text, false, Math.min(46, Math.max(18, W - 8)));
  const bw = Math.max(...plain.map((l) => [...l].length));
  const x0 = Math.max(0, Math.floor((W - bw) / 2));
  const out = rows.slice();
  for (let i = 0; i < plain.length && i + 1 < out.length; i++) {
    const seg = plain[i].padEnd(bw);
    if (colorMode === 'none') {
      const row = out[i + 1].padEnd(W);
      out[i + 1] = row.slice(0, x0) + seg + row.slice(x0 + bw);
    } else {
      // rebuild the row as: spaces to x0 won't keep bg; use cursor addressing instead.
      out[i + 1] = { overlay: seg, x: x0, base: out[i + 1] };
    }
  }
  return out;
}

// ---------- one composed frame (rows of strings / overlay objects) ----------
function composeFrame(opts) {
  const {
    W = 88, rows: R = 24, time = 0, scene = 'night', colorMode = 'true',
    wisdom = null, eyes = 'closed', bobPx = 0, squash = 0, breath = 0,
    tilt = 0, wing = 0, tailWag = 0, facing = 1, spinX = 1, driftX = 0,
    ripples = [], particles = [], haloPulse = 0.5, scale = 1,
    season = null, golden = false, duckling = true, frog = undefined,
    style = 'pilgrim', blocks = 'quadrant',
  } = opts;
  const H = R * 2;
  const SS = 2; // supersampling: render at 2x, average down — soft edges, painterly gradients
  const W2 = W * SS, H2 = H * SS;
  const waterY = Math.floor(H2 * WATER_FRAC);
  // the chief renders large: the icon, crisp, front and center
  const s = Math.max(0.4, Math.min(W2 / 56, H2 / 46)) * scale * (normStyle(style) === 'chief' ? 1.05 : normStyle(style) === 'pilgrim' ? 0.97 : 1);
  const pads = [
    { x: W2 * 0.16, y: waterY + H2 * 0.1, r: Math.max(3, W2 * 0.05), lotus: true },
    { x: W2 * 0.85, y: waterY + H2 * 0.16, r: Math.max(2.5, W2 * 0.04), lotus: false },
    { x: W2 * 0.68, y: waterY + H2 * 0.05, r: Math.max(2, W2 * 0.03), lotus: false },
  ];
  const st = {
    scene, time, bobPx: bobPx * SS, squash, breath, tilt, wing, tailWag, facing, spinX,
    cx: W2 / 2 + driftX * SS, s, eyes, haloPulse,
    ripples: ripples.map((r) => ({ x: r.x * SS, y: r.y * SS, t0: r.t0 })),
    particles: particles.map((pt) => ({ ...pt, x: pt.x * SS, y: pt.y * SS })),
    pads, season: season || seasonForDate(), golden, duckling, frog, style: normStyle(style),
  };
  const px2 = renderPixels(W2, H2, st);
  if (blocks === 'quadrant' && colorMode !== 'none') {
    return overlayBubble(pixelsToQuadrantRows(px2, W2, H2, colorMode), wisdom, colorMode, W);
  }
  const px = new Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = px2[(y * SS) * W2 + x * SS], b = px2[(y * SS) * W2 + x * SS + 1];
    const c = px2[(y * SS + 1) * W2 + x * SS], d = px2[(y * SS + 1) * W2 + x * SS + 1];
    px[y * W + x] = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
  }
  let rows = pixelsToRows(px, W, H, colorMode);
  rows = overlayBubble(rows, wisdom, colorMode, W);
  return rows;
}

// flatten composed rows to a printable string (for static frames)
function rowsToString(rows, colorMode) {
  return rows.map((r) => {
    if (typeof r === 'string') return r;
    // overlay row: print base, then carriage-return + move right + bubble segment
    return r.base + '\r' + (r.x ? `${ESC}${r.x}C` : '') +
      (colorMode === 'none' ? r.overlay : `${ESC}48;2;18;22;38m${ESC}38;2;226;212;178m${r.overlay}${ESC}0m`);
  }).join('\n');
}

function staticDuck({ say = null, color = true, scene = null, big = false, small = false, season = null, golden = false, frog = undefined, style = 'pilgrim', blocks = 'quadrant' } = {}) {
  const W = small ? 60 : big ? 124 : 104;
  const R = small ? 18 : big ? 38 : 30;
  const rows = composeFrame({
    W, rows: R, time: 3.7, scene: scene || sceneForHour(new Date().getHours()),
    colorMode: color ? 'true' : 'none', wisdom: say, eyes: 'closed',
    breath: 0.6, haloPulse: 0.7, season, golden, frog, style,
    ripples: [{ x: W / 2, y: Math.floor(R * 2 * WATER_FRAC) + 2, t0: 2.4 }], blocks,
  });
  return rowsToString(rows, color ? 'true' : 'none');
}

// legacy small frame API (kept for compatibility)
function frame({ wisdom = null, color = true } = {}) {
  return staticDuck({ say: wisdom, color });
}
function duckLines() { return staticDuck({ color: false }).split('\n'); }
function waterLines() { return []; }

// ---------- animation ----------
function animate({
  color = true, seconds = Infinity, sitMinutes = null, out = process.stdout,
  scene = null, big = false, small = false, bell = false,
  season = null, golden = false, watch = false, memory = true, style = 'pilgrim', blocks = 'quadrant',
} = {}) {
  return new Promise((resolve) => {
    const isTTY = Boolean(out.isTTY);
    const colorMode = !color ? 'none'
      : (process.env.COLORTERM === 'truecolor' || process.env.COLORTERM === '24bit' || /kitty|wezterm|alacritty|ghostty|iterm/i.test(process.env.TERM_PROGRAM || '') || /256color|kitty|wezterm|ghostty/.test(process.env.TERM || ''))
        ? 'true' : '256';
    const started = Date.now();
    let done = false;
    let prevRows = null;
    let wisdom = null, wisdomUntil = 0, nextWisdom = started + 5000;
    let squeakUntil = 0, squashT = -9, hopT = -9, spinT = -9, wingT = -9;
    let facing = 1, driftX = 0, driftTarget = 0, driftVel = 0;
    // the duck remembers you
    const mem = memory ? stateLib.load() : { ...stateLib.DEFAULTS };
    let visitNote = null;
    if (memory) {
      const before = stateLib.level(mem).title;
      stateLib.recordVisit(mem);
      if (mem.visits === 1) visitNote = 'oh. a new soul at the pond. squeeze the duck (space). it squeaks.';
      else if (stateLib.level(mem).title !== before) visitNote = `the pond notices: you are now ${stateLib.level(mem).title}.`;
      else if (mem.streakDays >= 7 && mem.visits > 7) visitNote = `${mem.streakDays} days at the pond. the duck is quietly proud.`;
      stateLib.save(mem);
    }
    let goldenDuck = golden || (mem.goldenUnlocked && Math.random() < 1 / 7);
    const seasonName = season && SEASONS.includes(season) ? season : seasonForDate();
    let feedT = -9, pebble = null, crumb = null, goldenMinuteShown = false;
    const konamiSeq = ['up','up','down','down','left','right','left','right','b','a'];
    let konamiAt = 0;
    const saveMem = () => { if (memory) stateLib.save(mem); };
    const sayFor = (text, ms = 7000) => { wisdom = text; wisdomUntil = Date.now() + ms; nextWisdom = Date.now() + ms + 12000; };
    // --watch: celebrate git commits in the current directory
    let lastHeadMtime = 0;
    const headPath = path.join(process.cwd(), '.git', 'logs', 'HEAD');
    const pollGit = () => {
      if (!watch) return;
      try {
        const m = fs.statSync(headPath).mtimeMs;
        if (lastHeadMtime && m > lastHeadMtime) {
          mem.commitsCelebrated += 1; saveMem();
          hopT = Date.now(); spinT = Date.now();
          sayFor('a commit! the pond ripples with progress. ship it and sit a moment.');
          if (bell) out.write('\x07');
        }
        lastHeadMtime = m;
      } catch { /* no git here; the duck watches the water instead */ }
    };
    if (watch) { pollGit(); }
    const gitTimer = watch ? setInterval(pollGit, 2000) : null;
    let ripples = [], lastRipple = 0;
    let sit = sitMinutes ? { total: sitMinutes * 60, start: started } : null;
    let sceneName = scene && SCENES[scene] ? scene : sceneForHour(new Date().getHours());
    const particles = Array.from({ length: 26 }, (_, i) => ({
      seed: i, speed: 0.5 + hash(i, 1) * 0.9, sway: hash(i, 2) * 6.28,
    }));

    const size = () => {
      const cols = out.columns || 88;
      const rows = out.rows || 28;
      const capW = small ? 64 : big ? 148 : 124;
      const W = Math.max(36, Math.min(cols, capW));
      const R = Math.max(12, Math.min(rows - 2, small ? 20 : big ? 44 : 38));
      return { W, R };
    };

    const cleanup = (finalText) => {
      if (done) return;
      done = true;
      clearInterval(timer);
      if (gitTimer) clearInterval(gitTimer);
      if (sit) { mem.sitMinutes += Math.min(sit.total, (Date.now() - sit.start) / 1000) / 60; }
      saveMem();
      if (isTTY) {
        out.write(`${ESC}?1006l${ESC}?1000l`); // mouse off
        out.write(`${ESC}?25h${ESC}?1049l`); // cursor + leave alt screen
        if (process.stdin.isTTY && process.stdin.setRawMode) process.stdin.setRawMode(false);
        process.stdin.pause();
      }
      process.removeListener('SIGINT', onSigint);
      if (out.removeListener) out.removeListener('resize', onResize);
      if (finalText) out.write(finalText + '\n');
      resolve();
    };
    const onSigint = () => cleanup();
    const onResize = () => { prevRows = null; if (isTTY) out.write(`${ESC}2J`); };
    process.on('SIGINT', onSigint);
    if (out.on) out.on('resize', onResize);

    const squeeze = (now) => {
      squashT = now; squeakUntil = now + 1400;
      mem.squeezes += 1;
      if (mem.squeezes === 7) sayFor('7 squeezes. the duck sees inward, clearly.');
      else if (mem.squeezes === 77) sayFor('77 squeezes. chief energy, quietly.');
      else if (mem.squeezes === 777) { mem.goldenUnlocked = true; goldenDuck = true; sayFor('777 squeezes. the duck begins to radiate. it was you all along.'); }
      if (mem.squeezes % 7 === 0) saveMem();
      const { W, R } = size();
      ripples.push({ x: W / 2 + driftX, y: Math.floor(R * 2 * WATER_FRAC) + 2, t0: (now - started) / 1000 });
      if (bell) out.write('\x07');
    };

    if (isTTY) {
      out.write(`${ESC}?1049h${ESC}?25l${ESC}2J`); // alt screen, hide cursor
      out.write(`${ESC}?1000h${ESC}?1006h`); // mouse clicks (squeeze the duck)
      if (process.stdin.isTTY && process.stdin.setRawMode) {
        process.stdin.setRawMode(true);
        process.stdin.resume();
        process.stdin.on('data', (buf) => {
          const k = buf.toString();
          const now = Date.now();
          const mouse = k.match(/^\x1b\[<(\d+);(\d+);(\d+)([Mm])/);
          if (mouse) { if (mouse[4] === 'M') squeeze(now); return; }
          const arrow = { '\x1b[A': 'up', '\x1b[B': 'down', '\x1b[C': 'right', '\x1b[D': 'left' }[k];
          const konamiKey = arrow || (k === 'b' || k === 'B' ? 'b' : k === 'a' || k === 'A' ? 'a' : null);
          if (konamiKey) {
            konamiAt = konamiKey === konamiSeq[konamiAt] ? konamiAt + 1 : (konamiKey === konamiSeq[0] ? 1 : 0);
            if (konamiAt === konamiSeq.length) {
              konamiAt = 0; goldenDuck = true; spinT = now; hopT = now;
              sayFor('↑↑↓↓←→←→ba. 777. the radiance was inside the code all along.');
            }
          }
          if (k === 'q' || k === 'Q' || k === '\x03') return cleanup();
          if (k === ' ') squeeze(now);
          else if (k === 'w' || k === 'W') { wisdom = randomWisdom(Math.random, wisdomCtx()); wisdomUntil = now + 8000; nextWisdom = now + 21000; mem.wisdomHeard += 1; }
          else if (k === 's' || k === 'S') {
            if (sit) { mem.sitMinutes += Math.min(sit.total, (now - sit.start) / 1000) / 60; sit = null; saveMem(); }
            else sit = { total: 7 * 60, start: now };
          }
          else if (k === 'f' || k === 'F') { spinT = now; hopT = now; mem.spins += 1; }
          else if (k === 'e' || k === 'E') {
            feedT = now; mem.feeds += 1;
            const { W } = size();
            crumb = { x0: W / 2 + driftX + facing * W * 0.22, t0: now };
            sayFor(['a crumb! the duck accepts your offering.', 'nom. enlightenment tastes like bread.', 'fed. the duck would share, but duckling already ate.'][mem.feeds % 3], 4500);
          }
          else if (k === 'p' || k === 'P') {
            mem.pebbles += 1;
            const { W, R } = size();
            pebble = { x0: W * 0.06, x1: W / 2 + driftX + facing * W * 0.2, y: Math.floor(R * 2 * WATER_FRAC) + 3, t0: now };
          }
          else if (k === 't' || k === 'T') {
            sceneName = SCENE_ORDER[(SCENE_ORDER.indexOf(sceneName) + 1) % SCENE_ORDER.length];
          } else if (k === '\x1b[C') { driftTarget = Math.min(driftTarget + 7, (size().W / 2) - 18); facing = 1; }
          else if (k === '\x1b[D') { driftTarget = Math.max(driftTarget - 7, -(size().W / 2) + 18); facing = -1; }
          else if (k === '\x1b[A') hopT = now;
          else if (k === '\x1b[B') { squashT = now; } // duck dips, respectfully
          else if (k === '\x1b') cleanup();
        });
      }
    }

    const wisdomCtx = () => {
      const d = new Date();
      return { scene: sceneName, season: seasonName,
        goldenMinute: (d.getHours() === 7 || d.getHours() === 19) && d.getMinutes() === 7 };
    };
    if (visitNote) { wisdom = visitNote; wisdomUntil = started + 9000; nextWisdom = started + 22000; }

    const draw = () => {
      const now = Date.now();
      const t = (now - started) / 1000;
      if (t >= seconds) return cleanup();
      const { W, R } = size();
      const H = R * 2;
      const waterY = Math.floor(H * WATER_FRAC);

      // wisdom lifecycle
      if (!wisdom && now >= nextWisdom) { wisdom = randomWisdom(Math.random, wisdomCtx()); wisdomUntil = now + 8000; mem.wisdomHeard += 1; }
      if (wisdom && now > wisdomUntil) { wisdom = null; nextWisdom = now + 13000; }
      const bubble = now < squeakUntil ? 'squeak.' : wisdom;
      if (!goldenMinuteShown && wisdomCtx().goldenMinute) {
        goldenMinuteShown = true; goldenDuck = true;
        sayFor('7:07. the golden minute. the duck radiates, briefly, on purpose.', 9000);
      }

      // life: breath, bob, blink, tilt, wing, tail, rare spin/hop
      const breathPhase = Math.sin(t * (Math.PI / 2.6)); // ~5.2s breath
      const bobPx = Math.sin(t * 1.45) * (sceneName === 'storm' ? 2.2 : 1.15)
        - Math.max(0, 1 - (now - hopT) / 650) * Math.sin(Math.min(1, (now - hopT) / 650) * Math.PI) * 7;
      const cycle = t % 11;
      const eyes = (cycle > 8.6 && cycle < 9.7) ? 'open' : 'closed';
      let tilt = Math.sin(t * 0.42) * 0.055 + (eyes === 'open' ? 0.09 : 0);
      const feedAge = (now - feedT) / 1000;
      if (feedAge < 1.6) tilt += Math.sin(Math.min(1, feedAge / 1.6) * Math.PI * 3) * 0.16 * (1 - feedAge / 1.6); // pecking
      if (pebble && now - pebble.t0 < 900) tilt += 0.12; // watching the pebble arc
      const wingCycle = t % 23;
      const wing = wingCycle > 19 && wingCycle < 21.4
        ? Math.sin(((wingCycle - 19) / 2.4) * Math.PI) : 0;
      const tailWag = Math.sin(t * 2.3) * (0.35 + (now < squeakUntil ? 1.2 : 0));
      const squashAge = (now - squashT) / 1000;
      const squash = squashAge < 0.9 ? Math.sin(squashAge / 0.9 * Math.PI) * (1 - squashAge * 0.5) : 0;
      // spin: manual (f) or rare ambient every ~50s
      if (Math.floor(t) % 53 === 52 && now - spinT > 4000) { spinT = now; hopT = now; }
      const spinAge = (now - spinT) / 1000;
      let spinX = 1;
      if (spinAge < 0.9) {
        const p = spinAge / 0.9;
        spinX = Math.cos(p * Math.PI);
        if (p >= 0.5 && facing === (spinT % 2 === 0 ? 1 : -1)) { /* flip once below */ }
        if (p >= 0.5 && !draw._flipped) { facing = -facing; draw._flipped = true; }
        if (p < 0.5) draw._flipped = false;
      }
      // swim physics: spring + momentum, wake ripples trail behind
      driftVel += (driftTarget - driftX) * 0.012;
      driftVel *= 0.86;
      driftX += driftVel;
      if (Math.abs(driftVel) > 0.14 && t - lastRipple > 0.42) {
        lastRipple = t;
        ripples.push({ x: W / 2 + driftX - Math.sign(driftVel) * W * 0.09, y: waterY + 2, t0: t });
      }
      if (t - lastRipple > 2.8) { // idle ripples from the bobbing
        lastRipple = t;
        ripples.push({ x: W / 2 + driftX, y: waterY + 2, t0: t });
      }
      ripples = ripples.filter((r) => t - r.t0 < 3.4);

      // aura particles rise around the duck; fireflies wander at night/dusk
      const sc = SCENES[sceneName];
      const pdraw = particles.map((p) => {
        const life = ((t * p.speed * 0.14 + p.seed * 0.37) % 1);
        const ang = p.sway + t * 0.35;
        const rad = W * 0.16 * (0.55 + life * 0.7);
        return {
          x: W / 2 + driftX + Math.cos(ang) * rad,
          y: waterY - life * H * 0.52,
          color: sc.fireflies && p.seed % 2 ? '#d9c27a' : '#c9a95e',
          alpha: Math.sin(life * Math.PI) * (sc.fireflies ? 0.7 : 0.3),
        };
      });

      // pebble arc + landing ripples; crumb + light motes when fed
      if (pebble) {
        const age = (now - pebble.t0) / 900;
        if (age >= 1) {
          const px1 = pebble.x1, py = pebble.y;
          ripples.push({ x: px1, y: py, t0: t });
          setTimeout(() => ripples.push({ x: px1, y: py, t0: (Date.now() - started) / 1000 }), 260);
          pebble = null;
        } else {
          pdraw.push({ x: pebble.x0 + (pebble.x1 - pebble.x0) * age,
            y: pebble.y - Math.sin(age * Math.PI) * H * 0.3, color: '#9aa4a8', alpha: 0.85 });
        }
      }
      if (crumb && feedAge < 1.6) {
        pdraw.push({ x: crumb.x0, y: waterY + 1 - Math.sin(Math.min(1, feedAge) * Math.PI) * 3, color: '#c9a95e', alpha: 0.85 });
        for (let i = 0; i < 5; i++) {
          pdraw.push({ x: W / 2 + driftX + Math.sin(i * 2.4 + t * 3) * 6,
            y: waterY - H * 0.24 - feedAge * 9 - i * 2.2, color: '#e3c88f', alpha: Math.max(0, 0.65 - feedAge * 0.4) });
        }
      }

      const rows = composeFrame({
        W, rows: R, time: t, scene: sceneName, colorMode, wisdom: bubble,
        eyes, bobPx, squash, breath: breathPhase, tilt, wing, tailWag,
        facing, spinX, driftX, ripples, particles: pdraw,
        haloPulse: 0.5 + 0.5 * breathPhase,
        season: seasonName, golden: goldenDuck, style, blocks,
      });

      // footer
      let footer;
      if (sit) {
        const elapsed = (now - sit.start) / 1000;
        const left = Math.max(0, sit.total - elapsed);
        if (left <= 0) {
          mem.sitMinutes += sit.total / 60; sit = null; saveMem();
          return cleanup(staticDuck({ say: 'the sit is complete. carry the pond with you. ⚇', color, scene: sceneName, season: seasonName, golden: goldenDuck, style, blocks }));
        }
        const mm = String(Math.floor(left / 60)).padStart(2, '0');
        const ss = String(Math.floor(left % 60)).padStart(2, '0');
        const breathWord = breathPhase > 0 ? 'breathe in…' : 'breathe out…';
        footer = `  ⚇ sitting ${mm}:${ss}   ${breathWord}   (s to stand · q to leave)`;
      } else {
        footer = `  ⚇ ${stateLib.level(mem).title} · ${sc.label} · ${seasonName}${style !== 'pilgrim' ? ' · ' + style : ''}   space squeeze · e feed · p pebble · w wisdom · s sit · q leave`;
      }
      footer = footer.slice(0, Math.max(10, W - 1));
      const all = rows.concat([paint(color, COLORS.dim, footer)]);

      if (!isTTY) { out.write(rowsToString(all, colorMode) + '\n'); return; }

      // diff render: only repaint changed rows
      let buf = '';
      for (let i = 0; i < all.length; i++) {
        const cur = typeof all[i] === 'string' ? all[i] : JSON.stringify(all[i]);
        const prev = prevRows && (typeof prevRows[i] === 'string' ? prevRows[i] : JSON.stringify(prevRows[i]));
        if (cur === prev) continue;
        buf += `${ESC}${i + 1};1H`;
        if (typeof all[i] === 'string') buf += all[i] + `${ESC}K`;
        else {
          buf += all[i].base + `${ESC}${i + 1};${all[i].x + 1}H` +
            (colorMode === 'none' ? all[i].overlay
              : `${ESC}48;2;18;22;38m${ESC}38;2;226;212;178m${all[i].overlay}${ESC}0m`);
        }
      }
      if (buf) out.write(buf);
      prevRows = all;
    };

    draw();
    const timer = setInterval(draw, 90); // ~11fps, still near-zero cpu
  });
}

module.exports = {
  frame, staticDuck, animate, duckLines, bubbleLines, COLORS,
  composeFrame, rowsToString, SCENES, sceneForHour, renderPixels,
  SEASONS, seasonForDate, STYLES,
};
