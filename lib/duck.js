'use strict';

// chief rubber duck — a meditating duck rendered in truecolor half-blocks.
// zero dependencies. the duck is drawn procedurally (ellipses + light),
// so it can breathe, blink, tilt, stretch, spin, and be squeezed.

const { randomWisdom } = require('./wisdom');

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
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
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
  dawn:  { sky: ['#2b3a67', '#f2a65a'], water: ['#e8906f', '#33506e'], hill: '#3a4a6b', orb: '#ffd98a', orbY: 0.52, stars: 0.35, fireflies: 0, rain: 0, label: 'dawn' },
  pond:  { sky: ['#7ec8e3', '#dff3e4'], water: ['#5fb8a6', '#1f6f78'], hill: '#4e8d6b', orb: '#fff3b0', orbY: 0.16, stars: 0, fireflies: 0, rain: 0, label: 'pond' },
  dusk:  { sky: ['#3d2c5e', '#e56b6f'], water: ['#b95c74', '#2c355e'], hill: '#37294f', orb: '#ffb37a', orbY: 0.55, stars: 0.25, fireflies: 0.4, rain: 0, label: 'dusk' },
  night: { sky: ['#0b1026', '#1d2b4f'], water: ['#274b6d', '#0d1b33'], hill: '#141f38', orb: '#f4f1de', orbY: 0.18, stars: 1, fireflies: 1, rain: 0, label: 'night' },
  storm: { sky: ['#3a4452', '#6b7a86'], water: ['#4d6b73', '#22383f'], hill: '#2e3a42', orb: '#cfd8dc', orbY: 0.2, stars: 0, fireflies: 0, rain: 1, label: 'storm' },
};
const SCENE_ORDER = ['dawn', 'pond', 'dusk', 'night', 'storm'];

function sceneForHour(h) {
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'pond';
  if (h >= 17 && h < 20) return 'dusk';
  return 'night';
}

