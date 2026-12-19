'use strict';

// the duck remembers you. tiny json state in ~/.chiefrubberduck/state.json
// (override the directory with CHIEFRUBBERDUCK_HOME — tests do).
// zero dependencies, best-effort: if the pond can't be written, the duck
// simply forgets, serenely. nothing here ever crashes the bobbing.

const fs = require('fs');
const os = require('os');
const path = require('path');

function stateDir() {
  return process.env.CHIEFRUBBERDUCK_HOME || path.join(os.homedir(), '.chiefrubberduck');
}
function statePath() { return path.join(stateDir(), 'state.json'); }

const DEFAULTS = {
  visits: 0, squeezes: 0, spins: 0, feeds: 0, pebbles: 0,
  wisdomHeard: 0, sitMinutes: 0, commitsCelebrated: 0,
  firstSeen: null, lastSeen: null, streakDays: 0, lastVisitDay: null,
  goldenUnlocked: false,
};

function load() {
  try {
    const raw = fs.readFileSync(statePath(), 'utf8');
    const parsed = JSON.parse(raw);
    delete parsed.hat; // accessories are gone; old state files load clean
    return { ...DEFAULTS, ...parsed };
  } catch { return { ...DEFAULTS }; }
}

function save(state) {
  try {
    fs.mkdirSync(stateDir(), { recursive: true });
    const tmp = statePath() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
    fs.renameSync(tmp, statePath());
    return true;
  } catch { return false; }
}

// enlightenment: points from everything you and the duck have done together.
function points(s) {
  return Math.floor(
    s.visits * 7 + s.squeezes + s.spins * 2 + s.feeds * 3 + s.pebbles +
    s.wisdomHeard * 2 + s.sitMinutes * 7 + s.commitsCelebrated * 3 +
    s.streakDays * 7,
  );
}

const LEVELS = [
  { at: 0, title: 'duckling' },
  { at: 77, title: 'bobber' },
  { at: 277, title: 'floater' },
  { at: 777, title: 'pond sage' },
  { at: 1777, title: 'swan-in-training' },
  { at: 3777, title: 'chief' },
];

function level(s) {
  const p = points(s);
  let cur = LEVELS[0], next = null;
  for (let i = 0; i < LEVELS.length; i++) {
    if (p >= LEVELS[i].at) { cur = LEVELS[i]; next = LEVELS[i + 1] || null; }
  }
  return { points: p, title: cur.title, nextAt: next ? next.at : null, nextTitle: next ? next.title : null };
}

// record a visit; returns {state, isNewDay, milestone} — caller shows bubbles.
function recordVisit(state, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const isNewDay = state.lastVisitDay !== day;
  if (isNewDay) {
    state.streakDays = state.lastVisitDay === yesterday ? state.streakDays + 1 : 1;
    state.lastVisitDay = day;
  }
  state.visits += 1;
  if (!state.firstSeen) state.firstSeen = now.toISOString();
  state.lastSeen = now.toISOString();
  return { state, isNewDay };
}

function statsText(state) {
  const lv = level(state);
  const lines = [
    '⚇ chief rubber duck — the pond remembers',
    '',
    `  enlightenment   ${lv.title} (${lv.points} points${lv.nextAt ? `, ${lv.nextAt - lv.points} to ${lv.nextTitle}` : ', the summit'})`,
    `  visits          ${state.visits}${state.streakDays > 1 ? `  (streak: ${state.streakDays} days)` : ''}`,
    `  squeezes        ${state.squeezes}`,
    `  spins           ${state.spins}`,
    `  crumbs fed      ${state.feeds}`,
    `  pebbles thrown  ${state.pebbles}`,
    `  wisdom heard    ${state.wisdomHeard}`,
    `  minutes sat     ${Math.round(state.sitMinutes * 10) / 10}`,
    `  commits cheered ${state.commitsCelebrated}`,
    `  radiance        ${state.goldenUnlocked ? 'unlocked — try --golden' : 'not yet. 777 squeezes, or so the pond whispers'}`,
  ];
  if (state.firstSeen) lines.push(`  first bob       ${state.firstSeen.slice(0, 10)}`);
  lines.push('', `  state lives at ${statePath()} — delete it and the duck forgets, forgivingly.`);
  return lines.join('\n');
}

module.exports = {
  load, save, points, level, LEVELS,
  recordVisit, statsText, stateDir, statePath, DEFAULTS,
};
