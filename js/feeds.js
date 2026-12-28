/* =====================================================================
   TRADER PRO LIVE — Unified Live Price Feed Manager
   1) Primary: server proxy /api/markets (single atomic JSON, zero CORS flaps)
   2) Fallback: direct keyless browser CORS endpoints per market
   3) Anti-flap hysteresis: requires 2 consecutive misses before downgrading
      an active LIVE/PROXY market to SIM. Starts CONNECTING (never fake SIM).
   ===================================================================== */
(function (global) {
  const FEED_CONFIGS = {
    BTCUSD: {
      intervalMs: 6000,
      sources: [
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
          name: 'Coinbase Spot',
          kind: 'live',
          badge: 'LIVE',
          url: 'https://api.coinbase.com/v2/prices/BTC-USD/spot',
          parse: d => ({ price: Number(d?.data?.amount), note: 'BTC-USD Spot' })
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

  async function fetchJsonWithTimeout(url, timeoutMs = 5000, isSameOrigin = false) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        mode: isSameOrigin ? 'same-origin' : 'cors',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ct = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
      if (isSameOrigin && ct && !ct.includes('json')) {
        throw new Error(`Expected JSON, got ${ct}`);
      }
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  class LiveFeedManager {
    constructor(engine) {
      this.engine = engine;
      this.proxyTimer = null;
      this.timers = new Map();
      this.running = false;
      this.forceBlocked = false;
      this.backoff = new Map();
      this.failStreak = new Map();
      this.proxyAvailable = null; // null = unknown, true/false after probe
      this.proxyIntervalMs = 7000;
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
      this.clearTimers();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this.visBound);
      }
    }

    clearTimers() {
      if (this.proxyTimer) { clearTimeout(this.proxyTimer); this.proxyTimer = null; }
      this.timers.forEach(id => clearTimeout(id));
      this.timers.clear();
    }

    handleVisibility() {
      if (!this.running) return;
      if (document.hidden) {
        this.clearTimers();
      } else {
        this.scheduleAll();
      }
    }

    setForceFallback(flag) {
      this.forceBlocked = Boolean(flag);
      if (this.forceBlocked) {
        this.clearTimers();
        Object.keys(FEED_CONFIGS).forEach(sym => {
          this.failStreak.set(sym, 99);
          this.engine.setMarketFeedFallback(sym, 'Simulated fallback test enabled');
        });
      } else {
        this.failStreak.clear();
        this.refreshNow();
      }
    }

    scheduleAll() {
      this.clearTimers();
      if (!this.engine.state.settings.livePricesEnabled) {
        Object.keys(FEED_CONFIGS).forEach(sym => {
          this.engine.setMarketFeedFallback(sym, 'Live prices disabled in Settings');
        });
        return;
      }
      if (this.forceBlocked) {
        Object.keys(FEED_CONFIGS).forEach(sym => {
          this.engine.setMarketFeedFallback(sym, 'Fallback test mode active');
        });
        return;
      }
      // On http(s) origins, prefer atomic server proxy /api/markets first!
      const isHttp = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
      if (isHttp && this.proxyAvailable !== false) {
        this.pollServerProxy();
      } else {
        this.scheduleDirectAll();
      }
    }

    refreshNow() {
      if (!this.engine.state.settings.livePricesEnabled) return;
      this.backoff.clear();
      this.failStreak.clear();
      this.proxyAvailable = null;
      this.scheduleAll();
    }

    applyQuoteSuccess(sym, quote) {
      this.failStreak.delete(sym);
      this.backoff.delete(sym);
      this.engine.applyLiveQuote(sym, quote);
    }

    recordMarketFailure(sym, errMsg) {
      const prev = this.failStreak.get(sym) || 0;
      const next = prev + 1;
      this.failStreak.set(sym, next);
      const m = this.engine.getMarket(sym);
      const wasLive = m.feed && (m.feed.status === 'live' || m.feed.status === 'proxy');
      // Anti-flapping hysteresis: hold last valid live/proxy price through 1 transient error;
      // drop honestly to SIM only after 2 consecutive misses (or on initial connect failure).
      if (!wasLive || next >= 2) {
        this.engine.setMarketFeedFallback(sym, errMsg);
      }
    }

    async pollServerProxy() {
      if (!this.running || !this.engine.state.settings.livePricesEnabled || this.forceBlocked) return;
      if (typeof document !== 'undefined' && document.hidden) return;

      let missingSyms = [];
      let proxyOk = false;
      try {
        const data = await fetchJsonWithTimeout('/api/markets', 6000, true);
        if (data && data.markets && typeof data.markets === 'object') {
          proxyOk = true;
          this.proxyAvailable = true;
          Object.keys(FEED_CONFIGS).forEach(sym => {
            const q = data.markets[sym];
            if (q && Number.isFinite(Number(q.price)) && Number(q.price) > 0) {
              this.applyQuoteSuccess(sym, {
                price: Number(q.price),
                bid: Number.isFinite(Number(q.bid)) && Number(q.bid) > 0 ? Number(q.bid) : null,
                ask: Number.isFinite(Number(q.ask)) && Number(q.ask) > 0 ? Number(q.ask) : null,
                source: q.source || '/api/markets',
                kind: q.kind || 'live',
                badge: q.badge || (q.kind === 'proxy' ? 'PROXY' : 'LIVE'),
                detail: q.detail || q.source || 'Server proxy',
                apiTime: q.apiTime || q.fetchedAt || data.generatedAt || null,
                url: '/api/markets',
                intervalSec: Math.round(this.proxyIntervalMs / 1000)
              });
            } else {
              missingSyms.push(sym);
            }
          });
        }
      } catch (e) {
        this.proxyAvailable = false;
      }

      if (!proxyOk) {
        // Fallback smoothly to direct browser CORS polling (e.g. local static server / file artifact)
        this.scheduleDirectAll();
        return;
      }

      // Fill any single missing market via direct browser CORS fallback
      if (missingSyms.length) {
        missingSyms.forEach((sym, i) => {
          setTimeout(() => this.pollDirectMarket(sym, true), 150 + i * 250);
        });
      }

      if (this.running && this.engine.state.settings.livePricesEnabled && !this.forceBlocked) {
        this.proxyTimer = setTimeout(() => this.pollServerProxy(), this.proxyIntervalMs);
      }
    }

    scheduleDirectAll() {
      this.timers.forEach(id => clearTimeout(id));
      this.timers.clear();
      const syms = Object.keys(FEED_CONFIGS);
      syms.forEach((sym, i) => {
        const delay = 150 + i * 350;
        const tid = setTimeout(() => this.pollDirectMarket(sym, false), delay);
        this.timers.set(sym, tid);
      });
    }

    async pollDirectMarket(sym, oneShot = false) {
      if (!this.running || !this.engine.state.settings.livePricesEnabled) return;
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
            const json = await fetchJsonWithTimeout(src.url, 5500, false);
            const parsed = src.parse(json);
            if (parsed && Number.isFinite(parsed.price) && parsed.price > 0) {
              this.applyQuoteSuccess(sym, {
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
        this.recordMarketFailure(sym, lastErr);
        const tries = (this.backoff.get(sym) || 0) + 1;
        this.backoff.set(sym, Math.min(tries, 4));
      }

      if (!oneShot && this.running && this.engine.state.settings.livePricesEnabled && !this.forceBlocked) {
        const failTries = this.backoff.get(sym) || 0;
        const nextMs = success ? cfg.intervalMs : Math.min(60000, cfg.intervalMs * (1 + failTries));
        const tid = setTimeout(() => this.pollDirectMarket(sym, false), nextMs);
        this.timers.set(sym, tid);
      }
    }
  }

  global.TPTFeeds = { FEED_CONFIGS, LiveFeedManager };
})(window);
