# Trader Pro Live

A mobile-first **obsidian & brushed-gold** H4-first trading cockpit featuring a **PnL Hero**, animated bias-reactive **gold bull crest**, **7 live/proxy markets** (with automatic per-market `SIM` fallback), interactive Candlestick/Line chart with **Plan A / Plan B** overlays and 10-factor `/100` confluence scoring, strict **70–80 AED** risk sizing, journal & stats, **46 working tools**, and persistent local browser state.

## Live URL & Repository
- **Production (Public, No Password):** https://trader-pro-tester.netlify.app/ *(auto-deployed from `main` via Netlify)*
- **GitHub Repository:** https://github.com/AshenLeo/trader-pro-tester *(public, branch `main`)*
- **Extracted JSON Config:** `trader-pro-live.config.json` (generated from `js/data.js`, `js/feeds.js`, `js/tools-data.js`, `js/engine.js`, `js/strategy.js`)
- **Single-File Build:** `netlify-deploy/index.html` and `dist/trader_pro_tester.html`

## Free No-Key Market Data Feeds (`4 LIVE` + `3 PROXY`, `SIM` Fallback)
All endpoints are free, require zero API keys, and run staggered CORS polling (pauses when tab is hidden, exponential backoff on failure, rebase-safe SL/TP guard on first live sync, and `10%` outlier rejection).

| Market | Primary Source (Fallbacks) | Badge | Poll Interval | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Gold** (`XAUUSD`) | `api.gold-api.com/price/XAU` (`OKX XAU Perp`, `Coinbase PAXG`) | `LIVE` | `8s` | Free spot USD/oz |
| **BTC** (`BTCUSD`) | `api.coinbase.com` / `OKX BTC-USDT` / `CoinGecko` | `LIVE` | `6s` | Multi-source spot crypto |
| **Silver** (`XAGUSD`) | `api.gold-api.com/price/XAG` (`OKX XAG Perp`) | `LIVE` | `10s` | Free spot USD/oz |
| **EURUSD** (`EURUSD`) | `api.frankfurter.dev/v1/latest?base=EUR&symbols=USD` (`open.er-api.com`) | `LIVE ECB` | `60s` | Daily ECB reference rate |
| **US Tech** (`NAS100`) | `OKX US100-USDT-SWAP` | `PROXY` | `8s` | Perpetual swap proxy |
| **US30** (`US30`) | `Gate.io US30_USDT` | `PROXY` | `10s` | Perpetual swap proxy |
| **Oil WTI** (`USOIL`) | `OKX CL-USDT-SWAP` | `PROXY` | `10s` | Perpetual swap proxy |

*Note: Orders, balance, and journal execute locally in browser storage (`localStorage`, virtual AED) with no brokerage API connected. Historical bars prior to the active session are seeded deterministically; only the live bar updates from fetched quotes.*

## Repository Structure
- `index.html` — Shell, OpenGraph metadata, sculpted gold bull SVG favicon
- `styles.css` — Obsidian & brushed-gold glass cockpit design system
- `js/bull.js` — Animated bias-reactive gold bull mark (header mini-logo + hero crest)
- `js/data.js` — `MARKET_SPECS`, `TIMEFRAMES`, seed positions & history
- `js/indicators.js` — Live RSI, MACD, EMA 20/50, ATR, structure, candle patterns
- `js/strategy.js` — H4-first 3-step engine, 10-factor `/100` confluence, Plan A/B, 70–80 AED sizing
- `js/engine.js` — Local execution engine, rebase-safe live sync, SL/TP guard, persistence
- `js/feeds.js` — `FEED_CONFIGS` & `LiveFeedManager` with multi-source fallback
- `js/charts.js` — DPR Canvas Candlestick/Line chart & equity curve
- `js/tools-data.js` / `js/tools-render.js` — Exact 46 working tools
- `js/app.js` — PnL Hero cockpit, 7-market strip, chart, Plan A/B, Trade, Tools, Journal, Settings
- `trader-pro-live.config.json` — Exported canonical JSON config schema
- `scripts/build-singlefile.mjs` — Portable single-file HTML bundler
- `scripts/test-engine.mjs` — Automated test suite (markets, sizing, tick stability, live feeds, 46 tools)
- `netlify.toml` — Continuous deployment configuration

## Test & Build
```bash
node scripts/test-engine.mjs
node scripts/build-singlefile.mjs
```

## Netlify Continuous Deployment
- **Build command:** `node scripts/build-singlefile.mjs && mkdir -p netlify-deploy && cp dist/trader_pro_tester.html netlify-deploy/index.html`
- **Publish directory:** `netlify-deploy`
- Every push to `main` automatically rebuilds and publishes to https://trader-pro-tester.netlify.app/.