// ---------- the duck, procedurally ----------
// returns [r,g,b] if pixel (x,y) is duck, else null.
// st: {cx, waterY, s (scale), facing, squash, breath, tilt, wing, tailWag, eyes, spinX}
function duckPixel(x, y, st) {
  const f = st.facing;
  // local coords: origin at waterline under duck center, +u toward beak, +v up.
  // spinX compresses horizontally mid-spin; squash flattens vertically.
  let u = ((x - st.cx) * f) / (st.s * Math.max(0.12, Math.abs(st.spinX)));
  let v = (st.waterY - y) / (st.s * (1 - 0.28 * st.squash));
  u /= 1 + 0.22 * st.squash; // squeezed duck bulges sideways
  const breath = 1 + 0.018 * st.breath;

  const ellipse = (cu, cv, ru, rv, rot = 0) => {
    let du = u - cu, dv = v - cv;
    if (rot) { const c = Math.cos(rot), s2 = Math.sin(rot); const tu = du * c - dv * s2; dv = du * s2 + dv * c; du = tu; }
    return (du * du) / (ru * ru) + (dv * dv) / (rv * rv); // <1 inside
  };

  // head group tilts around the neck
  const tilt = st.tilt;
  const hu = 7.5, hv = 13.5; // head center (untilted)
  const rotPt = (pu, pv) => {
    const du = pu - 4.5, dv = pv - 9;
    return [4.5 + du * Math.cos(tilt) - dv * Math.sin(tilt), 9 + du * Math.sin(tilt) + dv * Math.cos(tilt)];
  };
  const [hcu, hcv] = rotPt(hu, hv);

  // shapes (normalized ellipse values)
  const body = ellipse(-1, 4.2, 13.5 * breath, 7.6 * breath);
  const chest = ellipse(5.5, 6.5, 8 * breath, 7 * breath);
  const head = ellipse(hcu, hcv, 6.4, 6.1);
  // tail: swept triangle at the back, wiggles
  const tailTipU = -15.5, tailTipV = 10.5 + st.tailWag * 1.6;
  let tail = 9;
  if (u < -6 && u > -16.2 && v > 3) {
    const t = clamp01((-u - 6) / 9.5);
    const centerV = 5.5 + (tailTipV - 5.5) * t;
    const half = 3.4 * (1 - t) + 0.4;
    tail = Math.abs(v - centerV) < half ? 0.5 : 9;
  }
  const silhouette = Math.min(body, chest, head, tail);
  if (silhouette >= 1) return null;

  // light: from upper-left (in duck space, upper-back), warm gradient
  const light = clamp01(0.72 - u * 0.016 + v * 0.02);
  let col = mix(hex('#e8890c'), hex('#ffd23e'), light);
  col = mix(col, hex('#fff3a6'), Math.pow(light, 3) * 0.55); // sunny highlight
  // soft outline where the silhouette thins
  const edge = smooth(0.86, 1.0, silhouette);
  col = mix(col, hex('#c96a00'), edge * 0.45);
  // belly shadow near the water
  col = mix(col, hex('#d97b06'), smooth(3.2, 0.2, v) * 0.35);

  // wing: folded ellipse on the flank; stretches up occasionally
  const wingLift = st.wing; // 0 folded, 1 stretched
  const wing = ellipse(-2.5 - wingLift * 2, 5.6 + wingLift * 3.4, 7.2, 3.6 - wingLift * 0.8, -0.32 - wingLift * 0.55);
  if (wing < 1 && body < 1.05) {
    const wc = mix(hex('#f5a623'), hex('#ffcf4d'), clamp01(0.8 - u * 0.02 + v * 0.03));
    col = mix(col, wc, 0.75);
    col = mix(col, hex('#c96a00'), smooth(0.78, 1.0, wing) * 0.55); // wing edge line
    // feather arcs: two soft contour lines inside the wing
    if ((wing > 0.34 && wing < 0.44) || (wing > 0.66 && wing < 0.75)) {
      col = mix(col, hex('#d97b06'), 0.28);
    }
  }

  // beak: two orange lobes, smiling
  const [bku, bkv] = rotPt(13.6, 12.4);
  const beakTop = ellipse(bku, bkv + 0.55, 3.9, 1.75, tilt);
  const beakBot = ellipse(bku - 0.5, bkv - 1.15, 3.1, 1.25, tilt);
  if (beakTop < 1 || beakBot < 1) {
    const bq = Math.min(beakTop, beakBot);
    col = mix(hex('#ff9e2c'), hex('#ff7b1c'), clamp01(0.5 + (bkv - v) * 0.18));
    col = mix(col, hex('#d95d00'), smooth(0.8, 1.0, bq) * 0.5);
    if (Math.abs(v - (bkv - 0.35)) < 0.22 && u > bku - 3.4) col = mix(col, hex('#b34a00'), 0.55); // smile line
    if (ellipse(bku + 0.8, bkv + 1.15, 0.55, 0.4, tilt) < 1) col = mix(col, hex('#c25400'), 0.6); // nostril
    return col;
  }

  // cheek blush
  const [chu, chv] = rotPt(10.6, 10.4);
  const cheek = ellipse(chu, chv, 2.1, 1.5, tilt);
  if (cheek < 1) col = mix(col, hex('#ffb347'), (1 - cheek) * 0.4);

  // eye: closed = serene curve, open = dark bead with shine, blink = line
  const [eu, ev] = rotPt(9.8, 15.2);
  if (st.eyes === 'open') {
    if (ellipse(eu, ev, 0.85, 1.05, tilt) < 1) {
      col = hex('#26221c');
      if (ellipse(eu + 0.3, ev + 0.42, 0.3, 0.36, tilt) < 1) col = hex('#ffffff');
    }
  } else {
    // gentle downward arc
    const du = u - eu, dv = v - ev;
    const arc = Math.abs(Math.sqrt(du * du + (dv + 1.1) * (dv + 1.1)) - 1.55);
    if (Math.abs(du) < 1.5 && dv < 0.5 && arc < 0.34) col = mix(col, hex('#8a4d00'), 0.8);
  }
  return col;
}

