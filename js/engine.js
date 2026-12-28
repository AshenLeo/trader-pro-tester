/* =====================================================================
   MUSE TRADER PRO LIVE — Trading Engine
   Bid/Ask/High/Low, Pending Orders, Partial Close, Close All, Breakeven,
   Trailing Stop, Tool Favourites/Recents, Notes & localStorage Persistence
   ===================================================================== */
(function (global) {
  const STORAGE_KEY = 'muse_trader_pro_live_v4';
  const memFallback = new Map();
  const safeGet = k => { try { return global.localStorage.getItem(k); } catch { return memFallback.get(k) || null; } };
  const safeSet = (k, v) => { try { global.localStorage.setItem(k, v); } catch { memFallback.set(k, v); } };

  const defaultSettings = () => ({
    startingBalanceAED: 10000,
    minRiskAED: 70,
    maxRiskAED: 80,
    defaultRiskAED: 75,
    strictRiskBand: true,
    defaultTimeframe: 'H4',
    usdToAed: global.TPTData.DEFAULT_USD_AED,
    leverage: 100,
    simRunning: true,
    simSpeed: 1,
    volatilityMult: 1,
    autoSlTp: true,
    dailyLossCapAED: 225,
    maxOpenTrades: 3,
    animationsEnabled: true,
    toastsEnabled: true,
    soundEnabled: false,
    livePricesEnabled: true
  });

  function createSeededRng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function generateCandlesForMarket(spec, tf, currentPrice) {
    const rng = createSeededRng(hashString(`${spec.id}_${tf.id}`));
    const count = tf.count;
    const now = Date.now();
    const stepMs = tf.minutes * 60 * 1000;
    const candles = [];
    const driftDir = spec.h4BiasBase === 'BULLISH' ? 1 : spec.h4BiasBase === 'BEARISH' ? -1 : 0;
    const volBase = spec.basePrice * spec.volatility * tf.volScale * 2.1;

    let p = currentPrice * (1 - driftDir * 0.008 * Math.min(tf.volScale, 2.0));
    const raw = [];
    for (let i = 0; i < count; i++) {
      const wave = Math.sin(i * 0.28) * volBase * 0.35;
      const noise = (rng() - 0.5) * volBase * 2.05;
      const trend = driftDir * volBase * 0.14;
      const open = p;
      const close = Math.max(spec.pipSize * 5, open + noise + trend + wave * 0.22);
      const wickUp = Math.abs(rng()) * volBase * 1.1;
      const wickDn = Math.abs(rng()) * volBase * 1.1;
      raw.push({
        time: now - (count - 1 - i) * stepMs,
        open,
        high: Math.max(open, close) + wickUp,
        low: Math.max(spec.pipSize, Math.min(open, close) - wickDn),
        close,
        volume: Math.round(140 + rng() * 960 * (tf.emphasis ? 1.5 : 1))
      });
      p = close;
    }

    const lastClose = raw[raw.length - 1].close;
    const shift = currentPrice - lastClose;
    for (let i = 0; i < raw.length; i++) {
      const w = (i + 1) / raw.length;
      const adj = shift * (0.35 + 0.65 * w);
      candles.push({
        time: raw[i].time,
        open: Number((raw[i].open + adj).toFixed(spec.decimals)),
        high: Number((raw[i].high + adj).toFixed(spec.decimals)),
        low: Number((raw[i].low + adj).toFixed(spec.decimals)),
        close: Number((raw[i].close + adj).toFixed(spec.decimals)),
        volume: raw[i].volume
      });
    }
    const last = candles[candles.length - 1];
    last.close = Number(currentPrice.toFixed(spec.decimals));
    last.high = Math.max(last.high, currentPrice);
    last.low = Math.min(last.low, currentPrice);
    return candles;
  }

  class DemoTradingEngine {
    constructor() {
      this.listeners = new Set();
      this.candleCache = new Map();
      this.state = this.loadState();
      this.initSparklines();
      if (!this.state.signalFeed.length) {
        this.pushFeed('INFO', 'SYSTEM', 'Muse Trader Pro Live ready · live/proxy feeds active.');
      }
    }

    createFreshState() {
      const settings = defaultSettings();
      const now = Date.now();
      const markets = {};
      global.TPTData.MARKET_SPECS.forEach(spec => {
        const open24h = Number((spec.basePrice * (spec.h4BiasBase === 'BULLISH' ? 0.9962 : spec.h4BiasBase === 'BEARISH' ? 1.0038 : 0.9997)).toFixed(spec.decimals));
        const hi = Number((Math.max(spec.basePrice, open24h) + spec.atrH4 * 0.45).toFixed(spec.decimals));
        const lo = Number((Math.min(spec.basePrice, open24h) - spec.atrH4 * 0.42).toFixed(spec.decimals));
        markets[spec.id] = {
          spec,
          price: spec.basePrice,
          open24h,
          high24h: hi,
          low24h: lo,
          prevPrice: spec.basePrice,
          lastTickDir: 0,
          sparkline: [],
          favorite: Boolean(spec.favorite),
          liveBid: null,
          liveAsk: null,
          slTpGuardUntil: 0,
          feed: {
            status: 'connecting',
            kind: 'connecting',
            badge: 'CONNECTING',
            source: 'Connecting…',
            detail: 'Fetching live quote',
            updatedAt: null,
            apiTime: null,
            lastError: null,
            rebased: false,
            pollCount: 0,
            intervalSec: 0
          }
        };
      });

      const history = global.TPTData.createSeedHistory(now).map((t, idx) => ({
        ...t,
        confluenceScore: t.confluenceScore || (idx % 2 === 0 ? 84 : 74),
        h4Bias: t.h4Bias || (t.side === 'BUY' ? 'BULLISH' : 'BEARISH'),
        tags: t.tags || [t.plan, 'H4-Aligned', 'H4'],
        snapshotLabel: `${t.symbol} · ${t.timeframe || 'H4'} · ${t.plan}`
      }));
      const realizedAED = history.reduce((sum, t) => sum + t.pnlAED, 0);

      const openPositions = global.TPTData.createSeedOpenPositions(now).map(p => ({
        ...p,
        trailingStop: false,
        initialSlDist: Math.abs(p.entryPrice - p.sl),
        confluenceScore: p.symbol === 'XAUUSD' ? 88 : 77,
        h4Bias: p.side === 'BUY' ? 'BULLISH' : 'BEARISH'
      }));

      return {
        version: 2,
        settings,
        balanceAED: Number((settings.startingBalanceAED + realizedAED).toFixed(2)),
        markets,
        openPositions,
        pendingOrders: [],
        history,
        confluenceOverrides: {},
        alerts: [
          { id: 'ALT-1', symbol: 'XAUUSD', condition: 'above', price: 3618.00, note: 'Gold push toward resistance', active: true, triggered: false, createdAt: now - 3600000 },
          { id: 'ALT-2', symbol: 'EURUSD', condition: 'below', price: 1.06720, note: 'EURUSD H4 continuation check', active: true, triggered: false, createdAt: now - 1800000 }
        ],
        checklistProgress: {},
        toolFavorites: ['pos-size', 'rr-calc', 'h4-countdown', 'chk-confluence'],
        recentTools: ['pos-size', 'risk-aed'],
        scratchNotes: 'MUSE TRADER PRO LIVE NOTES:\n- Always confirm H4 bias first.\n- Keep risk strictly 70–80 AED.\n- Wait for Plan A/B confirmation.',
        signalFeed: [],
        orderSeq: 205
      };
    }

    loadState() {
      try {
        const raw = safeGet(STORAGE_KEY);
        if (!raw) return this.createFreshState();
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.markets || !parsed.settings) return this.createFreshState();
        const fresh = this.createFreshState();
        fresh.settings = { ...fresh.settings, ...parsed.settings };
        fresh.balanceAED = Number.isFinite(parsed.balanceAED) ? parsed.balanceAED : fresh.balanceAED;
        fresh.openPositions = Array.isArray(parsed.openPositions) ? parsed.openPositions : fresh.openPositions;
        fresh.pendingOrders = Array.isArray(parsed.pendingOrders) ? parsed.pendingOrders : [];
        fresh.history = Array.isArray(parsed.history) ? parsed.history : fresh.history;
        fresh.alerts = Array.isArray(parsed.alerts) ? parsed.alerts : fresh.alerts;
        fresh.confluenceOverrides = parsed.confluenceOverrides || {};
        fresh.checklistProgress = parsed.checklistProgress || {};
        fresh.toolFavorites = Array.isArray(parsed.toolFavorites) ? parsed.toolFavorites : fresh.toolFavorites;
        fresh.recentTools = Array.isArray(parsed.recentTools) ? parsed.recentTools : fresh.recentTools;
        fresh.scratchNotes = typeof parsed.scratchNotes === 'string' ? parsed.scratchNotes : fresh.scratchNotes;
        fresh.signalFeed = Array.isArray(parsed.signalFeed) ? parsed.signalFeed : [];
        fresh.orderSeq = parsed.orderSeq || 205;
        Object.keys(fresh.markets).forEach(sym => {
          const pm = parsed.markets[sym];
          if (pm) {
            if (Number.isFinite(pm.price)) fresh.markets[sym].price = pm.price;
            if (Number.isFinite(pm.high24h)) fresh.markets[sym].high24h = pm.high24h;
            if (Number.isFinite(pm.low24h)) fresh.markets[sym].low24h = pm.low24h;
            fresh.markets[sym].favorite = Boolean(pm.favorite);
          }
          if (!fresh.settings.livePricesEnabled) {
            fresh.markets[sym].feed = {
              ...fresh.markets[sym].feed,
              status: 'sim',
              kind: 'sim',
              badge: 'SIM',
              source: 'Simulated',
              detail: 'Live prices off'
            };
          }
        });
        return fresh;
      } catch (e) {
        return this.createFreshState();
      }
    }

    saveState() {
      try {
        const slim = {
          version: this.state.version,
          settings: this.state.settings,
          balanceAED: this.state.balanceAED,
          markets: Object.fromEntries(
            Object.entries(this.state.markets).map(([k, m]) => [k, {
              price: m.price, high24h: m.high24h, low24h: m.low24h, favorite: m.favorite
            }])
          ),
          openPositions: this.state.openPositions,
          pendingOrders: this.state.pendingOrders,
          history: this.state.history,
          alerts: this.state.alerts,
          confluenceOverrides: this.state.confluenceOverrides,
          checklistProgress: this.state.checklistProgress,
          toolFavorites: this.state.toolFavorites,
          recentTools: this.state.recentTools,
          scratchNotes: this.state.scratchNotes,
          signalFeed: this.state.signalFeed.slice(0, 45),
          orderSeq: this.state.orderSeq
        };
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(slim));
      } catch (e) {}
    }

    initSparklines() {
      Object.values(this.state.markets).forEach(m => {
        const rng = createSeededRng(hashString(m.spec.id + '_spark'));
        const pts = [];
        for (let i = 0; i < 28; i++) {
          const t = i / 27;
          const noise = (rng() - 0.5) * m.spec.basePrice * m.spec.volatility * 3.6;
          pts.push(Number((m.open24h + (m.price - m.open24h) * t + noise * (1 - t * 0.7)).toFixed(m.spec.decimals)));
        }
        pts.push(m.price);
        m.sparkline = pts;
      });
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(event = { type: 'tick' }) {
      this.listeners.forEach(fn => fn(event));
    }

    pushFeed(level, symbol, message) {
      const time = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour12: false });
      this.state.signalFeed.unshift({ id: `${Date.now()}-${Math.random()}`, time, level, symbol, message });
      if (this.state.signalFeed.length > 50) this.state.signalFeed.length = 50;
    }

    getMarket(symbol) {
      return this.state.markets[symbol] || this.state.markets.XAUUSD;
    }

    getBidAsk(symbol) {
      const m = this.getMarket(symbol);
      if (m.liveBid && m.liveAsk && m.liveAsk >= m.liveBid && (m.feed.status === 'live' || m.feed.status === 'proxy')) {
        return {
          bid: Number(m.liveBid.toFixed(m.spec.decimals)),
          ask: Number(m.liveAsk.toFixed(m.spec.decimals)),
          spread: Number((m.liveAsk - m.liveBid).toFixed(m.spec.decimals))
        };
      }
      const half = m.spec.spread / 2;
      return {
        bid: Number((m.price - half).toFixed(m.spec.decimals)),
        ask: Number((m.price + half).toFixed(m.spec.decimals)),
        spread: m.spec.spread
      };
    }

    isMarketLive(symbol) {
      const m = this.getMarket(symbol);
      return m.feed && (m.feed.status === 'live' || m.feed.status === 'proxy') && m.feed.updatedAt && (Date.now() - m.feed.updatedAt < Math.max(90000, (m.feed.intervalSec || 10) * 5000));
    }

    applyLiveQuote(symbol, q) {
      const m = this.getMarket(symbol);
      const spec = m.spec;
      const nextPrice = Number(q.price.toFixed(spec.decimals));
      if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;

      // Outlier protection once already synced to live feed
      if (m.feed.rebased && Math.abs(nextPrice - m.price) / m.price > 0.10) {
        return;
      }

      const now = Date.now();
      const firstLiveSync = !m.feed.rebased;
      const oldPrice = m.price;
      const delta = nextPrice - oldPrice;

      if (firstLiveSync) {
        // Rebase market reference levels, sparkline, candles, AND open positions smoothly
        // so seed -> live transition NEVER falsely triggers SL/TP!
        m.open24h = Number((m.open24h + delta).toFixed(spec.decimals));
        m.high24h = Number((Math.max(m.high24h + delta, nextPrice)).toFixed(spec.decimals));
        m.low24h = Number((Math.min(m.low24h + delta, nextPrice)).toFixed(spec.decimals));
        m.sparkline = m.sparkline.map(v => Number((v + delta).toFixed(spec.decimals)));
        global.TPTData.TIMEFRAMES.forEach(tf => this.candleCache.delete(`${spec.id}_${tf.id}`));
        this.state.openPositions.forEach(pos => {
          if (pos.symbol === symbol) {
            pos.entryPrice = Number((pos.entryPrice + delta).toFixed(spec.decimals));
            if (pos.sl) pos.sl = Number((pos.sl + delta).toFixed(spec.decimals));
            if (pos.tp) pos.tp = Number((pos.tp + delta).toFixed(spec.decimals));
          }
        });
        m.slTpGuardUntil = now + 2500;
        m.feed.rebased = true;
        this.pushFeed('LIVE', symbol, `Synced ${q.badge} feed (${q.source}) @ ${global.TPTStrategy.formatPrice(nextPrice, spec.decimals)}`);
      }

      m.prevPrice = m.price;
      m.price = nextPrice;
      m.liveBid = Number.isFinite(q.bid) && q.bid > 0 ? q.bid : null;
      m.liveAsk = Number.isFinite(q.ask) && q.ask > 0 ? q.ask : null;
      m.high24h = Math.max(m.high24h, nextPrice);
      m.low24h = Math.min(m.low24h, nextPrice);
      m.lastTickDir = m.price > m.prevPrice ? 1 : m.price < m.prevPrice ? -1 : m.lastTickDir;
      m.sparkline.push(nextPrice);
      if (m.sparkline.length > 36) m.sparkline.shift();

      global.TPTData.TIMEFRAMES.forEach(tf => {
        const key = `${spec.id}_${tf.id}`;
        if (this.candleCache.has(key)) {
          const arr = this.candleCache.get(key);
          const last = arr[arr.length - 1];
          last.close = nextPrice;
          if (nextPrice > last.high) last.high = nextPrice;
          if (nextPrice < last.low) last.low = nextPrice;
        }
      });

      m.feed = {
        ...m.feed,
        status: q.kind === 'proxy' ? 'proxy' : 'live',
        kind: q.kind || 'live',
        badge: q.badge || 'LIVE',
        source: q.source,
        detail: q.detail || q.source,
        updatedAt: now,
        apiTime: q.apiTime || null,
        lastError: null,
        pollCount: (m.feed.pollCount || 0) + 1,
        intervalSec: q.intervalSec || 10,
        url: q.url || ''
      };

      this.emit({ type: 'live_quote', symbol, price: nextPrice });
    }

    setMarketFeedFallback(symbol, reason = 'Fallback to simulation') {
      const m = this.getMarket(symbol);
      const changed = m.feed.status !== 'sim';
      m.feed = {
        ...m.feed,
        status: 'sim',
        kind: 'sim',
        badge: 'SIM',
        source: 'Simulated',
        detail: reason,
        lastError: reason
      };
      m.liveBid = null;
      m.liveAsk = null;
      if (changed) {
        this.pushFeed('SIM', symbol, `Feed fallback to SIM (${reason})`);
        this.emit({ type: 'feed_status', symbol });
      }
    }

    getFeedSummary() {
      const list = this.getMarketList();
      const liveCount = list.filter(m => m.feed.status === 'live').length;
      const proxyCount = list.filter(m => m.feed.status === 'proxy').length;
      const connectingCount = list.filter(m => m.feed.status === 'connecting').length;
      const simCount = list.length - liveCount - proxyCount - connectingCount;
      return { liveCount, proxyCount, connectingCount, simCount, total: list.length };
    }

    getMarketList() {
      return global.TPTData.MARKET_SPECS.map(s => this.state.markets[s.id]);
    }

    getCandles(symbol, tfId = 'H4') {
      const key = `${symbol}_${tfId}`;
      const market = this.getMarket(symbol);
      const tf = global.TPTData.TIMEFRAMES.find(t => t.id === tfId) || global.TPTData.TIMEFRAMES[4];
      if (!this.candleCache.has(key)) {
        this.candleCache.set(key, generateCandlesForMarket(market.spec, tf, market.price));
      }
      return this.candleCache.get(key);
    }

    getIndicators(symbol, tfId = 'H4') {
      const candles = this.getCandles(symbol, tfId);
      return global.TPTIndicators ? global.TPTIndicators.analyzeCandles(candles) : null;
    }

    getStrategy(symbol) {
      const market = this.getMarket(symbol);
      const ov = this.state.confluenceOverrides[symbol] || {};
      const h4Ind = this.getIndicators(symbol, 'H4');
      return global.TPTStrategy.evaluateStrategy(market, this.state.settings, ov, h4Ind);
    }

    cycleConfluenceOverride(symbol, factorKey) {
      const strat = this.getStrategy(symbol);
      const current = strat.checklist.find(c => c.key === factorKey)?.status || 'pass';
      const next = current === 'pass' ? 'warn' : current === 'warn' ? 'fail' : 'pass';
      if (!this.state.confluenceOverrides[symbol]) this.state.confluenceOverrides[symbol] = {};
      this.state.confluenceOverrides[symbol][factorKey] = next;
      this.saveState();
      this.emit({ type: 'strategy', symbol });
      return next;
    }

    resetConfluenceOverrides(symbol) {
      if (symbol) delete this.state.confluenceOverrides[symbol];
      else this.state.confluenceOverrides = {};
      this.saveState();
      this.emit({ type: 'strategy', symbol });
    }

    toggleFavorite(symbol) {
      const m = this.getMarket(symbol);
      m.favorite = !m.favorite;
      this.saveState();
      this.emit({ type: 'watchlist', symbol });
    }

    toggleToolFavorite(toolId) {
      const idx = this.state.toolFavorites.indexOf(toolId);
      if (idx >= 0) this.state.toolFavorites.splice(idx, 1);
      else this.state.toolFavorites.push(toolId);
      this.saveState();
      this.emit({ type: 'tools' });
    }

    recordRecentTool(toolId) {
      this.state.recentTools = [toolId, ...this.state.recentTools.filter(id => id !== toolId)].slice(0, 6);
      this.saveState();
    }

    getPositionMetrics(pos) {
      const m = this.getMarket(pos.symbol);
      const spec = m.spec;
      const usdToAed = this.state.settings.usdToAed;
      const dir = pos.side === 'BUY' ? 1 : -1;
      const exitRef = pos.side === 'BUY' ? (m.price - spec.spread / 2) : (m.price + spec.spread / 2);
      const priceDiff = (exitRef - pos.entryPrice) * dir;
      const pips = priceDiff / spec.pipSize;
      const pnlUSD = priceDiff * pos.lots * spec.contractSize;
      const pnlAED = pnlUSD * usdToAed;
      const slDist = pos.initialSlDist || Math.abs(pos.entryPrice - pos.sl);
      const riskUSD = Math.abs(pos.entryPrice - pos.sl) * pos.lots * spec.contractSize;
      const riskAED = riskUSD * usdToAed;
      const rMultiple = slDist > 0 ? priceDiff / slDist : 0;

      const notionalUSD = spec.id === 'EURUSD'
        ? pos.lots * spec.contractSize
        : pos.lots * spec.contractSize * pos.entryPrice;
      const marginAED = (notionalUSD / Math.max(1, this.state.settings.leverage)) * usdToAed;
      const ageMins = Math.max(0, Math.floor((Date.now() - pos.openTime) / 60000));
      const duration = ageMins >= 60 ? `${Math.floor(ageMins / 60)}h ${ageMins % 60}m` : `${ageMins}m`;

      return { currentPrice: m.price, priceDiff, pips, pnlUSD, pnlAED, riskAED, rMultiple, marginAED, duration };
    }

    getAccountStats(equityRange = 'all') {
      const openDetails = this.state.openPositions.map(p => ({ pos: p, m: this.getPositionMetrics(p) }));
      const floatingPnLAED = openDetails.reduce((s, d) => s + d.m.pnlAED, 0);
      const marginUsedAED = openDetails.reduce((s, d) => s + d.m.marginAED, 0);
      const equityAED = this.state.balanceAED + floatingPnLAED;
      const freeMarginAED = Math.max(0, equityAED - marginUsedAED);
      const marginLevel = marginUsedAED > 0 ? (equityAED / marginUsedAED) * 100 : Infinity;

      const history = this.state.history;
      const wins = history.filter(t => t.pnlAED > 0);
      const losses = history.filter(t => t.pnlAED < 0);
      const winRate = history.length ? (wins.length / history.length) * 100 : 0;
      const totalRealizedAED = history.reduce((s, t) => s + t.pnlAED, 0);
      const grossProfit = wins.reduce((s, t) => s + t.pnlAED, 0);
      const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlAED, 0));
      const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;
      const avgWin = wins.length ? grossProfit / wins.length : 0;
      const avgLoss = losses.length ? grossLoss / losses.length : 0;
      const avgR = history.length ? history.reduce((s, t) => s + (t.rMultiple || 0), 0) / history.length : 0;
      const expectancyAED = history.length ? totalRealizedAED / history.length : 0;

      const bestTrade = history.length ? history.reduce((b, t) => (t.pnlAED > b.pnlAED ? t : b), history[0]) : null;
      const worstTrade = history.length ? history.reduce((w, t) => (t.pnlAED < w.pnlAED ? t : w), history[0]) : null;

      // Best market by net PnL
      const byMarket = {};
      history.forEach(t => { byMarket[t.symbol] = (byMarket[t.symbol] || 0) + t.pnlAED; });
      const bestMarket = Object.entries(byMarket).sort((a, b) => b[1] - a[1])[0] || null;

      // Streaks
      let curWin = 0, curLoss = 0, maxWin = 0, maxLoss = 0;
      const chrono = [...history].sort((a, b) => a.closeTime - b.closeTime);
      chrono.forEach(t => {
        if (t.pnlAED > 0) { curWin++; curLoss = 0; maxWin = Math.max(maxWin, curWin); }
        else if (t.pnlAED < 0) { curLoss++; curWin = 0; maxLoss = Math.max(maxLoss, curLoss); }
      });

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todayClosedAED = history
        .filter(t => t.closeTime >= startOfDay.getTime())
        .reduce((s, t) => s + t.pnlAED, 0);
      const dailyPnLAED = todayClosedAED + floatingPnLAED;

      // Filter equity curve by day / week / all
      const cutoff = equityRange === 'day'
        ? Date.now() - 86400000
        : equityRange === 'week'
          ? Date.now() - 7 * 86400000
          : 0;
      const filteredChrono = chrono.filter(t => t.closeTime >= cutoff);
      const priorSum = chrono.filter(t => t.closeTime < cutoff).reduce((s, t) => s + t.pnlAED, 0);

      let running = this.state.settings.startingBalanceAED + priorSum;
      let peak = running;
      let maxDdAED = 0;
      const equityCurve = [{ label: 'Start', value: Number(running.toFixed(2)), pnl: 0 }];
      filteredChrono.forEach(t => {
        running += t.pnlAED;
        if (running > peak) peak = running;
        maxDdAED = Math.max(maxDdAED, peak - running);
        equityCurve.push({
          label: new Date(t.closeTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          value: Number(running.toFixed(2)),
          pnl: t.pnlAED
        });
      });
      equityCurve.push({ label: 'Live', value: Number(equityAED.toFixed(2)), pnl: floatingPnLAED });

      // Allocation / exposure by market
      const allocMap = {};
      openDetails.forEach(d => {
        allocMap[d.pos.symbol] = (allocMap[d.pos.symbol] || 0) + d.m.marginAED;
      });
      const allocation = Object.entries(allocMap).map(([symbol, marginAED]) => ({
        symbol,
        marginAED,
        pct: marginUsedAED > 0 ? (marginAED / marginUsedAED) * 100 : 0
      })).sort((a, b) => b.marginAED - a.marginAED);

      const readyCount = this.getMarketList().filter(m => {
        const s = this.getStrategy(m.spec.id).signalState;
        return s === 'READY' || s === 'STRONG READY';
      }).length;

      return {
        balanceAED: this.state.balanceAED,
        equityAED,
        floatingPnLAED,
        dailyPnLAED,
        todayClosedAED,
        totalRealizedAED,
        marginUsedAED,
        freeMarginAED,
        marginLevel,
        openCount: this.state.openPositions.length,
        pendingCount: this.state.pendingOrders.length,
        closedCount: history.length,
        winsCount: wins.length,
        lossesCount: losses.length,
        winRate,
        profitFactor,
        avgWin,
        avgLoss,
        avgR,
        expectancyAED,
        maxDdAED,
        maxDdPct: peak > 0 ? (maxDdAED / peak) * 100 : 0,
        bestTrade,
        worstTrade,
        bestMarket,
        streaks: { curWin, curLoss, maxWin, maxLoss },
        equityCurve,
        allocation,
        readyCount
      };
    }

    tick() {
      if (!this.state.settings.simRunning) return;
      const volMult = Number(this.state.settings.volatilityMult) || 1;
      const sess = global.TPTStrategy.getActiveSessionInfo();
      const sessScale = sess.overlap ? 1.0 : (sess.london || sess.ny) ? 0.78 : 0.48;
      const events = [];

      Object.values(this.state.markets).forEach(m => {
        const spec = m.spec;
        // Skip simulated micro-drift while connecting OR when a healthy LIVE/PROXY quote is active!
        if (m.feed?.status === 'connecting' || this.isMarketLive(spec.id)) {
          return;
        }
        m.prevPrice = m.price;
        // Smooth bell-shaped micro-tick (sum of 3 uniforms centered at 0) — realistic order-book noise
        const gauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 3.2;
        const cryptoBoost = spec.id === 'BTCUSD' ? 1.15 : sessScale;
        const biasPull = spec.h4BiasBase === 'BULLISH' ? 0.015 : spec.h4BiasBase === 'BEARISH' ? -0.015 : 0;
        const meanRev = ((spec.basePrice - m.price) / spec.basePrice) * 0.45;
        // Momentum persistence (tiny inertia like real micro-structure)
        const inertia = (m.lastTickDir || 0) * 0.08;
        const deltaPct = (gauss + inertia + biasPull + meanRev) * spec.volatility * cryptoBoost * volMult;
        m.price = Number(Math.max(spec.pipSize * 10, m.price * (1 + deltaPct)).toFixed(spec.decimals));
        if (m.price > m.high24h) m.high24h = m.price;
        if (m.price < m.low24h) m.low24h = m.price;
        m.lastTickDir = m.price > m.prevPrice ? 1 : m.price < m.prevPrice ? -1 : 0;
        // Sample sparkline lightly so micro-ticks keep a meaningful multi-minute contour
        if (!m._tickN) m._tickN = 0;
        m._tickN++;
        if (m._tickN % 3 === 0) {
          m.sparkline.push(m.price);
          if (m.sparkline.length > 36) m.sparkline.shift();
        } else {
          m.sparkline[m.sparkline.length - 1] = m.price;
        }

        global.TPTData.TIMEFRAMES.forEach(tf => {
          const key = `${spec.id}_${tf.id}`;
          if (this.candleCache.has(key)) {
            const arr = this.candleCache.get(key);
            const last = arr[arr.length - 1];
            last.close = m.price;
            if (m.price > last.high) last.high = m.price;
            if (m.price < last.low) last.low = m.price;
            last.volume += Math.floor(Math.random() * 4 + 1);
          }
        });
      });

      // Trailing stops + Auto SL/TP hits (guarded during seed->live rebase!)
      if (this.state.settings.autoSlTp) {
        const nowMs = Date.now();
        const toClose = [];
        this.state.openPositions.forEach(pos => {
          const m = this.getMarket(pos.symbol);
          if (m.slTpGuardUntil && nowMs < m.slTpGuardUntil) return;
          const dir = pos.side === 'BUY' ? 1 : -1;
          const dist = pos.initialSlDist || Math.abs(pos.entryPrice - pos.sl);
          if (pos.trailingStop && dist > 0) {
            const move = (m.price - pos.entryPrice) * dir;
            if (move > dist * 0.9) {
              const newSl = Number((m.price - dir * dist * 0.7).toFixed(m.spec.decimals));
              if ((dir > 0 && newSl > pos.sl) || (dir < 0 && newSl < pos.sl)) pos.sl = newSl;
            }
          }
          if (pos.side === 'BUY') {
            if (pos.sl && m.price <= pos.sl) toClose.push({ id: pos.id, reason: 'SL Hit' });
            else if (pos.tp && m.price >= pos.tp) toClose.push({ id: pos.id, reason: 'TP Hit' });
          } else {
            if (pos.sl && m.price >= pos.sl) toClose.push({ id: pos.id, reason: 'SL Hit' });
            else if (pos.tp && m.price <= pos.tp) toClose.push({ id: pos.id, reason: 'TP Hit' });
          }
        });
        toClose.forEach(item => {
          const closed = this.closePosition(item.id, item.reason, true);
          if (closed) events.push({ kind: 'trade_closed', trade: closed, tpHit: item.reason === 'TP Hit' });
        });
      }

      // Pending limit order fills
      const filled = [];
      this.state.pendingOrders.forEach(ord => {
        const m = this.getMarket(ord.symbol);
        const hit = (ord.side === 'BUY' && m.price <= ord.limitPrice) ||
                    (ord.side === 'SELL' && m.price >= ord.limitPrice);
        if (hit) filled.push(ord);
      });
      filled.forEach(ord => {
        this.state.pendingOrders = this.state.pendingOrders.filter(o => o.id !== ord.id);
        const pos = this.openPosition({
          symbol: ord.symbol,
          side: ord.side,
          lots: ord.lots,
          sl: ord.sl,
          tp: ord.tp,
          plan: ord.plan,
          timeframe: ord.timeframe,
          notes: `Filled limit @ ${ord.limitPrice}`
        });
        events.push({ kind: 'limit_filled', pos });
      });

      // Price alerts
      this.state.alerts.forEach(alert => {
        if (!alert.active || alert.triggered) return;
        const m = this.getMarket(alert.symbol);
        const hit = (alert.condition === 'above' && m.price >= alert.price) ||
                    (alert.condition === 'below' && m.price <= alert.price);
        if (hit) {
          alert.triggered = true;
          alert.triggeredAt = Date.now();
          this.pushFeed('ALERT', alert.symbol, `Alert triggered: ${alert.symbol} ${alert.condition} ${global.TPTStrategy.formatPrice(alert.price, m.spec.decimals)}`);
          events.push({ kind: 'alert', alert });
        }
      });

      this.emit({ type: 'tick', events });
    }

    applyPriceShock(mode = 'bull', targetSymbol = null) {
      const targets = targetSymbol ? [this.getMarket(targetSymbol)] : Object.values(this.state.markets);
      targets.forEach(m => {
        if (mode === 'reset') m.price = m.spec.basePrice;
        else if (mode === 'bull') m.price = Number((m.price * 1.0085).toFixed(m.spec.decimals));
        else if (mode === 'bear') m.price = Number((m.price * 0.9915).toFixed(m.spec.decimals));
        else if (mode === 'chop') m.price = Number((m.price * (1 + (Math.random() > 0.5 ? 0.004 : -0.004))).toFixed(m.spec.decimals));
        m.high24h = Math.max(m.high24h, m.price);
        m.low24h = Math.min(m.low24h, m.price);
        global.TPTData.TIMEFRAMES.forEach(tf => this.candleCache.delete(`${m.spec.id}_${tf.id}`));
      });
      this.pushFeed('SIM', targetSymbol || 'ALL', `Simulated shock: ${mode.toUpperCase()}`);
      this.saveState();
      this.emit({ type: 'shock', mode });
    }

    openPosition({ symbol, side, lots, sl, tp, plan = 'Manual', timeframe = 'H4', notes = '', confluenceScore = 75, h4Bias = 'BULLISH' }) {
      const m = this.getMarket(symbol);
      const spec = m.spec;
      const ba = this.getBidAsk(symbol);
      const fillPrice = side === 'BUY' ? ba.ask : ba.bid;
      const cleanLots = Math.max(spec.minLot, Number(lots) || spec.minLot);
      const pos = {
        id: `POS-${this.state.orderSeq++}`,
        symbol,
        side,
        lots: Number(cleanLots.toFixed(spec.lotStep < 0.01 ? 3 : 2)),
        entryPrice: fillPrice,
        sl: Number(sl) || 0,
        tp: Number(tp) || 0,
        initialSlDist: Math.abs(fillPrice - (Number(sl) || fillPrice)),
        trailingStop: false,
        plan,
        timeframe,
        confluenceScore,
        h4Bias,
        openTime: Date.now(),
        notes: notes || `${plan} execution`
      };
      this.state.openPositions.unshift(pos);
      this.pushFeed('TRADE', symbol, `${side} ${pos.lots} ${symbol} @ ${global.TPTStrategy.formatPrice(fillPrice, spec.decimals)} (${plan})`);
      this.saveState();
      this.emit({ type: 'positions' });
      return pos;
    }

    placePendingOrder({ symbol, side, lots, limitPrice, sl, tp, plan = 'Limit' }) {
      const ord = {
        id: `LIM-${this.state.orderSeq++}`,
        symbol, side,
        lots: Number(lots),
        limitPrice: Number(limitPrice),
        sl: Number(sl) || 0,
        tp: Number(tp) || 0,
        plan,
        timeframe: 'H4',
        createdAt: Date.now()
      };
      this.state.pendingOrders.unshift(ord);
      this.pushFeed('LIMIT', symbol, `${side} LIMIT @ ${limitPrice} (${lots} lots)`);
      this.saveState();
      this.emit({ type: 'positions' });
      return ord;
    }

    cancelPendingOrder(ordId) {
      this.state.pendingOrders = this.state.pendingOrders.filter(o => o.id !== ordId);
      this.saveState();
      this.emit({ type: 'positions' });
    }

    updatePositionSlTp(posId, sl, tp, notes) {
      const pos = this.state.openPositions.find(p => p.id === posId);
      if (!pos) return null;
      pos.sl = Number(sl) || 0;
      pos.tp = Number(tp) || 0;
      if (typeof notes === 'string') pos.notes = notes;
      this.pushFeed('EDIT', pos.symbol, `Edited ${pos.id} SL/TP (${pos.sl} / ${pos.tp})`);
      this.saveState();
      this.emit({ type: 'positions' });
      return pos;
    }

    moveSlToBreakeven(posId) {
      const pos = this.state.openPositions.find(p => p.id === posId);
      if (!pos) return null;
      pos.sl = pos.entryPrice;
      this.pushFeed('BE', pos.symbol, `Moved ${pos.id} SL to Breakeven (${pos.entryPrice})`);
      this.saveState();
      this.emit({ type: 'positions' });
      return pos;
    }

    toggleTrailingStop(posId) {
      const pos = this.state.openPositions.find(p => p.id === posId);
      if (!pos) return null;
      pos.trailingStop = !pos.trailingStop;
      this.saveState();
      this.emit({ type: 'positions' });
      return pos;
    }

    partialClosePosition(posId, fraction = 0.5) {
      const pos = this.state.openPositions.find(p => p.id === posId);
      if (!pos) return null;
      const spec = this.getMarket(pos.symbol).spec;
      const closeLots = global.TPTStrategy.roundStep(pos.lots * fraction, spec.lotStep);
      const remainLots = Number((pos.lots - closeLots).toFixed(spec.lotStep < 0.01 ? 3 : 2));
      if (closeLots < spec.minLot || remainLots < spec.minLot) {
        return this.closePosition(posId, 'Full Close (Min Lot)');
      }
      const metrics = this.getPositionMetrics({ ...pos, lots: closeLots });
      pos.lots = remainLots;
      const entry = {
        id: `${pos.id}-P`,
        symbol: pos.symbol,
        side: pos.side,
        lots: Number(closeLots.toFixed(spec.lotStep < 0.01 ? 3 : 2)),
        entryPrice: pos.entryPrice,
        exitPrice: metrics.currentPrice,
        sl: pos.sl,
        tp: pos.tp,
        riskAED: Number(metrics.riskAED.toFixed(2)),
        pnlUSD: Number(metrics.pnlUSD.toFixed(2)),
        pnlAED: Number(metrics.pnlAED.toFixed(2)),
        rMultiple: Number(metrics.rMultiple.toFixed(2)),
        plan: pos.plan,
        timeframe: pos.timeframe || 'H4',
        confluenceScore: pos.confluenceScore || 75,
        h4Bias: pos.h4Bias || (pos.side === 'BUY' ? 'BULLISH' : 'BEARISH'),
        openTime: pos.openTime,
        closeTime: Date.now(),
        status: 'CLOSED',
        reason: 'Partial 50%',
        tags: [pos.plan, 'Partial'],
        snapshotLabel: `${pos.symbol} · H4 · Partial 50%`,
        notes: pos.notes || ''
      };
      this.state.history.unshift(entry);
      this.state.balanceAED = Number((this.state.balanceAED + entry.pnlAED).toFixed(2));
      this.saveState();
      this.emit({ type: 'positions', closed: entry });
      return entry;
    }

    closePosition(posId, reason = 'Manual Close', silent = false) {
      const idx = this.state.openPositions.findIndex(p => p.id === posId);
      if (idx === -1) return null;
      const pos = this.state.openPositions[idx];
      const metrics = this.getPositionMetrics(pos);
      this.state.openPositions.splice(idx, 1);

      const closed = {
        id: pos.id,
        symbol: pos.symbol,
        side: pos.side,
        lots: pos.lots,
        entryPrice: pos.entryPrice,
        exitPrice: metrics.currentPrice,
        sl: pos.sl,
        tp: pos.tp,
        riskAED: Number(metrics.riskAED.toFixed(2)),
        pnlUSD: Number(metrics.pnlUSD.toFixed(2)),
        pnlAED: Number(metrics.pnlAED.toFixed(2)),
        rMultiple: Number(metrics.rMultiple.toFixed(2)),
        plan: pos.plan,
        timeframe: pos.timeframe || 'H4',
        confluenceScore: pos.confluenceScore || 75,
        h4Bias: pos.h4Bias || (pos.side === 'BUY' ? 'BULLISH' : 'BEARISH'),
        openTime: pos.openTime,
        closeTime: Date.now(),
        status: 'CLOSED',
        reason,
        tags: [pos.plan, reason === 'TP Hit' ? 'Target' : reason === 'SL Hit' ? 'Stopped' : 'Manual'],
        snapshotLabel: `${pos.symbol} · ${pos.timeframe || 'H4'} · ${reason}`,
        emotion: 'Neutral',
        notes: pos.notes || ''
      };
      this.state.history.unshift(closed);
      this.state.balanceAED = Number((this.state.balanceAED + closed.pnlAED).toFixed(2));
      this.pushFeed(closed.pnlAED >= 0 ? 'WIN' : 'LOSS', closed.symbol, `${reason}: ${closed.side} ${closed.symbol} ${global.TPTStrategy.formatAED(closed.pnlAED, true)}`);
      this.saveState();
      if (!silent) this.emit({ type: 'positions', closed, tpHit: reason === 'TP Hit' });
      return closed;
    }

    closeAllPositions() {
      const ids = this.state.openPositions.map(p => p.id);
      const closedList = ids.map(id => this.closePosition(id, 'Close All', true)).filter(Boolean);
      this.emit({ type: 'positions' });
      return closedList;
    }

    addManualJournalTrade({ symbol, side, pnlAED, rMultiple, plan = 'Manual', notes = '' }) {
      const m = this.getMarket(symbol);
      const entry = {
        id: `JRN-${this.state.orderSeq++}`,
        symbol,
        side,
        lots: 0.01,
        entryPrice: m.price,
        exitPrice: m.price,
        sl: 0,
        tp: 0,
        riskAED: this.state.settings.defaultRiskAED,
        pnlUSD: Number((pnlAED / this.state.settings.usdToAed).toFixed(2)),
        pnlAED: Number(pnlAED),
        rMultiple: Number(rMultiple) || 0,
        plan,
        timeframe: 'H4',
        confluenceScore: this.getStrategy(symbol).score,
        h4Bias: this.getStrategy(symbol).h4Bias,
        openTime: Date.now() - 1800000,
        closeTime: Date.now(),
        status: 'CLOSED',
        reason: 'Journal Entry',
        tags: ['Quick-Add', plan],
        snapshotLabel: `${symbol} · H4 · Quick-Add`,
        emotion: 'Neutral',
        notes
      };
      this.state.history.unshift(entry);
      this.state.balanceAED = Number((this.state.balanceAED + entry.pnlAED).toFixed(2));
      this.saveState();
      this.emit({ type: 'history' });
      return entry;
    }

    updateJournalEntry(tradeId, { notes, emotion, tags }) {
      const t = this.state.history.find(h => h.id === tradeId);
      if (!t) return null;
      if (typeof notes === 'string') t.notes = notes;
      if (typeof emotion === 'string') t.emotion = emotion;
      if (Array.isArray(tags)) t.tags = tags;
      this.saveState();
      this.emit({ type: 'history' });
      return t;
    }

    topUpDemoBalance(amountAED) {
      const amt = Math.max(100, Number(amountAED) || 0);
      this.state.balanceAED = Number((this.state.balanceAED + amt).toFixed(2));
      this.pushFeed('INFO', 'ACCT', `Topped up balance by +${global.TPTStrategy.formatAED(amt)}`);
      this.saveState();
      this.emit({ type: 'settings' });
    }

    addAlert({ symbol, condition, price, note }) {
      const alert = {
        id: `ALT-${Date.now()}`,
        symbol, condition, price: Number(price), note: note || '',
        active: true, triggered: false, createdAt: Date.now()
      };
      this.state.alerts.unshift(alert);
      this.saveState();
      this.emit({ type: 'alerts' });
      return alert;
    }

    deleteAlert(id) {
      this.state.alerts = this.state.alerts.filter(a => a.id !== id);
      this.saveState();
      this.emit({ type: 'alerts' });
    }

    resetDemoAccount(newBalanceAED = null) {
      const keepBal = newBalanceAED !== null ? Number(newBalanceAED) : this.state.settings.startingBalanceAED;
      this.candleCache.clear();
      this.state = this.createFreshState();
      if (Number.isFinite(keepBal) && keepBal >= 100) {
        this.state.settings.startingBalanceAED = keepBal;
        const realized = this.state.history.reduce((s, t) => s + t.pnlAED, 0);
        this.state.balanceAED = Number((keepBal + realized).toFixed(2));
      }
      this.initSparklines();
      this.pushFeed('INFO', 'SYSTEM', 'Account reset cleanly.');
      this.saveState();
      this.emit({ type: 'reset' });
    }

    updateSettings(patch) {
      this.state.settings = { ...this.state.settings, ...patch };
      this.saveState();
      this.emit({ type: 'settings' });
    }

    exportJSON() { return JSON.stringify(this.state, null, 2); }

    exportHistoryCSV() {
      const cols = ['ID', 'DubaiTime', 'Symbol', 'Side', 'Lots', 'Entry', 'Exit', 'SL', 'TP', 'RiskAED', 'PnLAED', 'RMultiple', 'Plan', 'Score', 'H4Bias', 'Reason', 'Notes'];
      const rows = this.state.history.map(t => [
        t.id,
        `"${global.TPTStrategy.formatDubaiTime(t.closeTime)}"`,
        t.symbol, t.side, t.lots, t.entryPrice, t.exitPrice, t.sl, t.tp,
        t.riskAED, t.pnlAED, t.rMultiple, t.plan, t.confluenceScore || '', t.h4Bias || '', t.reason,
        `"${(t.notes || '').replace(/"/g, '""')}"`
      ].join(','));
      return [cols.join(','), ...rows].join('\n');
    }
  }

  global.TPTEngine = DemoTradingEngine;
})(window);
