#!/usr/bin/env node
/**
 * mcp-server.js — CoinMarketCap MCP server over stdio (JSON-RPC 2.0).
 *
 * Pure Node stdlib, zero dependencies. Speaks the MCP protocol by hand:
 *   initialize, notifications/initialized, ping, tools/list, tools/call.
 *
 * Run:
 *   MOCK=true node src/mcp-server.js              # sample data, no key
 *   CMC_LIVE_HELPER=true node src/mcp-server.js  # live data via the secure
 *                                                 # cmc.py helper (key never
 *                                                 # touches Node)
 *   CMC_API_KEY=... node src/mcp-server.js        # live data, own key
 *
 * MCP client config (e.g. Claude Desktop / any MCP host):
 *   { "mcpServers": { "cmc": {
 *       "command": "node",
 *       "args": ["/absolute/path/to/cmc-build/src/mcp-server.js"],
 *       "env": { "MOCK": "true" } } } }
 * For live data replace "env" with { "CMC_API_KEY": "your-key" }.
 *
 * The API key is never written to stdout/stderr. Only JSON-RPC goes to
 * stdout; human-readable logs go to stderr.
 */
'use strict';

const { TOOLS, callTool, createProvider } = require('./tools');

const SERVER_INFO = { name: 'cmc-mcp-agent', version: '0.1.0' };
const PROTOCOL_VERSION = '2024-11-05';

const provider = createProvider();
process.stderr.write(`[cmc-mcp-agent] mode=${provider.mode} via=${provider.via}\n`);
if (provider.mode === 'mock') {
  process.stderr.write('[cmc-mcp-agent] Mock data: sample values, not live prices.\n');
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function result(id, resultObj) {
  send({ jsonrpc: '2.0', id, result: resultObj });
}

function error(id, code, message) {
  send({ jsonrpc: '2.0', id, error: { code, message } });
}

function toolsListResult() {
  return {
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: `${t.description} [CMC endpoint: ${t.endpoint}; plan: ${t.plan}]`,
      inputSchema: t.inputSchema,
    })),
  };
}

async function handleToolsCall(id, params) {
  const name = params?.name;
  const args = params?.arguments ?? {};
  try {
    const data = await callTool(provider, name, args);
    result(id, {
      content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      isError: false,
    });
  } catch (err) {
    result(id, {
      content: [{ type: 'text', text: `Error calling ${name}: ${err.message}` }],
      isError: true,
    });
  }
}

async function handleMessage(msg) {
  const { id, method, params } = msg;
  if (typeof id === 'undefined' && method?.startsWith('notifications/')) return; // notification, no reply
  switch (method) {
    case 'initialize':
      result(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });
      break;
    case 'ping':
      result(id, {});
      break;
    case 'tools/list':
      result(id, toolsListResult());
      break;
    case 'tools/call':
      await handleToolsCall(id, params);
      break;
    default:
      error(id, -32601, `Method not found: ${method}`);
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      process.stderr.write('[cmc-mcp-agent] Ignoring invalid JSON line on stdin.\n');
      continue;
    }
    handleMessage(msg).catch((err) => {
      process.stderr.write(`[cmc-mcp-agent] Handler error: ${err.message}\n`);
      if (typeof msg.id !== 'undefined') error(msg.id, -32603, err.message);
    });
  }
});
