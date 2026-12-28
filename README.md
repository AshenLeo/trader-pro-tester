# Trader Pro Tester — DEMO

> **DEMO ONLY — NO REAL TRADING.** This app is a standalone migration test copy with simulated paper trading only. No broker connections, no real-money orders, no API keys, no secrets, and no paid plans anywhere.

A mobile-first dark obsidian & gold trading simulator featuring an **H4-first confluence engine**, **7 markets** (with free no-key live/proxy quotes and automatic per-market `SIM` fallback), strict **70–80 AED** risk sizing, Plan A/B setups, manual `BUY`/`SELL` demo execution, journal & stats, **46 working tools**, and the animated **Muse Trader Pro** gold bull emblem.

## Live Demo URL
- **Netlify Free Tier (Preview):** https://gilded-lily-2c0e82.netlify.app *(unclaimed anonymous Netlify Drop deploy; protected by temporary preview password `My-Drop-Site` until claimed — claim to make permanent and rename to `trader-pro-tester.netlify.app`)*
- **Local Deploy Artifact:** `netlify-deploy/index.html` and `dist/trader_pro_tester.html` (identical self-contained single-file HTML)

## Free No-Key Market Data Sources (Automatic Per-Market `SIM` Fallback)
All price endpoints are free, require zero API keys, and run with staggered CORS polling (pauses when tab is hidden, exponential backoff on failure, rebase-safe SL/TP guard on first live sync, and `10%` outlier rejection). Any unreachable or rate-limited market falls back automatically to `SIM` and honestly displays its badge.

| Market | Primary Source (Fallbacks) | Badge | Poll Interval | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Gold** (`XAUUSD`) | `api.gold-api.com/price/XAU` (`OKX XAU Perp`, `Coinbase PAXG`) | `LIVE` | `8s` | Free spot USD/oz |
| **BTC** (`BTCUSD`) | `api.coinbase.com` / `OKX BTC-USDT` / `CoinGecko` | `LIVE` | `6s` | Multi-source spot crypto |
| **Silver** (`XAGUSD`) | `api.gold-api.com/price/XAG` (`OKX XAG Perp`) | `LIVE` | `10s` | Free spot USD/oz |
| **EURUSD** (`EURUSD`) | `api.frankfurter.dev/v1/latest?base=EUR&symbols=USD` (`open.er-api.com`) | `LIVE ECB` | `60s` | Daily ECB reference rate |
| **US Tech** (`NAS100`) | `OKX US100-USDT-SWAP` | `PROXY` | `8s` | Perpetual swap proxy |
| **US30** (`US30`) | `Gate.io US30_USDT` | `PROXY` | `10s` | Perpetual swap proxy |
| **Oil WTI** (`USOIL`) | `OKX CL-USDT-SWAP` | `PROXY` | `10s` | Perpetual swap proxy |

*Historical candles prior to the live session are deterministically seeded; only the active live candle ticks from real quotes.*

## Repository Structure
- `index.html` — App shell, OpenGraph metadata, sculpted gold bull SVG favicon
- `styles.css` — Dark obsidian & brushed gold design system, responsive layout, 60fps bull animations
- `js/bull.js` — Animated Muse Trader Pro gold bull mark (header mini-logo + full hero crest)
- `js/data.js` — Market specs, timeframes, seed demo history
- `js/indicators.js` — Live RSI, MACD, EMA 20/50, ATR, structure, candle patterns
- `js/strategy.js` — H4-first 3-step strategy, 10-factor `/100` confluence, Plan A/B, 70–80 AED sizing
- `js/engine.js` — Demo trading engine, rebase-safe live quote sync, SL/TP guard, `localStorage` persistence
- `js/feeds.js` — Free no-key live feed manager with multi-source fallback & visibility pause
- `js/charts.js` — Canvas Candlestick/Line chart & equity curve
- `js/tools-data.js` / `js/tools-render.js` — All 46 working trading tools
- `js/app.js` — UI controller, manual order confirmation modal, Settings live feed panel
- `scripts/build-singlefile.mjs` — Portable single-file HTML bundler
- `scripts/test-engine.mjs` — Automated unit & live-feed safeguard test suite
- `dist/trader_pro_tester.html` — Built self-contained single-file bundle
- `netlify-deploy/` — Zero-build publish folder (`index.html` + `netlify.toml`)
- `netlify.toml` — Root Netlify continuous deployment config

## Local Test & Build
```bash
node scripts/test-engine.mjs
node scripts/build-singlefile.mjs
```

## Netlify Automatic Deployment (Free Tier)
Root [`netlify.toml`](netlify.toml) is configured for zero-dependency continuous deployment:
- **Build command:** `node scripts/build-singlefile.mjs && mkdir -p netlify-deploy && cp dist/trader_pro_tester.html netlify-deploy/index.html`
- **Publish directory:** `netlify-deploy`
- Every push to `main` automatically rebuilds and publishes the updated self-contained `index.html`.
- No secrets, environment variables, or paid plugins are required.

## License & Disclaimer
Provided strictly for **demo/testing purposes**. Not financial advice. Simulated trades use virtual AED only.
