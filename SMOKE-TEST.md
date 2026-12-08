# Smoke Test — CMC MCP Agent

**Date:** 2026-12-01 (~10:45 WIB)
**Mode:** MOCK (`MOCK=true`, no API key)
**Command:** `node scripts/smoke-test.js` (starts its own HTTP bridge on port 8799, calls all 5 tools over HTTP, then exercises the MCP server over stdio)
**Node:** v24.22.1 · **Dependencies:** zero (`npm install` never run, not needed)

## Result: 9/9 checks PASSED

```
=== CMC MCP Agent smoke test (MOCK mode) ===
PASS  health  — {"status":"ok","server":"cmc-mcp-agent","mode":"mock","mock":true,"tools":["get_top_cryptos","get_quotes","get_global_metrics","get_fear_greed","get_trending"]}
PASS  http:get_top_cryptos  — top=BTC $91234.56
PASS  http:get_quotes  — BTC=$91234.56
PASS  http:get_global_metrics  — total_mcap=$3185000000000
PASS  http:get_fear_greed  — value=62 (Greed)
PASS  http:get_trending  — trending[0]=BTC
PASS  mcp:initialize  — {"name":"cmc-mcp-agent","version":"0.1.0"}
PASS  mcp:tools/list  — tools=get_top_cryptos,get_quotes,get_global_metrics,get_fear_greed,get_trending
PASS  mcp:tools/call get_fear_greed  — { "data": { "value": 62, "value_classification": "Greed", "timestamp": "2026-12-01", ...
ALL 9 CHECKS PASSED
```

Syntax check: `node --check` passed on all 6 JS files
(`src/cmc-client.js`, `src/tools.js`, `src/mcp-server.js`, `src/http-bridge.js`,
`mock/cmc-mock.js`, `scripts/smoke-test.js`).

Demo page also verified separately: `MOCK=true node src/http-bridge.js` serves
`demo/index.html` at `http://localhost:8787/` and `POST /api/tools/get_global_metrics`
returns the mock global-metrics envelope.

## Honest caveats

- All values above are **static mock samples, not live prices** (e.g. BTC $91,234.56 is a sample).
- **Live mode not yet tested:** no CMC API key exists yet. Keyless trial calls
  (`/trial-pro-api/...`, `/public-api/...`) on 2026-12-01 returned CMC `error_code 1022`
  (“limit for anonymous access”) from this environment — the endpoints exist and respond,
  but live data needs an authenticated key. Re-run `node scripts/smoke-test.js` with a real
  `CMC_API_KEY` (and `MOCK` unset) before submitting, and record a real response.
- `get_trending` (`/v1/cryptocurrency/trending/latest`) needs a **Startup plan or higher**;
  on a free Basic key the live call returns 403. It works in mock mode on any plan.
