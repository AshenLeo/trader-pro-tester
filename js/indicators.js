/* =====================================================================
   TRADER PRO TESTER — Live Technical Indicators Engine
   Computed directly from simulated OHLCV candles:
   EMA 20/50, VWAP, RSI(14), MACD(12/26/9), ATR(14), Momentum,
   Structure (HH/HL/LH/LL), and Candle Pattern Detection
   ===================================================================== */
(function (global) {
  function calcEMA(values, period) {
    if (!values.length) return [];
    const k = 2 / (period + 1);
    const out = [values[0]];
    for (let i = 1; i < values.length; i++) {
      out.push(values[i] * k + out[i - 1] * (1 - k));
    }
    return out;
  }

  function calcRSI(closes, period = 14) {
    if (closes.length < period + 1) return 50;
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
    }
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
  }

  function calcMACD(closes) {
    if (closes.length < 26) return { macd: 0, signal: 0, hist: 0 };
    const ema12 = calcEMA(closes, 12);
    const ema26 = calcEMA(closes, 26);
    const line = closes.map((_, i) => ema12[i] - ema26[i]);
    const sig = calcEMA(line, 9);
    const last = line.length - 1;
    return {
      macd: line[last],
      signal: sig[last],
      hist: line[last] - sig[last]
    };
  }

  function calcATR(candles, period = 14) {
    if (candles.length < 2) return 0;
    const trs = [];
    for (let i = 1; i < candles.length; i++) {
      const c = candles[i];
      const p = candles[i - 1];
      trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
    }
    const slice = trs.slice(-period);
    return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
  }

  function calcVWAPSeries(candles) {
    let cumPV = 0;
    let cumV = 0;
    return candles.map(c => {
      const tp = (c.high + c.low + c.close) / 3;
      const v = Math.max(1, c.volume || 1);
      cumPV += tp * v;
      cumV += v;
      return cumPV / cumV;
    });
  }

  function detectStructure(candles) {
    if (candles.length < 20) return { label: 'Range', detail: 'Insufficient bars' };
    const recent = candles.slice(-20);
    const half = 10;
    const first = recent.slice(0, half);
    const second = recent.slice(half);
    const h1 = Math.max(...first.map(c => c.high));
    const l1 = Math.min(...first.map(c => c.low));
    const h2 = Math.max(...second.map(c => c.high));
    const l2 = Math.min(...second.map(c => c.low));
    if (h2 > h1 && l2 > l1) return { label: 'HH / HL', detail: 'Bullish uptrend structure' };
    if (h2 < h1 && l2 < l1) return { label: 'LH / LL', detail: 'Bearish downtrend structure' };
    if (h2 > h1 && l2 < l1) return { label: 'Expanding', detail: 'Volatile expansion / sweep' };
    return { label: 'Range / Coil', detail: 'LH / HL compression' };
  }

  function detectCandlePattern(candles) {
    if (candles.length < 2) return { name: 'Standard Bar', bias: 'neutral' };
    const c = candles[candles.length - 1];
    const p = candles[candles.length - 2];
    const body = Math.abs(c.close - c.open);
    const range = Math.max(1e-9, c.high - c.low);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const isBull = c.close >= c.open;
    const pBull = p.close >= p.open;

    if (isBull && !pBull && c.close >= p.open && c.open <= p.close && body > Math.abs(p.close - p.open)) {
      return { name: 'Bullish Engulfing', bias: 'bull' };
    }
    if (!isBull && pBull && c.open >= p.close && c.close <= p.open && body > Math.abs(p.close - p.open)) {
      return { name: 'Bearish Engulfing', bias: 'bear' };
    }
    if (lowerWick > body * 2 && upperWick < body * 0.8) {
      return { name: 'Bullish Pin / Hammer', bias: 'bull' };
    }
    if (upperWick > body * 2 && lowerWick < body * 0.8) {
      return { name: 'Bearish Pin / Shooting Star', bias: 'bear' };
    }
    if (body / range < 0.14) {
      return { name: 'Doji Indecision', bias: 'neutral' };
    }
    if (c.high <= p.high && c.low >= p.low) {
      return { name: 'Inside Bar', bias: 'neutral' };
    }
    if (body / range > 0.78) {
      return { name: isBull ? 'Bull Marubozu' : 'Bear Marubozu', bias: isBull ? 'bull' : 'bear' };
    }
    return { name: isBull ? 'Bullish Candle' : 'Bearish Candle', bias: isBull ? 'bull' : 'bear' };
  }

  function analyzeCandles(candles) {
    if (!candles || !candles.length) {
      return {
        ema20: 0, ema50: 0, emaTrend: 'Neutral', vwap: 0,
        rsi: 50, macd: { macd: 0, signal: 0, hist: 0 }, atr: 0,
        momentumLabel: 'Flat', structure: { label: 'Range', detail: '—' },
        pattern: { name: '—', bias: 'neutral' },
        ema20Series: [], ema50Series: [], vwapSeries: []
      };
    }
    const closes = candles.map(c => c.close);
    const ema20Series = calcEMA(closes, 20);
    const ema50Series = calcEMA(closes, 50);
    const vwapSeries = calcVWAPSeries(candles);
    const last = closes.length - 1;
    const ema20 = ema20Series[last];
    const ema50 = ema50Series[last];
    const price = closes[last];
    const emaTrend = price > ema20 && ema20 > ema50
      ? 'Bullish Stack'
      : price < ema20 && ema20 < ema50
        ? 'Bearish Stack'
        : 'Mixed / Transition';

    const rsi = calcRSI(closes, 14);
    const macd = calcMACD(closes);
    const atr = calcATR(candles, 14);
    const momScore = (rsi - 50) + (macd.hist >= 0 ? 6 : -6);
    const momentumLabel = momScore > 12 ? 'Strong Bullish' : momScore > 3 ? 'Bullish' : momScore < -12 ? 'Strong Bearish' : momScore < -3 ? 'Bearish' : 'Neutral';

    return {
      ema20,
      ema50,
      emaTrend,
      vwap: vwapSeries[last],
      rsi,
      macd,
      atr,
      momentumLabel,
      structure: detectStructure(candles),
      pattern: detectCandlePattern(candles),
      ema20Series,
      ema50Series,
      vwapSeries
    };
  }

  global.TPTIndicators = {
    calcEMA,
    calcRSI,
    calcMACD,
    calcATR,
    calcVWAPSeries,
    detectStructure,
    detectCandlePattern,
    analyzeCandles
  };
})(window);
