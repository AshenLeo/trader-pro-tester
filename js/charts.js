/* =====================================================================
   TRADER PRO TESTER — Crisp DPR Canvas Charts
   Candlestick & Line toggle, EMA 20/50, VWAP, S/R, Plan A & B shaded,
   Open Positions overlays, Crosshair OHLC, Sparklines, Equity Curve
   ===================================================================== */
(function (global) {
  function calcEMA(closes, period) {
    if (!closes.length) return [];
    const k = 2 / (period + 1);
    const out = [closes[0]];
    for (let i = 1; i < closes.length; i++) out.push(closes[i] * k + out[i - 1] * (1 - k));
    return out;
  }

  function renderSparklineSVG(points, isUp, width = 120, height = 44) {
    if (!points || points.length < 2) {
      return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"></svg>`;
    }
    const min = Math.min(...points);
    const max = Math.max(...points);
    const span = max - min || 1;
    const pad = 4;
    const stepX = (width - pad * 2) / (points.length - 1);
    const coords = points.map((v, i) => [pad + i * stepX, height - pad - ((v - min) / span) * (height - pad * 2)]);
    const linePath = coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${height} L${coords[0][0].toFixed(1)},${height} Z`;
    const stroke = isUp ? '#4ade80' : '#f87171';
    const fill = isUp ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.18)';
    const last = coords[coords.length - 1];
    return `
      <svg viewBox="0 0 ${width} ${height}" class="mc-spark" preserveAspectRatio="none" aria-hidden="true">
        <path d="${areaPath}" fill="${fill}"/>
        <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.7" fill="${stroke}"/>
      </svg>
    `;
  }

  function drawCandlestickChart(canvas, opts) {
    if (!canvas) return;
    const {
      candles, spec, tfId, strategy,
      positions = [],
      chartMode = 'candles',
      showEma = true,
      showVwap = false,
      showLevels = true,
      showPlans = true,
      hoverPos = null,
      onHoverCandle = null
    } = opts;
    if (!candles || !candles.length) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.floor(rect.width));
    const height = Math.max(220, Math.floor(rect.height));
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#0a0b10');
    bgGrad.addColorStop(1, '#06070a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const padLeft = 10, padRight = 78, padTop = 22, padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const volH = plotH * 0.15;
    const priceH = plotH - volH - 6;

    const visible = candles.slice(-Math.min(candles.length, width < 480 ? 38 : 66));
    let minP = Infinity, maxP = -Infinity, maxV = 0;
    visible.forEach(c => {
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (c.volume > maxV) maxV = c.volume;
    });

    const refPrice = visible[visible.length - 1].close;
    if (showPlans && strategy) {
      [strategy.planA.sl, strategy.planA.tp1, strategy.planA.tp2, strategy.planB.entryLow, strategy.planB.sl].forEach(p => {
        if (Number.isFinite(p) && Math.abs(p - refPrice) / refPrice < 0.045) {
          minP = Math.min(minP, p);
          maxP = Math.max(maxP, p);
        }
      });
    }
    if (showLevels && spec) {
      if (spec.supportZone) minP = Math.min(minP, spec.supportZone[0]);
      if (spec.resistanceZone) maxP = Math.max(maxP, spec.resistanceZone[1]);
    }
    positions.forEach(pos => {
      if (Math.abs(pos.entryPrice - refPrice) / refPrice < 0.04) {
        minP = Math.min(minP, pos.entryPrice);
        maxP = Math.max(maxP, pos.entryPrice);
      }
    });

    const range = maxP - minP || spec.pipSize * 10;
    minP -= range * 0.08;
    maxP += range * 0.08;
    const span = maxP - minP;
    const yOf = p => padTop + (1 - (p - minP) / span) * priceH;
    const xStep = plotW / visible.length;
    const bodyW = Math.max(3, Math.min(11, xStep * 0.62));

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    ctx.font = '10.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#6f7785';
    ctx.textAlign = 'left';
    for (let i = 0; i <= 5; i++) {
      const p = minP + (span * i) / 5;
      const y = Math.round(yOf(p)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(global.TPTStrategy.formatPrice(p, spec.decimals), width - padRight + 6, y + 3.5);
    }

    // Time labels
    ctx.textAlign = 'center';
    const labelEvery = Math.max(8, Math.floor(visible.length / 5));
    for (let i = 0; i < visible.length; i += labelEvery) {
      const d = new Date(visible[i].time);
      const lbl = tfId === 'D1'
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit', hour12: false });
      ctx.fillStyle = '#68707e';
      ctx.fillText(lbl, padLeft + i * xStep + xStep / 2, height - 8);
    }

    // Watermark
    ctx.save();
    ctx.font = tfId === 'H4' ? '800 11.5px ui-monospace, monospace' : '700 11px ui-monospace, monospace';
    ctx.fillStyle = tfId === 'H4' ? 'rgba(245,214,123,0.9)' : 'rgba(168,176,190,0.65)';
    ctx.textAlign = 'left';
    ctx.fillText(`${spec.id} · ${tfId}${tfId === 'H4' ? ' (BIAS TF)' : ''} · ${chartMode.toUpperCase()} · DEMO`, padLeft + 6, padTop + 11);
    ctx.restore();

    // S/R Zones
    if (showLevels && spec) {
      const drawZone = (z, color, label) => {
        if (!z) return;
        const y1 = yOf(z[1]), y2 = yOf(z[0]);
        const top = Math.max(padTop, Math.min(y1, y2));
        const h = Math.max(3, Math.min(padTop + priceH, Math.max(y1, y2)) - top);
        ctx.fillStyle = color;
        ctx.fillRect(padLeft, top, plotW, h);
        ctx.save();
        ctx.font = 'bold 9.5px ui-monospace, monospace';
        const tw = ctx.measureText(label).width + 10;
        const lx = width - padRight - tw - 6;
        ctx.fillStyle = 'rgba(7,8,12,0.72)';
        ctx.fillRect(lx, top + 2, tw, 13);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.textAlign = 'left';
        ctx.fillText(label, lx + 5, top + 11.5);
        ctx.restore();
      };
      drawZone(spec.supportZone, 'rgba(34,197,94,0.08)', 'DEMAND');
      drawZone(spec.resistanceZone, 'rgba(239,68,68,0.08)', 'SUPPLY');
    }

    const placedLeftY = [];
    const drawHLine = (price, color, label, dashed = true, alignXOffset = 0) => {
      const y = yOf(price);
      if (y < padTop || y > padTop + priceH) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.15;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.setLineDash([]);
      let labelY = y;
      for (const py of placedLeftY) {
        if (Math.abs(labelY - py) < 15 && alignXOffset === 0) labelY = py + 15;
      }
      placedLeftY.push(labelY);
      ctx.font = 'bold 9.5px ui-monospace, monospace';
      const tagW = Math.max(44, ctx.measureText(label).width + 10);
      const tx = padLeft + 4 + alignXOffset;
      const ty = Math.max(padTop + 2, Math.min(padTop + priceH - 14, labelY - 7));
      ctx.fillStyle = color;
      ctx.fillRect(tx, ty, tagW, 13.5);
      ctx.fillStyle = '#07080a';
      ctx.textAlign = 'left';
      ctx.fillText(label, tx + 5, ty + 10);
      ctx.restore();
    };

    const placedRightY = [];
    // Plan A & Plan B shaded zones
    if (showPlans && strategy) {
      const shadePlan = (plan, bg, border, txtColor, tag) => {
        const y1 = yOf(plan.entryHigh), y2 = yOf(plan.entryLow);
        const top = Math.max(padTop, Math.min(y1, y2));
        const h = Math.max(4, Math.min(padTop + priceH, Math.max(y1, y2)) - top);
        ctx.fillStyle = bg;
        ctx.fillRect(padLeft, top, plotW, h);
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        ctx.strokeRect(padLeft, top, plotW, h);
        ctx.save();
        ctx.font = 'bold 9.5px ui-monospace, monospace';
        const tw = ctx.measureText(tag).width + 10;
        const tx = width - padRight - tw - 6;
        let ty = top + 2;
        for (const py of placedRightY) {
          if (Math.abs(ty - py) < 16) ty = py + 16;
        }
        ty = Math.min(padTop + priceH - 16, ty);
        placedRightY.push(ty);
        ctx.fillStyle = 'rgba(7,8,12,0.88)';
        ctx.fillRect(tx, ty, tw, 13.5);
        ctx.fillStyle = txtColor;
        ctx.textAlign = 'left';
        ctx.fillText(tag, tx + 5, ty + 10);
        ctx.restore();
      };
      shadePlan(strategy.planA, 'rgba(212,175,55,0.13)', 'rgba(245,214,123,0.48)', '#f5d67b', `PLAN A ${strategy.planA.side}`);
      shadePlan(strategy.planB, 'rgba(56,189,248,0.08)', 'rgba(56,189,248,0.34)', '#7dd3fc', `PLAN B ${strategy.planB.side}`);

      drawHLine(strategy.planA.sl, '#f87171', 'A-SL', true, 0);
      drawHLine(strategy.planA.tp1, '#4ade80', 'A-TP1', true, 0);
      drawHLine(strategy.planA.tp2, '#22c55e', 'A-TP2', true, 0);
    }

    // Open positions (offset right slightly on left rail to avoid A-SL overlap)
    positions.forEach(pos => {
      drawHLine(pos.entryPrice, '#38bdf8', `${pos.side} ${pos.lots}`, false, 60);
      if (pos.sl) drawHLine(pos.sl, '#ef4444', 'POS SL', true, 60);
      if (pos.tp) drawHLine(pos.tp, '#4ade80', 'POS TP', true, 60);
    });

    // Volume bars
    const volTop = padTop + priceH + 8;
    visible.forEach((c, i) => {
      const x = padLeft + i * xStep + xStep / 2;
      const h = maxV > 0 ? (c.volume / maxV) * volH : 0;
      ctx.fillStyle = c.close >= c.open ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.22)';
      ctx.fillRect(x - bodyW / 2, volTop + (volH - h), bodyW, Math.max(1, h));
    });

    // Candles OR Line mode
    if (chartMode === 'line') {
      const grad = ctx.createLinearGradient(0, padTop, 0, padTop + priceH);
      grad.addColorStop(0, 'rgba(245,214,123,0.30)');
      grad.addColorStop(1, 'rgba(245,214,123,0.02)');
      ctx.beginPath();
      visible.forEach((c, i) => {
        const x = padLeft + i * xStep + xStep / 2;
        const y = yOf(c.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(padLeft + (visible.length - 1) * xStep + xStep / 2, padTop + priceH);
      ctx.lineTo(padLeft + xStep / 2, padTop + priceH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      visible.forEach((c, i) => {
        const x = padLeft + i * xStep + xStep / 2;
        const y = yOf(c.close);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#f5d67b';
      ctx.lineWidth = 2.1;
      ctx.stroke();
    } else {
      visible.forEach((c, i) => {
        const x = padLeft + i * xStep + xStep / 2;
        const isBull = c.close >= c.open;
        ctx.strokeStyle = isBull ? '#4ade80' : '#f87171';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, yOf(c.high));
        ctx.lineTo(Math.round(x) + 0.5, yOf(c.low));
        ctx.stroke();

        const yO = yOf(c.open), yC = yOf(c.close);
        ctx.fillStyle = isBull ? '#22c55e' : '#ef4444';
        ctx.fillRect(x - bodyW / 2, Math.min(yO, yC), bodyW, Math.max(1.5, Math.abs(yC - yO)));
      });
    }

    const offset = candles.length - visible.length;
    if (showEma) {
      const closes = candles.map(c => c.close);
      [[20, 'rgba(245,214,123,0.92)'], [50, 'rgba(56,189,248,0.78)']].forEach(([period, color]) => {
        const ema = calcEMA(closes, period);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = period === 20 ? 1.6 : 1.25;
        ctx.beginPath();
        for (let i = 0; i < visible.length; i++) {
          const x = padLeft + i * xStep + xStep / 2;
          const y = yOf(ema[offset + i]);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      });
    }

    if (showVwap && global.TPTIndicators) {
      const vwap = global.TPTIndicators.calcVWAPSeries(candles);
      ctx.save();
      ctx.strokeStyle = 'rgba(251,191,36,0.68)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < visible.length; i++) {
        const x = padLeft + i * xStep + xStep / 2;
        const y = yOf(vwap[offset + i]);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Current live price pill
    const last = visible[visible.length - 1];
    const lastY = yOf(last.close);
    ctx.save();
    ctx.strokeStyle = 'rgba(245,214,123,0.88)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padLeft, lastY);
    ctx.lineTo(width - padRight, lastY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(width - padRight + 2, lastY - 9, padRight - 4, 18);
    ctx.fillStyle = '#090702';
    ctx.font = 'bold 10.5px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(global.TPTStrategy.formatPrice(last.close, spec.decimals), width - padRight + 6, lastY + 3.5);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(width - padRight, 0);
    ctx.lineTo(width - padRight, height);
    ctx.stroke();

    // Crosshair
    if (hoverPos && hoverPos.x >= padLeft && hoverPos.x <= width - padRight && hoverPos.y >= padTop && hoverPos.y <= padTop + priceH) {
      const idx = Math.max(0, Math.min(visible.length - 1, Math.floor((hoverPos.x - padLeft) / xStep)));
      const candle = visible[idx];
      const cx = padLeft + idx * xStep + xStep / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, padTop); ctx.lineTo(cx, padTop + plotH);
      ctx.moveTo(padLeft, hoverPos.y); ctx.lineTo(width - padRight, hoverPos.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const hp = minP + (1 - (hoverPos.y - padTop) / priceH) * span;
      ctx.fillStyle = '#252b36';
      ctx.fillRect(width - padRight + 2, hoverPos.y - 9, padRight - 4, 18);
      ctx.fillStyle = '#f3f4f6';
      ctx.font = '10.5px ui-monospace, monospace';
      ctx.fillText(global.TPTStrategy.formatPrice(hp, spec.decimals), width - padRight + 6, hoverPos.y + 3.5);
      ctx.restore();
      if (onHoverCandle) onHoverCandle(candle);
    } else if (onHoverCandle) {
      onHoverCandle(last);
    }
  }

  function drawEquityChart(canvas, points) {
    if (!canvas || !points || points.length < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(180, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const padL = 56, padR = 16, padT = 18, padB = 28;
    const plotW = width - padL - padR, plotH = height - padT - padB;
    const vals = points.map(p => p.value);
    let minV = Math.min(...vals), maxV = Math.max(...vals);
    const pad = (maxV - minV) * 0.16 || 100;
    minV -= pad; maxV += pad;
    const span = maxV - minV;
    const xOf = i => padL + (i / (points.length - 1)) * plotW;
    const yOf = v => padT + (1 - (v - minV) / span) * plotH;

    ctx.strokeStyle = 'rgba(255,255,255,0.055)';
    ctx.fillStyle = '#6f7785';
    ctx.font = '10.5px ui-monospace, monospace';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const v = minV + (span * i) / 4;
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(width - padR, y); ctx.stroke();
      ctx.fillText(Math.round(v).toLocaleString('en-US'), padL - 7, y + 3.5);
    }

    const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    grad.addColorStop(0, 'rgba(245,214,123,0.34)');
    grad.addColorStop(1, 'rgba(212,175,55,0.01)');
    ctx.beginPath();
    points.forEach((p, i) => i === 0 ? ctx.moveTo(xOf(i), yOf(p.value)) : ctx.lineTo(xOf(i), yOf(p.value)));
    ctx.lineTo(xOf(points.length - 1), padT + plotH);
    ctx.lineTo(padL, padT + plotH);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    points.forEach((p, i) => i === 0 ? ctx.moveTo(xOf(i), yOf(p.value)) : ctx.lineTo(xOf(i), yOf(p.value)));
    ctx.strokeStyle = '#f5d67b';
    ctx.lineWidth = 2.3;
    ctx.stroke();

    ctx.textAlign = 'center';
    let lastDrawnLbl = '';
    points.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(p.value), i === points.length - 1 ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = p.pnl > 0 ? '#4ade80' : p.pnl < 0 ? '#f87171' : '#f5d67b';
      ctx.fill();
      const shouldShow = points.length <= 10 || i === 0 || i === points.length - 1 || i % Math.ceil(points.length / 5) === 0;
      if (shouldShow && p.label !== lastDrawnLbl) {
        ctx.fillStyle = '#6f7785';
        ctx.fillText(p.label, xOf(i), height - 8);
        lastDrawnLbl = p.label;
      }
    });
  }

  function drawDailyPnLBars(canvas, history) {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.floor(rect.width));
    const height = Math.max(170, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const map = new Map();
    history.slice().sort((a, b) => a.closeTime - b.closeTime).forEach(t => {
      const k = new Date(t.closeTime).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      map.set(k, (map.get(k) || 0) + t.pnlAED);
    });
    const entries = [...map.entries()].slice(-10);
    if (!entries.length) {
      ctx.fillStyle = '#6f7785';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No closed demo trades yet', width / 2, height / 2);
      return;
    }

    const padL = 48, padR = 14, padT = 18, padB = 28;
    const plotW = width - padL - padR, plotH = height - padT - padB;
    const maxAbs = Math.max(100, ...entries.map(e => Math.abs(e[1]))) * 1.18;
    const zeroY = padT + plotH / 2;

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.moveTo(padL, zeroY); ctx.lineTo(width - padR, zeroY); ctx.stroke();

    const step = plotW / entries.length;
    const bw = Math.min(34, step * 0.56);
    ctx.textAlign = 'center';
    entries.forEach(([label, val], i) => {
      const cx = padL + i * step + step / 2;
      const barH = (Math.abs(val) / maxAbs) * (plotH / 2);
      const y = val >= 0 ? zeroY - barH : zeroY;
      ctx.fillStyle = val >= 0 ? 'rgba(34,197,94,0.82)' : 'rgba(239,68,68,0.82)';
      ctx.fillRect(cx - bw / 2, y, bw, Math.max(3, barH));
      ctx.fillStyle = val >= 0 ? '#4ade80' : '#f87171';
      ctx.font = 'bold 10px ui-monospace, monospace';
      ctx.fillText(`${val >= 0 ? '+' : ''}${Math.round(val)}`, cx, val >= 0 ? y - 5 : y + barH + 12);
      ctx.fillStyle = '#6f7785';
      ctx.font = '10px sans-serif';
      ctx.fillText(label, cx, height - 8);
    });
  }

  global.TPTCharts = { renderSparklineSVG, drawCandlestickChart, drawEquityChart, drawDailyPnLBars };
})(window);
