/* =====================================================================
   TRADER PRO TESTER — Market Definitions, Real-World Reference Levels
   (Dec 28, 2026) & Realistic Per-Market 1s Tick Volatility
   DEMO ONLY: ticks after initial seed are simulated (no fake live feed)
   ===================================================================== */
(function (global) {
  const DEFAULT_USD_AED = 3.6725;
  const REF_DATE = 'Dec 28, 2026';

  const MARKET_SPECS = [
    {
      id: 'XAUUSD',
      name: 'Gold',
      display: 'Gold (XAUUSD)',
      shortCode: 'Au',
      category: 'Metals',
      basePrice: 3599.00, // Dec 28, 2026 spot ref ~$3,599/oz
      decimals: 2,
      pipSize: 0.1,
      pipLabel: 'pip',
      contractSize: 100, // 1 lot = 100 oz ($1 = $100)
      minLot: 0.01,
      lotStep: 0.01,
      spread: 0.25,
      // Realistic ~1s tick std dev: ~$0.15-$0.30/sec normal (never hits SL in seconds!)
      volatility: 0.000055,
      atrH4: 26.5,
      h4BiasBase: 'BULLISH',
      h4Structure: 'HH/HL rebound off H4 demand near 3,575',
      keyLevelLow: 3555.0,
      keyLevelHigh: 3655.0,
      supportZone: [3572.0, 3585.0],
      resistanceZone: [3636.0, 3652.0],
      momentum: 'bull',
      sessionFit: 'pass',
      rrFit: 'pass',
      keyLevelFit: 'pass',
      structureFit: 'pass',
      favorite: true
    },
    {
      id: 'BTCUSD',
      name: 'BTC',
      display: 'Bitcoin (BTCUSD)',
      shortCode: '₿',
      category: 'Crypto',
      basePrice: 49290.00, // Dec 27–28, 2026 ref ~$49.29k
      decimals: 2,
      pipSize: 1.0,
      pipLabel: 'pt',
      contractSize: 1,
      minLot: 0.001,
      lotStep: 0.001,
      spread: 14.0,
      // Realistic ~1s tick std dev: ~$4-$8/sec normal
      volatility: 0.000095,
      atrH4: 840.0,
      h4BiasBase: 'BULLISH',
      h4Structure: 'Higher low base building above 48,600',
      keyLevelLow: 47800,
      keyLevelHigh: 50800,
      supportZone: [48450, 48850],
      resistanceZone: [50200, 50750],
      momentum: 'bull',
      sessionFit: 'pass',
      rrFit: 'pass',
      keyLevelFit: 'warn',
      structureFit: 'pass',
      favorite: true
    },
    {
      id: 'NAS100',
      name: 'US Tech',
      display: 'US Tech 100 (NAS100)',
      shortCode: 'NQ',
      category: 'Indices',
      basePrice: 28050.0, // Dec 24, 2026 Nasdaq-100 ref ~27,945–28,115
      decimals: 1,
      pipSize: 1.0,
      pipLabel: 'pt',
      contractSize: 1,
      minLot: 0.01,
      lotStep: 0.01,
      spread: 1.8,
      // Realistic ~1s tick std dev: ~1.2–2.2 pts/sec
      volatility: 0.000058,
      atrH4: 210.0,
      h4BiasBase: 'BULLISH',
      h4Structure: 'Constructive H4 hold above 27,900',
      keyLevelLow: 27720,
      keyLevelHigh: 28380,
      supportZone: [27880, 27960],
      resistanceZone: [28240, 28360],
      momentum: 'warn',
      sessionFit: 'warn',
      rrFit: 'pass',
      keyLevelFit: 'warn',
      structureFit: 'pass',
      favorite: true
    },
    {
      id: 'US30',
      name: 'US30',
      display: 'Dow Jones (US30)',
      shortCode: '30',
      category: 'Indices',
      basePrice: 50540.0, // Dec 24, 2026 Dow Jones ref ~50,539.15
      decimals: 1,
      pipSize: 1.0,
      pipLabel: 'pt',
      contractSize: 1,
      minLot: 0.01,
      lotStep: 0.01,
      spread: 2.6,
      // Realistic ~1s tick std dev: ~1.8–3.2 pts/sec
      volatility: 0.000046,
      atrH4: 320.0,
      h4BiasBase: 'BEARISH',
      h4Structure: 'LH/LL drift below 50,820 H4 supply',
      keyLevelLow: 49950,
      keyLevelHigh: 51120,
      supportZone: [50020, 50180],
      resistanceZone: [50760, 50920],
      momentum: 'bear',
      sessionFit: 'pass',
      rrFit: 'pass',
      keyLevelFit: 'pass',
      structureFit: 'pass',
      favorite: false
    },
    {
      id: 'USOIL',
      name: 'Oil',
      display: 'WTI Crude Oil (USOIL)',
      shortCode: 'WTI',
      category: 'Energy',
      basePrice: 81.11, // Dec 28, 2026 WTI ref ~$81.11–81.14/bbl
      decimals: 2,
      pipSize: 0.01,
      pipLabel: 'pip',
      contractSize: 1000,
      minLot: 0.01,
      lotStep: 0.01,
      spread: 0.03,
      // Realistic ~1s tick std dev: ~$0.004-$0.008/sec
      volatility: 0.000068,
      atrH4: 1.45,
      h4BiasBase: 'NEUTRAL',
      h4Structure: 'Sideways H4 coil inside 79.90–82.40',
      keyLevelLow: 79.60,
      keyLevelHigh: 82.80,
      supportZone: [79.80, 80.25],
      resistanceZone: [82.05, 82.60],
      momentum: 'warn',
      sessionFit: 'warn',
      rrFit: 'fail',
      keyLevelFit: 'fail',
      structureFit: 'fail',
      favorite: false
    },
    {
      id: 'XAGUSD',
      name: 'Silver',
      display: 'Silver (XAGUSD)',
      shortCode: 'Ag',
      category: 'Metals',
      basePrice: 41.700, // Dec 28, 2026 spot Silver ref ~$41.70/oz
      decimals: 3,
      pipSize: 0.01,
      pipLabel: 'pip',
      contractSize: 5000,
      minLot: 0.01,
      lotStep: 0.01,
      spread: 0.025,
      // Realistic ~1s tick std dev: ~$0.003-$0.005/sec
      volatility: 0.000075,
      atrH4: 0.68,
      h4BiasBase: 'BULLISH',
      h4Structure: 'Testing 41.50 support; watch H1 BOS',
      keyLevelLow: 40.70,
      keyLevelHigh: 42.90,
      supportZone: [41.20, 41.52],
      resistanceZone: [42.45, 42.85],
      momentum: 'warn',
      sessionFit: 'pass',
      rrFit: 'pass',
      keyLevelFit: 'warn',
      structureFit: 'warn',
      favorite: false
    },
    {
      id: 'EURUSD',
      name: 'EURUSD',
      display: 'Euro / US Dollar (EURUSD)',
      shortCode: '€$',
      category: 'FX',
      basePrice: 1.06970, // Dec 28, 2026 EUR/USD ref ~1.0680–1.0712
      decimals: 5,
      pipSize: 0.0001,
      pipLabel: 'pip',
      contractSize: 100000,
      minLot: 0.01,
      lotStep: 0.01,
      spread: 0.00009,
      // Realistic ~1s tick std dev: ~0.2–0.35 pips/sec
      volatility: 0.000024,
      atrH4: 0.0044,
      h4BiasBase: 'BEARISH',
      h4Structure: 'Rejecting H4 EMA 50 below 1.0725',
      keyLevelLow: 1.0620,
      keyLevelHigh: 1.0760,
      supportZone: [1.0645, 1.0668],
      resistanceZone: [1.0715, 1.0736],
      momentum: 'bear',
      sessionFit: 'pass',
      rrFit: 'pass',
      keyLevelFit: 'pass',
      structureFit: 'warn',
      favorite: true
    }
  ];

  const TIMEFRAMES = [
    { id: 'M5', label: 'M5', minutes: 5, count: 72, volScale: 0.28 },
    { id: 'M15', label: 'M15', minutes: 15, count: 72, volScale: 0.44 },
    { id: 'M30', label: 'M30', minutes: 30, count: 74, volScale: 0.58 },
    { id: 'H1', label: 'H1', minutes: 60, count: 76, volScale: 0.72 },
    { id: 'H4', label: 'H4 ★', minutes: 240, count: 80, volScale: 1.15, emphasis: true },
    { id: 'D1', label: 'D1', minutes: 1440, count: 70, volScale: 2.0 }
  ];

  const createSeedHistory = (now = Date.now()) => {
    const d = 86400000;
    return [
      {
        id: 'DEMO-1001', symbol: 'XAUUSD', side: 'BUY', lots: 0.02,
        entryPrice: 3574.20, exitPrice: 3598.00, sl: 3564.10, tp: 3598.00,
        riskAED: 74.18, pnlUSD: 47.60, pnlAED: 174.81, rMultiple: 2.36,
        plan: 'Plan A', timeframe: 'H4', confluenceScore: 86, h4Bias: 'BULLISH',
        openTime: now - 6 * d, closeTime: now - 5.6 * d, status: 'CLOSED',
        reason: 'TP Hit', emotion: 'Calm',
        notes: 'Clean H4 demand rebound during LDN/NY overlap. Followed Plan A strictly.'
      },
      {
        id: 'DEMO-1002', symbol: 'EURUSD', side: 'SELL', lots: 0.14,
        entryPrice: 1.07340, exitPrice: 1.07040, sl: 1.07485, tp: 1.07020,
        riskAED: 74.55, pnlUSD: 42.00, pnlAED: 154.25, rMultiple: 2.07,
        plan: 'Plan A', timeframe: 'H4', confluenceScore: 81, h4Bias: 'BEARISH',
        openTime: now - 5 * d, closeTime: now - 4.5 * d, status: 'CLOSED',
        reason: 'Manual Close', emotion: 'Focused',
        notes: 'Closed ahead of NY close at +2R. H4 bearish structure held.'
      },
      {
        id: 'DEMO-1003', symbol: 'US30', side: 'SELL', lots: 0.11,
        entryPrice: 50740.0, exitPrice: 50925.0, sl: 50925.0, tp: 50320.0,
        riskAED: 74.74, pnlUSD: -20.35, pnlAED: -74.74, rMultiple: -1.0,
        plan: 'Plan B', timeframe: 'H4', confluenceScore: 63, h4Bias: 'BEARISH',
        openTime: now - 4 * d, closeTime: now - 3.7 * d, status: 'CLOSED',
        reason: 'SL Hit', emotion: 'Disciplined',
        notes: 'Plan B stopped out cleanly inside 75 AED risk cap.'
      },
      {
        id: 'DEMO-1004', symbol: 'BTCUSD', side: 'BUY', lots: 0.03,
        entryPrice: 48280.00, exitPrice: 49720.00, sl: 47600.00, tp: 49750.00,
        riskAED: 74.92, pnlUSD: 43.20, pnlAED: 158.65, rMultiple: 2.12,
        plan: 'Plan A', timeframe: 'H4', confluenceScore: 87, h4Bias: 'BULLISH',
        openTime: now - 3 * d, closeTime: now - 2.2 * d, status: 'CLOSED',
        reason: 'TP Hit', emotion: 'Calm',
        notes: 'Higher-low reclaim above 48.2k with smooth continuation.'
      },
      {
        id: 'DEMO-1005', symbol: 'XAUUSD', side: 'BUY', lots: 0.02,
        entryPrice: 3616.00, exitPrice: 3605.80, sl: 3605.80, tp: 3640.00,
        riskAED: 74.92, pnlUSD: -20.40, pnlAED: -74.92, rMultiple: -1.0,
        plan: 'Plan A', timeframe: 'H4', confluenceScore: 76, h4Bias: 'BULLISH',
        openTime: now - 1.9 * d, closeTime: now - 1.6 * d, status: 'CLOSED',
        reason: 'SL Hit', emotion: 'Neutral',
        notes: 'Liquidity sweep before rebound. Accepted -1R demo loss.'
      },
      {
        id: 'DEMO-1006', symbol: 'NAS100', side: 'BUY', lots: 0.17,
        entryPrice: 27860.0, exitPrice: 28085.0, sl: 27740.0, tp: 28110.0,
        riskAED: 74.92, pnlUSD: 38.25, pnlAED: 140.47, rMultiple: 1.88,
        plan: 'Plan A', timeframe: 'H4', confluenceScore: 79, h4Bias: 'BULLISH',
        openTime: now - 1.1 * d, closeTime: now - 0.5 * d, status: 'CLOSED',
        reason: 'Manual Close', emotion: 'Focused',
        notes: 'Clean NY open push after H4 support hold.'
      }
    ];
  };

  const createSeedOpenPositions = (now = Date.now()) => [
    {
      id: 'POS-201', symbol: 'XAUUSD', side: 'BUY', lots: 0.02,
      entryPrice: 3594.80, sl: 3584.60, tp: 3621.00,
      plan: 'Plan A', timeframe: 'H4', openTime: now - 3 * 3600 * 1000,
      notes: 'H4 demand pullback (DEMO sample position)'
    },
    {
      id: 'POS-202', symbol: 'EURUSD', side: 'SELL', lots: 0.14,
      entryPrice: 1.07090, sl: 1.07235, tp: 1.06720,
      plan: 'Plan A', timeframe: 'H4', openTime: now - 1.5 * 3600 * 1000,
      notes: 'Rejection off H4 EMA 50 (DEMO sample position)'
    }
  ];

  const SIMULATED_NEWS = [
    { time: '09:30 UTC', currency: 'EUR', impact: 'Medium', event: 'Eurozone Manufacturing PMI (Flash) [SIM]', status: 'Upcoming' },
    { time: '12:15 UTC', currency: 'USD', impact: 'High', event: 'US Core PCE Price Index (MoM) [SIM]', status: 'Upcoming' },
    { time: '13:30 UTC', currency: 'USD', impact: 'High', event: 'US Initial Jobless Claims [SIM]', status: 'Upcoming' },
    { time: '14:00 UTC', currency: 'USD', impact: 'Medium', event: 'ISM Manufacturing Index [SIM]', status: 'Watch' },
    { time: '15:30 UTC', currency: 'OIL', impact: 'High', event: 'EIA Crude Oil Inventories [SIM]', status: 'Watch' },
    { time: '18:00 UTC', currency: 'USD', impact: 'High', event: 'FOMC Member Speech [SIM]', status: 'Scheduled' },
    { time: '23:50 UTC', currency: 'JPY', impact: 'Low', event: 'Japan Industrial Production [SIM]', status: 'Later' }
  ];

  global.TPTData = {
    DEFAULT_USD_AED,
    REF_DATE,
    MARKET_SPECS,
    TIMEFRAMES,
    SIMULATED_NEWS,
    createSeedHistory,
    createSeedOpenPositions
  };
})(window);
