'use strict';
// zero-dependency tests. run: npm test
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

// isolate state before requiring state-touching modules
process.env.CHIEFRUBBERDUCK_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'duck-test-'));

const { composeFrame, staticDuck, seasonForDate, SEASONS, STYLES } = require('../lib/duck');
const { WISDOM, CONTEXT, randomWisdom, reflect } = require('../lib/wisdom');
const st = require('../lib/state');
const { callTool } = require('../lib/mcp');

let n = 0;
const ok = (cond, msg) => { assert(cond, msg); n++; };

// wisdom pool grew + context works
ok(WISDOM.length >= 55, 'wisdom pool expanded');
ok(CONTEXT.night.length >= 3 && CONTEXT.winter.length >= 2, 'context pools exist');
ok(typeof randomWisdom(Math.random, { scene: 'night', season: 'winter' }) === 'string', 'context wisdom');
ok(reflect('my code is broken').includes('my code is broken'), 'reflect mirrors');

// seasons
ok(SEASONS.includes(seasonForDate(new Date(2026, 0, 15))), 'winter date');
assert.strictEqual(seasonForDate(new Date(2026, 0, 15)), 'winter');
assert.strictEqual(seasonForDate(new Date(2026, 3, 15)), 'spring');
assert.strictEqual(seasonForDate(new Date(2026, 6, 15)), 'summer');
assert.strictEqual(seasonForDate(new Date(2026, 9, 15)), 'autumn');
n += 4;

// every season x scene renders without crashing, all color modes;
// golden/radiant state renders too
for (const season of SEASONS) {
  for (const scene of ['dawn', 'pond', 'dusk', 'night', 'storm']) {
    for (const golden of [false, true]) {
      const rows = composeFrame({ W: 72, rows: 20, time: 35, scene, season, golden, frog: 1, colorMode: 'true' });
      ok(rows.length === 20, `frame ${season}/${scene}/golden=${golden}`);
    }
  }
}
for (const colorMode of ['none', '256', 'true']) {
  const rows = composeFrame({ W: 60, rows: 16, time: 2, scene: 'night', season: 'winter', colorMode });
  ok(rows.length === 16, `colorMode ${colorMode}`);
}
// all styles render every scene; unknown style falls back to pilgrim
ok(STYLES[0] === 'pilgrim' && STYLES.includes('chief') && STYLES.includes('spirit') && STYLES.includes('matte'), 'styles listed, pilgrim first');
// pilgrim is the default: the animated SVG henro, not the still icon
{
  const base = { W: 72, rows: 20, time: 3, scene: 'night', season: 'winter', colorMode: 'true' };
  assert.deepStrictEqual(composeFrame(base), composeFrame({ ...base, style: 'pilgrim' }));
  assert.notDeepStrictEqual(composeFrame(base), composeFrame({ ...base, style: 'chief' }));
  assert.notDeepStrictEqual(composeFrame(base), composeFrame({ ...base, style: 'spirit' }));
  n += 3;
  ok(staticDuck({ color: true, scene: 'night' }).includes('38;2;'), 'pilgrim static frame is truecolor');
  // pilgrim peeks: open eyes differ from closed; lantern swings over time
  assert.notDeepStrictEqual(
    composeFrame({ ...base, eyes: 'open' }), composeFrame({ ...base, eyes: 'closed' }));
  assert.notDeepStrictEqual(
    composeFrame({ ...base, time: 3 }), composeFrame({ ...base, time: 3.8 }));
  n += 2;
}
for (const style of STYLES) {
  for (const scene of ['dawn', 'pond', 'dusk', 'night', 'storm']) {
    const rows = composeFrame({ W: 72, rows: 20, time: 35, scene, style, season: 'summer', golden: scene === 'night', frog: 1, colorMode: 'true' });
    ok(rows.length === 20, `frame ${style}/${scene}`);
  }
  ok(staticDuck({ color: false, style, season: 'winter', scene: 'night' }).length > 100, `static ${style}`);
}
ok(composeFrame({ W: 60, rows: 16, time: 2, scene: 'night', style: 'bogus', colorMode: 'none' }).length === 16, 'bogus style falls back to pilgrim');
// quadrant blocks are the default glyph set; half-blocks opt out cleanly
{
  const quad = composeFrame({ W: 72, rows: 20, time: 3, scene: 'night', colorMode: 'true' }).join('');
  const half = composeFrame({ W: 72, rows: 20, time: 3, scene: 'night', colorMode: 'true', blocks: 'half' }).join('');
  ok(/[▘▝▖▗▚▞]/.test(quad), 'quadrant glyphs render by default');
  ok(half.includes('▀') && !/[▘▝▖▗▚▞]/.test(half), 'half-blocks contain no quadrant glyphs');
  ok(composeFrame({ W: 60, rows: 16, time: 2, scene: 'night', colorMode: '256', blocks: 'quadrant' }).length === 16, 'quadrant in 256 color');
  ok(composeFrame({ W: 60, rows: 16, time: 2, scene: 'night', colorMode: 'none', blocks: 'quadrant' }).length === 16, 'quadrant ignored without color');
}
// tiny terminal does not crash
ok(composeFrame({ W: 36, rows: 12, time: 1, scene: 'pond', season: 'autumn', colorMode: 'none' }).length === 12, 'tiny frame');
ok(staticDuck({ color: false, season: 'spring', scene: 'dawn' }).length > 100, 'static duck');

// state: save/load round-trip, levels, streaks
const s = { ...st.DEFAULTS };
st.recordVisit(s, new Date(2026, 11, 18));
st.recordVisit(s, new Date(2026, 11, 19));
assert.strictEqual(s.visits, 2); assert.strictEqual(s.streakDays, 2); n += 2;
s.squeezes = 77; s.sitMinutes = 7;
ok(!('hat' in st.DEFAULTS) && !st.HATS && !st.hatUnlocked, 'no accessories in state');
ok(st.level(s).points > 0 && st.level(s).title, 'level computes');
assert.strictEqual(st.level({ ...st.DEFAULTS }).title, 'duckling'); n++;
ok(st.save(s), 'state saves');
const loaded = st.load();
assert.strictEqual(loaded.squeezes, 77); n++;
// an old state file with a hat field loads clean, field dropped
fs.writeFileSync(st.statePath(), JSON.stringify({ ...s, hat: 'crown' }));
const legacy = st.load();
assert.strictEqual(legacy.squeezes, 77); ok(!('hat' in legacy), 'legacy hat field dropped');
ok(!st.statsText(legacy).includes('hat'), 'stats mention no hats');
ok(st.statsText(loaded).includes('enlightenment'), 'stats text');

// mcp tools still answer
ok(typeof callTool('duck_wisdom') === 'string', 'mcp wisdom');
ok(callTool('duck_reflect', { question: 'why' }).includes('why'), 'mcp reflect');
ok(callTool('duck_sit', { minutes: 7 }).includes('7'), 'mcp sit');

console.log(`⚇ ${n} checks passed. the duck is pleased.`);
