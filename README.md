# CMC MCP Agent

A **CoinMarketCap MCP server** that puts live crypto market data in front of an LLM — plus a tiny static demo page that shows it working.

Built for the DoraHacks **“Build with CMC”** hackathon.
**Track: AI Agents and Automation** — agent tools, MCP integrations and workflow automations that put live market data in front of an LLM.

- MCP server over stdio (JSON-RPC 2.0, hand-rolled — zero dependencies, pure Node stdlib)
- HTTP bridge (`src/http-bridge.js`) so the demo page and any HTTP client can call the same tools
- **Mock mode** (`MOCK=true`): realistic sample responses, runs end-to-end with **no API key**
- **Live mode**: real CoinMarketCap Pro API via `CMC_API_KEY` (never hardcoded, never logged, never in any response)

## Endpoints used

Base URL: `https://pro-api.coinmarketcap.com`, auth header `X-CMC_PRO_API_KEY`.
All five verified against the official docs — https://coinmarketcap.com/api/documentation/v1/ — on **2026-12-01**
(see “Verification notes” below). Each tool wraps exactly one endpoint:

| MCP tool | CMC endpoint | Plan | Docs |
|---|---|---|---|
| `get_top_cryptos` | `GET /v1/cryptocurrency/listings/latest` | Basic (free) | [listings/latest](https://coinmarketcap.com/api/documentation/v1/#operation/getV1CryptocurrencyListingsLatest) |
| `get_quotes` | `GET /v2/cryptocurrency/quotes/latest` | Basic (free) | [quotes/latest](https://coinmarketcap.com/api/documentation/v1/#operation/getV2CryptocurrencyQuotesLatest) |
| `get_global_metrics` | `GET /v1/global-metrics/quotes/latest` | Basic (free) | [global-metrics](https://coinmarketcap.com/api/documentation/v1/#operation/getV1GlobalMetricsQuotesLatest) |
| `get_fear_greed` | `GET /v3/fear-and-greed/latest` | Basic (free) — also in the keyless public catalog | [fear-and-greed](https://coinmarketcap.com/api/documentation/v1/#operation/getV3FearAndGreedLatest) |
| `get_trending` | `GET /v1/cryptocurrency/trending/latest` | **Startup or higher** (NOT free Basic — returns 403 on a Basic key) | [trending/latest](https://coinmarketcap.com/api/documentation/v1/#operation/getV1CryptocurrencyTrendingLatest) |

### Verification notes (2026-12-01)

- The official docs landing page confirms the API surface (90+ endpoints, global metrics, DEX data) and the AI Agent Hub / MCP direction; the endpoint table above was cross-checked against the official docs reference and CMC’s own academy guides, which show the exact paths, base URL and `X-CMC_PRO_API_KEY` header (e.g. `GET /v1/cryptocurrency/listings/latest`, `GET /v2/cryptocurrency/quotes/latest`, `GET /v1/global-metrics/quotes/latest`).
- Fear & Greed (`GET /v3/fear-and-greed/latest`) is confirmed as a real CMC endpoint — it appears in the official keyless public API catalog (`/public-api/v3/fear-and-greed/latest`) and the official AI-agent skill reference (`cmc.api.globalMetrics.fearandgreedLatest`).
- Trending (`/v1/cryptocurrency/trending/latest`, plus `most-visited` and `gainers-losers`) is confirmed real but **Startup-tier or higher** per the endpoint catalog — so it is wrapped, clearly labelled, and works in mock mode on any plan.
- **Live-call attempt, 2026-12-01 ~10:42 WIB:** the keyless trial paths (`/trial-pro-api/...` and `/public-api/...`) both returned `error_code 1022` — “You've reached the limit for anonymous access” — from this environment (shared egress IP, anonymous quota exhausted). That confirms the endpoints exist and respond; a real authenticated key is needed for live data.
- **Key connected + live-tested, 2026-12-01 ~10:54 WIB:** bos supplied the free API key; direct calls through `cmc.py` returned live data for 4 of 5 endpoints (BTC $60,414.22, ETH $1,700.23, total market cap ~$2.08T, Fear & Greed 11 “Extreme fear”); `trending` returned HTTP 403 (Basic plan). The MCP server + demo are now wired to the same helper (`CMC_LIVE_HELPER=true`, `src/cmc-helper.js`) and verified end-to-end against a stub helper with the identical CLI contract — see [LIVE-TEST.md](LIVE-TEST.md). A live run of the bridge itself still needs one approved re-run: the first attempt at ~10:57 WIB hit a proxy CONNECT timeout and its approval card went unanswered.

## Quick start

Requires Node.js 18+ (uses global `fetch`). **Zero npm dependencies — no `npm install` needed.**

### Mock mode (no key, recommended first run)

```bash
# MCP server over stdio
MOCK=true node src/mcp-server.js

# HTTP bridge + demo page (http://localhost:8787)
MOCK=true node src/http-bridge.js
# or: npm run bridge:mock
```

### Live mode (real CoinMarketCap data)

On this deployment the key is already connected (`custom.coinmarketcap`) and
live mode runs through the secure helper — the key never enters Node, an env
var, or a file:

```bash
CMC_LIVE_HELPER=true node src/http-bridge.js   # demo at http://localhost:8787
# or: npm run bridge:live
```

Each tool call spawns `cmc.py` (subcommand + `key=value` args), which fetches
the stored credential via the surrogate exchange and prints the CMC JSON
envelope. See [LIVE-TEST.md](LIVE-TEST.md) for the verification record.

With your own key instead (e.g. running this repo elsewhere):

```bash
cp .env.example .env        # then put your key in .env — NEVER commit .env
# CMC_API_KEY=your-key-here
# MOCK=false
CMC_API_KEY=your-key-here node src/http-bridge.js
```

Get a free key at https://pro.coinmarketcap.com/signup (Basic plan: 15,000 call credits/month, 30+ endpoints). The key is read only from the environment; it is never printed, logged, or included in a response. If neither `CMC_LIVE_HELPER` nor `CMC_API_KEY` is set, the server falls back to mock mode rather than failing.

### Use it from an MCP client (e.g. Claude Desktop)

```json
{ "mcpServers": { "cmc": {
  "command": "node",
  "args": ["/absolute/path/to/cmc-build/src/mcp-server.js"],
  "env": { "MOCK": "true" }
} } }
```

For live data replace `"env"` with `{ "CMC_API_KEY": "your-key" }`.
Then ask the LLM, e.g. *“What are the top 5 cryptos by market cap right now?”* or *“What is the Fear & Greed index and the total market cap?”*

## How to test each tool

```bash
# 1. Start the bridge in mock mode
MOCK=true node src/http-bridge.js

# 2. In another terminal:
curl localhost:8787/health
curl localhost:8787/api/tools
curl -X POST localhost:8787/api/tools/get_top_cryptos -H 'Content-Type: application/json' -d '{"limit":3}'
curl -X POST localhost:8787/api/tools/get_quotes -H 'Content-Type: application/json' -d '{"symbol":"BTC,ETH"}'
curl -X POST localhost:8787/api/tools/get_global_metrics -H 'Content-Type: application/json' -d '{}'
curl -X POST localhost:8787/api/tools/get_fear_greed -H 'Content-Type: application/json' -d '{}'
curl -X POST localhost:8787/api/tools/get_trending -H 'Content-Type: application/json' -d '{"limit":3}'
```

Or run the automated smoke test (starts its own bridge on port 8799, exercises all 5 tools over HTTP plus `initialize` / `tools/list` / `tools/call` over MCP stdio):

```bash
node scripts/smoke-test.js   # or: npm run smoke
```

Smoke-test result: see [SMOKE-TEST.md](SMOKE-TEST.md) — **9/9 checks passed in mock mode, 2026-12-01**.

### MCP stdio by hand

```bash
printf '%s\n' \
 '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}' \
 '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
 '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
 '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"get_top_cryptos","arguments":{"limit":2}}}' \
 | MOCK=true node src/mcp-server.js
```

## Demo

`demo/index.html` — no build step. Open http://localhost:8787/ while the bridge runs, pick a tool and press **Run tool**. It shows coin cards plus the raw CMC response envelope (`{ data, status }`). The badge at the top always says **MOCK DATA** or **LIVE DATA** — mock values are static samples, not live prices.

## Project layout

```
cmc-build/
├── package.json            # cmc-mcp-agent, MIT, zero dependencies
├── README.md               # this file
├── SMOKE-TEST.md           # smoke-test output (mock mode)
├── LICENSE                 # MIT
├── .env.example            # CMC_API_KEY= / MOCK= / PORT=
├── .gitignore              # node_modules, .env
├── src/
│   ├── cmc-client.js       # live CMC Pro API client (fetch + X-CMC_PRO_API_KEY)
│   ├── tools.js            # 5 MCP tool definitions + provider picker (mock/live)
│   ├── mcp-server.js       # MCP server over stdio (JSON-RPC 2.0)
│   └── http-bridge.js      # HTTP bridge + demo host (port 8787)
├── mock/
│   └── cmc-mock.js         # realistic sample responses, clearly labelled MOCK
├── scripts/
│   └── smoke-test.js       # automated end-to-end smoke test
└── demo/
    └── index.html          # static demo UI (no build step)
```

## What remains (needs bos — NOT done here)

- [x] **CMC API key** — connected 2026-12-01 (free Basic key, bos supplied it); live-tested via `cmc.py` 10:54 WIB.
- [ ] **Live bridge re-run** — one approved run of `npm run bridge:live` to record real values flowing through the HTTP bridge + demo page (the ~10:57 WIB attempt hit a proxy timeout and an unanswered approval card).
- [ ] **Public GitHub repo**: create the repo and push this folder (`.env` is gitignored; no key is in the code).
- [ ] **Deployed demo link**: host the demo (e.g. GitHub Pages for the page + any small host for the bridge, or a screen recording if hosting is not available).
- [ ] **Screen recording** of the demo + an MCP client calling a tool.
- [ ] **X post** from @nhkhalisa with the demo link + hashtag **#BuildwithCMC**.
- [ ] **DoraHacks submission** (https://dorahacks.io) before **Wed 9 Dec 2026 23:59 UTC (= Thu 10 Dec 2026 06:59 WIB)**: repo link, demo link/recording, X post link, endpoints used, one track selected (AI Agents and Automation).

## License

MIT — see [LICENSE](LICENSE).
