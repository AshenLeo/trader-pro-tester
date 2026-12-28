// Zero-dependency Netlify Serverless Function: /api/markets & /.netlify/functions/markets
// Proxies free, keyless public market feeds with short TTL caching and per-market fallbacks.

const SOURCES = {
  BTCUSD: {
    intervalSec: 6,
    candidates: [
      {
        name: 'OKX Spot',
        kind: 'live',
        badge: 'LIVE',
        url: 'https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT',
        parse: d => {
          const x = d?.data?.[0];
          return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), detail: 'BTC-USDT Spot' };
        }
      },
      {
        name: 'Coinbase Spot',
        kind: 'live',
        badge: 'LIVE',
        url: 'https://api.coinbase.com/v2/prices/BTC-USD/spot',
        parse: d => ({ price: Number(d?.data?.amount), detail: 'BTC-USD Spot' })
      },
      {
        name: 'CoinGecko',
        kind: 'live',
        badge: 'LIVE',
        url: 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
        parse: d => ({ price: Number(d?.bitcoin?.usd), detail: 'BTC/USD Agg.' })
      }
    ]
  },
  XAUUSD: {
    intervalSec: 8,
    candidates: [
      {
        name: 'gold-api.com',
        kind: 'live',
        badge: 'LIVE',
        url: 'https://api.gold-api.com/price/XAU',
        parse: d => ({ price: Number(d?.price), apiTime: d?.updatedAt || null, detail: 'XAU Spot USD/oz' })
      },
      {
        name: 'OKX XAU Perp',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://www.okx.com/api/v5/market/ticker?instId=XAU-USDT-SWAP',
        parse: d => {
          const x = d?.data?.[0];
          return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), detail: 'XAU-USDT-SWAP Proxy' };
        }
      },
      {
        name: 'Coinbase PAXG',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://api.coinbase.com/v2/prices/PAXG-USD/spot',
        parse: d => ({ price: Number(d?.data?.amount), detail: 'PAXG Gold Token Proxy' })
      }
    ]
  },
  XAGUSD: {
    intervalSec: 10,
    candidates: [
      {
        name: 'gold-api.com',
        kind: 'live',
        badge: 'LIVE',
        url: 'https://api.gold-api.com/price/XAG',
        parse: d => ({ price: Number(d?.price), apiTime: d?.updatedAt || null, detail: 'XAG Spot USD/oz' })
      },
      {
        name: 'OKX XAG Perp',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://www.okx.com/api/v5/market/ticker?instId=XAG-USDT-SWAP',
        parse: d => {
          const x = d?.data?.[0];
          return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), detail: 'XAG-USDT-SWAP Proxy' };
        }
      }
    ]
  },
  EURUSD: {
    intervalSec: 60,
    candidates: [
      {
        name: 'Frankfurter ECB',
        kind: 'live',
        badge: 'LIVE ECB',
        url: 'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD',
        parse: d => ({ price: Number(d?.rates?.USD), apiTime: d?.date || null, detail: `ECB Daily Rate (${d?.date || 'latest'})` })
      },
      {
        name: 'ExchangeRate-API',
        kind: 'live',
        badge: 'LIVE ECB',
        url: 'https://open.er-api.com/v6/latest/EUR',
        parse: d => ({ price: Number(d?.rates?.USD), apiTime: d?.time_last_update_utc || null, detail: 'Open FX Daily Rate' })
      }
    ]
  },
  USOIL: {
    intervalSec: 10,
    candidates: [
      {
        name: 'OKX WTI Perp',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://www.okx.com/api/v5/market/ticker?instId=CL-USDT-SWAP',
        parse: d => {
          const x = d?.data?.[0];
          return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), detail: 'CL-USDT-SWAP Proxy' };
        }
      }
    ]
  },
  NAS100: {
    intervalSec: 8,
    candidates: [
      {
        name: 'OKX US100 Perp',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://www.okx.com/api/v5/market/ticker?instId=US100-USDT-SWAP',
        parse: d => {
          const x = d?.data?.[0];
          return { price: Number(x?.last), bid: Number(x?.bidPx), ask: Number(x?.askPx), detail: 'US100-USDT-SWAP Proxy' };
        }
      }
    ]
  },
  US30: {
    intervalSec: 10,
    candidates: [
      {
        name: 'Gate.io US30 Perp',
        kind: 'proxy',
        badge: 'PROXY',
        url: 'https://api.gateio.ws/api/v4/futures/usdt/tickers?contract=US30_USDT',
        parse: d => {
          const x = Array.isArray(d) ? d[0] : null;
          return { price: Number(x?.last), detail: 'US30_USDT Perp Proxy' };
        }
      }
    ]
  }
};

