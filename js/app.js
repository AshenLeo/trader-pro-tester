/* =====================================================================
   TRADER PRO LIVE — Main Application Controller
   Obsidian & Brushed-Gold Cockpit · Mobile-First · H4-First
   ===================================================================== */
(function () {
  const S = window.TPTStrategy;
  const C = window.TPTCharts;
  const engine = new window.TPTEngine();
  const feedManager = window.TPTFeeds ? new window.TPTFeeds.LiveFeedManager(engine) : null;

  function feedBadge(m) {
    const f = m.feed || { status: 'sim', badge: 'SIM', source: 'Simulated' };
    if (f.status === 'live') return `<span class="badge badge-live"><span class="ready-pulse-dot"></span>${f.badge || 'LIVE'}</span>`;
    if (f.status === 'proxy') return `<span class="badge badge-proxy">${f.badge || 'PROXY'}</span>`;
    return `<span class="badge badge-sim">SIM</span>`;
  }

  function feedAgo(m) {
    const f = m.feed;
    if (!f || !f.updatedAt || f.status === 'sim') return 'Simulated';
    const sec = Math.max(0, Math.round((Date.now() - f.updatedAt) / 1000));
    return sec < 60 ? `${sec}s ago` : `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
  }

  const ui = {
    view: 'home',
    selectedSymbol: 'XAUUSD',
    timeframe: engine.state.settings.defaultTimeframe || 'H4',
    chartMode: 'candles',
    overlays: { ema: true, vwap: false, levels: true, plans: true },
    hoverPos: null,
    equityRange: 'all',
    marketSearch: '',
    marketFilter: 'all',
    marketSort: 'score',
    toolSearch: '',
    toolCategory: 'all',
    toolFavOnly: false,
    toolLayout: 'grid',
    journalSearch: '',
    journalMarket: 'ALL',
    journalResult: 'ALL',
    journalPlan: 'ALL',
    ticket: {
      orderType: 'MARKET',
      side: 'BUY',
      limitPrice: '',
      riskAED: engine.state.settings.defaultRiskAED || 75,
      lots: null,
      sl: null,
      tp: null,
      plan: 'Plan A',
      notes: ''
    }
  };

  let tickTimer = null;
  let clockTimer = null;
  let activeModalClose = null;

  const $ = sel => document.querySelector(sel);
  const $$ = sel => [...document.querySelectorAll(sel)];

  function applyAnimSetting() {
    document.body.classList.toggle('no-anim', !engine.state.settings.animationsEnabled);
  }

  function toast(msg, type = 'info') {
    if (!engine.state.settings.toastsEnabled) return;
    const stack = $('#toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const dot = type === 'success' ? '●' : type === 'error' ? '✕' : type === 'warn' ? '▲' : '◆';
    el.innerHTML = `<span class="${type === 'success' ? 'bull-text' : type === 'error' ? 'bear-text' : 'gold-text'}" style="font-weight:900">${dot}</span><span>${msg}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(14px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function signalBadge(state) {
    if (state === 'STRONG READY') return `<span class="badge badge-strong-ready"><span class="ready-pulse-dot"></span>STRONG READY</span>`;
    if (state === 'READY') return `<span class="badge badge-ready"><span class="ready-pulse-dot"></span>READY</span>`;
    if (state === 'WAIT') return `<span class="badge badge-wait">WAIT</span>`;
    return `<span class="badge badge-notrade">NO TRADE</span>`;
  }

  function biasBadge(bias) {
    const cls = bias === 'BULLISH' ? 'badge-bull' : bias === 'BEARISH' ? 'badge-bear' : 'badge-neutral';
    return `<span class="badge ${cls}">${bias}</span>`;
  }

  function openModal({ title, subtitle = '', bodyHTML = '', footerHTML = '', onMount = null, onClose = null }) {
    window.TPTToolsRender.stopToolTimers();
    $('#modalTitle').textContent = title;
    $('#modalSubtitle').textContent = subtitle;
    $('#modalBody').innerHTML = bodyHTML;
    const footer = $('#modalFooter');
    if (footerHTML) {
      footer.innerHTML = footerHTML;
      footer.classList.remove('hidden');
    } else {
      footer.innerHTML = '';
      footer.classList.add('hidden');
    }
    $('#modalBackdrop').classList.remove('hidden');
    activeModalClose = onClose;
    if (onMount) onMount($('#modalBody'), footer);
  }

  function closeModal() {
    window.TPTToolsRender.stopToolTimers();
    $('#modalBackdrop').classList.add('hidden');
    if (activeModalClose) { activeModalClose(); activeModalClose = null; }
  }

  function prefillTicketFromPlan(planName = 'Plan A') {
    const m = engine.getMarket(ui.selectedSymbol);
    const ba = engine.getBidAsk(m.spec.id);
    const st = engine.getStrategy(ui.selectedSymbol);
    const plan = planName === 'Plan B' ? st.planB : st.planA;
    ui.ticket.side = plan.side;
    ui.ticket.plan = plan.name;
    ui.ticket.riskAED = engine.state.settings.defaultRiskAED || 75;
    ui.ticket.limitPrice = plan.entryMid;

    if (ui.ticket.orderType === 'LIMIT') {
      ui.ticket.sl = plan.sl;
      ui.ticket.tp = plan.tp2;
    } else {
      const dir = plan.side === 'BUY' ? 1 : -1;
      const fill = plan.side === 'BUY' ? ba.ask : ba.bid;
      const slDist = Math.abs(plan.entryMid - plan.sl);
      const tpDist = Math.abs(plan.tp2 - plan.entryMid);
      ui.ticket.sl = S.roundPrice(fill - dir * slDist, m.spec.decimals);
      ui.ticket.tp = S.roundPrice(fill + dir * tpDist, m.spec.decimals);
    }

    const refEntry = ui.ticket.orderType === 'LIMIT' ? plan.entryMid : (plan.side === 'BUY' ? ba.ask : ba.bid);
    const sz = S.calculatePositionSize({
      spec: m.spec,
      entryPrice: refEntry,
      slPrice: ui.ticket.sl,
      tpPrice: ui.ticket.tp,
      riskAED: ui.ticket.riskAED,
      usdToAed: engine.state.settings.usdToAed,
      leverage: engine.state.settings.leverage
    });
    ui.ticket.lots = sz.lots;
  }

  function switchView(view, symbol = null) {
    if (symbol) {
      ui.selectedSymbol = symbol;
      prefillTicketFromPlan('Plan A');
    }
    ui.view = view;
    $$('.nav-tab, .mnav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderHeaderAndTicker() {
    const st = engine.getAccountStats();
    const activeStrat = engine.getStrategy(ui.selectedSymbol);
    const hLogo = $('#headerBullLogo');
    if (hLogo && hLogo.dataset.bias !== activeStrat.h4Bias) {
      hLogo.dataset.bias = activeStrat.h4Bias;
      hLogo.innerHTML = window.TPTBull.getHeaderBullSVG(activeStrat.h4Bias);
    }

    $('#topbarMetrics').innerHTML = `
      <div class="top-kpi"><span class="top-kpi-label">Balance</span><span class="top-kpi-val">${S.formatAED(st.balanceAED)}</span></div>
      <div class="top-kpi"><span class="top-kpi-label">Equity</span><span class="top-kpi-val gold-text">${S.formatAED(st.equityAED)}</span></div>
      <div class="top-kpi"><span class="top-kpi-label">Floating</span><span class="top-kpi-val ${st.floatingPnLAED >= 0 ? 'bull-text' : 'bear-text'}">${S.formatAED(st.floatingPnLAED, true)}</span></div>
    `;

    $('#navOpenCount').textContent = st.openCount;
    const triggeredAlerts = engine.state.alerts.filter(a => a.triggered).length;
    const ab = $('#alertBadgeCount');
    ab.textContent = triggeredAlerts;
    ab.classList.toggle('hidden', triggeredAlerts === 0);

    const fs = engine.getFeedSummary();
    const feedParts = [];
    if (fs.liveCount) feedParts.push(`${fs.liveCount} LIVE`);
    if (fs.proxyCount) feedParts.push(`${fs.proxyCount} PROXY`);
    if (fs.simCount) feedParts.push(`${fs.simCount} SIM`);
    const feedSummaryEl = $('#headerFeedSummary');
    if (feedSummaryEl) feedSummaryEl.textContent = feedParts.join(' · ') || '7 Markets';

    const livePill = $('#headerLivePill');
    if (livePill) {
      const hasLive = fs.liveCount + fs.proxyCount > 0;
      livePill.classList.toggle('sim-mode', !hasLive);
      livePill.innerHTML = `<span class="live-brand-dot"></span>${hasLive ? 'LIVE' : 'SIM'}`;
    }

    const running = engine.state.settings.simRunning;
    $('#simStatusDot').classList.toggle('running', running);
    $('#simToggleLabel').textContent = fs.liveCount + fs.proxyCount > 0 ? 'LIVE' : (running ? 'SIM' : 'PAUSED');
    $('#simSpeedSelect').value = String(engine.state.settings.simSpeed || 1);

    $('#tickerStrip').innerHTML = engine.getMarketList().map(m => {
      const chgPct = ((m.price - m.open24h) / m.open24h) * 100;
      const up = chgPct >= 0;
      const flash = m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : '';
      const fStatus = m.feed?.status || 'sim';
      return `<button class="ticker-pill ${m.spec.id === ui.selectedSymbol ? 'selected' : ''}" data-pick-sym="${m.spec.id}" title="${m.spec.name} · ${m.feed?.badge || 'SIM'} (${m.feed?.source || 'Simulated'})">
        <span class="ticker-feed-dot ${fStatus}" aria-hidden="true"></span>
        <span class="ticker-sym">${m.spec.name}</span>
        <span class="ticker-price ${flash}">${S.formatPrice(m.price, m.spec.decimals)}</span>
        <span class="ticker-chg ${up ? 'bull-text' : 'bear-text'}">${up ? '+' : ''}${chgPct.toFixed(2)}%</span>
      </button>`;
    }).join('');
    $$('[data-pick-sym]').forEach(el => el.onclick = () => {
      if (ui.view === 'home') {
        ui.selectedSymbol = el.dataset.pickSym;
        prefillTicketFromPlan('Plan A');
        renderHeaderAndTicker();
        renderHome($('#viewRoot'));
      } else {
        switchView('trade', el.dataset.pickSym);
      }
    });
  }

  /* =====================================================================
     VIEW 1: HOME — TRADER PRO LIVE COCKPIT
     PnL Hero + Gold Bull · 7 Selectable Markets · Chart + Plan A/B
     ===================================================================== */
  function buildHomeMarketOverviewHTML(ranked) {
    return `
      <div class="markets-strip-grid">
        ${ranked.map(({ m, strat }) => {
          const chg = ((m.price - m.open24h) / m.open24h) * 100;
          const up = chg >= 0;
          const active = m.spec.id === ui.selectedSymbol;
          return `<button type="button" class="ms-card ${active ? 'active' : ''}" data-home-sym="${m.spec.id}">
            <div class="ms-top">
              <span class="ms-name">${m.spec.name}</span>
              ${feedBadge(m)}
            </div>
            <div class="ms-price ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}">${S.formatPrice(m.price, m.spec.decimals)}</div>
            <div class="ms-row">
              <span class="${up ? 'bull-text' : 'bear-text'}">${up ? '+' : ''}${chg.toFixed(2)}%</span>
              <span class="muted-text">${m.feed?.source ? m.feed.source.split(' ')[0] : 'SIM'}</span>
            </div>
            <div class="ms-spark">${C.renderSparklineSVG(m.sparkline, up, 118, 24)}</div>
            <div class="ms-foot">
              <span class="${strat.h4Bias === 'BULLISH' ? 'bull-text' : strat.h4Bias === 'BEARISH' ? 'bear-text' : 'wait-text'}" style="font-weight:800">${strat.h4Bias.slice(0, 4)}</span>
              <span class="mono gold-text" style="font-weight:800">${strat.score}/100</span>
            </div>
          </button>`;
        }).join('')}
      </div>
    `;
  }

  function drawActiveHomeChart() {
    const canvas = $('#homeChartCanvas');
    if (!canvas) return;
    const m = engine.getMarket(ui.selectedSymbol);
    const candles = engine.getCandles(ui.selectedSymbol, ui.timeframe);
    const strat = engine.getStrategy(ui.selectedSymbol);
    const pos = engine.state.openPositions.filter(p => p.symbol === ui.selectedSymbol);
    C.drawCandlestickChart(canvas, {
      candles,
      spec: m.spec,
      tfId: ui.timeframe,
      strategy: strat,
      positions: pos,
      chartMode: ui.chartMode,
      showEma: ui.overlays.ema,
      showVwap: ui.overlays.vwap,
      showLevels: ui.overlays.levels,
      showPlans: ui.overlays.plans,
      hoverPos: ui.hoverPos,
      onHoverCandle: c => {
        const bar = $('#homeChartOhlcBar');
        if (!bar || !c) return;
        bar.innerHTML = `O: <strong>${S.formatPrice(c.open, m.spec.decimals)}</strong> H: <strong class="bull-text">${S.formatPrice(c.high, m.spec.decimals)}</strong> L: <strong class="bear-text">${S.formatPrice(c.low, m.spec.decimals)}</strong> C: <strong class="gold-text">${S.formatPrice(c.close, m.spec.decimals)}</strong> V: <strong>${c.volume}</strong>`;
      }
    });
  }

  function renderHome(root) {
    const st = engine.getAccountStats(ui.equityRange);
    const m = engine.getMarket(ui.selectedSymbol);
    const spec = m.spec;
    const ba = engine.getBidAsk(spec.id);
    const chgPct = ((m.price - m.open24h) / m.open24h) * 100;
    const activeStrat = engine.getStrategy(spec.id);
    const biasClass = activeStrat.h4Bias === 'BEARISH' ? 'bias-bear' : activeStrat.h4Bias === 'NEUTRAL' ? 'bias-neutral' : '';
    const sess = S.getActiveSessionInfo();
    const fs = engine.getFeedSummary();

    const ranked = engine.getMarketList().map(mk => ({ m: mk, strat: engine.getStrategy(mk.spec.id) }));
    const openPreview = engine.state.openPositions.slice(0, 6);
    const recentTrades = engine.state.history.slice(0, 5);

    const floatPos = st.floatingPnLAED >= 0;
    const dayPos = st.dailyPnLAED >= 0;

    root.innerHTML = `
      <!-- 1. PnL HERO FRONT & CENTRE + ANIMATED GOLD BULL -->
      <section class="pnl-hero ${biasClass}" aria-label="Account Equity and PnL Overview">
        <div class="pnl-hero-left">
          <div class="pnl-hero-brandline">
            <div>
              <p class="pnl-hero-kicker">H4-First Trading Cockpit · ${fs.liveCount} LIVE · ${fs.proxyCount} PROXY${fs.simCount ? ` · ${fs.simCount} SIM` : ''}</p>
              <h1 class="pnl-hero-title">Trader <span class="gold-text">Pro Live</span></h1>
            </div>
            ${signalBadge(activeStrat.signalState)}
          </div>

          <div class="pnl-primary-row">
            <div class="pnl-equity-block">
              <span class="pnl-equity-label">Total Equity</span>
              <div class="pnl-equity-val">${st.equityAED.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<span class="unit">AED</span></div>
            </div>
            <div class="pnl-float-pill ${floatPos ? 'pos' : 'neg'}">
              <span class="lbl">Floating PnL</span>
              <span>${S.formatAED(st.floatingPnLAED, true)}</span>
            </div>
          </div>

          <div class="pnl-metrics-strip">
            <div class="pnl-stat"><span class="pnl-stat-lbl">Balance</span><span class="pnl-stat-val">${S.formatAED(st.balanceAED)}</span></div>
            <div class="pnl-stat"><span class="pnl-stat-lbl">Daily PnL</span><span class="pnl-stat-val ${dayPos ? 'bull-text' : 'bear-text'}">${S.formatAED(st.dailyPnLAED, true)}</span></div>
            <div class="pnl-stat"><span class="pnl-stat-lbl">Win Rate</span><span class="pnl-stat-val ${st.winRate >= 50 ? 'bull-text' : 'wait-text'}">${st.winRate.toFixed(1)}%</span></div>
            <div class="pnl-stat"><span class="pnl-stat-lbl">Free Margin</span><span class="pnl-stat-val">${S.formatAED(st.freeMarginAED)}</span></div>
            <div class="pnl-stat"><span class="pnl-stat-lbl">Margin Lvl</span><span class="pnl-stat-val gold-text">${Number.isFinite(st.marginLevel) ? st.marginLevel.toFixed(0) + '%' : '∞'}</span></div>
            <div class="pnl-stat"><span class="pnl-stat-lbl">Open Trades</span><span class="pnl-stat-val">${st.openCount} / ${engine.state.settings.maxOpenTrades}</span></div>
          </div>

          <div class="pnl-hero-footer">
            <div class="hero-sessions">
              <span class="session-pill open"><span class="session-dot"></span>Dubai <strong class="mono gold-text" id="heroDubaiClock">${sess.dubaiClock}</strong></span>
              <span class="session-pill ${sess.tokyo ? 'open' : ''}"><span class="session-dot"></span>Asia</span>
              <span class="session-pill ${sess.london ? 'open' : ''}"><span class="session-dot"></span>London</span>
              <span class="session-pill ${sess.ny ? 'open' : ''}"><span class="session-dot"></span>NY</span>
            </div>
            <div class="pnl-quick-btns">
              <button class="btn btn-gold btn-sm" id="heroTradeBtn">Open Ticket</button>
              <button class="btn btn-ghost btn-sm" id="heroToolsBtn">46 Tools</button>
              <button class="btn btn-ghost btn-sm" id="heroRiskBtn">Risk 70–80</button>
              <button class="btn btn-ghost btn-sm" id="heroJournalBtn">Journal</button>
            </div>
          </div>
        </div>

        <div class="pnl-hero-right">
          ${window.TPTBull.getHeroBullSVG(activeStrat.h4Bias)}
          <div class="hero-emblem-caption">${spec.id} · ${activeStrat.h4Bias}</div>
        </div>
      </section>

      <!-- 2. SELECTABLE 7-MARKET STRIP -->
      <section id="homeMarketOverview" aria-label="7 Live Markets Strip">
        ${buildHomeMarketOverviewHTML(ranked)}
      </section>

      <!-- 3. MAIN CHART + PLAN A / PLAN B CONFLUENCE COCKPIT -->
      <section class="cockpit-main-grid">
        <div class="card gold-edge" style="display:flex;flex-direction:column;gap:10px;min-width:0">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                <h2 class="card-title" style="font-size:18px">${spec.display}</h2>
                <span id="homeFeedBadge">${feedBadge(m)}</span>
                ${biasBadge(activeStrat.h4Bias)}
              </div>
              <div id="homeSourceLine" class="mono muted-text" style="font-size:11px;margin-top:3px">Source: ${m.feed?.source || 'SIM'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)} · Spread ${(ba.spread / spec.pipSize).toFixed(1)} ${spec.pipLabel}s</div>
            </div>
            <div style="text-align:right">
              <div id="homeLiveSpotPrice" class="mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}" style="font-size:22px;font-weight:850;line-height:1.1">${S.formatPrice(m.price, spec.decimals)}</div>
              <div class="mono ${chgPct >= 0 ? 'bull-text' : 'bear-text'}" style="font-size:11.5px;font-weight:700">${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}% today</div>
            </div>
          </div>

          <div class="chart-toolbar" style="margin-bottom:0;padding-bottom:8px">
            <div class="tf-group">
              ${window.TPTData.TIMEFRAMES.map(tf => `<button class="tf-btn ${tf.emphasis ? 'h4-emphasis' : ''} ${ui.timeframe === tf.id ? 'active' : ''}" data-htf="${tf.id}">${tf.label}</button>`).join('')}
            </div>
            <div class="overlay-toggles">
              <button class="toggle-chip ${ui.chartMode === 'candles' ? 'active' : ''}" data-hmode="candles">Candles</button>
              <button class="toggle-chip ${ui.chartMode === 'line' ? 'active' : ''}" data-hmode="line">Line</button>
              <button class="toggle-chip ${ui.overlays.ema ? 'active' : ''}" data-hov="ema">EMA</button>
              <button class="toggle-chip ${ui.overlays.levels ? 'active' : ''}" data-hov="levels">S/R</button>
              <button class="toggle-chip ${ui.overlays.plans ? 'active' : ''}" data-hov="plans">A/B</button>
            </div>
          </div>

          <div class="chart-ohlc-bar" id="homeChartOhlcBar">O: <strong>—</strong> H: <strong>—</strong> L: <strong>—</strong> C: <strong>—</strong> V: <strong>—</strong></div>
          <div class="chart-stage"><canvas id="homeChartCanvas" class="chart-canvas home-chart-canvas"></canvas></div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:2px">
            <div class="mono sec-text" style="font-size:11.5px">Bid <strong>${S.formatPrice(ba.bid, spec.decimals)}</strong> · Ask <strong>${S.formatPrice(ba.ask, spec.decimals)}</strong> · H4 ATR <strong class="gold-text">${S.formatPrice(spec.atrH4, spec.decimals)}</strong></div>
            <div class="home-chart-actions">
              <button class="btn btn-buy btn-sm" id="homeQuickBuy">BUY ${spec.id}</button>
              <button class="btn btn-sell btn-sm" id="homeQuickSell">SELL ${spec.id}</button>
              <button class="btn btn-ghost btn-sm" id="homeOpenFullTrade">Full Chart &amp; Ticket →</button>
            </div>
          </div>
        </div>

        <div class="cockpit-side-col">
          <div class="card gold-edge" style="padding:14px 16px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
              <div>
                <div style="font-size:10.5px;font-weight:800;letter-spacing:0.1em;color:var(--gold-200);text-transform:uppercase">H4 Confluence Engine</div>
                <div style="margin-top:4px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">${biasBadge(activeStrat.h4Bias)} ${signalBadge(activeStrat.signalState)}</div>
                <div class="muted-text" style="font-size:11px;margin-top:5px">${activeStrat.passCount}/10 checks pass · Risk ${activeStrat.riskAED} AED</div>
              </div>
              <div class="score-ring" style="--pct:${activeStrat.score}"><span>${activeStrat.score}</span></div>
            </div>
          </div>

          ${[activeStrat.planA, activeStrat.planB].map(p => `
            <div class="home-plan-card ${p.name === 'Plan A' ? 'plan-a' : ''}">
              <div class="plan-head" style="margin-bottom:0">
                <div>
                  <div class="plan-title" style="font-size:14px">${p.name} — <span class="${p.side === 'BUY' ? 'bull-text' : 'bear-text'}">${p.side}</span></div>
                  <div class="muted-text" style="font-size:10.5px">${p.subtitle}</div>
                </div>
                <span class="badge badge-gold">${p.confidence}</span>
              </div>
              <div class="plan-kv" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:6px">
                <div class="plan-kv-item"><span class="plan-kv-label">Entry Zone</span><span class="plan-kv-val gold-text" style="font-size:11.5px">${S.formatPrice(p.entryLow, spec.decimals)}–${S.formatPrice(p.entryHigh, spec.decimals)}</span></div>
                <div class="plan-kv-item"><span class="plan-kv-label">SL / Lots</span><span class="plan-kv-val bear-text" style="font-size:11.5px">${S.formatPrice(p.sl, spec.decimals)} · ${p.sizing.lots}</span></div>
                <div class="plan-kv-item"><span class="plan-kv-label">TP1 (1:${p.rr1.toFixed(1)})</span><span class="plan-kv-val bull-text" style="font-size:11.5px">${S.formatPrice(p.tp1, spec.decimals)}</span></div>
                <div class="plan-kv-item"><span class="plan-kv-label">TP2 (1:${p.rr2.toFixed(1)})</span><span class="plan-kv-val bull-text" style="font-size:11.5px">${S.formatPrice(p.tp2, spec.decimals)}</span></div>
              </div>
              <button class="btn btn-sm ${p.name === 'Plan A' ? 'btn-gold' : 'btn-ghost'} btn-block" data-home-plan="${p.name}">Apply ${p.name} to Ticket →</button>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- 4. OPEN POSITIONS + EQUITY CURVE -->
      <section class="grid-dash-main">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Open Positions (${st.openCount})</h2><button class="btn btn-sm btn-ghost" id="dashGoTrade">Manage All</button></div>
          ${openPreview.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>Side</th><th>Lots</th><th>Entry / Now</th><th>SL / TP</th><th class="right">PnL (AED / R)</th><th class="right">Action</th></tr></thead><tbody>
            ${openPreview.map(p => {
              const pm = engine.getPositionMetrics(p);
              const ps = engine.getMarket(p.symbol).spec;
              return `<tr><td><strong>${p.symbol}</strong><div class="muted-text" style="font-size:10px">${p.plan}</div></td>
                <td><span class="badge ${p.side === 'BUY' ? 'badge-bull' : 'badge-bear'}">${p.side}</span></td>
                <td class="mono">${p.lots}</td>
                <td class="mono">${S.formatPrice(p.entryPrice, ps.decimals)}<div class="muted-text">${S.formatPrice(pm.currentPrice, ps.decimals)}</div></td>
                <td class="mono"><span class="bear-text">${p.sl ? S.formatPrice(p.sl, ps.decimals) : '—'}</span><div class="bull-text">${p.tp ? S.formatPrice(p.tp, ps.decimals) : '—'}</div></td>
                <td class="right mono ${pm.pnlAED >= 0 ? 'bull-text' : 'bear-text'}"><strong>${S.formatAED(pm.pnlAED, true)}</strong><div style="font-size:10.5px">${pm.rMultiple >= 0 ? '+' : ''}${pm.rMultiple.toFixed(2)}R</div></td>
                <td class="right"><button class="btn btn-sm btn-ghost" data-quick-close="${p.id}">Close</button></td></tr>`;
            }).join('')}
          </tbody></table></div>` : '<div class="empty-state">No open positions right now. Apply Plan A or Plan B above.</div>'}
        </div>

        <div class="card">
          <div class="card-header">
            <div><h2 class="card-title">Equity Curve (AED)</h2><p class="card-subtitle">Best ${st.bestTrade ? S.formatAED(st.bestTrade.pnlAED, true) : '—'} · Worst ${st.worstTrade ? S.formatAED(st.worstTrade.pnlAED, true) : '—'} · PF ${st.profitFactor.toFixed(2)}</p></div>
            <div class="subtabs">
              ${['day', 'week', 'all'].map(r => `<button class="subtab ${ui.equityRange === r ? 'active' : ''}" data-eq-range="${r}">${r.toUpperCase()}</button>`).join('')}
            </div>
          </div>
          <canvas id="homeEqCanvas" class="perf-canvas"></canvas>
        </div>
      </section>

      <!-- 5. EXPOSURE + RECENT TRADES & MACRO SCHEDULE -->
      <section class="grid-2">
        <div class="card">
          <div class="card-header" style="margin-bottom:10px"><h2 class="card-title">Allocation by Market</h2><button class="btn btn-sm btn-ghost" id="dashSeeMarkets">All 7 Markets →</button></div>
          <div class="alloc-list">
            ${st.allocation.length ? st.allocation.map(a => `
              <div class="alloc-row">
                <div class="alloc-head"><span><strong>${a.symbol}</strong></span><span class="mono">${a.pct.toFixed(0)}% · ${S.formatAED(a.marginAED)}</span></div>
                <div class="alloc-track"><div class="alloc-fill" style="width:${a.pct}%"></div></div>
              </div>
            `).join('') : '<div class="muted-text" style="font-size:12px">No open margin exposure right now.</div>'}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Recent Closed Trades &amp; Calendar</h2><span class="badge badge-gold">H4</span></div>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px">
            ${recentTrades.length ? recentTrades.map(t => `<div class="feed-item" style="justify-content:space-between;align-items:center">
              <div><strong>${t.symbol}</strong> <span class="badge ${t.side === 'BUY' ? 'badge-bull' : 'badge-bear'}" style="font-size:9.5px">${t.side}</span> <span class="muted-text">${t.plan}</span></div>
              <div class="mono ${t.pnlAED >= 0 ? 'bull-text' : 'bear-text'}"><strong>${S.formatAED(t.pnlAED, true)}</strong></div>
            </div>`).join('') : '<div class="muted-text">No closed trades yet.</div>'}
          </div>
          <div class="divider"></div>
          <div style="font-size:11px;font-weight:700;color:var(--gold-200);margin-bottom:5px;letter-spacing:0.05em;text-transform:uppercase">Upcoming Macro Events (Schedule Placeholder)</div>
          ${window.TPTData.SIMULATED_NEWS.slice(0, 3).map(n => `<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--border-subtle)">
            <span class="sec-text"><span class="mono muted-text">${n.time}</span> · ${n.event}</span>
            <span class="badge ${n.impact === 'High' ? 'badge-notrade' : 'badge-wait'}" style="font-size:9.5px">${n.impact}</span>
          </div>`).join('')}
        </div>
      </section>
    `;

    requestAnimationFrame(() => {
      drawActiveHomeChart();
      C.drawEquityChart($('#homeEqCanvas'), st.equityCurve);
    });

    const hc = $('#homeChartCanvas');
    if (hc) {
      hc.onmousemove = e => {
        const rect = hc.getBoundingClientRect();
        ui.hoverPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        drawActiveHomeChart();
      };
      hc.onmouseleave = () => { ui.hoverPos = null; drawActiveHomeChart(); };
    }

    $('#heroTradeBtn').onclick = () => switchView('trade');
    $('#heroToolsBtn').onclick = () => switchView('tools');
    $('#heroRiskBtn').onclick = () => openToolById('pos-size');
    $('#heroJournalBtn').onclick = () => switchView('journal');
    $('#dashSeeMarkets').onclick = () => switchView('markets');
    $('#dashGoTrade').onclick = () => switchView('trade');
    $('#homeOpenFullTrade').onclick = () => switchView('trade');

    $('#homeQuickBuy').onclick = () => { prefillTicketFromPlan('Plan A'); ui.ticket.side = 'BUY'; switchView('trade'); };
    $('#homeQuickSell').onclick = () => { prefillTicketFromPlan('Plan A'); ui.ticket.side = 'SELL'; switchView('trade'); };

    $$('[data-htf]').forEach(b => b.onclick = () => { ui.timeframe = b.dataset.htf; renderHome(root); });
    $$('[data-hmode]').forEach(b => b.onclick = () => { ui.chartMode = b.dataset.hmode; renderHome(root); });
    $$('[data-hov]').forEach(b => b.onclick = () => { ui.overlays[b.dataset.hov] = !ui.overlays[b.dataset.hov]; renderHome(root); });
    $$('[data-home-plan]').forEach(b => b.onclick = () => {
      prefillTicketFromPlan(b.dataset.homePlan);
      toast(`${b.dataset.homePlan} loaded into ticket`, 'success');
      switchView('trade');
    });
    $$('[data-eq-range]').forEach(b => b.onclick = () => { ui.equityRange = b.dataset.eqRange; renderHome(root); });
    $$('[data-home-sym]').forEach(el => el.onclick = () => {
      ui.selectedSymbol = el.dataset.homeSym;
      prefillTicketFromPlan('Plan A');
      renderHeaderAndTicker();
      renderHome(root);
    });
    $$('[data-quick-close]').forEach(b => b.onclick = () => {
      const closed = engine.closePosition(b.dataset.quickClose, 'Manual Close');
      if (closed) toast(`Closed ${closed.symbol} ${S.formatAED(closed.pnlAED, true)}`, closed.pnlAED >= 0 ? 'success' : 'error');
      renderHome(root);
    });
  }

  /* =====================================================================
     VIEW 2: MARKETS (EXACTLY 7)
     ===================================================================== */
  function renderMarkets(root) {
    let list = engine.getMarketList().map(m => ({
      m,
      ba: engine.getBidAsk(m.spec.id),
      chgPct: ((m.price - m.open24h) / m.open24h) * 100,
      chgPts: m.price - m.open24h,
      strat: engine.getStrategy(m.spec.id)
    }));

    const q = ui.marketSearch.trim().toLowerCase();
    if (q) list = list.filter(x => x.m.spec.id.toLowerCase().includes(q) || x.m.spec.name.toLowerCase().includes(q) || x.m.spec.category.toLowerCase().includes(q));
    if (ui.marketFilter === 'fav') list = list.filter(x => x.m.favorite);
    else if (ui.marketFilter === 'ready') list = list.filter(x => x.strat.signalState === 'READY' || x.strat.signalState === 'STRONG READY');
    else if (ui.marketFilter === 'wait') list = list.filter(x => x.strat.signalState === 'WAIT');
    else if (ui.marketFilter === 'notrade') list = list.filter(x => x.strat.signalState === 'NO TRADE');
    else if (ui.marketFilter === 'bull') list = list.filter(x => x.strat.h4Bias === 'BULLISH');
    else if (ui.marketFilter === 'bear') list = list.filter(x => x.strat.h4Bias === 'BEARISH');

    if (ui.marketSort === 'score') list.sort((a, b) => b.strat.score - a.strat.score);
    else if (ui.marketSort === 'change') list.sort((a, b) => Math.abs(b.chgPct) - Math.abs(a.chgPct));
    else if (ui.marketSort === 'vol') list.sort((a, b) => b.m.spec.volatility - a.m.spec.volatility);
    else list.sort((a, b) => a.m.spec.name.localeCompare(b.m.spec.name));

    const fs = engine.getFeedSummary();
    root.innerHTML = `
      <div class="section-header">
        <div><h1 class="section-title">Markets <span class="gold-text">(7 Markets)</span></h1><p class="section-desc">Free no-key live/proxy quotes with automatic per-market SIM fallback. Tap any market to open H4 chart &amp; order ticket.</p></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="badge badge-live">${fs.liveCount} LIVE</span>
          <span class="badge badge-proxy">${fs.proxyCount} PROXY</span>
          <span class="badge badge-sim">${fs.simCount} SIM</span>
        </div>
      </div>

      <div class="toolbar-row">
        <div class="search-box">
          <svg class="search-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input class="input" id="mktSearch" value="${ui.marketSearch}" placeholder="Search Gold, BTC, US30, EURUSD..." />
        </div>
        <select class="select" id="mktSort" style="width:auto;min-width:150px">
          <option value="score" ${ui.marketSort === 'score' ? 'selected' : ''}>Sort: Score</option>
          <option value="change" ${ui.marketSort === 'change' ? 'selected' : ''}>Sort: Change %</option>
          <option value="vol" ${ui.marketSort === 'vol' ? 'selected' : ''}>Sort: Volatility</option>
          <option value="name" ${ui.marketSort === 'name' ? 'selected' : ''}>Sort: Name</option>
        </select>
      </div>

      <div class="chip-bar">
        ${[['all', 'All (7)'], ['fav', '★ Favorites'], ['ready', 'READY'], ['wait', 'WAIT'], ['notrade', 'NO TRADE'], ['bull', 'Bullish'], ['bear', 'Bearish']]
          .map(([id, lbl]) => `<button class="filter-chip ${ui.marketFilter === id ? 'active' : ''}" data-mf="${id}">${lbl}</button>`).join('')}
      </div>

      <div class="markets-grid">
        ${list.length ? list.map(({ m, ba, chgPct, chgPts, strat }) => {
          const up = chgPct >= 0;
          const f = m.feed || {};
          const sourceText = f.status === 'sim'
            ? `SIM Fallback${f.lastError ? ` · ${f.lastError.slice(0, 34)}` : ''}`
            : `${f.source || 'Live'}${f.apiTime ? ` (${f.apiTime.slice(0, 10)})` : ''}`;
          return `<div class="market-card ${m.spec.id === ui.selectedSymbol ? 'selected' : ''}" data-open-mkt="${m.spec.id}">
            <div class="mc-top">
              <div class="mc-id">
                <div class="mc-icon">${m.spec.shortCode}</div>
                <div><div class="mc-name">${m.spec.name} ${feedBadge(m)}</div><div class="mc-sym">${m.spec.id} · ${strat.volTag} · ${strat.sessionTag}</div></div>
              </div>
              <button class="star-btn ${m.favorite ? 'active' : ''}" data-fav-mkt="${m.spec.id}" aria-label="Toggle favorite">${m.favorite ? '★' : '☆'}</button>
            </div>
            <div class="feed-meta-line" title="${f.detail || f.source || 'Simulated'}">
              <span>${sourceText}</span>
              <span>${feedAgo(m)}</span>
            </div>
            <div class="mc-mid">
              <div>
                <div class="mc-price ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}">${S.formatPrice(m.price, m.spec.decimals)}</div>
                <div class="mc-change ${up ? 'bull-text' : 'bear-text'}">${up ? '+' : ''}${chgPct.toFixed(2)}% (${up ? '+' : ''}${chgPts.toFixed(m.spec.decimals)})</div>
              </div>
              ${C.renderSparklineSVG(m.sparkline, up)}
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px;font-family:var(--font-mono)" class="sec-text">
              <span>Bid ${S.formatPrice(ba.bid, m.spec.decimals)}</span>
              <span>Ask ${S.formatPrice(ba.ask, m.spec.decimals)}</span>
              <span>Spd ${(ba.spread / m.spec.pipSize).toFixed(1)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px;font-family:var(--font-mono)" class="muted-text">
              <span>L: ${S.formatPrice(m.low24h, m.spec.decimals)}</span>
              <span>H: ${S.formatPrice(m.high24h, m.spec.decimals)}</span>
            </div>
            <div class="mc-bottom">
              <div style="display:flex;gap:5px;flex-wrap:wrap">${biasBadge(strat.h4Bias)} ${signalBadge(strat.signalState)}</div>
              <div class="mc-score"><span class="mono gold-text"><strong>${strat.score}</strong>/100</span><div class="mini-bar"><div class="mini-bar-fill" style="width:${strat.score}%"></div></div></div>
            </div>
            <div style="font-size:11px;color:var(--text-secondary)">Plan A: <strong class="${strat.planA.side === 'BUY' ? 'bull-text' : 'bear-text'}">${strat.planA.side}</strong> · Plan B: <strong>${strat.planB.side}</strong></div>
          </div>`;
        }).join('') : '<div class="empty-state">No markets match your filters.</div>'}
      </div>
    `;

    $('#mktSearch').oninput = e => { ui.marketSearch = e.target.value; renderMarkets(root); };
    $('#mktSort').onchange = e => { ui.marketSort = e.target.value; renderMarkets(root); };
    $$('[data-mf]').forEach(b => b.onclick = () => { ui.marketFilter = b.dataset.mf; renderMarkets(root); });
    $$('[data-fav-mkt]').forEach(b => b.onclick = e => { e.stopPropagation(); engine.toggleFavorite(b.dataset.favMkt); renderMarkets(root); });
    $$('[data-open-mkt]').forEach(el => el.onclick = () => switchView('trade', el.dataset.openMkt));
  }

  /* =====================================================================
     VIEW 3: TRADE SCREEN / CHART / STRATEGY / MANUAL BUY-SELL
     ===================================================================== */
  function renderTrade(root) {
    const m = engine.getMarket(ui.selectedSymbol);
    const spec = m.spec;
    const ba = engine.getBidAsk(spec.id);
    const chgPct = ((m.price - m.open24h) / m.open24h) * 100;
    const strat = engine.getStrategy(spec.id);
    const ind = engine.getIndicators(spec.id, ui.timeframe);
    if (ui.ticket.sl === null || ui.ticket.tp === null || ui.ticket.lots === null) prefillTicketFromPlan('Plan A');

    const entryRef = ui.ticket.orderType === 'LIMIT' ? (Number(ui.ticket.limitPrice) || m.price) : (ui.ticket.side === 'BUY' ? ba.ask : ba.bid);
    const slDist = Math.abs(entryRef - Number(ui.ticket.sl || 0));
    const tpDist = Math.abs(Number(ui.ticket.tp || 0) - entryRef);
    const riskCalc = S.calculatePositionSize({
      spec, entryPrice: entryRef, slPrice: Number(ui.ticket.sl || entryRef),
      tpPrice: Number(ui.ticket.tp || entryRef), riskAED: ui.ticket.riskAED,
      usdToAed: engine.state.settings.usdToAed, leverage: engine.state.settings.leverage
    });
    const actualLots = Number(ui.ticket.lots) || riskCalc.lots;
    const actualRiskAED = actualLots * slDist * spec.contractSize * engine.state.settings.usdToAed;
    const rewardAED = actualLots * tpDist * spec.contractSize * engine.state.settings.usdToAed;
    const rr = slDist > 0 ? tpDist / slDist : 0;

    // Risk Guards
    const acct = engine.getAccountStats();
    const sameDirOpen = engine.state.openPositions.some(p => p.symbol === spec.id && p.side === ui.ticket.side);
    const warnings = [];
    if (actualRiskAED > engine.state.settings.maxRiskAED) warnings.push(`Risk ${S.formatAED(actualRiskAED)} exceeds 80 AED target cap!`);
    if (actualRiskAED < engine.state.settings.minRiskAED) warnings.push(`Risk ${S.formatAED(actualRiskAED)} is below 70 AED standard band.`);
    if (rr < 1.5) warnings.push(`R:R 1:${rr.toFixed(2)} is below 1:1.5 minimum rule.`);
    if (sameDirOpen) warnings.push(`Duplicate warning: you already hold a ${ui.ticket.side} on ${spec.id}.`);
    if (acct.openCount >= engine.state.settings.maxOpenTrades) warnings.push(`Max open trades limit (${engine.state.settings.maxOpenTrades}) reached.`);
    if (acct.dailyPnLAED <= -engine.state.settings.dailyLossCapAED) warnings.push(`Daily loss cap (-${engine.state.settings.dailyLossCapAED} AED) hit!`);
    if (acct.freeMarginAED < riskCalc.marginAED) warnings.push(`Low free margin for this lot size.`);
    if ((strat.h4Bias === 'BULLISH' && ui.ticket.side === 'SELL') || (strat.h4Bias === 'BEARISH' && ui.ticket.side === 'BUY')) {
      warnings.push(`Counter-trend warning: ${ui.ticket.side} opposes H4 ${strat.h4Bias} bias (NO TRADE warning).`);
    }

    const openForAll = engine.state.openPositions;

    root.innerHTML = `
      <!-- Quick Market Switcher -->
      <div class="chip-bar">
        ${engine.getMarketList().map(mk => `<button class="filter-chip ${mk.spec.id === spec.id ? 'active' : ''}" data-t-sym="${mk.spec.id}">${mk.spec.name}</button>`).join('')}
      </div>

      <div class="trade-layout">
        <!-- LEFT: Chart + Indicators + Strategy Engine -->
        <div class="trade-left-col">
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                  <h1 style="margin:0;font-size:20px;font-weight:850">${spec.display}</h1>
                  <span id="tradeFeedBadge">${feedBadge(m)}</span>
                  ${biasBadge(strat.h4Bias)} ${signalBadge(strat.signalState)}
                </div>
                <div id="tradeFeedMeta" class="mono muted-text" style="font-size:11.5px;margin-top:3px">Bid ${S.formatPrice(ba.bid, spec.decimals)} · Ask ${S.formatPrice(ba.ask, spec.decimals)} · Spread ${(ba.spread / spec.pipSize).toFixed(1)} ${spec.pipLabel}s · H4 ATR ${S.formatPrice(spec.atrH4, spec.decimals)}</div>
                <div id="tradeSourceLine" class="mono" style="font-size:10.5px;color:var(--gold-200);margin-top:2px">Source: ${m.feed?.source || 'Simulated'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)}</div>
              </div>
              <div style="text-align:right">
                <div id="liveSpotPrice" class="mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}" style="font-size:24px;font-weight:850">${S.formatPrice(m.price, spec.decimals)}</div>
                <div class="mono ${chgPct >= 0 ? 'bull-text' : 'bear-text'}" style="font-size:12px;font-weight:700">${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}% today</div>
              </div>
            </div>

            <div class="chart-toolbar">
              <div class="tf-group">
                ${window.TPTData.TIMEFRAMES.map(tf => `<button class="tf-btn ${tf.emphasis ? 'h4-emphasis' : ''} ${ui.timeframe === tf.id ? 'active' : ''}" data-tf="${tf.id}">${tf.label}</button>`).join('')}
              </div>
              <div class="overlay-toggles">
                <button class="toggle-chip ${ui.chartMode === 'candles' ? 'active' : ''}" data-mode="candles">Candles</button>
                <button class="toggle-chip ${ui.chartMode === 'line' ? 'active' : ''}" data-mode="line">Line</button>
                <button class="toggle-chip ${ui.overlays.ema ? 'active' : ''}" data-ov="ema">EMA 20/50</button>
                <button class="toggle-chip ${ui.overlays.vwap ? 'active' : ''}" data-ov="vwap">VWAP</button>
                <button class="toggle-chip ${ui.overlays.levels ? 'active' : ''}" data-ov="levels">S/R</button>
                <button class="toggle-chip ${ui.overlays.plans ? 'active' : ''}" data-ov="plans">Plans A/B</button>
              </div>
            </div>

            <div class="chart-ohlc-bar" id="chartOhlcBar">O: <strong>—</strong> H: <strong>—</strong> L: <strong>—</strong> C: <strong>—</strong> V: <strong>—</strong></div>
            <div class="chart-stage"><canvas id="tradeChartCanvas" class="chart-canvas"></canvas></div>
          </div>

          <!-- Live Indicators Panel -->
          <div class="card">
            <div class="card-header" style="margin-bottom:10px">
              <h2 class="card-title">Live Indicators (${ui.timeframe})</h2>
              <span class="badge badge-info">Active Candle Series</span>
            </div>
            ${ind ? `<div class="indicators-grid">
              <div class="ind-box"><div class="ind-label">RSI (14)</div><div class="ind-val ${ind.rsi > 60 ? 'bull-text' : ind.rsi < 40 ? 'bear-text' : 'gold-text'}">${ind.rsi.toFixed(1)}</div><div class="ind-sub">${ind.rsi > 70 ? 'Overbought' : ind.rsi < 30 ? 'Oversold' : 'Healthy zone'}</div></div>
              <div class="ind-box"><div class="ind-label">MACD (12/26/9)</div><div class="ind-val ${ind.macd.hist >= 0 ? 'bull-text' : 'bear-text'}">${ind.macd.hist >= 0 ? '+' : ''}${ind.macd.hist.toFixed(spec.decimals > 3 ? 4 : 2)}</div><div class="ind-sub">${ind.macd.hist >= 0 ? 'Bullish hist' : 'Bearish hist'}</div></div>
              <div class="ind-box"><div class="ind-label">EMA 20 / 50</div><div class="ind-val">${ind.emaTrend.split(' ')[0]}</div><div class="ind-sub">${ind.emaTrend}</div></div>
              <div class="ind-box"><div class="ind-label">ATR (14)</div><div class="ind-val gold-text">${S.formatPrice(ind.atr, spec.decimals)}</div><div class="ind-sub">Volatility range</div></div>
              <div class="ind-box"><div class="ind-label">Momentum</div><div class="ind-val">${ind.momentumLabel.replace('Strong ', 'Str. ')}</div><div class="ind-sub">RSI + MACD blend</div></div>
              <div class="ind-box"><div class="ind-label">Structure</div><div class="ind-val gold-text">${ind.structure.label}</div><div class="ind-sub">${ind.structure.detail}</div></div>
              <div class="ind-box"><div class="ind-label">Candle Pattern</div><div class="ind-val ${ind.pattern.bias === 'bull' ? 'bull-text' : ind.pattern.bias === 'bear' ? 'bear-text' : ''}">${ind.pattern.name}</div><div class="ind-sub">Latest ${ui.timeframe} bar</div></div>
            </div>` : ''}
          </div>

          <!-- 3-Step H4-First Strategy Engine -->
          <div class="card gold-edge">
            <div class="h4-banner" style="margin-bottom:14px">
              <div>
                <div style="font-size:11px;font-weight:800;letter-spacing:0.1em;color:var(--gold-200);text-transform:uppercase">Step 1 · H4 Timeframe Bias First</div>
                <div style="display:flex;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap">
                  ${biasBadge(strat.h4Bias)} <strong class="mono">${strat.biasRule}</strong> ${signalBadge(strat.signalState)}
                </div>
                <div class="sec-text" style="font-size:12px;margin-top:5px">${strat.waitFor}</div>
              </div>
              <div class="score-gauge">
                <div class="score-ring" style="--pct:${strat.score}"><span>${strat.score}</span></div>
                <div style="font-size:11.5px"><div class="muted-text">Confluence</div><strong>${strat.passCount}/10 Pass</strong><div class="muted-text" style="font-size:10.5px">&lt;50 NO · 50–69 WAIT<br/>70–84 READY · 85+ STRONG</div></div>
              </div>
            </div>

            <div class="explain-box" style="margin-bottom:14px">${strat.plainEnglish}</div>

            <!-- Plan A & Plan B -->
            <div class="plans-grid" style="margin-bottom:14px">
              ${[strat.planA, strat.planB].map(p => `
                <div class="plan-card ${p.name === 'Plan A' ? 'plan-a' : ''}">
                  <div class="plan-head">
                    <div><div class="plan-title">${p.name} — <span class="${p.side === 'BUY' ? 'bull-text' : 'bear-text'}">${p.side}</span></div><div class="muted-text" style="font-size:11px">${p.subtitle}</div></div>
                    <span class="badge badge-gold">${p.confidence}</span>
                  </div>
                  <div class="sec-text" style="font-size:11.5px"><strong>Trigger:</strong> ${p.trigger}</div>
                  <div class="plan-kv">
                    <div class="plan-kv-item"><span class="plan-kv-label">Entry Zone</span><span class="plan-kv-val gold-text">${S.formatPrice(p.entryLow, spec.decimals)}–${S.formatPrice(p.entryHigh, spec.decimals)}</span></div>
                    <div class="plan-kv-item"><span class="plan-kv-label">Stop Loss</span><span class="plan-kv-val bear-text">${S.formatPrice(p.sl, spec.decimals)}</span></div>
                    <div class="plan-kv-item"><span class="plan-kv-label">TP1 (1:${p.rr1.toFixed(1)})</span><span class="plan-kv-val bull-text">${S.formatPrice(p.tp1, spec.decimals)}</span></div>
                    <div class="plan-kv-item"><span class="plan-kv-label">TP2 (1:${p.rr2.toFixed(1)})</span><span class="plan-kv-val bull-text">${S.formatPrice(p.tp2, spec.decimals)}</span></div>
                    <div class="plan-kv-item"><span class="plan-kv-label">TP3 (1:${p.rr3.toFixed(1)})</span><span class="plan-kv-val bull-text">${S.formatPrice(p.tp3, spec.decimals)}</span></div>
                    <div class="plan-kv-item"><span class="plan-kv-label">Lots (${strat.riskAED} AED)</span><span class="plan-kv-val">${p.sizing.lots} lots</span></div>
                  </div>
                  <div class="muted-text" style="font-size:11px"><strong>Invalidation:</strong> ${p.invalidation}</div>
                  <button class="btn btn-sm ${p.name === 'Plan A' ? 'btn-gold' : 'btn-ghost'}" data-apply-plan="${p.name}">Apply ${p.name} to Ticket</button>
                </div>
              `).join('')}
            </div>

            <!-- 10-Factor Weighted Confluence Checklist -->
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
              <strong style="font-size:13px">Step 3 · 10-Factor Confluence Checklist (tap to test override)</strong>
              <button class="btn btn-sm btn-ghost" id="resetConfBtn">Reset Auto</button>
            </div>
            <div class="checklist-grid">
              ${strat.checklist.map(c => `<div class="conf-item ${c.status}" data-conf-key="${c.key}">
                <div><div class="conf-name">${c.name} <span class="muted-text">(${c.weight})</span></div><div class="conf-detail">${c.detail}</div></div>
                <span class="conf-status">${c.status} +${c.earned}</span>
              </div>`).join('')}
            </div>
          </div>
        </div>

        <!-- RIGHT: Manual Order Ticket -->
        <div class="trade-right-col">
          <div class="card gold-edge">
            <div class="card-header" style="margin-bottom:10px">
              <div><h2 class="card-title">Manual Order Ticket</h2><p class="card-subtitle">${spec.id} · Manual confirm required</p></div>
              <span class="badge badge-gold">LIVE</span>
            </div>

            <div class="subtabs" style="width:100%;margin-bottom:10px">
              <button class="subtab ${ui.ticket.orderType === 'MARKET' ? 'active' : ''}" style="flex:1" data-otype="MARKET">Market</button>
              <button class="subtab ${ui.ticket.orderType === 'LIMIT' ? 'active' : ''}" style="flex:1" data-otype="LIMIT">Limit Order</button>
            </div>

            <div class="side-switch">
              <button class="side-btn buy ${ui.ticket.side === 'BUY' ? 'active' : ''}" id="tBuySide">BUY · ${S.formatPrice(ba.ask, spec.decimals)}</button>
              <button class="side-btn sell ${ui.ticket.side === 'SELL' ? 'active' : ''}" id="tSellSide">SELL · ${S.formatPrice(ba.bid, spec.decimals)}</button>
            </div>

            <div style="display:flex;gap:6px;margin-bottom:12px">
              <button class="btn btn-sm btn-ghost" style="flex:1" data-apply-plan="Plan A">Plan A</button>
              <button class="btn btn-sm btn-ghost" style="flex:1" data-apply-plan="Plan B">Plan B</button>
            </div>

            <div class="form-grid">
              <div class="field full">
                <label>Risk per Trade (AED) <span class="gold-text">Allowed: 70–80</span></label>
                <input class="range-slider" id="tkRiskSlider" type="range" min="50" max="120" step="1" value="${ui.ticket.riskAED}" />
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px">
                  <input class="input mono" id="tkRiskInput" type="number" value="${ui.ticket.riskAED}" style="width:100px" />
                  <div class="risk-presets">
                    ${[70, 75, 80].map(v => `<button class="preset-pill ${Number(ui.ticket.riskAED) === v ? 'active' : ''}" data-rpre="${v}">${v}</button>`).join('')}
                  </div>
                </div>
              </div>

              ${ui.ticket.orderType === 'LIMIT' ? `<div class="field full"><label>Limit Entry Price</label><input class="input mono" id="tkLimit" type="number" step="any" value="${ui.ticket.limitPrice || m.price}" /></div>` : ''}

              <div class="field full">
                <label>Lot Size <span class="muted-text">Auto: ${riskCalc.lots}</span></label>
                <div class="stepper-row">
                  <button type="button" class="stepper-btn" id="lotMinus">−</button>
                  <input class="input mono center" id="tkLots" type="number" step="${spec.lotStep}" min="${spec.minLot}" value="${actualLots}" />
                  <button type="button" class="stepper-btn" id="lotPlus">+</button>
                </div>
              </div>

              <div class="field"><label>Stop Loss</label><input class="input mono" id="tkSl" type="number" step="any" value="${ui.ticket.sl}" /></div>
              <div class="field"><label>Take Profit</label><input class="input mono" id="tkTp" type="number" step="any" value="${ui.ticket.tp}" /></div>
              <div class="field full"><label>Trade Notes</label><input class="input" id="tkNotes" value="${ui.ticket.notes}" placeholder="Reason / setup tag..." /></div>
            </div>

            <div class="ticket-summary">
              <div class="summary-row"><span>Max Loss @ SL</span><strong class="${actualRiskAED > 80 ? 'bear-text' : 'gold-text'}">${S.formatAED(actualRiskAED)}</strong></div>
              <div class="summary-row"><span>TP1 (1.5R) Est.</span><strong class="bull-text">${S.formatAED(actualRiskAED * 1.5)}</strong></div>
              <div class="summary-row"><span>TP2 (Target)</span><strong class="bull-text">${S.formatAED(rewardAED)} (1:${rr.toFixed(2)})</strong></div>
              <div class="summary-row"><span>Est. Margin</span><strong>${S.formatAED(riskCalc.marginAED)}</strong></div>
            </div>

            ${warnings.map(w => `<div class="warn-box">▲ ${w}</div>`).join('')}

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button class="btn btn-buy btn-lg" id="execBuyBtn">BUY</button>
              <button class="btn btn-sell btn-lg" id="execSellBtn">SELL</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Open Positions & Pending Orders Manager -->
      <div class="card">
        <div class="card-header">
          <div><h2 class="card-title">Open Positions (${openForAll.length})</h2><p class="card-subtitle">Live floating PnL · Auto SL/TP triggers enabled</p></div>
          ${openForAll.length ? `<button class="btn btn-sm btn-sell" id="closeAllBtn">Close All (${openForAll.length})</button>` : ''}
        </div>
        ${openForAll.length ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Market</th><th>Side</th><th>Lots</th><th>Entry / Now</th><th>SL / TP</th><th>Age</th><th class="right">PnL (AED / R)</th><th class="right">Actions</th></tr></thead>
          <tbody>${openForAll.map(p => {
            const pm = engine.getPositionMetrics(p);
            const ps = engine.getMarket(p.symbol).spec;
            return `<tr>
              <td><strong>${p.symbol}</strong><div class="muted-text" style="font-size:10.5px">${p.plan}</div></td>
              <td><span class="badge ${p.side === 'BUY' ? 'badge-bull' : 'badge-bear'}">${p.side}</span></td>
              <td class="mono">${p.lots}</td>
              <td class="mono">${S.formatPrice(p.entryPrice, ps.decimals)}<div class="muted-text">${S.formatPrice(pm.currentPrice, ps.decimals)}</div></td>
              <td class="mono"><span class="bear-text">${p.sl ? S.formatPrice(p.sl, ps.decimals) : '—'}</span><div class="bull-text">${p.tp ? S.formatPrice(p.tp, ps.decimals) : '—'}</div></td>
              <td class="mono muted-text">${pm.duration}</td>
              <td class="right mono ${pm.pnlAED >= 0 ? 'bull-text' : 'bear-text'}"><strong>${S.formatAED(pm.pnlAED, true)}</strong><div>${pm.pips.toFixed(1)} ${ps.pipLabel} · ${pm.rMultiple >= 0 ? '+' : ''}${pm.rMultiple.toFixed(2)}R</div></td>
              <td class="right">
                <div style="display:flex;gap:4px;justify-content:flex-end;flex-wrap:wrap">
                  <button class="btn btn-sm btn-ghost" data-edit-pos="${p.id}">SL/TP</button>
                  <button class="btn btn-sm btn-ghost" data-be-pos="${p.id}" title="Move SL to Breakeven">BE</button>
                  <button class="btn btn-sm ${p.trailingStop ? 'btn-gold' : 'btn-ghost'}" data-trail-pos="${p.id}" title="Toggle Trailing Stop">TS</button>
                  <button class="btn btn-sm btn-ghost" data-part-pos="${p.id}" title="Close 50%">50%</button>
                  <button class="btn btn-sm btn-sell" data-close-pos="${p.id}">Close</button>
                </div>
              </td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : '<div class="empty-state">No open positions. Apply Plan A or Plan B and confirm BUY/SELL.</div>'}

        ${engine.state.pendingOrders.length ? `
          <div class="divider"></div>
          <h3 style="margin:0 0 8px;font-size:13.5px">Pending Limit Orders (${engine.state.pendingOrders.length})</h3>
          <div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>Side</th><th>Limit</th><th>Lots</th><th>SL / TP</th><th class="right">Action</th></tr></thead><tbody>
            ${engine.state.pendingOrders.map(o => `<tr>
              <td><strong>${o.symbol}</strong></td>
              <td><span class="badge ${o.side === 'BUY' ? 'badge-bull' : 'badge-bear'}">${o.side}</span></td>
              <td class="mono gold-text">${o.limitPrice}</td><td class="mono">${o.lots}</td>
              <td class="mono">${o.sl} / ${o.tp}</td>
              <td class="right"><button class="btn btn-sm btn-ghost" data-cancel-ord="${o.id}">Cancel</button></td>
            </tr>`).join('')}
          </tbody></table></div>
        ` : ''}
      </div>
    `;

    drawActiveTradeChart();
    const canvas = $('#tradeChartCanvas');
    canvas.onmousemove = e => {
      const rect = canvas.getBoundingClientRect();
      ui.hoverPos = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      drawActiveTradeChart();
    };
    canvas.onmouseleave = () => { ui.hoverPos = null; drawActiveTradeChart(); };

    $$('[data-t-sym]').forEach(b => b.onclick = () => switchView('trade', b.dataset.tSym));
    $$('[data-tf]').forEach(b => b.onclick = () => { ui.timeframe = b.dataset.tf; renderTrade(root); });
    $$('[data-mode]').forEach(b => b.onclick = () => { ui.chartMode = b.dataset.mode; renderTrade(root); });
    $$('[data-ov]').forEach(b => b.onclick = () => { ui.overlays[b.dataset.ov] = !ui.overlays[b.dataset.ov]; renderTrade(root); });
    $$('[data-apply-plan]').forEach(b => b.onclick = () => { prefillTicketFromPlan(b.dataset.applyPlan); toast(`${b.dataset.applyPlan} loaded into ticket`, 'success'); renderTrade(root); });
    $$('[data-conf-key]').forEach(el => el.onclick = () => { engine.cycleConfluenceOverride(spec.id, el.dataset.confKey); renderTrade(root); });
    $('#resetConfBtn').onclick = () => { engine.resetConfluenceOverrides(spec.id); renderTrade(root); };

    $$('[data-otype]').forEach(b => b.onclick = () => { ui.ticket.orderType = b.dataset.otype; renderTrade(root); });
    $('#tBuySide').onclick = () => { ui.ticket.side = 'BUY'; renderTrade(root); };
    $('#tSellSide').onclick = () => { ui.ticket.side = 'SELL'; renderTrade(root); };

    const updateRisk = val => {
      ui.ticket.riskAED = Number(val) || 75;
      const sz = S.calculatePositionSize({ spec, entryPrice: entryRef, slPrice: Number(ui.ticket.sl), riskAED: ui.ticket.riskAED, usdToAed: engine.state.settings.usdToAed, leverage: engine.state.settings.leverage });
      ui.ticket.lots = sz.lots;
      renderTrade(root);
    };
    $('#tkRiskSlider').onchange = e => updateRisk(e.target.value);
    $('#tkRiskInput').onchange = e => updateRisk(e.target.value);
    $$('[data-rpre]').forEach(b => b.onclick = () => updateRisk(b.dataset.rpre));

    $('#lotMinus').onclick = () => { ui.ticket.lots = Math.max(spec.minLot, Number((actualLots - spec.lotStep).toFixed(3))); renderTrade(root); };
    $('#lotPlus').onclick = () => { ui.ticket.lots = Number((actualLots + spec.lotStep).toFixed(3)); renderTrade(root); };
    $('#tkLots').onchange = e => { ui.ticket.lots = Math.max(spec.minLot, Number(e.target.value) || spec.minLot); renderTrade(root); };
    $('#tkSl').onchange = e => { ui.ticket.sl = Number(e.target.value); renderTrade(root); };
    $('#tkTp').onchange = e => { ui.ticket.tp = Number(e.target.value); renderTrade(root); };
    $('#tkNotes').oninput = e => { ui.ticket.notes = e.target.value; };
    if ($('#tkLimit')) $('#tkLimit').onchange = e => { ui.ticket.limitPrice = Number(e.target.value); renderTrade(root); };

    $('#execBuyBtn').onclick = () => openConfirmOrderModal('BUY', warnings, actualLots, actualRiskAED, rewardAED, rr, strat);
    $('#execSellBtn').onclick = () => openConfirmOrderModal('SELL', warnings, actualLots, actualRiskAED, rewardAED, rr, strat);

    if ($('#closeAllBtn')) $('#closeAllBtn').onclick = () => {
      const list = engine.closeAllPositions();
      toast(`Closed ${list.length} positions`, 'warn');
      renderTrade(root);
    };
    $$('[data-close-pos]').forEach(b => b.onclick = () => {
      const cl = engine.closePosition(b.dataset.closePos, 'Manual Close');
      if (cl) toast(`Closed ${cl.symbol} ${S.formatAED(cl.pnlAED, true)}`, cl.pnlAED >= 0 ? 'success' : 'error');
      renderTrade(root);
    });
    $$('[data-part-pos]').forEach(b => b.onclick = () => {
      const cl = engine.partialClosePosition(b.dataset.partPos, 0.5);
      if (cl) toast(`Partial closed 50% ${cl.symbol} ${S.formatAED(cl.pnlAED, true)}`, 'info');
      renderTrade(root);
    });
    $$('[data-be-pos]').forEach(b => b.onclick = () => {
      engine.moveSlToBreakeven(b.dataset.bePos);
      toast('Stop Loss moved to Breakeven', 'success');
      renderTrade(root);
    });
    $$('[data-trail-pos]').forEach(b => b.onclick = () => {
      const p = engine.toggleTrailingStop(b.dataset.trailPos);
      toast(`Trailing stop ${p.trailingStop ? 'ENABLED' : 'disabled'}`, 'info');
      renderTrade(root);
    });
    $$('[data-edit-pos]').forEach(b => b.onclick = () => openEditSlTpModal(b.dataset.editPos));
    $$('[data-cancel-ord]').forEach(b => b.onclick = () => { engine.cancelPendingOrder(b.dataset.cancelOrd); toast('Limit order cancelled', 'info'); renderTrade(root); });
  }

  function drawActiveTradeChart() {
    const canvas = $('#tradeChartCanvas');
    if (!canvas) return;
    const m = engine.getMarket(ui.selectedSymbol);
    const candles = engine.getCandles(ui.selectedSymbol, ui.timeframe);
    const strat = engine.getStrategy(ui.selectedSymbol);
    const pos = engine.state.openPositions.filter(p => p.symbol === ui.selectedSymbol);
    C.drawCandlestickChart(canvas, {
      candles,
      spec: m.spec,
      tfId: ui.timeframe,
      strategy: strat,
      positions: pos,
      chartMode: ui.chartMode,
      showEma: ui.overlays.ema,
      showVwap: ui.overlays.vwap,
      showLevels: ui.overlays.levels,
      showPlans: ui.overlays.plans,
      hoverPos: ui.hoverPos,
      onHoverCandle: c => {
        const bar = $('#chartOhlcBar');
        if (!bar || !c) return;
        bar.innerHTML = `O: <strong>${S.formatPrice(c.open, m.spec.decimals)}</strong> H: <strong class="bull-text">${S.formatPrice(c.high, m.spec.decimals)}</strong> L: <strong class="bear-text">${S.formatPrice(c.low, m.spec.decimals)}</strong> C: <strong class="gold-text">${S.formatPrice(c.close, m.spec.decimals)}</strong> V: <strong>${c.volume}</strong>`;
      }
    });
  }

  function openConfirmOrderModal(side, warnings, lots, riskAED, rewardAED, rr, strat) {
    const m = engine.getMarket(ui.selectedSymbol);
    const ba = engine.getBidAsk(m.spec.id);
    const isLimit = ui.ticket.orderType === 'LIMIT';
    const entry = isLimit ? Number(ui.ticket.limitPrice || m.price) : (side === 'BUY' ? ba.ask : ba.bid);
    const needExtraConfirm = riskAED > 80 || rr < 1.5;

    openModal({
      title: `Confirm ${side} ${isLimit ? 'LIMIT' : 'MARKET'} Order`,
      subtitle: `${m.spec.display} · Local virtual-AED paper execution (no brokerage API)`,
      bodyHTML: `
        <div class="tool-result-grid" style="margin-bottom:12px">
          <div class="tool-stat"><div class="tool-stat-label">Direction</div><div class="tool-stat-val ${side === 'BUY' ? 'bull-text' : 'bear-text'}">${side}</div></div>
          <div class="tool-stat"><div class="tool-stat-label">Entry (${isLimit ? 'Limit' : 'Sim'})</div><div class="tool-stat-val">${S.formatPrice(entry, m.spec.decimals)}</div></div>
          <div class="tool-stat"><div class="tool-stat-label">Size</div><div class="tool-stat-val gold-text">${lots} lots</div></div>
          <div class="tool-stat"><div class="tool-stat-label">SL / TP</div><div class="tool-stat-val" style="font-size:12.5px">${S.formatPrice(Number(ui.ticket.sl), m.spec.decimals)} / ${S.formatPrice(Number(ui.ticket.tp), m.spec.decimals)}</div></div>
          <div class="tool-stat"><div class="tool-stat-label">Risk (AED)</div><div class="tool-stat-val ${riskAED > 80 ? 'bear-text' : 'gold-text'}">${S.formatAED(riskAED)}</div></div>
          <div class="tool-stat"><div class="tool-stat-label">R:R / Score</div><div class="tool-stat-val">1:${rr.toFixed(2)} · ${strat.score}/100</div></div>
        </div>
        ${warnings.map(w => `<div class="${riskAED > 80 ? 'danger-box' : 'warn-box'}">▲ ${w}</div>`).join('')}
        <label class="check-row checked" style="margin-top:8px">
          <input type="checkbox" id="demoConfirmCheck" ${needExtraConfirm ? '' : 'checked'} />
          <span style="font-size:12px">I confirm this <strong>local paper order</strong>${needExtraConfirm ? ' and confirm overriding standard risk/R:R guard' : ''}.</span>
        </label>
      `,
      footerHTML: `
        <button class="btn btn-ghost" id="mCancelBtn">Cancel</button>
        <button class="btn ${side === 'BUY' ? 'btn-buy' : 'btn-sell'}" id="mConfirmBtn">Confirm ${side}</button>
      `,
      onMount: (body, footer) => {
        footer.querySelector('#mCancelBtn').onclick = closeModal;
        footer.querySelector('#mConfirmBtn').onclick = () => {
          if (!body.querySelector('#demoConfirmCheck').checked) {
            toast('Please tick the confirmation box first.', 'warn');
            return;
          }
          if (isLimit) {
            engine.placePendingOrder({ symbol: m.spec.id, side, lots, limitPrice: entry, sl: ui.ticket.sl, tp: ui.ticket.tp, plan: ui.ticket.plan });
            toast(`${side} limit placed @ ${S.formatPrice(entry, m.spec.decimals)}`, 'success');
          } else {
            engine.openPosition({
              symbol: m.spec.id, side, lots, sl: ui.ticket.sl, tp: ui.ticket.tp,
              plan: ui.ticket.plan, timeframe: ui.timeframe, notes: ui.ticket.notes,
              confluenceScore: strat.score, h4Bias: strat.h4Bias
            });
            toast(`${side} opened: ${lots} ${m.spec.id}`, 'success');
          }
          closeModal();
          renderCurrentView();
        };
      }
    });
  }

  function openEditSlTpModal(posId) {
    const pos = engine.state.openPositions.find(p => p.id === posId);
    if (!pos) return;
    openModal({
      title: `Edit SL / TP — ${pos.symbol} (${pos.side})`,
      subtitle: `${pos.id} · Entry ${pos.entryPrice} · ${pos.lots} lots`,
      bodyHTML: `<div class="form-grid">
        <div class="field"><label>Stop Loss</label><input class="input mono" id="edSl" type="number" step="any" value="${pos.sl}" /></div>
        <div class="field"><label>Take Profit</label><input class="input mono" id="edTp" type="number" step="any" value="${pos.tp}" /></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" id="edNotes">${pos.notes || ''}</textarea></div>
      </div>`,
      footerHTML: `<button class="btn btn-ghost" id="edCancel">Cancel</button><button class="btn btn-gold" id="edSave">Save Changes</button>`,
      onMount: (body, footer) => {
        footer.querySelector('#edCancel').onclick = closeModal;
        footer.querySelector('#edSave').onclick = () => {
          engine.updatePositionSlTp(posId, body.querySelector('#edSl').value, body.querySelector('#edTp').value, body.querySelector('#edNotes').value);
          toast('Position SL/TP updated', 'success');
          closeModal();
          renderCurrentView();
        };
      }
    });
  }

  /* =====================================================================
     VIEW 4: TOOLS (EXACTLY 46 WORKING)
     ===================================================================== */
  function openToolById(toolId) {
    const tool = window.TPTToolsData.TOOLS_CATALOG.find(t => t.id === toolId);
    if (!tool) return;
    engine.recordRecentTool(tool.id);
    openModal({
      title: `#${tool.num} · ${tool.name}`,
      subtitle: `${tool.category.toUpperCase()} · Interactive Tool`,
      bodyHTML: `<div id="toolHost"></div>`,
      onMount: body => {
        window.TPTToolsRender.renderTool(body.querySelector('#toolHost'), tool, engine, ui.selectedSymbol, toast, {
          openView: v => { closeModal(); switchView(v); }
        });
      }
    });
  }

  function renderTools(root) {
    const all = window.TPTToolsData.TOOLS_CATALOG;
    let list = [...all];
    if (ui.toolCategory !== 'all') list = list.filter(t => t.category === ui.toolCategory);
    if (ui.toolFavOnly) list = list.filter(t => engine.state.toolFavorites.includes(t.id));
    const q = ui.toolSearch.trim().toLowerCase();
    if (q) list = list.filter(t => t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.category.toLowerCase().includes(q) || String(t.num) === q);

    const recents = engine.state.recentTools.map(id => all.find(t => t.id === id)).filter(Boolean);

    root.innerHTML = `
      <div class="section-header">
        <div><h1 class="section-title">Trading Tools <span class="gold-text">(${all.length} Working)</span></h1><p class="section-desc">Calculators, market tools, H4 strategy helpers, journal stats &amp; utilities — zero dead placeholders.</p></div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm ${ui.toolFavOnly ? 'btn-gold' : 'btn-ghost'}" id="toolFavFilter">★ Favorites (${engine.state.toolFavorites.length})</button>
          <button class="btn btn-sm ${ui.toolLayout === 'grid' ? 'btn-gold' : 'btn-ghost'}" data-tl="grid">Grid</button>
          <button class="btn btn-sm ${ui.toolLayout === 'list' ? 'btn-gold' : 'btn-ghost'}" data-tl="list">List</button>
        </div>
      </div>

      ${recents.length && !q && ui.toolCategory === 'all' ? `
        <div class="card" style="padding:12px 14px">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:8px">Recently Used</div>
          <div class="chip-bar">${recents.map(r => `<button class="filter-chip" data-open-tool="${r.id}">#${r.num} ${r.name}</button>`).join('')}</div>
        </div>
      ` : ''}

      <div class="toolbar-row">
        <div class="search-box">
          <svg class="search-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input class="input" id="toolSearch" value="${ui.toolSearch}" placeholder="Search all 46 tools..." />
        </div>
        <span class="muted-text mono" style="font-size:12px">Showing ${list.length} of ${all.length}</span>
      </div>

      <div class="chip-bar">
        ${window.TPTToolsData.TOOL_CATEGORIES.map(c => `<button class="filter-chip ${ui.toolCategory === c.id ? 'active' : ''}" data-tcat="${c.id}">${c.label} (${c.count})</button>`).join('')}
      </div>

      <div class="${ui.toolLayout === 'grid' ? 'tools-grid' : 'tools-list'}">
        ${list.length ? list.map(t => {
          const isFav = engine.state.toolFavorites.includes(t.id);
          return `<div class="tool-card" data-open-tool="${t.id}" role="button" tabindex="0">
            <div style="display:flex;flex-direction:column;gap:5px;flex:1;min-width:0">
              <div class="tool-card-top">
                <div style="display:flex;align-items:center;gap:7px"><span class="tool-num">#${t.num}</span><span class="tool-cat-label">${t.category}</span></div>
                <button class="star-btn ${isFav ? 'active' : ''}" data-tfav="${t.id}" aria-label="Favorite tool">${isFav ? '★' : '☆'}</button>
              </div>
              <div class="tool-name">${t.name}</div>
              <div class="tool-desc">${t.desc}</div>
            </div>
          </div>`;
        }).join('') : '<div class="empty-state">No tools match your search.</div>'}
      </div>
    `;

    $('#toolSearch').oninput = e => { ui.toolSearch = e.target.value; renderTools(root); };
    $('#toolFavFilter').onclick = () => { ui.toolFavOnly = !ui.toolFavOnly; renderTools(root); };
    $$('[data-tl]').forEach(b => b.onclick = () => { ui.toolLayout = b.dataset.tl; renderTools(root); });
    $$('[data-tcat]').forEach(b => b.onclick = () => { ui.toolCategory = b.dataset.tcat; renderTools(root); });
    $$('[data-tfav]').forEach(b => b.onclick = e => { e.stopPropagation(); engine.toggleToolFavorite(b.dataset.tfav); renderTools(root); });
    $$('[data-open-tool]').forEach(el => el.onclick = () => openToolById(el.dataset.openTool));
  }

  /* =====================================================================
     VIEW 5: JOURNAL / HISTORY / STATS
     ===================================================================== */
  function renderJournal(root) {
    const st = engine.getAccountStats('all');
    let list = [...engine.state.history];
    if (ui.journalMarket !== 'ALL') list = list.filter(t => t.symbol === ui.journalMarket);
    if (ui.journalPlan !== 'ALL') list = list.filter(t => t.plan === ui.journalPlan);
    if (ui.journalResult === 'WIN') list = list.filter(t => t.pnlAED > 0);
    else if (ui.journalResult === 'LOSS') list = list.filter(t => t.pnlAED < 0);
    else if (ui.journalResult === 'BE') list = list.filter(t => t.pnlAED === 0);
    const q = ui.journalSearch.trim().toLowerCase();
    if (q) list = list.filter(t => `${t.symbol} ${t.plan} ${t.notes || ''} ${(t.tags || []).join(' ')}`.toLowerCase().includes(q));

    const map = {};
    engine.state.history.forEach(t => { const k = new Date(t.closeTime).toISOString().slice(0, 10); map[k] = (map[k] || 0) + t.pnlAED; });
    const heatCells = [];
    for (let i = 20; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const k = d.toISOString().slice(0, 10);
      const v = map[k];
      heatCells.push(`<div class="heat-cell ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}"><div>${d.getDate()}</div><strong>${v !== undefined ? (v >= 0 ? '+' : '') + Math.round(v) : '·'}</strong></div>`);
    }

    root.innerHTML = `
      <div class="section-header">
        <div><h1 class="section-title">Journal &amp; <span class="gold-text">Performance Stats</span></h1><p class="section-desc">All times in Dubai GST · Seeded sample history · All timestamps in Dubai GST.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm btn-gold" id="jQuickAdd">+ Quick-Add</button>
          <button class="btn btn-sm btn-ghost" id="jExportCsv">Export CSV</button>
          <button class="btn btn-sm btn-sell" id="jResetDemo">Reset Account</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card accent"><div class="kpi-label">Win Rate</div><div class="kpi-value ${st.winRate >= 50 ? 'bull-text' : 'wait-text'}">${st.winRate.toFixed(1)}%</div><div class="kpi-meta">${st.winsCount}W / ${st.lossesCount}L</div></div>
        <div class="kpi-card"><div class="kpi-label">Profit Factor</div><div class="kpi-value gold-text">${st.profitFactor.toFixed(2)}</div><div class="kpi-meta">Expectancy: ${S.formatAED(st.expectancyAED, true)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Average R</div><div class="kpi-value ${st.avgR >= 0 ? 'bull-text' : 'bear-text'}">${st.avgR >= 0 ? '+' : ''}${st.avgR.toFixed(2)}R</div><div class="kpi-meta">Max DD: ${st.maxDdPct.toFixed(2)}%</div></div>
        <div class="kpi-card"><div class="kpi-label">Best Market / Streak</div><div class="kpi-value gold-text">${st.bestMarket ? st.bestMarket[0] : '—'}</div><div class="kpi-meta">Best streak: ${st.streaks.maxWin}W / ${st.streaks.maxLoss}L</div></div>
      </div>

      <div class="grid-2">
        <div class="card"><div class="card-header"><h2 class="card-title">Equity Curve</h2></div><canvas id="jrnEqCanvas" class="perf-canvas"></canvas></div>
        <div class="card"><div class="card-header"><h2 class="card-title">Daily PnL Calendar (21 Days)</h2></div><div class="heatmap-grid">${heatCells.join('')}</div></div>
      </div>

      <div class="card">
        <div class="toolbar-row" style="margin-bottom:12px">
          <div class="search-box"><input class="input" id="jSearch" value="${ui.journalSearch}" placeholder="Search notes, tags, symbol..." style="padding-left:12px" /></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <select class="select" id="jMkt" style="width:auto"><option value="ALL">All Markets</option>${window.TPTData.MARKET_SPECS.map(s => `<option value="${s.id}" ${ui.journalMarket === s.id ? 'selected' : ''}>${s.id}</option>`).join('')}</select>
            <select class="select" id="jRes" style="width:auto"><option value="ALL">All Results</option><option value="WIN" ${ui.journalResult === 'WIN' ? 'selected' : ''}>Wins</option><option value="LOSS" ${ui.journalResult === 'LOSS' ? 'selected' : ''}>Losses</option><option value="BE" ${ui.journalResult === 'BE' ? 'selected' : ''}>Breakeven</option></select>
            <select class="select" id="jPlan" style="width:auto"><option value="ALL">All Plans</option><option value="Plan A" ${ui.journalPlan === 'Plan A' ? 'selected' : ''}>Plan A</option><option value="Plan B" ${ui.journalPlan === 'Plan B' ? 'selected' : ''}>Plan B</option><option value="Manual" ${ui.journalPlan === 'Manual' ? 'selected' : ''}>Manual</option></select>
          </div>
        </div>

        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Dubai Time</th><th>Market</th><th>Side / Plan</th><th>Entry → Exit</th><th>Score / Bias</th><th class="right">PnL (AED / R)</th><th>Notes / Snapshot</th><th class="right">Edit</th></tr></thead>
          <tbody>${list.length ? list.map(t => {
            const ps = engine.getMarket(t.symbol).spec;
            return `<tr>
              <td class="mono muted-text" style="font-size:11px">${S.formatDubaiTime(t.closeTime)}</td>
              <td><strong>${t.symbol}</strong><div class="muted-text mono" style="font-size:10.5px">${t.lots} lots</div></td>
              <td><span class="badge ${t.side === 'BUY' ? 'badge-bull' : 'badge-bear'}">${t.side}</span> <span class="badge badge-gold">${t.plan}</span></td>
              <td class="mono">${S.formatPrice(t.entryPrice, ps.decimals)} → ${S.formatPrice(t.exitPrice, ps.decimals)}</td>
              <td><span class="mono gold-text">${t.confluenceScore || '—'}/100</span><div class="muted-text" style="font-size:10.5px">${t.h4Bias || ''}</div></td>
              <td class="right mono ${t.pnlAED >= 0 ? 'bull-text' : 'bear-text'}"><strong>${S.formatAED(t.pnlAED, true)}</strong><div>${t.rMultiple >= 0 ? '+' : ''}${Number(t.rMultiple || 0).toFixed(2)}R</div></td>
              <td style="white-space:normal;min-width:190px"><span class="snapshot-pill">${t.snapshotLabel || 'H4 Setup'}</span><div class="sec-text" style="font-size:11.5px;margin-top:3px">${t.notes || '—'}</div></td>
              <td class="right"><button class="btn btn-sm btn-ghost" data-j-edit="${t.id}">Note</button></td>
            </tr>`;
          }).join('') : '<tr><td colspan="8" class="empty-state">No journal trades match filters.</td></tr>'}</tbody>
        </table></div>
      </div>
    `;

    requestAnimationFrame(() => C.drawEquityChart($('#jrnEqCanvas'), st.equityCurve));
    $('#jSearch').oninput = e => { ui.journalSearch = e.target.value; renderJournal(root); };
    $('#jMkt').onchange = e => { ui.journalMarket = e.target.value; renderJournal(root); };
    $('#jRes').onchange = e => { ui.journalResult = e.target.value; renderJournal(root); };
    $('#jPlan').onchange = e => { ui.journalPlan = e.target.value; renderJournal(root); };
    $('#jQuickAdd').onclick = () => openToolById('jrn-quick-add');
    $('#jExportCsv').onclick = () => {
      const csv = engine.exportHistoryCSV();
      const blob = new Blob([csv], { type: 'text/csv' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'trader-pro-live-journal.csv'; a.click();
      toast('CSV journal downloaded', 'success');
    };
    $('#jResetDemo').onclick = () => openModal({
      title: 'Confirm Account Reset',
      subtitle: 'Restore Trader Pro Live back to clean starting balance and journal?',
      bodyHTML: `<div class="warn-box">This resets local virtual balance, open positions, and journal back to seed values.</div>`,
      footerHTML: `<button class="btn btn-ghost" id="rCancel">Cancel</button><button class="btn btn-sell" id="rConfirm">Confirm Reset</button>`,
      onMount: (_, f) => {
        f.querySelector('#rCancel').onclick = closeModal;
        f.querySelector('#rConfirm').onclick = () => { engine.resetDemoAccount(); closeModal(); toast('Account reset cleanly', 'success'); renderCurrentView(); };
      }
    });
    $$('[data-j-edit]').forEach(b => b.onclick = () => {
      const t = engine.state.history.find(h => h.id === b.dataset.jEdit);
      if (!t) return;
      openModal({
        title: `Edit Journal Note — ${t.symbol}`,
        subtitle: `${t.id} · ${S.formatDubaiTime(t.closeTime)}`,
        bodyHTML: `<div class="form-grid">
          <div class="field full"><label>Emotion</label><select class="select" id="jnEm">${['Calm', 'Focused', 'Disciplined', 'Neutral', 'FOMO', 'Impatient'].map(x => `<option ${t.emotion === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
          <div class="field full"><label>Notes</label><textarea class="textarea" id="jnTxt">${t.notes || ''}</textarea></div>
        </div>`,
        footerHTML: `<button class="btn btn-ghost" id="jnCan">Cancel</button><button class="btn btn-gold" id="jnSave">Save Note</button>`,
        onMount: (body, footer) => {
          footer.querySelector('#jnCan').onclick = closeModal;
          footer.querySelector('#jnSave').onclick = () => {
            engine.updateJournalEntry(t.id, { emotion: body.querySelector('#jnEm').value, notes: body.querySelector('#jnTxt').value });
            toast('Journal note saved', 'success'); closeModal(); renderJournal(root);
          };
        }
      });
    });
  }

  /* =====================================================================
     VIEW 6: SETTINGS & SIMULATOR CONTROLS
     ===================================================================== */
  function renderSettings(root) {
    const s = engine.state.settings;
    const fs = engine.getFeedSummary();
    const forceFallback = Boolean(feedManager && feedManager.forceBlocked);
    root.innerHTML = `
      <div class="section-header">
        <div><h1 class="section-title">Settings &amp; <span class="gold-text">Live Feeds</span></h1><p class="section-desc">Dark obsidian &amp; gold theme · Zero API keys · Local browser state.</p></div>
        <span class="badge badge-live">LIVE</span>
      </div>

      <div class="card gold-edge">
        <div class="card-header" style="margin-bottom:10px">
          <div>
            <h2 class="card-title">Free No-Key Live Price Feeds</h2>
            <p class="card-subtitle">Staggered CORS polling (6–60s) · Pauses when tab hidden · Rebase-safe SL/TP guard · Automatic per-market SIM fallback</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <span class="badge badge-live">${fs.liveCount} LIVE</span>
            <span class="badge badge-proxy">${fs.proxyCount} PROXY</span>
            <span class="badge badge-sim">${fs.simCount} SIM</span>
          </div>
        </div>
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
          <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700"><input type="checkbox" id="sLivePricesQuick" ${s.livePricesEnabled ? 'checked' : ''}/> Live Prices ON</label>
          <button class="btn btn-sm btn-gold" id="sRefreshFeeds">Refresh Live Feeds Now</button>
          <button class="btn btn-sm ${forceFallback ? 'btn-sell' : 'btn-ghost'}" id="sToggleFallback">${forceFallback ? 'Stop SIM Fallback Test' : 'Test SIM Fallback'}</button>
        </div>
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Market</th><th>Status</th><th>Source</th><th class="right">Price</th><th>Interval</th><th>Updated</th><th>Note / Error</th></tr></thead>
          <tbody>
            ${engine.getMarketList().map(m => {
              const f = m.feed || {};
              return `<tr>
                <td><strong>${m.spec.name}</strong> <span class="muted-text mono">${m.spec.id}</span></td>
                <td>${feedBadge(m)}</td>
                <td>${f.source || 'Simulated'}</td>
                <td class="right mono">${S.formatPrice(m.price, m.spec.decimals)}</td>
                <td class="mono muted-text">${f.intervalSec ? f.intervalSec + 's' : '1s sim'}</td>
                <td class="mono muted-text">${feedAgo(m)}</td>
                <td class="muted-text" style="white-space:normal;max-width:240px;font-size:11px">${f.lastError || f.detail || 'Simulated'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </div>

      <div class="settings-grid">
        <div class="card">
          <h2 class="card-title" style="margin-bottom:12px">Account &amp; Risk Rules</h2>
          <div class="form-grid">
            <div class="field"><label>Default Risk (AED · 70–80)</label><input class="input mono" id="sRisk" type="number" value="${s.defaultRiskAED}" /></div>
            <div class="field"><label>Daily Loss Cap (AED)</label><input class="input mono" id="sCap" type="number" value="${s.dailyLossCapAED}" /></div>
            <div class="field"><label>Max Open Trades</label><input class="input mono" id="sMaxT" type="number" value="${s.maxOpenTrades}" /></div>
            <div class="field"><label>Leverage (1:X)</label><select class="select" id="sLev">${[30, 50, 100, 200, 500].map(v => `<option value="${v}" ${s.leverage === v ? 'selected' : ''}>1:${v}</option>`).join('')}</select></div>
            <div class="field"><label>Default Timeframe</label><select class="select" id="sTf">${window.TPTData.TIMEFRAMES.map(t => `<option value="${t.id}" ${s.defaultTimeframe === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select></div>
            <div class="field"><label>USD / AED Peg</label><input class="input mono" id="sPeg" type="number" step="0.0005" value="${s.usdToAed}" /></div>
          </div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin:12px 0">
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px"><input type="checkbox" id="sLivePrices" ${s.livePricesEnabled ? 'checked' : ''}/> Live Prices ON</label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px"><input type="checkbox" id="sAnim" ${s.animationsEnabled ? 'checked' : ''}/> Animations ON</label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px"><input type="checkbox" id="sToast" ${s.toastsEnabled ? 'checked' : ''}/> Toasts ON</label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px"><input type="checkbox" id="sAutoSlTp" ${s.autoSlTp ? 'checked' : ''}/> Auto SL/TP</label>
          </div>
          <button class="btn btn-gold" id="sSaveBtn">Save Settings</button>
        </div>

        <div class="card">
          <h2 class="card-title" style="margin-bottom:12px">Account Balance &amp; Stress Checks</h2>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
            <button class="btn btn-sm btn-gold" data-topup="1000">+1,000 AED</button>
            <button class="btn btn-sm btn-gold" data-topup="2500">+2,500 AED</button>
            <button class="btn btn-sm btn-gold" data-topup="5000">+5,000 AED</button>
          </div>
          <div class="divider"></div>
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px">Test SL/TP triggers &amp; TP gold confetti burst with simulated price shocks:</div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px">
            <button class="btn btn-sm btn-buy" data-shock="bull">Bull Spike +0.85%</button>
            <button class="btn btn-sm btn-sell" data-shock="bear">Bear Drop −0.85%</button>
            <button class="btn btn-sm btn-ghost" data-shock="chop">Chop Volatility</button>
            <button class="btn btn-sm btn-ghost" data-shock="reset">Reset Prices</button>
          </div>
          <div class="divider"></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button class="btn btn-sm btn-ghost" id="sExportJson">Export JSON Backup</button>
            <button class="btn btn-sm btn-sell" id="sResetAll">Reset Account</button>
          </div>
        </div>
      </div>
    `;

    $('#sLivePricesQuick').onchange = e => {
      engine.updateSettings({ livePricesEnabled: e.target.checked });
      if ($('#sLivePrices')) $('#sLivePrices').checked = e.target.checked;
      if (feedManager) feedManager.scheduleAll();
      toast(`Live price feeds ${e.target.checked ? 'ENABLED' : 'OFF (SIM fallback)'}`, 'info');
      renderSettings(root);
    };
    $('#sRefreshFeeds').onclick = () => {
      if (!engine.state.settings.livePricesEnabled) {
        toast('Enable Live Prices first', 'warn');
        return;
      }
      if (feedManager) {
        feedManager.setForceFallback(false);
        feedManager.refreshNow();
      }
      toast('Refreshing free live price feeds…', 'info');
      setTimeout(() => { if (ui.view === 'settings') renderSettings(root); }, 1800);
    };
    $('#sToggleFallback').onclick = () => {
      if (!feedManager) return;
      const next = !feedManager.forceBlocked;
      feedManager.setForceFallback(next);
      toast(next ? 'SIM fallback test ON — all feeds forced to SIM' : 'SIM fallback test OFF — resuming live feeds', next ? 'warn' : 'success');
      renderHeaderAndTicker();
      renderSettings(root);
    };

    $('#sSaveBtn').onclick = () => {
      const tf = $('#sTf').value;
      const liveOn = $('#sLivePrices').checked;
      engine.updateSettings({
        defaultRiskAED: Number($('#sRisk').value) || 75,
        dailyLossCapAED: Number($('#sCap').value) || 225,
        maxOpenTrades: Math.max(1, Number($('#sMaxT').value) || 3),
        leverage: Number($('#sLev').value) || 100,
        defaultTimeframe: tf,
        usdToAed: Number($('#sPeg').value) || 3.6725,
        livePricesEnabled: liveOn,
        animationsEnabled: $('#sAnim').checked,
        toastsEnabled: $('#sToast').checked,
        autoSlTp: $('#sAutoSlTp').checked
      });
      ui.timeframe = tf;
      applyAnimSetting();
      if (feedManager) feedManager.scheduleAll();
      renderHeaderAndTicker();
      toast('Settings saved to local storage', 'success');
    };
    $$('[data-topup]').forEach(b => b.onclick = () => {
      engine.topUpDemoBalance(Number(b.dataset.topup));
      toast(`Added +${b.dataset.topup} AED`, 'success');
      renderHeaderAndTicker();
    });
    $$('[data-shock]').forEach(b => b.onclick = () => {
      engine.applyPriceShock(b.dataset.shock);
      toast(`Applied ${b.dataset.shock.toUpperCase()} price shock`, 'info');
      renderHeaderAndTicker();
    });
    $('#sExportJson').onclick = () => {
      const blob = new Blob([engine.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'trader-pro-live-backup.json'; a.click();
      toast('JSON backup exported', 'success');
    };
    $('#sResetAll').onclick = () => {
      engine.resetDemoAccount();
      prefillTicketFromPlan('Plan A');
      if (feedManager) feedManager.refreshNow();
      toast('Account reset cleanly', 'success');
      renderCurrentView();
    };
  }

  function renderCurrentView() {
    renderHeaderAndTicker();
    const root = $('#viewRoot');
    if (ui.view === 'home') renderHome(root);
    else if (ui.view === 'markets') renderMarkets(root);
    else if (ui.view === 'trade') renderTrade(root);
    else if (ui.view === 'tools') renderTools(root);
    else if (ui.view === 'journal') renderJournal(root);
    else if (ui.view === 'settings') renderSettings(root);
  }

  function startSimTimer() {
    if (tickTimer) clearInterval(tickTimer);
    const speed = Number(engine.state.settings.simSpeed) || 1;
    const ms = Math.max(350, Math.round(1000 / speed));
    tickTimer = setInterval(() => engine.tick(), ms);
  }

  function bindGlobalEvents() {
    $('#brandHomeBtn').onclick = () => switchView('home');
    $('#settingsQuickBtn').onclick = () => switchView('settings');
    $('#alertsQuickBtn').onclick = () => openToolById('price-alerts');
    $$('.nav-tab, .mnav-btn').forEach(b => b.onclick = () => {
      if (b.dataset.view) switchView(b.dataset.view);
    });
    $('#modalCloseBtn').onclick = closeModal;
    $('#modalBackdrop').onclick = e => { if (e.target === $('#modalBackdrop')) closeModal(); };
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

    $('#simToggleBtn').onclick = () => {
      engine.updateSettings({ simRunning: !engine.state.settings.simRunning });
      toast(`Simulation ${engine.state.settings.simRunning ? 'resumed' : 'paused'}`, 'info');
      renderHeaderAndTicker();
    };
    $('#simSpeedSelect').onchange = e => {
      engine.updateSettings({ simSpeed: Number(e.target.value) || 1 });
      startSimTimer();
      toast(`Sim speed: ${e.target.value}x`, 'info');
    };

    window.addEventListener('resize', () => {
      if (ui.view === 'trade') drawActiveTradeChart();
      else if (ui.view === 'home') { drawActiveHomeChart(); C.drawEquityChart($('#homeEqCanvas'), engine.getAccountStats(ui.equityRange).equityCurve); }
      else if (ui.view === 'journal') C.drawEquityChart($('#jrnEqCanvas'), engine.getAccountStats('all').equityCurve);
    });

    let feedUiTimer = null;
    const scheduleFeedViewRefresh = () => {
      if (feedUiTimer) return;
      feedUiTimer = setTimeout(() => {
        feedUiTimer = null;
        renderHeaderAndTicker();
        if (ui.view === 'trade') {
          const m = engine.getMarket(ui.selectedSymbol);
          const ba = engine.getBidAsk(m.spec.id);
          const spotEl = $('#liveSpotPrice');
          if (spotEl) {
            spotEl.textContent = S.formatPrice(m.price, m.spec.decimals);
            spotEl.className = `mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}`;
          }
          const badgeEl = $('#tradeFeedBadge');
          if (badgeEl) badgeEl.innerHTML = feedBadge(m);
          const metaEl = $('#tradeFeedMeta');
          if (metaEl) metaEl.textContent = `Bid ${S.formatPrice(ba.bid, m.spec.decimals)} · Ask ${S.formatPrice(ba.ask, m.spec.decimals)} · Spread ${(ba.spread / m.spec.pipSize).toFixed(1)} ${m.spec.pipLabel}s · H4 ATR ${S.formatPrice(m.spec.atrH4, m.spec.decimals)}`;
          const srcEl = $('#tradeSourceLine');
          if (srcEl) srcEl.textContent = `Source: ${m.feed?.source || 'Simulated'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)}`;
          drawActiveTradeChart();
        } else if (ui.view === 'markets' && document.activeElement?.id !== 'mktSearch') {
          renderMarkets($('#viewRoot'));
        } else if (ui.view === 'settings' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
          renderSettings($('#viewRoot'));
        } else if (ui.view === 'home') {
          const ov = $('#homeMarketOverview');
          if (ov) {
            const ranked = engine.getMarketList().map(mk => ({ m: mk, strat: engine.getStrategy(mk.spec.id) }));
            ov.innerHTML = buildHomeMarketOverviewHTML(ranked);
            ov.querySelectorAll('[data-home-sym]').forEach(el => el.onclick = () => { ui.selectedSymbol = el.dataset.homeSym; prefillTicketFromPlan('Plan A'); renderHeaderAndTicker(); renderHome($('#viewRoot')); });
          }
          const m = engine.getMarket(ui.selectedSymbol);
          const ba = engine.getBidAsk(m.spec.id);
          const spotEl = $('#homeLiveSpotPrice');
          if (spotEl) {
            spotEl.textContent = S.formatPrice(m.price, m.spec.decimals);
            spotEl.className = `mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}`;
          }
          const badgeEl = $('#homeFeedBadge');
          if (badgeEl) badgeEl.innerHTML = feedBadge(m);
          const srcEl = $('#homeSourceLine');
          if (srcEl) srcEl.textContent = `Source: ${m.feed?.source || 'SIM'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)} · Spread ${(ba.spread / m.spec.pipSize).toFixed(1)} ${m.spec.pipLabel}s`;
          drawActiveHomeChart();
        }
      }, 450);
    };

    engine.subscribe(ev => {
      if (ev.type === 'live_quote' || ev.type === 'feed_status') {
        scheduleFeedViewRefresh();
        return;
      }
      if (ev.type === 'tick') {
        if (ev.events && ev.events.length) {
          ev.events.forEach(item => {
            if (item.kind === 'trade_closed') {
              const t = item.trade;
              toast(`${t.reason}: ${t.symbol} ${S.formatAED(t.pnlAED, true)}`, t.pnlAED >= 0 ? 'success' : 'error');
              if (item.tpHit) window.TPTBull.launchGoldConfetti(!engine.state.settings.animationsEnabled);
            } else if (item.kind === 'alert') {
              toast(`Alert hit: ${item.alert.symbol} ${item.alert.condition} ${item.alert.price}`, 'warn');
            } else if (item.kind === 'limit_filled') {
              toast(`Limit Filled: ${item.pos.side} ${item.pos.symbol}`, 'success');
            }
          });
        }
        renderHeaderAndTicker();
        if (ui.view === 'home') {
          const m = engine.getMarket(ui.selectedSymbol);
          const ba = engine.getBidAsk(m.spec.id);
          const spotEl = $('#homeLiveSpotPrice');
          if (spotEl) {
            spotEl.textContent = S.formatPrice(m.price, m.spec.decimals);
            spotEl.className = `mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}`;
          }
          const srcEl = $('#homeSourceLine');
          if (srcEl) srcEl.textContent = `Source: ${m.feed?.source || 'SIM'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)} · Spread ${(ba.spread / m.spec.pipSize).toFixed(1)} ${m.spec.pipLabel}s`;
          drawActiveHomeChart();
        } else if (ui.view === 'trade') {
          const spotEl = $('#liveSpotPrice');
          const m = engine.getMarket(ui.selectedSymbol);
          if (spotEl) {
            spotEl.textContent = S.formatPrice(m.price, m.spec.decimals);
            spotEl.className = `mono ${m.lastTickDir > 0 ? 'tick-up' : m.lastTickDir < 0 ? 'tick-down' : ''}`;
          }
          const srcEl = $('#tradeSourceLine');
          if (srcEl) srcEl.textContent = `Source: ${m.feed?.source || 'Simulated'}${m.feed?.apiTime ? ` (${m.feed.apiTime.slice(0, 10)})` : ''} · Updated ${feedAgo(m)}`;
          drawActiveTradeChart();
        }
      } else if (ev.tpHit) {
        window.TPTBull.launchGoldConfetti(!engine.state.settings.animationsEnabled);
      }
    });

    clockTimer = setInterval(() => {
      const el = $('#heroDubaiClock');
      if (el) el.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour12: false });
    }, 1000);
  }

  // Init with visible error boundary
  try {
    applyAnimSetting();
    prefillTicketFromPlan('Plan A');
    bindGlobalEvents();
    renderCurrentView();
    startSimTimer();
    if (feedManager) feedManager.start();
  } catch (err) {
    console.error('Trader Pro Live boot error:', err);
    const root = document.getElementById('viewRoot') || document.body;
    root.innerHTML = `<div style="padding:24px;margin:24px auto;max-width:560px;background:#1a1010;border:1px solid #ef4444;border-radius:12px;color:#fecaca;font-family:sans-serif"><h2 style="margin:0 0 8px">Trader Pro Live — Startup Error</h2><pre style="white-space:pre-wrap;font-size:12px">${String(err && err.stack || err)}</pre></div>`;
  }
})();
