#!/usr/bin/env node
'use strict';
// Render the four-scene sheet + a close-up as PPMs, by parsing the actual
// terminal output (truecolor quadrant rows) back into subpixels — so the
// images show exactly what the terminal draws, no more, no less.
// Then upscale smoothly to PNG, e.g.:
//   node scripts/render-sheet.js
//   python3 -c "from PIL import Image; [Image.open(f'/tmp/{n}.ppm').resize((Image.open(f'/tmp/{n}.ppm').width*4, Image.open(f'/tmp/{n}.ppm').height*4), Image.LANCZOS).save(f'assets/{n}.png') for n in ('pilgrim-duck-clean','pilgrim-duck-closeup')]"
const fs = require('fs');
const { composeFrame } = require('../lib/duck');

const QUAD = { ' ': 0, '▘': 1, '▝': 2, '▀': 3, '▖': 4, '▌': 5, '▞': 6, '▛': 7,
               '▗': 8, '▚': 9, '▐': 10, '▜': 11, '▄': 12, '▙': 13, '▟': 14, '█': 15 };

function framePixels(opts) {
  const rows = composeFrame({ ...opts, colorMode: 'true', wisdom: null, blocks: 'quadrant' });
  const W = opts.W * 2, H = opts.rows * 2, px = new Uint8Array(W * H * 3);
  rows.forEach((row, ry) => {
    let fg = [0, 0, 0], bg = [0, 0, 0], x = 0;
    const re = /\x1b\[([0-9;]*)m|([▀▘▝▖▌▞▛▗▚▐▜▄▙▟█ ])/g;
    let m;
    while ((m = re.exec(row))) {
      if (m[2] !== undefined) {
        const mask = QUAD[m[2]];
        for (const [dx, dy, bit] of [[0, 0, 1], [1, 0, 2], [0, 1, 4], [1, 1, 8]]) {
          px.set(mask & bit ? fg : bg, ((ry * 2 + dy) * W + x * 2 + dx) * 3);
        }
        x++;
      } else {
        const p = m[1].split(';').map(Number);
        if (p[0] === 38 && p[1] === 2) fg = p.slice(2, 5);
        if (p[0] === 48 && p[1] === 2) bg = p.slice(2, 5);
      }
    }
  });
  return { px, W, H };
}

function writePPM(file, panels, cols) {
  const pw = panels[0].W, ph = panels[0].H;
  const W = pw * cols, H = ph * Math.ceil(panels.length / cols);
  const out = Buffer.alloc(W * H * 3);
  panels.forEach((p, i) => {
    const ox = (i % cols) * pw, oy = Math.floor(i / cols) * ph;
    for (let y = 0; y < ph; y++) {
      out.set(p.px.subarray(y * pw * 3, (y + 1) * pw * 3), ((oy + y) * W + ox) * 3);
    }
  });
  fs.writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), out]));
  console.log('wrote', file, `${W}x${H} native subpixels`);
}

const base = { time: 3.7, style: 'pilgrim', frog: 1, haloPulse: 0.7, breath: 0.6, eyes: 'closed' };
const scenes = [
  ['dawn', 'spring'], ['pond', 'summer'],
  ['dusk', 'autumn'], ['night', 'winter'],
];
// sheet at the default canvas size (124x38 cells)
writePPM('/tmp/pilgrim-duck-clean.ppm',
  scenes.map(([scene, season], i) =>
    framePixels({ ...base, W: 124, rows: 38, scene, season, golden: i === 3 })), 2);
// close-up at --big size (148x44 cells), night
writePPM('/tmp/pilgrim-duck-closeup.ppm',
  [framePixels({ ...base, W: 148, rows: 44, scene: 'night', season: 'winter' })], 1);
