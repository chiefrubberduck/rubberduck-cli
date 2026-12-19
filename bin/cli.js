#!/usr/bin/env node
'use strict';

process.stdout.on('error', (err) => { if (err.code === 'EPIPE') process.exit(0); throw err; });

const { staticDuck, animate } = require('../lib/duck');
const { randomWisdom } = require('../lib/wisdom');
const { serveMcp } = require('../lib/mcp');

const HELP = `chief rubber duck — a meditating duck for your terminal

usage:
  npx chiefrubberduck              the duck bobs beside you (q to leave)
  npx chiefrubberduck --wisdom     one line of duck wisdom, then it floats away
  npx chiefrubberduck --say "…"    the duck says your words back to you
  npx chiefrubberduck --sit [min]  a breathing sit with the duck (default 7)
  npx chiefrubberduck --statusline one line for your harness status bar
  npx chiefrubberduck --mcp        run as an MCP server (stdio) for your harness

flags:
  --scene NAME  dawn | pond | dusk | night | storm (default: follows your clock)
  --big         a grander duck    --small   a pocket duck
  --bell        audible squeak when squeezed (default: silent, merciful)
  --no-color    plain duck, no ansi colors (also respects NO_COLOR)
  --seconds N   bob for N seconds, then leave (for demos/tests)
  -h, --help    this

keys while bobbing:
  space / click  squeeze the duck (it squeaks)
  w wisdom · s sit · f spin · t scene · ←→ swim · ↑ hop · q leave

the duck is a playful take on spirituality: like the swan that glides on
water, flies, and walks on land, it ferries souls across the ocean of maya.
also it debugs code. explain your problem to the duck.
`;

function main(argv) {
  const args = argv.slice(2);
  const color = !args.includes('--no-color') && !process.env.NO_COLOR && process.stdout.isTTY !== false;
  const has = (f) => args.includes(f);
  const valueAfter = (f) => {
    const i = args.indexOf(f);
    return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : null;
  };

  if (has('-h') || has('--help')) { process.stdout.write(HELP); return; }
  if (has('--mcp')) { serveMcp(); return; }
  if (has('--wisdom')) { process.stdout.write('⚇ ' + randomWisdom() + '\n'); return; }
  if (has('--statusline')) {
    // consume stdin (harness session JSON) without requiring it
    process.stdin.resume();
    process.stdin.on('data', () => {});
    const line = randomWisdom();
    process.stdout.write(`🦆 ${line.length > 72 ? line.slice(0, 71) + '…' : line}\n`);
    setTimeout(() => process.exit(0), 10);
    return;
  }
  if (has('--say')) {
    const text = valueAfter('--say') || randomWisdom();
    process.stdout.write(staticDuck({ say: text, color, scene: valueAfter('--scene'), big: has('--big'), small: has('--small') }) + '\n');
    return;
  }

  const sit = has('--sit');
  const sitMinutes = sit ? (parseFloat(valueAfter('--sit')) || 7) : null;
  const seconds = valueAfter('--seconds') ? parseFloat(valueAfter('--seconds')) : Infinity;

  if (!process.stdout.isTTY && seconds === Infinity && !sit) {
    // piped: print one calm frame and leave, never hang a script
    process.stdout.write(staticDuck({ say: randomWisdom(), color: false, scene: valueAfter('--scene') }) + '\n');
    return;
  }
  animate({ color, seconds: sit ? Math.min(seconds, sitMinutes * 60 + 2) : seconds, sitMinutes, scene: valueAfter('--scene'), big: has('--big'), small: has('--small'), bell: has('--bell') });
}

main(process.argv);
