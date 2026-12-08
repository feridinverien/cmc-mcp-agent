/**
 * tools.js — MCP tool definitions for the CoinMarketCap MCP server.
 *
 * Each tool wraps exactly ONE real CoinMarketCap endpoint (see `endpoint`
 * and `docs`). The provider (live or mock) is injected by the caller so
 * the same tool code serves the MCP server, the HTTP bridge and the tests.
 */
'use strict';

const live = require('./cmc-client');
const helper = require('./cmc-helper');
const mock = require('../mock/cmc-mock');

/**
 * Pick the data provider.
 *   MOCK=true                         -> mock provider, no key needed.
 *   CMC_LIVE_HELPER=true              -> live CMC Pro API via the secure
 *                                        cmc.py helper (stored credential,
 *                                        key never touches Node). This is
 *                                        the live path used on this VM.
 *   CMC_API_KEY set (and neither of the above) -> live CMC Pro API via
 *                                        direct fetch (for users running
 *                                        with their own key).
 *   otherwise                         -> mock provider.
 * Returns { mode: 'mock' | 'live', via, callEndpoint }.
 * The API key is never exposed through this object.
 */
function createProvider() {
  if (process.env.MOCK === 'true') {
    return { mode: 'mock', via: 'mock', callEndpoint: mock.callEndpoint };
  }
  if (process.env.CMC_LIVE_HELPER === 'true') {
    return {
      mode: 'live',
      via: 'cmc.py helper (stored credential)',
      callEndpoint: helper.callEndpoint,
    };
  }
  if (process.env.CMC_API_KEY) {
    return { mode: 'live', via: 'CMC_API_KEY env', callEndpoint: live.callEndpoint };
  }
  return { mode: 'mock', via: 'mock', callEndpoint: mock.callEndpoint };
}

const TOOLS = [
  {
    name: 'get_top_cryptos',
    description:
      'Top cryptocurrencies ranked by market cap, with price, 24h volume, ' +
      'market cap and percent changes. Wraps GET /v1/cryptocurrency/listings/latest.',
    endpoint: 'GET /v1/cryptocurrency/listings/latest',
    docs: 'https://coinmarketcap.com/api/documentation/v1/#operation/getV1CryptocurrencyListingsLatest',
    plan: 'Basic (free)',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'How many coins to return (1-100, default 10).', default: 10 },
        convert: { type: 'string', description: 'Quote currency, e.g. USD (default USD).', default: 'USD' },
      },
    },
    run: (p, args) =>
      p.callEndpoint('/v1/cryptocurrency/listings/latest', {
        start: 1,
        limit: args.limit ?? 10,
        convert: args.convert || 'USD',
      }),
  },
  {
    name: 'get_quotes',
    description:
      'Latest price, volume, market cap and percent changes for specific ' +
      'cryptocurrencies by symbol (e.g. BTC,ETH,SOL). ' +
      'Wraps GET /v2/cryptocurrency/quotes/latest.',
    endpoint: 'GET /v2/cryptocurrency/quotes/latest',
    docs: 'https://coinmarketcap.com/api/documentation/v1/#operation/getV2CryptocurrencyQuotesLatest',
    plan: 'Basic (free)',
    inputSchema: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'Comma-separated symbols, e.g. "BTC,ETH".', default: 'BTC' },
        convert: { type: 'string', description: 'Quote currency, e.g. USD (default USD).', default: 'USD' },
      },
      required: ['symbol'],
    },
    run: (p, args) =>
      p.callEndpoint('/v2/cryptocurrency/quotes/latest', {
        symbol: args.symbol || 'BTC',
        convert: args.convert || 'USD',
      }),
  },
  {
    name: 'get_global_metrics',
    description:
      'Total crypto market cap, 24h volume, BTC/ETH dominance, active coins ' +
      'and exchanges. Wraps GET /v1/global-metrics/quotes/latest.',
    endpoint: 'GET /v1/global-metrics/quotes/latest',
    docs: 'https://coinmarketcap.com/api/documentation/v1/#operation/getV1GlobalMetricsQuotesLatest',
    plan: 'Basic (free)',
    inputSchema: {
      type: 'object',
      properties: {
        convert: { type: 'string', description: 'Quote currency, e.g. USD (default USD).', default: 'USD' },
      },
    },
    run: (p, args) =>
      p.callEndpoint('/v1/global-metrics/quotes/latest', { convert: args.convert || 'USD' }),
  },
  {
    name: 'get_fear_greed',
    description:
      'CMC Crypto Fear & Greed Index: current value (0-100) and classification ' +
      '(Extreme Fear / Fear / Neutral / Greed / Extreme Greed). ' +
      'Wraps GET /v3/fear-and-greed/latest.',
    endpoint: 'GET /v3/fear-and-greed/latest',
    docs: 'https://coinmarketcap.com/api/documentation/v1/#operation/getV3FearAndGreedLatest',
    plan: 'Basic (free) — also in the keyless public catalog',
    inputSchema: { type: 'object', properties: {} },
    run: (p) => p.callEndpoint('/v3/fear-and-greed/latest', {}),
  },
  {
    name: 'get_trending',
    description:
      'Trending cryptocurrencies by market interest. ' +
      'Wraps GET /v1/cryptocurrency/trending/latest. NOTE: this endpoint ' +
      'requires a Startup plan or higher; on a free Basic key it returns a ' +
      '403. Mock mode always works.',
    endpoint: 'GET /v1/cryptocurrency/trending/latest',
    docs: 'https://coinmarketcap.com/api/documentation/v1/#operation/getV1CryptocurrencyTrendingLatest',
    plan: 'Startup or higher (NOT on free Basic)',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', description: 'How many coins to return (default 10).', default: 10 },
        convert: { type: 'string', description: 'Quote currency, e.g. USD (default USD).', default: 'USD' },
      },
    },
    run: (p, args) =>
      p.callEndpoint('/v1/cryptocurrency/trending/latest', {
        start: 1,
        limit: args.limit ?? 10,
        convert: args.convert || 'USD',
      }),
  },
];

function getTool(name) {
  return TOOLS.find((t) => t.name === name) || null;
}

async function callTool(provider, name, args = {}) {
  const tool = getTool(name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);
  return tool.run(provider, args);
}

module.exports = { TOOLS, getTool, callTool, createProvider };
