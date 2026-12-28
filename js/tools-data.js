/* =====================================================================
   TRADER PRO TESTER — Exact 46-Tool Catalog per Full Expanded Spec
   Calculators (10) · Market (10) · Strategy (10) · Journal/Stats (8) · Utilities (8)
   ===================================================================== */
(function (global) {
  const TOOL_CATEGORIES = [
    { id: 'all', label: 'All Tools', count: 46 },
    { id: 'calculators', label: 'Calculators', count: 10 },
    { id: 'market', label: 'Market', count: 10 },
    { id: 'strategy', label: 'Strategy', count: 10 },
    { id: 'journal', label: 'Journal / Stats', count: 8 },
    { id: 'utilities', label: 'Utilities', count: 8 }
  ];

  const TOOLS_CATALOG = [
    // Calculators (1–10)
    { id: 'pos-size', num: 1, category: 'calculators', name: 'Position Size', desc: '70–80 AED risk to exact lots/units for all 7 markets.' },
    { id: 'risk-aed', num: 2, category: 'calculators', name: 'Risk AED', desc: 'Risk % to AED & USD caps with 70–80 AED check.' },
    { id: 'pip-value', num: 3, category: 'calculators', name: 'Pip / Point Value', desc: 'Calculate exact USD & AED value per pip/point.' },
    { id: 'margin-calc', num: 4, category: 'calculators', name: 'Margin', desc: 'Required margin, free margin & level by leverage.' },
    { id: 'pnl-calc', num: 5, category: 'calculators', name: 'Profit / Loss', desc: 'Estimate BUY/SELL profit or loss in AED, USD & pips.' },
    { id: 'rr-calc', num: 6, category: 'calculators', name: 'R:R Ratio', desc: 'Compute risk-to-reward ratio & break-even win rate.' },
    { id: 'drawdown', num: 7, category: 'calculators', name: 'Drawdown', desc: 'Peak-to-trough loss % and recovery gain required.' },
    { id: 'compounding', num: 8, category: 'calculators', name: 'Compounding', desc: 'Multi-month demo account compounding growth table.' },
    { id: 'lot-conv', num: 9, category: 'calculators', name: 'Lot Converter', desc: 'Convert Standard, Mini, Micro lots and raw units.' },
    { id: 'breakeven', num: 10, category: 'calculators', name: 'Breakeven / Recovery', desc: 'Partial TP scaling, BE protection & recovery trades.' },

    // Market (11–20)
    { id: 'spread-cost', num: 11, category: 'market', name: 'Spread Cost', desc: 'Measure spread + commission drag vs 75 AED risk.' },
    { id: 'atr-vol', num: 12, category: 'market', name: 'ATR Volatility', desc: 'Live H4 ATR volatility & safe stop buffer sizing.' },
    { id: 'dubai-sessions', num: 13, category: 'market', name: 'Session Times Dubai', desc: 'Live Dubai GST, London, NY, Tokyo & overlap clocks.' },
    { id: 'market-hours', num: 14, category: 'market', name: 'Market Hours', desc: 'Open/closed schedule & status for all 7 demo assets.' },
    { id: 'econ-cal', num: 15, category: 'market', name: 'Economic Calendar (Demo)', desc: 'Filterable simulated High/Med/Low news events.' },
    { id: 'corr-matrix', num: 16, category: 'market', name: 'Correlation Matrix (Demo)', desc: 'Cross-asset correlation heatmap across 7 markets.' },
    { id: 'ccy-strength', num: 17, category: 'market', name: 'Currency Strength (Demo)', desc: 'Simulated strength meter: USD, EUR, XAU, BTC, Oil.' },
    { id: 'pivots', num: 18, category: 'market', name: 'Pivot Points', desc: 'Classic & Fibonacci daily S/R pivot calculations.' },
    { id: 'fib-levels', num: 19, category: 'market', name: 'Fibonacci Levels', desc: 'Retracements & extensions from Swing High/Low.' },
    { id: 'sr-zones', num: 20, category: 'market', name: 'Support / Resistance', desc: 'Inspect & generate key demand/supply zones per market.' },

    // Strategy (21–30)
    { id: 'conf-scorer', num: 21, category: 'strategy', name: 'Confluence Scorer', desc: 'Interactive 10-factor weighted scorer (/100).' },
    { id: 'h4-bias', num: 22, category: 'strategy', name: 'H4 Bias Checker', desc: 'Step 1 H4 directional bias rule verifier.' },
    { id: 'plan-ab', num: 23, category: 'strategy', name: 'Plan A/B Builder', desc: 'Generate & copy complete Plan A / Plan B trade notes.' },
    { id: 'trade-chk', num: 24, category: 'strategy', name: 'Trade Checklist', desc: 'Pre-trade execution & 70–80 AED risk checklist.' },
    { id: 'entry-zone', num: 25, category: 'strategy', name: 'Entry Zone Planner', desc: 'Build scaled entry zones instead of single price.' },
    { id: 'sltp-planner', num: 26, category: 'strategy', name: 'SL/TP Planner', desc: 'Compute SL & TP1/TP2/TP3 from structure & ATR.' },
    { id: 'news-filter', num: 27, category: 'strategy', name: 'News Filter Checklist', desc: 'Stand-aside checks around high-impact news releases.' },
    { id: 'session-filter', num: 28, category: 'strategy', name: 'Session Filter', desc: 'Check if current Dubai time is prime for each asset.' },
    { id: 'trend-strength', num: 29, category: 'strategy', name: 'Trend Strength', desc: 'Live EMA/RSI/MACD trend score for all 7 markets.' },
    { id: 'candle-guide', num: 30, category: 'strategy', name: 'Candle Pattern Guide', desc: 'Reference guide for Engulfing, Pin Bar, Doji & more.' },

    // Journal / Stats (31–38)
    { id: 'win-rate', num: 31, category: 'journal', name: 'Win Rate', desc: 'Live demo win rate + break-even WR comparison.' },
    { id: 'expectancy', num: 32, category: 'journal', name: 'Expectancy', desc: 'Average expected AED & R per demo trade.' },
    { id: 'profit-factor', num: 33, category: 'journal', name: 'Profit Factor', desc: 'Gross win vs gross loss ratio from journal.' },
    { id: 'streak-tracker', num: 34, category: 'journal', name: 'Streak Tracker', desc: 'Current & best win/loss streaks + ruin estimate.' },
    { id: 'eq-curve-tool', num: 35, category: 'journal', name: 'Equity Curve', desc: 'Dedicated interactive equity curve chart view.' },
    { id: 'pnl-calendar', num: 36, category: 'journal', name: 'Daily PnL Calendar', desc: '21-day color-coded demo PnL heatmap.' },
    { id: 'jrn-quick-add', num: 37, category: 'journal', name: 'Trade Journal Quick-Add', desc: 'Log a custom demo trade straight into Journal.' },
    { id: 'goal-tracker', num: 38, category: 'journal', name: 'Goal Tracker', desc: 'Monthly AED & R target tracker vs live PnL.' },

    // Utilities (39–46)
    { id: 'price-alerts', num: 39, category: 'utilities', name: 'Price Alerts (Demo)', desc: 'Manage live alerts against simulated prices.' },
    { id: 'countdown-timer', num: 40, category: 'utilities', name: 'Countdown / Timer', desc: 'Live H4 candle close + custom patience wait timer.' },
    { id: 'fx-aed-usd', num: 41, category: 'utilities', name: 'Currency Converter AED/USD', desc: 'Fast AED ↔ USD ↔ EUR/GBP/JPY converter.' },
    { id: 'gold-aed', num: 42, category: 'utilities', name: 'Gold Gram/Ounce AED', desc: 'Convert oz, grams, kg & tola to AED at live sim gold.' },
    { id: 'pct-change', num: 43, category: 'utilities', name: 'Percentage Change', desc: 'Compute % delta & +/- target price projections.' },
    { id: 'avg-price', num: 44, category: 'utilities', name: 'Average Price', desc: 'Calculate weighted average entry for scaled fills.' },
    { id: 'notes-tool', num: 45, category: 'utilities', name: 'Notes', desc: 'Persistent personal trading scratchpad saved locally.' },
    { id: 'settings-reset', num: 46, category: 'utilities', name: 'Settings / Reset Demo', desc: 'Top-up, export backup or reset demo state safely.' }
  ];

  global.TPTToolsData = { TOOL_CATEGORIES, TOOLS_CATALOG };
})(window);
