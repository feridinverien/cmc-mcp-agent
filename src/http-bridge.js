#!/usr/bin/env node
/**
 * http-bridge.js — HTTP bridge for the CoinMarketCap MCP tools + demo host.
 *
 * Pure Node stdlib (http, fs, path), zero dependencies.
 * Serves the demo page at / and exposes the same 5 tools over HTTP so the
 * demo (and any HTTP client) can call them without an MCP host:
 *
 *   GET  /health                  -> { status, mode, tools }
 *   GET  /api/tools               -> tool list with endpoint + plan
 *   POST /api/tools/:name         -> { tool, endpoint, mode, data }  (JSON body = args)
 *   GET  /                       -> demo/index.html
 *
 * Run:
 *   MOCK=true node src/http-bridge.js            # sample data, no key (port 8787)
 *   CMC_LIVE_HELPER=true node src/http-bridge.js # live data via the secure
 *                                                 # cmc.py helper (key never
 *                                                 # touches Node)
 *   CMC_API_KEY=... node src/http-bridge.js      # live data, own key
 *   PORT=3000 MOCK=true node src/http-bridge.js  # custom port
 *
 * The API key is never logged and never appears in any response.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { TOOLS, callTool, createProvider } = require('./tools');

const PORT = parseInt(process.env.PORT, 10) || 8787;
const provider = createProvider();
const DEMO_DIR = path.join(__dirname, '..', 'demo');

function sendJson(res, statusCode, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(statusCode, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, {
        status: 'ok',
        server: 'cmc-mcp-agent',
        mode: provider.mode,
        via: provider.via,
        mock: provider.mode === 'mock',
        tools: TOOLS.map((t) => t.name),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/tools') {
      return sendJson(res, 200, {
        mode: provider.mode,
        tools: TOOLS.map((t) => ({
          name: t.name, description: t.description,
          endpoint: t.endpoint, docs: t.docs, plan: t.plan,
          inputSchema: t.inputSchema,
        })),
      });
    }

    const toolMatch = url.pathname.match(/^\/api\/tools\/([a-z_]+)$/);
    if (req.method === 'POST' && toolMatch) {
      const name = toolMatch[1];
      const tool = TOOLS.find((t) => t.name === name);
      if (!tool) return sendJson(res, 404, { error: `Unknown tool: ${name}` });
      const args = await readBody(req);
      const data = await callTool(provider, name, args);
      return sendJson(res, 200, { tool: name, endpoint: tool.endpoint, mode: provider.mode, data });
    }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const file = path.join(DEMO_DIR, 'index.html');
      const html = fs.readFileSync(file, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html', 'Content-Length': Buffer.byteLength(html) });
      return res.end(html);
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const code = err.httpStatus || 500;
    return sendJson(res, code, { error: err.message, mode: provider.mode });
  }
});

server.listen(PORT, () => {
  console.error(`[cmc-mcp-agent] HTTP bridge listening on http://localhost:${PORT} (mode=${provider.mode})`);
  console.error(`[cmc-mcp-agent] Demo: http://localhost:${PORT}/`);
});
