/**
 * cmc-client.js — Live CoinMarketCap Pro API client (Node stdlib only).
 *
 * Base URL: https://pro-api.coinmarketcap.com
 * Auth:     X-CMC_PRO_API_KEY header, read from process.env.CMC_API_KEY.
 * The key is NEVER logged, printed, or included in any response.
 *
 * Every endpoint wrapped here was verified against the official docs
 * (https://coinmarketcap.com/api/documentation/v1/) on 2026-12-01:
 *   GET /v1/cryptocurrency/listings/latest      — Basic plan (free)
 *   GET /v2/cryptocurrency/quotes/latest        — Basic plan (free)
 *   GET /v1/global-metrics/quotes/latest       — Basic plan (free)
 *   GET /v3/fear-and-greed/latest              — Standard API (free keyless catalog)
 *   GET /v1/cryptocurrency/trending/latest     — Startup plan or higher
 * See README.md "Endpoints used" for the verification notes.
 */
'use strict';

const BASE_URL = 'https://pro-api.coinmarketcap.com';

/** Build the request headers. Throws if no key is configured. */
function authHeaders() {
  const key = process.env.CMC_API_KEY;
  if (!key) {
    throw new Error(
      'CMC_API_KEY is not set. Copy .env.example to .env and add your key, ' +
      'or run with MOCK=true for sample data with no key.'
    );
  }
  return { Accept: 'application/json', 'X-CMC_PRO_API_KEY': key };
}

/**
 * Call one CMC endpoint. Returns the parsed JSON body as-is
 * ({ data, status }) so the caller — and the demo — show the real
 * CoinMarketCap response envelope, unmodified.
 */
async function callEndpoint(path, params = {}) {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = body?.status?.error_message || `CMC request failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.httpStatus = res.status;
    err.cmcErrorCode = body?.status?.error_code ?? null;
    throw err;
  }
  return body;
}

module.exports = { BASE_URL, callEndpoint };
