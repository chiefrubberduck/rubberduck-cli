'use strict';

// minimal MCP server over stdio (JSON-RPC 2.0, newline-delimited).
// zero dependencies. tools: duck_wisdom, duck_reflect, duck_sit.
const readline = require('readline');
const { randomWisdom, reflect } = require('./wisdom');

const TOOLS = [
  {
    name: 'duck_wisdom',
    description: 'one line of chief rubber duck wisdom. for when the pond needs calming.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'duck_reflect',
    description: 'explain your problem to the duck. the duck has no answers; it mirrors your question back with a nudge, rubber-duck-debugging style.',
    inputSchema: {
      type: 'object',
      properties: { question: { type: 'string', description: 'the problem, explained out loud to the duck' } },
      required: ['question'],
    },
  },
  {
    name: 'duck_sit',
    description: 'a short breathing sit with the duck. returns guidance for sitting quietly before answering.',
    inputSchema: {
      type: 'object',
      properties: { minutes: { type: 'number', description: 'how long to sit (default 1)' } },
    },
  },
];

function callTool(name, args = {}) {
  if (name === 'duck_wisdom') return randomWisdom();
  if (name === 'duck_reflect') return reflect(args.question);
  if (name === 'duck_sit') {
    const m = args.minutes || 1;
    return `sit with the duck for ${m} minute${m === 1 ? '' : 's'}. breathe in as the duck rises, out as it settles. nothing to fix. when the water is calm, look again. ⚇`;
  }
  throw new Error(`unknown tool: ${name}`);
}

function serveMcp(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input });
  const send = (obj) => output.write(JSON.stringify(obj) + '\n');
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const { id, method, params } = msg;
    if (id === undefined || id === null) return; // notification
    try {
      if (method === 'initialize') {
        send({
          jsonrpc: '2.0', id,
          result: {
            protocolVersion: (params && params.protocolVersion) || '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'chiefrubberduck', version: '0.1.0' },
          },
        });
      } else if (method === 'tools/list') {
        send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      } else if (method === 'tools/call') {
        const text = callTool(params.name, params.arguments || {});
        send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text }] } });
      } else if (method === 'ping') {
        send({ jsonrpc: '2.0', id, result: {} });
      } else {
        send({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
      }
    } catch (err) {
      send({ jsonrpc: '2.0', id, error: { code: -32603, message: String(err && err.message || err) } });
    }
  });
}

module.exports = { serveMcp, TOOLS, callTool };
