# Build with CMC — draf submit (disiapkan 4 Des 2026)

Deadline: 10 Des 2026 06:59 WIB. Hadiah: grants + swag ($10K pool), bukan cash.
Status build: MCP server selesai, smoke test mock 9/9, 4/5 endpoint live terverifikasi
(trending 403 di plan Basic). Repo publik: https://github.com/feridinverien/cmc-mcp-agent
(dipublish 8 Des 2026 atas konfirmasi bos).

## Sisa langkah
1. [selesai 8 Des] Init git + buat repo GitHub publik + push.
2. [agen] Live re-run bridge sekali buat catat nilai asli (kartu persetujuan).
3. [bos / laptop] Posting X #BuildwithCMC (draf di bawah).
4. [bos] Daftar + submit DoraHacks (teks di bawah).

## Draf posting X
Built an MCP server that puts live @CoinMarketCap data in front of an LLM — top cryptos, quotes, global metrics, Fear & Greed, trending. Zero dependencies, mock mode runs with no API key. #BuildwithCMC
Repo: https://github.com/feridinverien/cmc-mcp-agent

## Teks submit DoraHacks
Project: CMC MCP Agent
Track: AI Agents and Automation

A CoinMarketCap MCP server (stdio, JSON-RPC 2.0, zero dependencies, pure Node stdlib)
that exposes live crypto market data as tools an LLM can call: get_top_cryptos,
get_quotes, get_global_metrics, get_fear_greed, get_trending — each wrapping exactly
one official CMC Pro API endpoint. An HTTP bridge serves the same tools to a static
demo page. Mock mode runs end-to-end with no API key; live mode uses CMC_API_KEY from
the environment only (never hardcoded or logged). Verified 1 Dec 2026: 4 of 5 endpoints
returned live data on a free Basic key; trending requires Startup tier and is labelled
as such, working in mock mode on any plan.