// ---------- scene rendering ----------
// st carries duck state + time + scene name + ripples + particles seed.
function renderPixels(W, H, st) {
  const sc = SCENES[st.scene] || SCENES.night;
  const waterY = Math.floor(H * 0.7);
  const t = st.time;
  const px = new Array(W * H);
  const duckSt = { ...st, waterY: waterY + st.bobPx };

  // orb position (sun/moon) + reflection column
  const orbX = W * 0.78, orbY = H * sc.orbY, orbR = Math.max(3, H * 0.085);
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
          if (hsh > 0.992) {
            const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.7 + hsh * 40));
            col = mix(col, hex('#ffffff'), sc.stars * tw * (1 - y / waterY));
          }
        }
        // orb + glow (crescent at night)
        const dOrb = Math.hypot(x - orbX, y - orbY);
        if (dOrb < orbR * 4.2) col = mix(col, hex(sc.orb), 0.16 * Math.exp(-dOrb / (orbR * 1.5)));
        if (dOrb < orbR) {
          const bite = st.scene === 'night' ? Math.hypot(x - (orbX + orbR * 0.42), y - orbY + orbR * 0.2) : 99;
          if (bite > orbR * 0.92) col = mix(hex(sc.orb), hex('#ffffff'), 0.25);
        }
        // clouds
        for (const c of clouds) {
          const q = ((x - c.x) ** 2) / (c.r * c.r) + ((y - c.y) ** 2) / ((c.r * 0.32) ** 2);
          if (q < 1) col = mix(col, hex('#ffffff'), (1 - q) * (st.scene === 'night' ? 0.1 : 0.34));
        }
        // distant hills
        const hillY = waterY - 2 - (Math.sin(x * 0.045 + 1.7) * 0.5 + Math.sin(x * 0.013) * 0.5 + 1) * H * 0.045;
        if (y > hillY) col = mix(col, hex(sc.hill), smooth(hillY, hillY + 3, y) * 0.9);
        // rain
        if (sc.rain) {
          const rx = (x + Math.floor(t * 26) + y * 2) % 13;
          if (rx === 0 && hash(x >> 2, y >> 2) > 0.35) col = mix(col, hex('#cfe4ec'), 0.34);
        }
      } else {
        // water gradient + moving ripple light
        const depth = (y - waterY) / Math.max(1, H - waterY);
        col = mix(hex(sc.water[0]), hex(sc.water[1]), Math.pow(depth, 0.8));
        const wave = Math.sin(x * 0.32 + t * 2.1 + Math.sin(y * 0.9 - t * 1.3) * 1.6)
                   + Math.sin(x * 0.11 - t * 1.2 + y * 0.55);
        if (wave > 1.45) col = mix(col, hex('#ffffff'), (wave - 1.45) * 0.32 * (1 - depth));
        // orb reflection shimmer
        const shim = Math.exp(-Math.abs(x - orbX + Math.sin(y * 1.3 + t * 2.4) * 2.2) / 3.2);
        col = mix(col, hex(sc.orb), shim * 0.34 * (1 - depth * 0.7));
        // duck reflection (mirrored, wobbled, dimmed)
        const wob = Math.sin(y * 1.15 + t * 2.6) * 1.4;
        const refl = duckPixel(x + wob, waterY - (y - waterY) * 0.92, duckSt);
        if (refl) col = mix(col, refl, 0.46 * (1 - depth * 0.7));
        // expanding ripple rings
        for (const r of st.ripples) {
          const age = t - r.t0;
          if (age < 0 || age > 3.2) continue;
          const rad = 3 + age * W * 0.055;
          const d = Math.hypot((x - r.x) * 1.0, (y - r.y) * 2.6);
          const ring = Math.exp(-Math.abs(d - rad) * 0.85) * (1 - age / 3.2);
          col = mix(col, hex('#ffffff'), ring * 0.4);
        }
        // lily pads + lotus
        for (const pad of st.pads) {
          const q = ((x - pad.x) ** 2) / (pad.r * pad.r) + ((y - pad.y) ** 2) / ((pad.r * 0.34) ** 2);
          if (q < 1 && !(x > pad.x && Math.abs(y - pad.y) < 0.8)) {
            col = mix(hex('#2e7d4f'), hex('#57a773'), clamp01(0.5 + (pad.y - y) * 0.2));
            if (pad.lotus) {
              const lq = ((x - pad.x) ** 2) / 9 + ((y - pad.y + 2.4) ** 2) / 5.3;
              if (lq < 1) col = mix(hex('#f7a8b8'), hex('#fde2e4'), clamp01((pad.y - y) * 0.3));
            }
          }
        }
      }

      // meditation halo behind the head (breathing-synced pulse)
      const headX = duckSt.cx + 7.5 * duckSt.s * duckSt.facing;
      const headY = duckSt.waterY - 13.5 * duckSt.s;
      const haloR = duckSt.s * (10.5 + st.haloPulse * 1.1);
      const dHalo = Math.abs(Math.hypot(x - headX, y - headY) - haloR);
      if (dHalo < 2.6) col = mix(col, hex('#ffd97a'), Math.exp(-dHalo * 0.9) * (0.24 + 0.2 * st.haloPulse));

      // rising aura particles around the duck
      // (cheap: seeded points drifting up, wrapping)
      // handled below via st.particles drawn after main pass for speed

      // the duck itself
      const dc = duckPixel(x, y, duckSt);
      if (dc) col = dc;

      px[y * W + x] = col;
    }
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
        // quantize to steps of 14: invisible, but merges runs + shrinks diffs
        const q14 = (v) => Math.min(255, Math.round(v / 14) * 14);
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
  } = opts;
  const H = R * 2;
  const waterY = Math.floor(H * 0.7);
  const s = Math.max(0.4, Math.min(W / 66, H / 42)) * scale;
  const pads = [
    { x: W * 0.16, y: waterY + H * 0.1, r: Math.max(3, W * 0.05), lotus: true },
    { x: W * 0.85, y: waterY + H * 0.16, r: Math.max(2.5, W * 0.04), lotus: false },
    { x: W * 0.68, y: waterY + H * 0.05, r: Math.max(2, W * 0.03), lotus: false },
  ];
  const st = {
    scene, time, bobPx, squash, breath, tilt, wing, tailWag, facing, spinX,
    cx: W / 2 + driftX, s, eyes, ripples, particles, pads, haloPulse,
  };
  const px = renderPixels(W, H, st);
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
      (colorMode === 'none' ? r.overlay : `${ESC}48;2;24;28;48m${ESC}38;2;255;217;122m${r.overlay}${ESC}0m`);
  }).join('\n');
}

