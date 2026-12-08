/**
 * cmc-mock.js — Mock CMC provider.
 *
 * Returns realistic, CMC-shaped sample responses ({ data, status }) so the
 * MCP server, the HTTP bridge and the demo run end-to-end with NO API key.
 *
 * IMPORTANT: these numbers are STATIC SAMPLES, not live market data.
 * Every mock response carries status.notice "MOCK DATA — sample values,
 * not live prices", and the demo page labels mock output as MOCK.
 * Do not present mock output as a real price.
 */
'use strict';

const SAMPLE_TIMESTAMP = '2026-12-01T03:30:00.000Z';

function status(notice) {
  return {
    timestamp: SAMPLE_TIMESTAMP,
    error_code: 0,
    error_message: null,
    elapsed: 12,
    credit_count: 1,
    notice: notice || 'MOCK DATA — sample values, not live prices.',
  };
}

function quote(price, volume24h, pct24h, marketCap) {
  return {
    USD: {
      price,
      volume_24h: volume24h,
      volume_change_24h: 4.12,
      percent_change_1h: 0.31,
      percent_change_24h: pct24h,
      percent_change_7d: 2.84,
      percent_change_30d: -6.41,
      percent_change_60d: 11.02,
      percent_change_90d: 18.77,
      market_cap: marketCap,
      market_cap_dominance: 57.1,
      fully_diluted_market_cap: marketCap * 1.05,
      last_updated: SAMPLE_TIMESTAMP,
    },
  };
}

const MOCK_COINS = [
  { id: 1, name: 'Bitcoin', symbol: 'BTC', slug: 'bitcoin', cmc_rank: 1,
    num_market_pairs: 10980, circulating_supply: 19950000, total_supply: 19950000,
    max_supply: 21000000, infinite_supply: false,
    quote: quote(91234.56, 48210000000, 1.84, 1820300000000) },
  { id: 1027, name: 'Ethereum', symbol: 'ETH', slug: 'ethereum', cmc_rank: 2,
    num_market_pairs: 8120, circulating_supply: 120520000, total_supply: 120520000,
    max_supply: null, infinite_supply: true,
    quote: quote(3120.45, 21400000000, 2.31, 376100000000) },
  { id: 5426, name: 'Solana', symbol: 'SOL', slug: 'solana', cmc_rank: 3,
    num_market_pairs: 6740, circulating_supply: 548900000, total_supply: 611200000,
    max_supply: null, infinite_supply: true,
    quote: quote(142.87, 3850000000, -0.92, 78400000000) },
  { id: 3408, name: 'USD Coin', symbol: 'USDC', slug: 'usd-coin', cmc_rank: 4,
    num_market_pairs: 4210, circulating_supply: 38900000000, total_supply: 38900000000,
    max_supply: null, infinite_supply: true,
    quote: quote(1.0, 9210000000, 0.01, 38900000000) },
  { id: 825, name: 'Tether', symbol: 'USDT', slug: 'tether', cmc_rank: 5,
    num_market_pairs: 9850, circulating_supply: 138400000000, total_supply: 138400000000,
    max_supply: null, infinite_supply: true,
    quote: quote(1.0, 78400000000, 0.0, 138400000000) },
];

const RESPONSES = {
  '/v1/cryptocurrency/listings/latest': (params) => {
    const limit = Math.min(Math.max(parseInt(params.limit, 10) || 10, 1), 10);
    return { data: MOCK_COINS.slice(0, limit), status: status() };
  },
  '/v2/cryptocurrency/quotes/latest': (params) => {
    const wanted = String(params.symbol || 'BTC').split(',').map((s) => s.trim().toUpperCase());
    const data = {};
    for (const sym of wanted) {
      const coin = MOCK_COINS.find((c) => c.symbol === sym);
      if (coin) data[sym] = [coin];
    }
    if (Object.keys(data).length === 0) {
      const err = new Error(`Mock: unknown symbol(s) ${wanted.join(', ')} (try BTC, ETH, SOL, USDC, USDT)`);
      err.httpStatus = 400;
      throw err;
    }
    return { data, status: status() };
  },
  '/v1/global-metrics/quotes/latest': () => ({
    data: {
      quote: {
        USD: {
          total_market_cap: 3185000000000,
          total_volume_24h: 148200000000,
          total_volume_24h_yesterday: 139800000000,
          altcoin_volume_24h: 99800000000,
          altcoin_market_cap: 1365000000000,
          total_cryptocurrencies: 10420,
          active_exchanges: 812,
          active_market_pairs: 64210,
          btc_dominance: 57.14,
          eth_dominance: 11.81,
          btc_dominance_yesterday: 56.92,
          eth_dominance_yesterday: 11.74,
          btc_dominance_24h_percentage_change: 0.38,
          eth_dominance_24h_percentage_change: 0.59,
          defi_volume_24h: 9120000000,
          defi_market_cap: 98400000000,
          defi_24h_percentage_change: 1.24,
          stablecoin_volume_24h: 102400000000,
          stablecoin_market_cap: 204300000000,
          derivatives_volume_24h: 512000000000,
          last_updated: SAMPLE_TIMESTAMP,
        },
      },
    },
    status: status(),
  }),
  '/v3/fear-and-greed/latest': () => ({
    data: {
      value: 62,
      value_classification: 'Greed',
      timestamp: '2026-12-01',
      time_until_update: 43200,
    },
    status: status(),
  }),
  '/v1/cryptocurrency/trending/latest': () => ({
    data: MOCK_COINS.slice(0, 3).map((c) => ({ ...c, quote: c.quote })),
    status: status('MOCK DATA — sample values, not live prices. Live endpoint requires a Startup plan or higher.'),
  }),
};

/**
 * Mock provider: same call signature as the live client.
 * Throws for unknown paths, mirroring a 404-style failure.
 */
async function callEndpoint(path, params = {}) {
  const handler = RESPONSES[path];
  if (!handler) {
    const err = new Error(`Mock: no sample response for ${path}`);
    err.httpStatus = 404;
    throw err;
  }
  return handler(params);
}

module.exports = { callEndpoint, SAMPLE_TIMESTAMP };
