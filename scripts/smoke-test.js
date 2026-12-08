#!/usr/bin/env node
/**
 * smoke-test.js — End-to-end smoke test in MOCK mode (no API key).
 *
 * Starts the HTTP bridge on a test port, calls every tool once via HTTP,
 * exercises the MCP server over stdio (initialize + tools/list + one
 * tools/call), then shuts everything down. Exit 0 = all tools responded.
 *
 * Run:  node scripts/smoke-test.js        (or: npm run smoke)
 */
'use strict';

const { spawn } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORT = 8799;
const BASE = `http://localhost:${PORT}`;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForHealth(tries = 30) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('HTTP bridge did not come up');
}

async function callTool(name, args) {
  const res = await fetch(`${BASE}/api/tools/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status} ${body.error || ''}`);
  return body;
}

function mcpSmoke() {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [path.join(ROOT, 'src', 'mcp-server.js')], {
      env: { ...process.env, MOCK: 'true' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let out = '';
    let stderr = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', reject);
    const send = (msg) => child.stdin.write(JSON.stringify(msg) + '\n');
    send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'smoke', version: '0.1.0' } } });
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    send({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_fear_greed', arguments: {} } });
    setTimeout(() => {
      child.kill();
      const lines = out.trim().split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      const byId = Object.fromEntries(lines.map((m) => [m.id, m]));
      resolve({ lines, byId, stderr });
    }, 1500);
  });
}

(async () => {
  const results = [];
  const bridge = spawn('node', [path.join(ROOT, 'src', 'http-bridge.js')], {
    env: { ...process.env, MOCK: 'true', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const health = await waitForHealth();
    results.push(['health', health.mode === 'mock' && health.status === 'ok', JSON.stringify(health)]);

    const cases = [
      ['get_top_cryptos', { limit: 3 }],
      ['get_quotes', { symbol: 'BTC,ETH' }],
      ['get_global_metrics', {}],
      ['get_fear_greed', {}],
      ['get_trending', { limit: 3 }],
    ];
    for (const [name, args] of cases) {
      try {
        const body = await callTool(name, args);
        const ok = body && body.data && body.data.status && body.data.status.error_code === 0;
        const summary = name === 'get_top_cryptos'
          ? `top=${body.data.data[0].symbol} $${body.data.data[0].quote.USD.price}`
          : name === 'get_quotes'
            ? `BTC=$${body.data.data.BTC[0].quote.USD.price}`
            : name === 'get_global_metrics'
              ? `total_mcap=$${body.data.data.quote.USD.total_market_cap}`
              : name === 'get_fear_greed'
                ? `value=${body.data.data.value} (${body.data.data.value_classification})`
                : `trending[0]=${body.data.data[0].symbol}`;
        results.push([`http:${name}`, !!ok, summary]);
      } catch (err) {
        results.push([`http:${name}`, false, err.message]);
      }
    }

    const mcp = await mcpSmoke();
    results.push(['mcp:initialize', !!mcp.byId[1]?.result?.serverInfo, JSON.stringify(mcp.byId[1]?.result?.serverInfo || {})]);
    results.push(['mcp:tools/list', Array.isArray(mcp.byId[2]?.result?.tools) && mcp.byId[2].result.tools.length === 5,
      `tools=${(mcp.byId[2]?.result?.tools || []).map((t) => t.name).join(',')}`]);
    const callText = mcp.byId[3]?.result?.content?.[0]?.text || '';
    results.push(['mcp:tools/call get_fear_greed', callText.includes('"value": 62'), callText.slice(0, 120).replace(/\n/g, ' ')]);
  } finally {
    bridge.kill();
  }

  console.log('=== CMC MCP Agent smoke test (MOCK mode) ===');
  let failed = 0;
  for (const [name, ok, detail] of results) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  — ${detail}`);
    if (!ok) failed++;
  }
  console.log(failed === 0 ? `ALL ${results.length} CHECKS PASSED` : `${failed} CHECK(S) FAILED`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((err) => {
  console.error('SMOKE TEST ERROR:', err.message);
  bridge.kill();
  process.exit(1);
});