function staticDuck({ say = null, color = true, scene = null, big = false, small = false } = {}) {
  const W = small ? 60 : big ? 104 : 84;
  const R = small ? 18 : big ? 30 : 24;
  const rows = composeFrame({
    W, rows: R, time: 3.7, scene: scene || sceneForHour(new Date().getHours()),
    colorMode: color ? 'true' : 'none', wisdom: say, eyes: 'closed',
    breath: 0.6, haloPulse: 0.7,
    ripples: [{ x: W / 2, y: Math.floor(R * 2 * 0.7) + 2, t0: 2.4 }],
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
    let facing = 1, driftX = 0, driftTarget = 0;
    let ripples = [], lastRipple = 0;
    let sit = sitMinutes ? { total: sitMinutes * 60, start: started } : null;
    let sceneName = scene && SCENES[scene] ? scene : sceneForHour(new Date().getHours());
    const particles = Array.from({ length: 26 }, (_, i) => ({
      seed: i, speed: 0.5 + hash(i, 1) * 0.9, sway: hash(i, 2) * 6.28,
    }));

    const size = () => {
      const cols = out.columns || 88;
      const rows = out.rows || 28;
      const capW = small ? 64 : big ? 128 : 104;
      const W = Math.max(36, Math.min(cols, capW));
      const R = Math.max(12, Math.min(rows - 2, small ? 20 : big ? 36 : 30));
      return { W, R };
    };

    const cleanup = (finalText) => {
      if (done) return;
      done = true;
      clearInterval(timer);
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
      const { W, R } = size();
      ripples.push({ x: W / 2 + driftX, y: Math.floor(R * 2 * 0.7) + 2, t0: (now - started) / 1000 });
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
          if (k === 'q' || k === 'Q' || k === '\x03') return cleanup();
          if (k === ' ') squeeze(now);
          else if (k === 'w' || k === 'W') { wisdom = randomWisdom(); wisdomUntil = now + 8000; nextWisdom = now + 21000; }
          else if (k === 's' || k === 'S') sit = sit ? null : { total: 7 * 60, start: now };
          else if (k === 'f' || k === 'F') { spinT = now; hopT = now; }
          else if (k === 't' || k === 'T') {
            sceneName = SCENE_ORDER[(SCENE_ORDER.indexOf(sceneName) + 1) % SCENE_ORDER.length];
          } else if (k === '\x1b[C') driftTarget = Math.min(driftTarget + 6, (size().W / 2) - 18);
          else if (k === '\x1b[D') driftTarget = Math.max(driftTarget - 6, -(size().W / 2) + 18);
          else if (k === '\x1b[A') hopT = now;
          else if (k === '\x1b') cleanup();
        });
      }
    }

    const draw = () => {
      const now = Date.now();
      const t = (now - started) / 1000;
      if (t >= seconds) return cleanup();
      const { W, R } = size();
      const H = R * 2;
      const waterY = Math.floor(H * 0.7);

      // wisdom lifecycle
      if (!wisdom && now >= nextWisdom) { wisdom = randomWisdom(); wisdomUntil = now + 8000; }
      if (wisdom && now > wisdomUntil) { wisdom = null; nextWisdom = now + 13000; }
      const bubble = now < squeakUntil ? 'squeak.' : wisdom;

      // life: breath, bob, blink, tilt, wing, tail, rare spin/hop
      const breathPhase = Math.sin(t * (Math.PI / 2.6)); // ~5.2s breath
      const bobPx = Math.sin(t * 1.45) * (sceneName === 'storm' ? 2.2 : 1.15)
        - Math.max(0, 1 - (now - hopT) / 650) * Math.sin(Math.min(1, (now - hopT) / 650) * Math.PI) * 7;
      const cycle = t % 11;
      const eyes = (cycle > 8.6 && cycle < 9.7) ? 'open' : 'closed';
      const tilt = Math.sin(t * 0.42) * 0.055 + (eyes === 'open' ? 0.09 : 0);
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
      driftX += (driftTarget - driftX) * 0.045;
      if (Math.abs(driftTarget - driftX) > 0.4 && t - lastRipple > 0.5) {
        lastRipple = t;
        ripples.push({ x: W / 2 + driftX, y: waterY + 2, t0: t });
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
          color: sc.fireflies && p.seed % 2 ? '#ffe98a' : '#ffd97a',
          alpha: Math.sin(life * Math.PI) * (sc.fireflies ? 0.85 : 0.4),
        };
      });

      const rows = composeFrame({
        W, rows: R, time: t, scene: sceneName, colorMode, wisdom: bubble,
        eyes, bobPx, squash, breath: breathPhase, tilt, wing, tailWag,
        facing, spinX, driftX, ripples, particles: pdraw,
        haloPulse: 0.5 + 0.5 * breathPhase,
      });

      // footer
      let footer;
      if (sit) {
        const elapsed = (now - sit.start) / 1000;
        const left = Math.max(0, sit.total - elapsed);
        if (left <= 0) {
          return cleanup(staticDuck({ say: 'the sit is complete. carry the pond with you. ⚇', color, scene: sceneName }));
        }
        const mm = String(Math.floor(left / 60)).padStart(2, '0');
        const ss = String(Math.floor(left % 60)).padStart(2, '0');
        const breathWord = breathPhase > 0 ? 'breathe in…' : 'breathe out…';
        footer = `  ⚇ sitting ${mm}:${ss}   ${breathWord}   (s to stand · q to leave)`;
      } else {
        footer = `  ⚇ chief rubber duck · ${sc.label}   space squeeze · w wisdom · s sit · f spin · t scene · ←→ swim · q leave`;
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
              : `${ESC}48;2;24;28;48m${ESC}38;2;255;217;122m${all[i].overlay}${ESC}0m`);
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
};
