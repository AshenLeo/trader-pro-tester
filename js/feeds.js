/* =====================================================================
   TRADER PRO TESTER — Free No-Key Live Price Feed Manager
   7/7 Markets Mapped · Automatic Per-Market SIM Fallback · Zero Keys
   Staggered polling · Pauses when tab hidden · Rebase-safe switching
   ===================================================================== */
(function (global) {
  const FEED_CONFIGS = {
    BTCUSD: {
      intervalMs: 6000,
      sources: [
        {
          name: 'Coinbase Spot',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://api.coinbase.com/v2/prices/BTC-USD/spot',
          parse: d => ({ price: Number(d?.data?.amount), note: 'BTC-USD Spot' })
        },
        {
          name: 'OKX Spot',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT',
          parse: d => {
            const x = d?.data?.[0];
            return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), note: 'BTC-USDT Spot' };
          }
        },
        {
          name: 'CoinGecko',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
          parse: d => ({ price: Number(d?.bitcoin?.usd), note: 'BTC/USD Agg.' })
        }
      ]
    },
    XAUUSD: {
      intervalMs: 8000,
      sources: [
        {
          name: 'gold-api.com',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://api.gold-api.com/price/XAU',
          parse: d => ({ price: Number(d?.price), apiTime: d?.updatedAt, note: 'XAU Spot USD/oz' })
        },
        {
          name: 'OKX XAU Perp',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://www.okx.com/api/v5/market/ticker?instId=XAU-USDT-SWAP',
          parse: d => {
            const x = d?.data?.[0];
            return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), note: 'XAU-USDT-SWAP Proxy' };
          }
        },
        {
          name: 'Coinbase PAXG',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://api.coinbase.com/v2/prices/PAXG-USD/spot',
          parse: d => ({ price: Number(d?.data?.amount), note: 'PAXG Gold Token Proxy' })
        }
      ]
    },
    XAGUSD: {
      intervalMs: 10000,
      sources: [
        {
          name: 'gold-api.com',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://api.gold-api.com/price/XAG',
          parse: d => ({ price: Number(d?.price), apiTime: d?.updatedAt, note: 'XAG Spot USD/oz' })
        },
        {
          name: 'OKX XAG Perp',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://www.okx.com/api/v5/market/ticker?instId=XAG-USDT-SWAP',
          parse: d => {
            const x = d?.data?.[0];
            return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), note: 'XAG-USDT-SWAP Proxy' };
          }
        }
      ]
    },
    EURUSD: {
      intervalMs: 60000,
      sources: [
        {
          name: 'Frankfurter ECB',
          kind: 'live',
          badge: 'LIVE ECB',
          url: 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD',
          parse: d => ({ price: Number(d?.rates?.USD), apiDate: d?.date, note: `ECB Daily Rate (${d?.date || 'latest'})` })
        },
        {
          name: 'ExchangeRate-API',
          kind: 'live',
          badge: 'LIVE ECB',
          url: 'https://open.er-api.com/v6/latest/EUR',
          parse: d => ({ price: Number(d?.rates?.USD), note: 'Open FX Daily Rate' })
        }
      ]
    },
    USOIL: {
      intervalMs: 10000,
      sources: [
        {
          name: 'OKX WTI Perp',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://www.okx.com/api/v5/market/ticker?instId=CL-USDT-SWAP',
          parse: d => {
            const x = d?.data?.[0];
            return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), note: 'CL-USDT-SWAP Proxy' };
          }
        }
      ]
    },
    NAS100: {
      intervalMs: 8000,
      sources: [
        {
          name: 'OKX US100 Perp',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://www.okx.com/api/v5/market/ticker?instId=US100-USDT-SWAP',
          parse: d => {
            const x = d?.data?.[0];
            return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), note: 'US100-USDT-SWAP Proxy' };
          }
        }
      ]
    },
    US30: {
      intervalMs: 10000,
      sources: [
        {
          name: 'Gate.io US30 Perp',
          kind: 'proxy',
          badge: 'PROXY',
          url: 'https://api.gateio.ws/api/v4/futures/usdt/tickers?contract=US30_USDT',
          parse: d => {
            const x = Array.isArray(d) ? d[0] : null;
            return { price: Number(x?.last), note: 'US30_USDT Perp Proxy' };
          }
        }
      ]
    }
  };

  async function fetchJsonWithTimeout(url, timeoutMs = 5000) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        cache: 'no-store',
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  class LiveFeedManager {
    constructor(engine) {
      this.engine = engine;
      this.timers = new Map();
      this.running = false;
      this.forceBlocked = false; // allows user/QA to verify SIM fallback safely
      this.backoff = new Map();
      this.visBound = () => this.handleVisibility();
    }

    start() {
      if (this.running) return;
      this.running = true;
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this.visBound);
      }
      this.scheduleAll();
    }

    stop() {
      this.running = false;
      this.timers.forEach(id => clearTimeout(id));
      this.timers.clear();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.visBound);
      }
    }

    handleVisibility() {
      if (!this.running) return;
      if (document.hidden) {
        this.timers.forEach(id => clearTimeout(id));
        this.timers.clear();
      } else {
        this.scheduleAll();
      }
    }

    setForceFallback(flag) {
      this.forceBlocked = Boolean(flag);
      if (this.forceBlocked) {
        Object.keys(FEED_CONFIGS).forEach(sym => {
          this.engine.setMarketFeedFallback(sym, 'Simulated fallback test enabled');
        });
      } else {
        this.refreshNow();
      }
    }

    scheduleAll() {
      this.timers.forEach(id => clearTimeout(id));
      this.timers.clear();
      if (!this.engine.state.settings.livePricesEnabled) {
        Object.keys(FEED_CONFIGS).forEach(sym => {
          this.engine.setMarketFeedFallback(sym, 'Live prices disabled in Settings');
        });
        return;
      }
      const syms = Object.keys(FEED_CONFIGS);
      syms.forEach((sym, i) => {
        // Stagger initial requests by 550ms to stay polite on public endpoints
        const delay = 250 + i * 550;
        const tid = setTimeout(() => this.pollMarket(sym), delay);
        this.timers.set(sym, tid);
      });
    }

    refreshNow() {
      if (!this.engine.state.settings.livePricesEnabled) return;
      this.backoff.clear();
      this.scheduleAll();
    }

    async pollMarket(sym) {
      if (!this.running) return;
      if (!this.engine.state.settings.livePricesEnabled) {
        this.engine.setMarketFeedFallback(sym, 'Live prices disabled');
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) return;

      const cfg = FEED_CONFIGS[sym];
      if (!cfg) return;

      let success = false;
      let lastErr = 'All sources unreachable';

      if (this.forceBlocked) {
        lastErr = 'Fallback test mode active';
      } else {
        for (const src of cfg.sources) {
          try {
            const json = await fetchJsonWithTimeout(src.url, 5500);
            const parsed = src.parse(json);
            if (parsed && Number.isFinite(parsed.price) && parsed.price > 0) {
              this.engine.applyLiveQuote(sym, {
                price: parsed.price,
                bid: Number.isFinite(parsed.bid) && parsed.bid > 0 ? parsed.bid : null,
                ask: Number.isFinite(parsed.ask) && parsed.ask > 0 ? parsed.ask : null,
                source: src.name,
                kind: src.kind,
                badge: src.badge,
                detail: parsed.note || src.name,
                apiTime: parsed.apiTime || parsed.apiDate || null,
                url: src.url,
                intervalSec: Math.round(cfg.intervalMs / 1000)
              });
              this.backoff.delete(sym);
              success = true;
              break;
            }
            lastErr = `${src.name}: invalid quote`;
          } catch (e) {
            lastErr = `${src.name}: ${e && e.name === 'AbortError' ? 'timeout' : (e?.message || 'CORS/network error')}`;
          }
        }
      }

      if (!success) {
        this.engine.setMarketFeedFallback(sym, lastErr);
        const tries = (this.backoff.get(sym) || 0) + 1;
        this.backoff.set(sym, Math.min(tries, 4));
      }

      if (this.running && this.engine.state.settings.livePricesEnabled) {
        const failTries = this.backoff.get(sym) || 0;
        const nextMs = success ? cfg.intervalMs : Math.min(60000, cfg.intervalMs * (1 + failTries));
        const tid = setTimeout(() => this.pollMarket(sym), nextMs);
        this.timers.set(sym, tid);
      }
    }
  }

  global.TPTFeeds = { FEED_CONFIGS, LiveFeedManager };
})(window);
