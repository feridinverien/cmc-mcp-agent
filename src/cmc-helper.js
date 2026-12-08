/**
 * cmc-helper.js — Live CoinMarketCap provider via the secure cmc.py helper.
 *
 * The API key is NEVER read, held, or logged by this code. All live calls
 * go through ~/workspace/custom-connectors/custom.coinmarketcap/bin/cmc.py,
 * which fetches the stored credential via the surrogate exchange and prints
 * the parsed CoinMarketCap JSON response to stdout. This module only spawns
 * that helper (subcommand + key=value args, no secret anywhere) and parses
 * its stdout.
 *
 * Same callEndpoint(path, params) interface as cmc-client.js and the mock,
 * so the tool code in tools.js works unchanged with any provider.
 *
 * The helper path can be overridden with CMC_HELPER_PATH (used by tests to
 * point at a stub that prints canned JSON).
 */
'use strict';

const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

const HELPER_PATH =
  process.env.CMC_HELPER_PATH ||
  path.join(os.homedir(), 'workspace/custom-connectors/custom.coinmarketcap/bin/cmc.py');

const ROUTES = {
  '/v1/cryptocurrency/listings/latest': (p) => [
    'listings',
    { limit: p.limit ?? 10, convert: p.convert || 'USD' },
  ],
  '/v2/cryptocurrency/quotes/latest': (p) => [
    'quotes',
    { symbol: p.symbol || 'BTC', convert: p.convert || 'USD' },
  ],
  '/v1/global-metrics/quotes/latest': (p) => [
    'global-metrics',
    { convert: p.convert || 'USD' },
  ],
  '/v3/fear-and-greed/latest': (p) => ['fear-and-greed', { limit: p.limit ?? 1 }],
  '/v1/cryptocurrency/trending/latest': (p) => [
    'trending',
    { limit: p.limit ?? 10, convert: p.convert || 'USD' },
  ],
};

/** Run the helper once and return its parsed JSON stdout. */
function runHelper(subcommand, params) {
  return new Promise((resolve, reject) => {
    const args = [HELPER_PATH, subcommand];
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      args.push(`${k}=${v}`);
    }
    const child = spawn('python3', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      const err = new Error('CMC helper timed out after 35s');
      err.httpStatus = 504;
      reject(err);
    }, 35000);
    if (typeof timer.unref === 'function') timer.unref();
    child.stdout.on('data', (d) => {
      stdout += d;
      if (stdout.length > 5e6) child.kill('SIGKILL');
    });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Could not run CMC helper: ${err.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        // cmc.py prints its failure as one line on stderr, e.g.
        // "CMC request failed (HTTP 403): ..." — surface it as-is.
        const lines = stderr.trim().split('\n').filter(Boolean);
        const msg = lines[lines.length - 1] || `CMC helper exited with code ${code}`;
        const err = new Error(msg);
        const m = msg.match(/HTTP (\d{3})/);
        if (m) err.httpStatus = parseInt(m[1], 10);
        return reject(err);
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(new Error('CMC helper returned invalid JSON'));
      }
    });
  });
}

/**
 * Same signature as the live client and the mock. Maps a CMC path to the
 * helper subcommand and returns the full CMC response envelope
 * ({ data, status }) parsed from the helper's stdout.
 */
async function callEndpoint(path, params = {}) {
  const route = ROUTES[path];
  if (!route) {
    const err = new Error(`No helper route for ${path}`);
    err.httpStatus = 404;
    throw err;
  }
  const [subcommand, mapped] = route(params);
  return runHelper(subcommand, mapped);
}

module.exports = { HELPER_PATH, callEndpoint };
