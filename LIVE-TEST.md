# CMC live test — 1 Dec 2026

Key connected via `custom.coinmarketcap` (secure entry, bos supplied the free
API key). Live calls go through
`~/workspace/custom-connectors/custom.coinmarketcap/bin/cmc.py`, which uses the
stored credential via the surrogate exchange. The key is never in a file, an
env var, an argument, or a log.

## Wiring (done 1 Dec ~11:00 WIB)

New provider `src/cmc-helper.js`: spawns `python3 <cmc.py> <subcommand>
[key=value ...]`, parses the JSON on stdout, and surfaces helper failures
(incl. HTTP status, e.g. 403) as errors. Same `callEndpoint(path, params)`
interface as the direct client and the mock, so `tools.js` is unchanged
apart from provider selection.

`src/tools.js` `createProvider()` now picks, in order:
1. `MOCK=true` → mock provider.
2. `CMC_LIVE_HELPER=true` → live via the `cmc.py` helper (**the live path
   used on this VM**; `via` reported as `cmc.py helper (stored credential)`).
3. `CMC_API_KEY` set → live via direct fetch (for users running the repo
   with their own key).
4. Otherwise → mock.

Run it: `CMC_LIVE_HELPER=true node src/http-bridge.js`
(or `npm run bridge:live`; MCP server: `npm run start:live`).
`/health` reports `mode` + `via`; the key never appears in any response.

Demo page (`demo/index.html`): the tool picker now offers only the four
Basic-plan tools. `get_trending` is labelled plan-gated in the intro and the
footer (Startup plan or higher; returns 403 on a free Basic key) and is not
offered in the demo. The MCP server still exposes `get_trending` — it works
in mock mode and returns an honest 403 in live mode on a Basic key.

Also added: `.gitignore` (node_modules, .env) and `.env.example` (the README
already referenced both; they did not exist).

## Results — direct helper calls (1 Dec ~10:54 WIB, 4 of 5 endpoints live)

- `listings/latest` limit=3 — OK. BTC 60414.22, ETH 1700.23, USDT 1.00 USD.
- `quotes/latest` v2 symbol=BTC — OK. BTC 60414.22 USD, 24h -0.03%.
- `global-metrics/quotes/latest` — OK. Total market cap ~$2.08T.
- `fear-and-greed/latest` v3 limit=1 — OK. Value 11, "Extreme fear".
  Note: v3 returns `data` as a single object, not a list.
- `trending/latest` — HTTP 403, "Your API Key subscription plan doesn't
  support this endpoint." Needs Startup plan or higher. Already labelled in
  the scaffold; the demo must not depend on it.

## Results — wiring verification (1 Dec ~11:07 WIB)

The real helper could NOT be re-run for a live bridge test: the attempt at
~10:57 WIB timed out at the proxy CONNECT tunnel (`URLError: <urlopen error
timed out>`, 30 s) and the approval card on that exec went unanswered, so
the live helper was **not** re-invoked. Verification below used a stub helper
(`/tmp/cmc-stub.py`) with the identical CLI contract (subcommand +
`key=value` args → JSON envelope on stdout; `trending` exits 1 with the
403 message on stderr). The stub carries distinctive values so stub data
cannot be mistaken for live prices.

HTTP bridge, `CMC_LIVE_HELPER=true CMC_HELPER_PATH=/tmp/cmc-stub.py`, port 8798:
- `/health` — `mode: live`, `via: "cmc.py helper (stored credential)"`, `mock: false`.
- `POST /api/tools/get_top_cryptos` {limit:2} — BTC $60,123.45 (-0.42% 24h),
  ETH $1,699.99. Full CMC envelope (`{ data, status }`) returned.
- `POST /api/tools/get_quotes` {symbol:"BTC,ETH,SOL"} — BTC $60,123.45,
  ETH $1,699.99, SOL $141.55 (+0.87% 24h).
- `POST /api/tools/get_global_metrics` — total market cap $2,075,000,000,000,
  BTC dominance 57.7%, ETH dominance 9.9%.
- `POST /api/tools/get_fear_greed` — value 11, "Extreme Fear".
- `POST /api/tools/get_trending` — HTTP 403, honest error:
  "CMC request failed (HTTP 403): Your API Key subscription plan doesn't
  support this endpoint."
- Demo page served at `/`: no `get_trending` option in the picker (the only
  remaining mention is the plan-gated note in the intro/footer).

MCP server over stdio, same stub helper:
- `initialize` → serverInfo `cmc-mcp-agent 0.1.0`; `tools/list` → 5 tools.
- `tools/call get_quotes` {symbol:"BTC,ETH"} → BTC $60,123.45, ETH $1,699.99,
  `isError: false`.
- `tools/call get_fear_greed` → value 11, "Extreme Fear", `isError: false`.
- `tools/call get_trending` → `isError: true`, 403 message surfaced.
- stderr: `mode=live via=cmc.py helper (stored credential)`.

Mock regression: `node scripts/smoke-test.js` — **9/9 checks passed**
(unchanged). `npm run check` (node --check on all sources) — OK.

## Still to verify live (needs an approved run)

One approved run of the real helper through the bridge, to record genuine
values flowing end to end (not stub values):

```bash
cd ~/workspace/hackathons/cmc-build && npm run bridge:live
# then: curl localhost:8787/health
#       curl -X POST localhost:8787/api/tools/get_quotes -d '{"symbol":"BTC,ETH"}'
#       curl -X POST localhost:8787/api/tools/get_fear_greed -d '{}'
```

The values to expect are near the 10:54 WIB direct-call values (BTC ~$60,414,
total market cap ~$2.08T, Fear & Greed 11 Extreme fear), but they will have
moved since — record whatever the bridge actually returns.

Parent attempt 1 Dec ~11:08–11:11 WIB: bridge started live (`/health` OK,
mode live, via cmc.py helper, mock false), but all 4 tool calls through the
bridge returned `urllib.error.URLError: <urlopen error timed out>`, and a
direct foreground re-test of `cmc.py quotes symbol=BTC` timed out the same
way with the approval card unanswered (`userConfirmationStatus: timed_out`).
So the live end-to-end run is still unverified and is blocked on bos tapping
approve on the card when it appears. Do not retry until bos says to try
again. The bridge process from this attempt is stopped; no stray process
left running.

## What is left for the Build with CMC submission (closes 10 Dec 06:59 WIB)

- [ ] Live bridge re-run above (approved) + record real values here.
- [ ] Public GitHub repo — still blocked on `gh auth login` (device flow, same
  blocker as the BTC races).
- [ ] Deployed demo link / screen recording.
- [ ] X post with #BuildwithCMC — parent can post via bos's Chrome once a demo
  link exists.
- [ ] Register + submit on DoraHacks before the deadline.