let cache = { ts: 0, payload: null };
const lastGood = {};
const CACHE_TTL_MS = 5000;

async function fetchJson(url, timeoutMs = 4500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'TraderProLive/1.0' },
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMarket(symbol, cfg) {
  let lastErr = 'All sources unavailable';
  for (const src of cfg.candidates) {
    try {
      const json = await fetchJson(src.url, 4500);
      const parsed = src.parse(json);
      if (parsed && Number.isFinite(parsed.price) && parsed.price > 0) {
        const quote = {
          symbol,
          price: parsed.price,
          bid: Number.isFinite(parsed.bid) && parsed.bid > 0 ? parsed.bid : null,
          ask: Number.isFinite(parsed.ask) && parsed.ask > 0 ? parsed.ask : null,
          source: src.name,
          kind: src.kind,
          badge: src.badge,
          detail: parsed.detail || src.name,
          apiTime: parsed.apiTime || null,
          intervalSec: cfg.intervalSec,
          fetchedAt: new Date().toISOString(),
          stale: false
        };
        lastGood[symbol] = quote;
        return { ok: true, quote };
      }
      lastErr = `${src.name}: invalid price`;
    } catch (e) {
      lastErr = `${src.name}: ${e?.name === 'AbortError' ? 'timeout' : (e?.message || 'fetch error')}`;
    }
  }
  if (lastGood[symbol]) {
    return { ok: true, quote: { ...lastGood[symbol], stale: true, lastError: lastErr } };
  }
  return { ok: false, symbol, error: lastErr };
}

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=0, s-maxage=6, stale-while-revalidate=12',
  'X-Content-Type-Options': 'nosniff'
};

export const handler = async event => {
  if (event?.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: HEADERS, body: '' };
  }

  try {
    const now = Date.now();
    if (cache.payload && now - cache.ts < CACHE_TTL_MS) {
      return {
        statusCode: 200,
        headers: HEADERS,
        body: JSON.stringify({ ...cache.payload, cached: true })
      };
    }

    const entries = await Promise.all(
      Object.entries(SOURCES).map(([sym, cfg]) => fetchMarket(sym, cfg))
    );

    const markets = {};
    const errors = {};
    let live = 0;
    let proxy = 0;
    let unavailable = 0;

    for (const res of entries) {
      if (res.ok) {
        const q = res.quote;
        markets[q.symbol] = q;
        if (q.kind === 'proxy') proxy++;
        else live++;
      } else {
        errors[res.symbol] = res.error;
        unavailable++;
      }
    }

    const payload = {
      ok: live + proxy > 0,
      cached: false,
      generatedAt: new Date().toISOString(),
      counts: { live, proxy, unavailable, total: Object.keys(SOURCES).length },
      markets,
      errors
    };

    if (payload.ok) {
      cache = { ts: now, payload };
    }

    return {
      statusCode: payload.ok ? 200 : 502,
      headers: HEADERS,
      body: JSON.stringify(payload)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: HEADERS,
      body: JSON.stringify({
        ok: false,
        error: err?.message || 'Internal server error',
        generatedAt: new Date().toISOString()
      })
    };
  }
};
