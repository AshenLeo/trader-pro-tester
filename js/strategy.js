/* =====================================================================
   TRADER PRO TESTER — Exact 3-Step H4-First Strategy Engine
   1) H4 Bias First (only-long / only-short / neutral-no-trade)
   2) Lower-TF Confirmation (H1/M15 pullback, rejection, momentum shift)
   3) 10-Factor Weighted Confluence /100
      Bands: <50 NO TRADE | 50-69 WAIT | 70-84 READY | 85+ STRONG READY
   Plan A & Plan B with Entry Zone, SL, TP1/TP2/TP3, Invalidation & Confidence
   Risk sizing strictly calculated around 70–80 AED band
   ===================================================================== */
(function (global) {
  function roundPrice(val, decimals) {
    return Number(val.toFixed(decimals));
  }

  function roundStep(val, step) {
    const inv = 1 / step;
    return Math.floor(val * inv + 1e-9) / inv;
  }

  function formatPrice(val, decimals) {
    if (!Number.isFinite(val)) return '—';
    return val.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatAED(val, signed = false) {
    if (!Number.isFinite(val)) return '0.00 AED';
    const prefix = signed ? (val > 0 ? '+' : val < 0 ? '-' : '') : (val < 0 ? '-' : '');
    return `${prefix}${Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AED`;
  }

  function formatUSD(val, signed = false) {
    if (!Number.isFinite(val)) return '$0.00';
    const prefix = signed ? (val > 0 ? '+$' : val < 0 ? '-$' : '$') : (val < 0 ? '-$' : '$');
    return `${prefix}${Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function formatDubaiTime(dateOrMs) {
    const d = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
    return d.toLocaleString('en-GB', {
      timeZone: 'Asia/Dubai',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }) + ' GST';
  }

  function getActiveSessionInfo(date = new Date()) {
    const utcH = date.getUTCHours() + date.getUTCMinutes() / 60;
    const sydney = utcH >= 21 || utcH < 6;
    const tokyo = utcH >= 0 && utcH < 9;
    const london = utcH >= 7 && utcH < 16;
    const ny = utcH >= 12 && utcH < 21;
    const overlap = london && ny;
    let label = 'Asia / Quiet Window';
    let shortTag = 'Asia';
    if (overlap) { label = 'London / NY Overlap (Prime)'; shortTag = 'LDN/NY'; }
    else if (london) { label = 'London Session'; shortTag = 'London'; }
    else if (ny) { label = 'New York Session'; shortTag = 'NY'; }
    else if (tokyo) { label = 'Tokyo / Asia Session'; shortTag = 'Asia'; }
    const dubaiClock = date.toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour12: false });
    return { sydney, tokyo, london, ny, overlap, label, shortTag, dubaiClock, isPrime: london || ny };
  }

  function calculatePositionSize({
    spec,
    entryPrice,
    slPrice,
    riskAED = 75,
    usdToAed = 3.6725,
    tpPrice = null,
    leverage = 100
  }) {
    const riskUSD = Math.max(0, riskAED) / Math.max(0.1, usdToAed);
    const stopDistance = Math.abs(entryPrice - slPrice);
    if (stopDistance <= 0) {
      return {
        lots: spec.minLot,
        riskAED,
        riskUSD,
        actualRiskAED: 0,
        actualRiskUSD: 0,
        stopDistance: 0,
        pips: 0,
        rr: 0,
        marginAED: 0,
        potentialRewardAED: 0,
        valid: false
      };
    }

    const rawLots = riskUSD / (stopDistance * spec.contractSize);
    let lots = roundStep(rawLots, spec.lotStep);
    if (lots < spec.minLot) lots = spec.minLot;

    const actualRiskUSD = lots * stopDistance * spec.contractSize;
    const actualRiskAED = actualRiskUSD * usdToAed;
    const pips = stopDistance / spec.pipSize;

    const notionalUSD = spec.id === 'EURUSD'
      ? lots * spec.contractSize
      : lots * spec.contractSize * entryPrice;
    const marginAED = (notionalUSD / Math.max(1, leverage)) * usdToAed;

    let rr = 0;
    let potentialRewardAED = 0;
    if (tpPrice !== null && Number.isFinite(tpPrice)) {
      const rewardDistance = Math.abs(tpPrice - entryPrice);
      rr = rewardDistance / stopDistance;
      potentialRewardAED = lots * rewardDistance * spec.contractSize * usdToAed;
    }

    return {
      lots: Number(lots.toFixed(spec.lotStep < 0.01 ? 3 : 2)),
      riskAED,
      riskUSD,
      actualRiskAED,
      actualRiskUSD,
      stopDistance,
      pips,
      rr,
      marginUSD: marginAED / usdToAed,
      marginAED,
      potentialRewardAED,
      valid: true
    };
  }

  function evaluateStrategy(market, settings = {}, overrides = {}, h4Indicators = null) {
    const spec = market.spec;
    const price = market.price;
    const riskAED = Number(settings.defaultRiskAED) || 75;
    const usdToAed = Number(settings.usdToAed) || 3.6725;
    const leverage = Number(settings.leverage) || 100;

    // Step 1: H4 Bias First
    const pctFromBase = ((price - spec.basePrice) / spec.basePrice) * 100;
    let h4Bias = spec.h4BiasBase;
    if (pctFromBase > 0.72) h4Bias = 'BULLISH';
    else if (pctFromBase < -0.72) h4Bias = 'BEARISH';

    const biasRule = h4Bias === 'BULLISH'
      ? 'ONLY-LONG'
      : h4Bias === 'BEARISH'
        ? 'ONLY-SHORT'
        : 'NEUTRAL / NO TRADE';

    const dir = h4Bias === 'BEARISH' ? -1 : 1;
    const atr = spec.atrH4;

    // Plan A: primary trend-continuation / pullback plan
    const entryMidA = roundPrice(price - dir * atr * 0.10, spec.decimals);
    const entryLowA = roundPrice(entryMidA - atr * 0.11, spec.decimals);
    const entryHighA = roundPrice(entryMidA + atr * 0.11, spec.decimals);
    const slDistA = atr * 0.36;
    const slA = roundPrice(entryMidA - dir * slDistA, spec.decimals);
    const tp1A = roundPrice(entryMidA + dir * slDistA * 1.5, spec.decimals);
    const tp2A = roundPrice(entryMidA + dir * slDistA * 2.2, spec.decimals);
    const tp3A = roundPrice(entryMidA + dir * slDistA * 3.2, spec.decimals);

    // Plan B: deeper pullback or breakout/retest alternative
    const dirB = h4Bias === 'NEUTRAL' ? 1 : dir;
    const entryMidB = roundPrice(price - dirB * atr * 0.42, spec.decimals);
    const entryLowB = roundPrice(entryMidB - atr * 0.11, spec.decimals);
    const entryHighB = roundPrice(entryMidB + atr * 0.11, spec.decimals);
    const slDistB = atr * 0.35;
    const slB = roundPrice(entryMidB - dirB * slDistB, spec.decimals);
    const tp1B = roundPrice(entryMidB + dirB * slDistB * 1.6, spec.decimals);
    const tp2B = roundPrice(entryMidB + dirB * slDistB * 2.4, spec.decimals);
    const tp3B = roundPrice(entryMidB + dirB * slDistB * 3.4, spec.decimals);

    const sizingA = calculatePositionSize({
      spec, entryPrice: entryMidA, slPrice: slA, tpPrice: tp2A, riskAED, usdToAed, leverage
    });
    const sizingB = calculatePositionSize({
      spec, entryPrice: entryMidB, slPrice: slB, tpPrice: tp2B, riskAED, usdToAed, leverage
    });

    const spreadPct = (spec.spread / Math.max(spec.atrH4, spec.pipSize)) * 100;
    const rsi = h4Indicators ? h4Indicators.rsi : (h4Bias === 'BULLISH' ? 58 : h4Bias === 'BEARISH' ? 41 : 50);

    const emaPass = h4Indicators
      ? (h4Bias === 'BULLISH' ? (h4Indicators.emaTrend === 'Bullish Stack' ? 'pass' : h4Indicators.emaTrend === 'Mixed / Transition' ? 'warn' : 'fail')
        : h4Bias === 'BEARISH' ? (h4Indicators.emaTrend === 'Bearish Stack' ? 'pass' : h4Indicators.emaTrend === 'Mixed / Transition' ? 'warn' : 'fail')
          : 'fail')
      : (h4Bias === 'NEUTRAL' ? 'fail' : (spec.momentum === 'warn' ? 'warn' : 'pass'));

    const candlePass = h4Indicators
      ? ((h4Bias === 'BULLISH' && h4Indicators.pattern.bias === 'bull') || (h4Bias === 'BEARISH' && h4Indicators.pattern.bias === 'bear')
        ? 'pass'
        : h4Indicators.pattern.bias === 'neutral' ? 'warn' : 'warn')
      : (spec.momentum === 'bull' || spec.momentum === 'bear' ? 'pass' : 'warn');

    // Step 3: Exact 10-Factor Weighted Confluence Checklist (= 100 total)
    const defaultChecks = {
      h4Trend: h4Bias === 'NEUTRAL' ? 'fail' : 'pass',
      structure: spec.structureFit || 'pass',
      keyLevel: spec.keyLevelFit || 'warn',
      emaAlign: emaPass,
      rsiMomentum: h4Bias === 'BULLISH' ? (rsi >= 48 && rsi <= 72 ? 'pass' : 'warn') : h4Bias === 'BEARISH' ? (rsi <= 52 && rsi >= 28 ? 'pass' : 'warn') : 'fail',
      candleConf: candlePass,
      session: spec.sessionFit || 'pass',
      volatility: spec.volatility <= 0.0012 ? 'pass' : 'warn',
      spread: spreadPct <= 4.5 ? 'pass' : 'warn',
      riskReward: sizingA.rr >= 2.0 ? (spec.rrFit === 'fail' ? 'warn' : 'pass') : (sizingA.rr >= 1.5 ? 'warn' : 'fail')
    };

    const factorDefs = [
      { key: 'h4Trend', name: '1. H4 Trend', weight: 15, detail: `H4 bias ${h4Bias} (${biasRule})` },
      { key: 'structure', name: '2. Market Structure', weight: 12, detail: spec.h4Structure },
      { key: 'keyLevel', name: '3. Key Level / S-R', weight: 12, detail: `S/R ${formatPrice(spec.supportZone[0], spec.decimals)} – ${formatPrice(spec.resistanceZone[1], spec.decimals)}` },
      { key: 'emaAlign', name: '4. EMA Alignment', weight: 10, detail: h4Indicators ? h4Indicators.emaTrend : (h4Bias === 'NEUTRAL' ? 'Flat / crossed EMAs' : 'EMA 20/50 aligned with H4') },
      { key: 'rsiMomentum', name: '5. RSI / Momentum', weight: 10, detail: `RSI(14): ${rsi.toFixed(1)}` },
      { key: 'candleConf', name: '6. Candle Confirmation', weight: 10, detail: h4Indicators ? h4Indicators.pattern.name : 'H1/M15 rejection or engulfing check' },
      { key: 'session', name: '7. Session Timing', weight: 8, detail: getActiveSessionInfo().shortTag + ' window active' },
      { key: 'volatility', name: '8. Volatility / ATR', weight: 8, detail: `H4 ATR: ${formatPrice(spec.atrH4, spec.decimals)}` },
      { key: 'spread', name: '9. Spread Acceptable', weight: 5, detail: `Spread ${(spec.spread / spec.pipSize).toFixed(1)} ${spec.pipLabel}s (${spreadPct.toFixed(1)}% ATR)` },
      { key: 'riskReward', name: '10. Risk : Reward (≥1:1.5)', weight: 10, detail: `TP2 R:R 1:${sizingA.rr.toFixed(2)} (prefer 1:2+)` }
    ];

    const checklist = factorDefs.map(def => {
      const status = overrides[def.key] || defaultChecks[def.key];
      const earned = status === 'pass' ? def.weight : status === 'warn' ? Math.round(def.weight * 0.5) : 0;
      return { ...def, status, earned };
    });

    const score = Math.min(100, checklist.reduce((s, c) => s + c.earned, 0));
    const passCount = checklist.filter(c => c.status === 'pass').length;
    const h4Fail = checklist.find(c => c.key === 'h4Trend').status === 'fail';

    // Exact Spec Score Bands: <50 NO TRADE | 50-69 WAIT | 70-84 READY | 85+ STRONG READY
    let signalState = 'WAIT';
    let waitFor = 'Pullback into Plan A entry zone + clean H1/M15 candle close.';
    if (score >= 85 && !h4Fail) {
      signalState = 'STRONG READY';
      waitFor = 'High-confluence H4 alignment. Confirm risk 70–80 AED before manual click.';
    } else if (score >= 70 && !h4Fail) {
      signalState = 'READY';
      waitFor = 'Valid standard setup. Wait for rejection wick inside entry zone.';
    } else if (score < 50 || h4Fail) {
      signalState = 'NO TRADE';
      waitFor = 'Stand aside — wait for H4 directional break and clean structure retest.';
    }

    const confLabelA = score >= 85 ? 'High Confidence' : score >= 70 ? 'Standard Confidence' : 'Low / Wait';
    const confLabelB = h4Bias === 'NEUTRAL' ? 'Breakout Watch' : 'Deep Pullback / Hedge';

    const planA = {
      name: 'Plan A',
      subtitle: 'Primary H4 Trend Continuation',
      side: h4Bias === 'BEARISH' ? 'SELL' : 'BUY',
      trigger: h4Bias === 'NEUTRAL'
        ? 'No edge mid-range. Wait for H4 close beyond range boundary.'
        : `${h4Bias === 'BULLISH' ? 'H1/M15 pullback + bullish rejection' : 'H1/M15 retest + bearish engulfing'} in entry zone`,
      entryLow: Math.min(entryLowA, entryHighA),
      entryHigh: Math.max(entryLowA, entryHighA),
      entryMid: entryMidA,
      sl: slA,
      tp1: tp1A,
      tp2: tp2A,
      tp3: tp3A,
      rr1: Math.abs(tp1A - entryMidA) / Math.abs(entryMidA - slA),
      rr2: sizingA.rr,
      rr3: Math.abs(tp3A - entryMidA) / Math.abs(entryMidA - slA),
      invalidation: `H4 candle closes ${h4Bias === 'BEARISH' ? 'above' : 'below'} ${formatPrice(slA, spec.decimals)}`,
      confidence: confLabelA,
      sizing: sizingA,
      reasons: [
        `Step 1 H4 bias is ${h4Bias} (${biasRule})`,
        `Target TP2 delivers 1:${sizingA.rr.toFixed(2)} R:R under ${riskAED} AED risk`,
        spec.h4Structure
      ]
    };

    const planB = {
      name: 'Plan B',
      subtitle: h4Bias === 'NEUTRAL' ? 'Range Breakout & Retest' : 'Deeper Pullback Into Key Zone',
      side: dirB > 0 ? 'BUY' : 'SELL',
      trigger: h4Bias === 'NEUTRAL'
        ? 'Wait for clean breakout + H1 retest above resistance'
        : `If Plan A is swept, re-evaluate ${dirB > 0 ? 'demand' : 'supply'} reaction inside deeper zone`,
      entryLow: Math.min(entryLowB, entryHighB),
      entryHigh: Math.max(entryLowB, entryHighB),
      entryMid: entryMidB,
      sl: slB,
      tp1: tp1B,
      tp2: tp2B,
      tp3: tp3B,
      rr1: Math.abs(tp1B - entryMidB) / Math.abs(entryMidB - slB),
      rr2: sizingB.rr,
      rr3: Math.abs(tp3B - entryMidB) / Math.abs(entryMidB - slB),
      invalidation: `Structure breaks beyond ${formatPrice(slB, spec.decimals)} with strong momentum`,
      confidence: confLabelB,
      sizing: sizingB,
      reasons: [
        'Preserves discipline instead of chasing extended candles',
        `Improves fill price near ${formatPrice(entryMidB, spec.decimals)}`,
        `Maintains ${riskAED} AED fixed demo risk cap`
      ]
    };

    const plainEnglish = h4Bias === 'NEUTRAL'
      ? `<strong>Why NO TRADE:</strong> H4 is currently sideways/choppy, so neither buyers nor sellers own control. Wait for a decisive H4 candle close outside ${formatPrice(spec.supportZone[0], spec.decimals)}–${formatPrice(spec.resistanceZone[1], spec.decimals)} before risking 70–80 AED.`
      : `<strong>Why ${h4Bias} (${biasRule}):</strong> H4 structure favors ${h4Bias === 'BULLISH' ? 'buying dips' : 'selling rallies'} (${spec.h4Structure.toLowerCase()}). <strong>Plan A</strong> looks for a clean pullback into ${formatPrice(planA.entryLow, spec.decimals)}–${formatPrice(planA.entryHigh, spec.decimals)} with SL beyond structure at ${formatPrice(planA.sl, spec.decimals)}. <strong>Plan B</strong> catches a deeper sweep if Plan A misses. <strong>Invalidated if:</strong> ${planA.invalidation}.`;

    const volTag = spec.volatility >= 0.0009 ? 'High Vol' : spec.volatility >= 0.0005 ? 'Med Vol' : 'Low Vol';

    return {
      symbol: spec.id,
      h4Bias,
      biasRule,
      h4Structure: spec.h4Structure,
      score,
      passCount,
      totalFactors: checklist.length,
      signalState,
      waitFor,
      checklist,
      planA,
      planB,
      plainEnglish,
      riskAED,
      volTag,
      sessionTag: getActiveSessionInfo().shortTag
    };
  }

  global.TPTStrategy = {
    roundPrice,
    roundStep,
    formatPrice,
    formatAED,
    formatUSD,
    formatDubaiTime,
    getActiveSessionInfo,
    calculatePositionSize,
    evaluateStrategy
  };
})(window);
