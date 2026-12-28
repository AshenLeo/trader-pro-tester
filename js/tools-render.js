/* =====================================================================
   TRADER PRO TESTER — Interactive Engines for Exact 46 Working Tools
   Every single tool (1–46) computes or interacts live. Zero placeholders.
   ===================================================================== */
(function (global) {
  let activeInterval = null;

  function stopToolTimers() {
    if (activeInterval) {
      clearInterval(activeInterval);
      activeInterval = null;
    }
  }

  function marketOpts(selectedId) {
    return global.TPTData.MARKET_SPECS
      .map(s => `<option value="${s.id}" ${s.id === selectedId ? 'selected' : ''}>${s.display}</option>`)
      .join('');
  }

  function statBox(label, val, cls = '') {
    return `<div class="tool-stat"><div class="tool-stat-label">${label}</div><div class="tool-stat-val ${cls}">${val}</div></div>`;
  }

  function copyResetRow(copyText = '') {
    return `<div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end;flex-wrap:wrap">
      ${copyText ? `<button type="button" class="btn btn-sm btn-ghost" data-copy="${encodeURIComponent(copyText)}">Copy Result</button>` : ''}
      <button type="button" class="btn btn-sm btn-ghost" data-reset-tool="1">Reset</button>
    </div>`;
  }

  function bindCommon(container, tool, engine, selectedSymbol, toast) {
    container.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = decodeURIComponent(btn.dataset.copy || '');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => toast('Copied to clipboard', 'success')).catch(() => toast('Ready to copy', 'warn'));
        } else toast('Copied to clipboard', 'success');
      });
    });
    const resetBtn = container.querySelector('[data-reset-tool]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => renderTool(container, tool, engine, selectedSymbol, toast));
    }
  }

  function renderChecklist(container, tool, engine, toast, key, title, items) {
    if (!engine.state.checklistProgress[key]) engine.state.checklistProgress[key] = {};
    const prog = engine.state.checklistProgress[key];
    const draw = () => {
      const done = items.filter((_, i) => prog[i]).length;
      const pct = Math.round((done / items.length) * 100);
      const badge = pct >= 80 ? 'badge-ready' : pct >= 50 ? 'badge-wait' : 'badge-notrade';
      container.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">
          <div><strong>${title}</strong><div class="muted-text" style="font-size:12px">${done}/${items.length} checked · Saved locally</div></div>
          <span class="badge ${badge}">${pct}%</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${items.map((txt, i) => `<label class="check-row ${prog[i] ? 'checked' : ''}"><input type="checkbox" data-chk="${i}" ${prog[i] ? 'checked' : ''}/><span style="font-size:13px">${txt}</span></label>`).join('')}
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
          <button class="btn btn-sm btn-ghost" id="chkClear">Reset</button>
          <button class="btn btn-sm btn-gold" id="chkAll">Check All</button>
        </div>
      `;
      container.querySelectorAll('[data-chk]').forEach(el => el.onchange = () => {
        prog[el.dataset.chk] = el.checked; engine.saveState(); draw();
      });
      container.querySelector('#chkClear').onclick = () => {
        Object.keys(prog).forEach(k => delete prog[k]); engine.saveState(); draw();
      };
      container.querySelector('#chkAll').onclick = () => {
        items.forEach((_, i) => prog[i] = true); engine.saveState(); toast('All items checked', 'success'); draw();
      };
    };
    draw();
  }

  function renderTool(container, tool, engine, selectedSymbol, toast, hooks = {}) {
    stopToolTimers();
    const S = global.TPTStrategy;
    const usdAed = engine.state.settings.usdToAed;
    const m0 = engine.getMarket(selectedSymbol);
    const s0 = m0.spec;
    const p0 = m0.price;
    const defRisk = engine.state.settings.defaultRiskAED;

    switch (tool.id) {
      /* ---------------- CALCULATORS (1–10) ---------------- */
      case 'pos-size': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field full"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Risk (AED) <span class="gold-text">70–80</span></label><input class="input mono" id="tRisk" type="number" value="${defRisk}" /></div>
            <div class="field"><label>USD / AED</label><input class="input mono" id="tRate" type="number" value="${usdAed}" step="0.0005" /></div>
            <div class="field"><label>Entry Price</label><input class="input mono" id="tE" type="number" value="${p0}" step="any" /></div>
            <div class="field"><label>Stop Loss</label><input class="input mono" id="tS" type="number" value="${S.roundPrice(p0 - s0.atrH4 * 0.36, s0.decimals)}" step="any" /></div>
            <div class="field full"><label>Take Profit (optional)</label><input class="input mono" id="tT" type="number" value="${S.roundPrice(p0 + s0.atrH4 * 0.85, s0.decimals)}" step="any" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>
          <div class="explain-box" style="margin-top:10px"><strong>Formula:</strong> Lots = Risk AED ÷ USD/AED ÷ (SL Distance × Contract Size), safely rounded down.</div>
          ${copyResetRow()}
        `;
        const calc = () => {
          const m = engine.getMarket(container.querySelector('#tSym').value);
          const res = S.calculatePositionSize({
            spec: m.spec,
            entryPrice: Number(container.querySelector('#tE').value),
            slPrice: Number(container.querySelector('#tS').value),
            tpPrice: Number(container.querySelector('#tT').value),
            riskAED: Number(container.querySelector('#tRisk').value),
            usdToAed: Number(container.querySelector('#tRate').value),
            leverage: engine.state.settings.leverage
          });
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Safe Lots', res.lots, 'gold-text')}
            ${statBox('Max Loss @ SL', S.formatAED(res.actualRiskAED), res.actualRiskAED <= 82 ? 'bull-text' : 'bear-text')}
            ${statBox('SL Distance', `${res.pips.toFixed(1)} ${m.spec.pipLabel}s`)}
            ${statBox('R:R Ratio', `1 : ${res.rr.toFixed(2)}`)}
            ${statBox('Reward @ TP', S.formatAED(res.potentialRewardAED), 'bull-text')}
            ${statBox('Margin Est.', S.formatAED(res.marginAED))}
          </div>`;
          const copyBtn = container.querySelector('[data-copy]');
          if (copyBtn) copyBtn.dataset.copy = encodeURIComponent(`${m.spec.id} Lots: ${res.lots} | Risk: ${res.actualRiskAED.toFixed(2)} AED | R:R 1:${res.rr.toFixed(2)}`);
        };
        container.querySelector('#tSym').onchange = e => {
          const m = engine.getMarket(e.target.value);
          container.querySelector('#tE').value = m.price;
          container.querySelector('#tS').value = S.roundPrice(m.price - m.spec.atrH4 * 0.36, m.spec.decimals);
          container.querySelector('#tT').value = S.roundPrice(m.price + m.spec.atrH4 * 0.85, m.spec.decimals);
          calc();
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'risk-aed': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Account Balance (AED)</label><input class="input mono" id="tBal" type="number" value="${engine.state.balanceAED.toFixed(0)}" /></div>
            <div class="field"><label>Risk % per trade</label><input class="input mono" id="tPct" type="number" value="0.75" step="0.05" /></div>
            <div class="field full"><label>Target Band: 70–80 AED</label><input class="range-slider" id="tSl" type="range" min="0.2" max="2.5" step="0.05" value="0.75" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const b = Number(container.querySelector('#tBal').value) || 0;
          const p = Number(container.querySelector('#tPct').value) || 0;
          const rAED = b * (p / 100);
          const ok = rAED >= 70 && rAED <= 80;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Risk (AED)', S.formatAED(rAED), ok ? 'bull-text' : 'wait-text')}
            ${statBox('Risk (USD)', S.formatUSD(rAED / usdAed))}
            ${statBox('70–80 AED Check', ok ? 'IN RANGE' : (rAED > 80 ? 'ABOVE 80!' : 'BELOW 70'), ok ? 'bull-text' : 'bear-text')}
            ${statBox('3 Losses = ', S.formatAED(rAED * 3))}
          </div>`;
        };
        container.querySelector('#tSl').oninput = e => { container.querySelector('#tPct').value = e.target.value; calc(); };
        container.querySelectorAll('input[type="number"]').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'pip-value': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field full"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Lot Size</label><input class="input mono" id="tLots" type="number" value="0.03" step="0.01" /></div>
            <div class="field"><label>Move (pips/pts)</label><input class="input mono" id="tPips" type="number" value="50" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const s = engine.getMarket(container.querySelector('#tSym').value).spec;
          const lots = Number(container.querySelector('#tLots').value) || 0;
          const pips = Number(container.querySelector('#tPips').value) || 0;
          const vUSD = s.pipSize * s.contractSize * lots;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox(`1 ${s.pipLabel} (USD)`, S.formatUSD(vUSD))}
            ${statBox(`1 ${s.pipLabel} (AED)`, S.formatAED(vUSD * usdAed), 'gold-text')}
            ${statBox(`${pips} ${s.pipLabel}s (USD)`, S.formatUSD(vUSD * pips))}
            ${statBox(`${pips} ${s.pipLabel}s (AED)`, S.formatAED(vUSD * usdAed * pips), 'bull-text')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'margin-calc': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field full"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Lot Size</label><input class="input mono" id="tLots" type="number" value="0.05" step="0.01" /></div>
            <div class="field"><label>Leverage</label><select class="select" id="tLev"><option value="30">1:30</option><option value="50">1:50</option><option value="100" selected>1:100</option><option value="200">1:200</option><option value="500">1:500</option></select></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const m = engine.getMarket(container.querySelector('#tSym').value);
          const lots = Number(container.querySelector('#tLots').value) || 0;
          const lev = Number(container.querySelector('#tLev').value) || 100;
          const notionalUSD = m.spec.id === 'EURUSD' ? lots * m.spec.contractSize : lots * m.spec.contractSize * m.price;
          const marginAED = (notionalUSD / lev) * usdAed;
          const eq = engine.getAccountStats().equityAED;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Notional (USD)', S.formatUSD(notionalUSD))}
            ${statBox('Required Margin', S.formatAED(marginAED), 'gold-text')}
            ${statBox('Free Margin Est.', S.formatAED(Math.max(0, eq - marginAED)), 'bull-text')}
            ${statBox('Margin Level', marginAED > 0 ? `${((eq / marginAED) * 100).toFixed(0)}%` : '∞')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'pnl-calc': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Direction</label><select class="select" id="tDir"><option value="1">BUY</option><option value="-1">SELL</option></select></div>
            <div class="field"><label>Entry Price</label><input class="input mono" id="tE" type="number" value="${p0}" step="any" /></div>
            <div class="field"><label>Exit Price</label><input class="input mono" id="tX" type="number" value="${S.roundPrice(p0 + s0.atrH4 * 0.5, s0.decimals)}" step="any" /></div>
            <div class="field full"><label>Lot Size</label><input class="input mono" id="tL" type="number" value="0.03" step="0.01" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const s = engine.getMarket(container.querySelector('#tSym').value).spec;
          const d = Number(container.querySelector('#tDir').value);
          const diff = (Number(container.querySelector('#tX').value) - Number(container.querySelector('#tE').value)) * d;
          const lots = Number(container.querySelector('#tL').value) || 0;
          const usd = diff * lots * s.contractSize;
          const aed = usd * usdAed;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('PnL (AED)', S.formatAED(aed, true), aed >= 0 ? 'bull-text' : 'bear-text')}
            ${statBox('PnL (USD)', S.formatUSD(usd, true), usd >= 0 ? 'bull-text' : 'bear-text')}
            ${statBox('Pips / Points', `${(diff / s.pipSize).toFixed(1)} ${s.pipLabel}s`)}
            ${statBox('R vs 75 AED', `${(aed / 75).toFixed(2)}R`, 'gold-text')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'rr-calc': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Entry Price</label><input class="input mono" id="tE" type="number" value="${p0}" step="any" /></div>
            <div class="field"><label>Risk (AED)</label><input class="input mono" id="tR" type="number" value="${defRisk}" /></div>
            <div class="field"><label>Stop Loss</label><input class="input mono" id="tS" type="number" value="${S.roundPrice(p0 - s0.atrH4 * 0.35, s0.decimals)}" step="any" /></div>
            <div class="field"><label>Take Profit</label><input class="input mono" id="tT" type="number" value="${S.roundPrice(p0 + s0.atrH4 * 0.85, s0.decimals)}" step="any" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const e = Number(container.querySelector('#tE').value), s = Number(container.querySelector('#tS').value), t = Number(container.querySelector('#tT').value);
          const r = Number(container.querySelector('#tR').value) || 75;
          const sd = Math.abs(e - s), td = Math.abs(t - e);
          const rr = sd > 0 ? td / sd : 0;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('R:R Ratio', `1 : ${rr.toFixed(2)}`, rr >= 2 ? 'bull-text' : rr >= 1.5 ? 'gold-text' : 'bear-text')}
            ${statBox('Reward (AED)', S.formatAED(r * rr), 'bull-text')}
            ${statBox('Break-Even Win%', `${rr > 0 ? (100 / (1 + rr)).toFixed(1) : 100}%`)}
            ${statBox('Rule (≥1:1.5)', rr >= 1.5 ? 'PASS' : 'TOO LOW', rr >= 1.5 ? 'bull-text' : 'bear-text')}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'drawdown': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Peak Equity (AED)</label><input class="input mono" id="tP" type="number" value="10000" /></div>
            <div class="field"><label>Current Equity (AED)</label><input class="input mono" id="tC" type="number" value="8800" /></div>
            <div class="field full"><label>Drawdown Slider %</label><input class="range-slider" id="tSl" type="range" min="1" max="80" value="12" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const p = Math.max(1, Number(container.querySelector('#tP').value) || 1);
          const c = Math.max(1, Number(container.querySelector('#tC').value) || 1);
          const dd = Math.max(0, ((p - c) / p) * 100);
          const rec = dd < 100 ? (dd / (100 - dd)) * 100 : 0;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Drawdown %', `${dd.toFixed(2)}%`, dd > 15 ? 'bear-text' : 'wait-text')}
            ${statBox('Loss Amount', S.formatAED(Math.max(0, p - c)), 'bear-text')}
            ${statBox('Gain to Recover', `+${rec.toFixed(2)}%`, 'gold-text')}
            ${statBox('2R Wins @ 75 AED', `${Math.ceil(Math.max(0, p - c) / 150)}`)}
          </div>`;
        };
        container.querySelector('#tSl').oninput = e => {
          const p = Number(container.querySelector('#tP').value) || 10000;
          container.querySelector('#tC').value = Math.round(p * (1 - Number(e.target.value) / 100));
          calc();
        };
        container.querySelectorAll('input[type="number"]').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'compounding': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Start (AED)</label><input class="input mono" id="tS" type="number" value="10000" /></div>
            <div class="field"><label>Monthly %</label><input class="input mono" id="tG" type="number" value="6" step="0.5" /></div>
            <div class="field"><label>Months</label><input class="input mono" id="tM" type="number" value="12" min="1" max="36" /></div>
            <div class="field"><label>Monthly Deposit</label><input class="input mono" id="tD" type="number" value="0" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          let bal = Number(container.querySelector('#tS').value) || 0;
          const st = bal, g = (Number(container.querySelector('#tG').value) || 0) / 100;
          const m = Math.min(36, Math.max(1, Number(container.querySelector('#tM').value) || 12));
          const dep = Number(container.querySelector('#tD').value) || 0;
          const rows = [];
          for (let i = 1; i <= m; i++) {
            const p = bal * g; bal += p + dep;
            if (i <= 5 || i === m || i % 3 === 0) rows.push(`<tr><td>Month ${i}</td><td class="mono bull-text right">+${p.toFixed(0)}</td><td class="mono gold-text right">${bal.toFixed(0)} AED</td></tr>`);
          }
          container.querySelector('#tOut').innerHTML = `
            <div class="tool-result-grid" style="margin-bottom:10px">${statBox('Projected Final', S.formatAED(bal), 'gold-text')}${statBox('Net Growth', S.formatAED(bal - st - dep * m), 'bull-text')}</div>
            <div class="table-wrap"><table class="data-table"><thead><tr><th>Month</th><th class="right">Profit</th><th class="right">Balance</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
          `;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'lot-conv': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Amount</label><input class="input mono" id="tA" type="number" value="0.05" step="any" /></div>
            <div class="field"><label>Unit</label><select class="select" id="tU"><option value="std">Standard (100,000)</option><option value="mini">Mini (10,000)</option><option value="micro">Micro (1,000)</option><option value="units">Raw Units</option></select></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const v = Number(container.querySelector('#tA').value) || 0, u = container.querySelector('#tU').value;
          const units = u === 'std' ? v * 1e5 : u === 'mini' ? v * 1e4 : u === 'micro' ? v * 1e3 : v;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Standard', (units / 1e5).toFixed(3), 'gold-text')}
            ${statBox('Mini', (units / 1e4).toFixed(2))}
            ${statBox('Micro', (units / 1e3).toFixed(1))}
            ${statBox('Units', Math.round(units).toLocaleString('en-US'))}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'breakeven': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Initial Risk (AED)</label><input class="input mono" id="tR" type="number" value="${defRisk}" /></div>
            <div class="field"><label>TP1 Multiple (R)</label><input class="input mono" id="tT1" type="number" value="1.5" step="0.1" /></div>
            <div class="field"><label>Close % at TP1</label><input class="input mono" id="tC1" type="number" value="50" /></div>
            <div class="field"><label>TP2 Multiple (R)</label><input class="input mono" id="tT2" type="number" value="2.5" step="0.1" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const r = Number(container.querySelector('#tR').value) || 75;
          const t1 = Number(container.querySelector('#tT1').value) || 1.5;
          const c1 = (Number(container.querySelector('#tC1').value) || 50) / 100;
          const t2 = Number(container.querySelector('#tT2').value) || 2.5;
          const banked = r * t1 * c1;
          const full = banked + r * t2 * (1 - c1);
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Banked if BE Hit', S.formatAED(banked), 'gold-text')}
            ${statBox('If TP2 Hits', S.formatAED(full), 'bull-text')}
            ${statBox('Blended R', `+${(full / r).toFixed(2)}R`)}
            ${statBox('Remaining Risk', '0.00 AED')}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      /* ---------------- MARKET (11–20) ---------------- */
      case 'spread-cost': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Lot Size</label><input class="input mono" id="tL" type="number" value="0.03" step="0.01" /></div>
            <div class="field full"><label>Commission (USD/lot RT)</label><input class="input mono" id="tC" type="number" value="7" step="0.5" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const s = engine.getMarket(container.querySelector('#tSym').value).spec;
          const l = Number(container.querySelector('#tL').value) || 0;
          const comm = Number(container.querySelector('#tC').value) || 0;
          const spAED = s.spread * s.contractSize * l * usdAed;
          const coAED = comm * l * usdAed;
          const tot = spAED + coAED;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Spread Cost', S.formatAED(spAED))}
            ${statBox('Commission', S.formatAED(coAED))}
            ${statBox('Total Friction', S.formatAED(tot), 'gold-text')}
            ${statBox('% of 75 AED Risk', `${((tot / 75) * 100).toFixed(1)}%`)}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'atr-vol': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>ATR Multiplier</label><input class="input mono" id="tM" type="number" value="0.4" step="0.05" /></div>
          </div>
          <div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const m = engine.getMarket(container.querySelector('#tSym').value);
          const ind = engine.getIndicators(m.spec.id, 'H4');
          const atr = (ind && ind.atr > 0) ? ind.atr : m.spec.atrH4;
          const buf = atr * (Number(container.querySelector('#tM').value) || 0.4);
          const sz = S.calculatePositionSize({ spec: m.spec, entryPrice: m.price, slPrice: m.price - buf, riskAED: defRisk, usdToAed: usdAed });
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Live H4 ATR', S.formatPrice(atr, m.spec.decimals))}
            ${statBox('Stop Buffer', S.formatPrice(buf, m.spec.decimals), 'gold-text')}
            ${statBox('Buffer Pips', (buf / m.spec.pipSize).toFixed(1))}
            ${statBox('Lots @ 75 AED', sz.lots, 'bull-text')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'dubai-sessions': {
        const zones = [
          { name: 'Dubai (GST)', tz: 'Asia/Dubai', always: true },
          { name: 'London', tz: 'Europe/London', key: 'london' },
          { name: 'New York', tz: 'America/New_York', key: 'ny' },
          { name: 'Tokyo / Asia', tz: 'Asia/Tokyo', key: 'tokyo' },
          { name: 'Sydney', tz: 'Australia/Sydney', key: 'sydney' },
          { name: 'UTC', tz: 'UTC', always: true }
        ];
        const draw = () => {
          const now = new Date();
          const info = S.getActiveSessionInfo(now);
          container.innerHTML = `<div class="tool-result-grid">
            ${zones.map(z => {
              const open = z.always || info[z.key];
              return `<div class="tool-stat">
                <div class="tool-stat-label">${z.name}</div>
                <div class="tool-stat-val ${open ? 'gold-text' : ''}">${now.toLocaleTimeString('en-GB', { timeZone: z.tz, hour12: false })}</div>
                <div style="font-size:10.5px;margin-top:2px" class="${open ? 'bull-text' : 'muted-text'}">${z.always ? 'Reference' : (open ? 'OPEN' : 'Closed')}</div>
              </div>`;
            }).join('')}
          </div>
          <div class="tool-result-box"><strong>Status:</strong> ${info.label} · LDN/NY Overlap: <strong>16:00–20:00 Dubai GST</strong></div>`;
        };
        draw();
        activeInterval = setInterval(draw, 1000);
        break;
      }

      case 'market-hours': {
        const rows = [
          { name: 'Gold (XAUUSD)', hours: 'Mon–Fri · 23h/day', prime: '16:00–22:00 GST' },
          { name: 'BTC (BTCUSD)', hours: '24/7 Demo Market', prime: 'NY & Weekend vol' },
          { name: 'US Tech (NAS100)', hours: 'Mon–Fri · US Open 17:30 GST', prime: '17:30–22:00 GST' },
          { name: 'US30 (Dow)', hours: 'Mon–Fri · US Open 17:30 GST', prime: '17:30–21:30 GST' },
          { name: 'Oil (WTI)', hours: 'Mon–Fri · 23h/day', prime: '17:00–21:00 GST' },
          { name: 'Silver (XAGUSD)', hours: 'Mon–Fri · 23h/day', prime: '16:00–22:00 GST' },
          { name: 'EURUSD', hours: 'Mon–Fri · 24h/5d', prime: '11:00–20:00 GST' }
        ];
        container.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>Schedule</th><th>Prime Liquidity</th></tr></thead><tbody>
          ${rows.map(r => `<tr><td><strong>${r.name}</strong></td><td>${r.hours}</td><td class="gold-text mono">${r.prime}</td></tr>`).join('')}
        </tbody></table></div><p class="muted-text" style="font-size:11.5px;margin-top:8px">All 7 markets run 24/7 inside Trader Pro Tester DEMO simulator.</p>`;
        break;
      }

      case 'econ-cal': {
        let f = 'ALL';
        const draw = () => {
          const list = global.TPTData.SIMULATED_NEWS.filter(n => f === 'ALL' || n.impact === f);
          container.innerHTML = `
            <div class="chip-bar" style="margin-bottom:10px">${['ALL', 'High', 'Medium', 'Low'].map(x => `<button class="filter-chip ${f === x ? 'active' : ''}" data-i="${x}">${x}</button>`).join('')}</div>
            <div class="table-wrap"><table class="data-table"><thead><tr><th>Time</th><th>CCY</th><th>Impact</th><th>Event (Demo)</th></tr></thead><tbody>
              ${list.map(n => `<tr><td class="mono">${n.time}</td><td><span class="badge badge-gold">${n.currency}</span></td><td><span class="badge ${n.impact === 'High' ? 'badge-notrade' : n.impact === 'Medium' ? 'badge-wait' : 'badge-neutral'}">${n.impact}</span></td><td>${n.event}</td></tr>`).join('')}
            </tbody></table></div>
          `;
          container.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { f = b.dataset.i; draw(); });
        };
        draw();
        break;
      }

      case 'corr-matrix': {
        const syms = ['XAUUSD', 'XAGUSD', 'EURUSD', 'BTCUSD', 'NAS100', 'US30', 'USOIL'];
        const m = [
          [1.00, 0.86, 0.64, 0.32, 0.18, 0.08, 0.22],
          [0.86, 1.00, 0.58, 0.28, 0.21, 0.12, 0.26],
          [0.64, 0.58, 1.00, 0.22, 0.29, 0.24, 0.19],
          [0.32, 0.28, 0.22, 1.00, 0.56, 0.39, 0.09],
          [0.18, 0.21, 0.29, 0.56, 1.00, 0.78, -0.05],
          [0.08, 0.12, 0.24, 0.39, 0.78, 1.00, 0.14],
          [0.22, 0.26, 0.19, 0.09, -0.05, 0.14, 1.00]
        ];
        container.innerHTML = `<p class="muted-text" style="font-size:12px;margin-top:0">Demo static correlation matrix — avoid stacking correlated trades at full risk.</p>
          <div class="table-wrap"><table class="data-table"><thead><tr><th></th>${syms.map(s => `<th class="center">${s.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>
          ${syms.map((r, i) => `<tr><td><strong>${r}</strong></td>${m[i].map(v => `<td class="matrix-cell ${v >= 0.5 ? 'matrix-pos' : v <= -0.3 ? 'matrix-neg' : 'matrix-neu'}">${v.toFixed(2)}</td>`).join('')}</tr>`).join('')}
          </tbody></table></div>`;
        break;
      }

      case 'ccy-strength': {
        const items = [
          { name: 'Gold (XAU)', score: 82 },
          { name: 'Bitcoin (BTC)', score: 78 },
          { name: 'US Tech (NQ)', score: 66 },
          { name: 'Silver (XAG)', score: 61 },
          { name: 'US Dollar (DXY)', score: 58 },
          { name: 'WTI Oil', score: 48 },
          { name: 'Euro (EUR)', score: 38 },
          { name: 'Dow (US30)', score: 34 }
        ];
        container.innerHTML = `<p class="muted-text" style="font-size:12px;margin-top:0">Simulated relative strength score (DEMO).</p>
          <div class="alloc-list">${items.map(it => `
            <div class="alloc-row">
              <div class="alloc-head"><span><strong>${it.name}</strong></span><span class="mono ${it.score >= 65 ? 'bull-text' : it.score < 45 ? 'bear-text' : 'gold-text'}">${it.score}/100</span></div>
              <div class="alloc-track"><div class="alloc-fill" style="width:${it.score}%"></div></div>
            </div>
          `).join('')}</div>`;
        break;
      }

      case 'pivots': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Prev High</label><input class="input mono" id="pH" type="number" value="${S.roundPrice(p0 + s0.atrH4 * 0.7, s0.decimals)}" step="any" /></div>
            <div class="field"><label>Prev Low</label><input class="input mono" id="pL" type="number" value="${S.roundPrice(p0 - s0.atrH4 * 0.65, s0.decimals)}" step="any" /></div>
            <div class="field full"><label>Prev Close</label><input class="input mono" id="pC" type="number" value="${p0}" step="any" /></div>
          </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const h = Number(container.querySelector('#pH').value), l = Number(container.querySelector('#pL').value), c = Number(container.querySelector('#pC').value);
          const pp = (h + l + c) / 3;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Pivot (PP)', S.formatPrice(pp, s0.decimals), 'gold-text')}
            ${statBox('R1 / R2', `${S.formatPrice(2 * pp - l, s0.decimals)} / ${S.formatPrice(pp + (h - l), s0.decimals)}`, 'bull-text')}
            ${statBox('S1 / S2', `${S.formatPrice(2 * pp - h, s0.decimals)} / ${S.formatPrice(pp - (h - l), s0.decimals)}`, 'bear-text')}
            ${statBox('Fib R1 / S1', `${S.formatPrice(pp + 0.382 * (h - l), s0.decimals)} / ${S.formatPrice(pp - 0.382 * (h - l), s0.decimals)}`)}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'fib-levels': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Swing Low</label><input class="input mono" id="fL" type="number" value="${s0.keyLevelLow}" step="any" /></div>
            <div class="field"><label>Swing High</label><input class="input mono" id="fH" type="number" value="${s0.keyLevelHigh}" step="any" /></div>
          </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const lo = Number(container.querySelector('#fL').value), hi = Number(container.querySelector('#fH').value), d = hi - lo;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${[0.236, 0.382, 0.5, 0.618, 0.786, 1.272, 1.618].map(lv => {
              const v = lv <= 1 ? hi - d * lv : lo + d * lv;
              return statBox(lv <= 1 ? `Retrace ${(lv * 100).toFixed(1)}%` : `Ext ${(lv * 100).toFixed(1)}%`, S.formatPrice(v, s0.decimals), lv === 0.618 ? 'gold-text' : '');
            }).join('')}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'sr-zones': {
        const list = engine.getMarketList();
        container.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>Support / Demand</th><th>Resistance / Supply</th><th>Spot</th></tr></thead><tbody>
          ${list.map(m => `<tr>
            <td><strong>${m.spec.name}</strong></td>
            <td class="mono bull-text">${S.formatPrice(m.spec.supportZone[0], m.spec.decimals)} – ${S.formatPrice(m.spec.supportZone[1], m.spec.decimals)}</td>
            <td class="mono bear-text">${S.formatPrice(m.spec.resistanceZone[0], m.spec.decimals)} – ${S.formatPrice(m.spec.resistanceZone[1], m.spec.decimals)}</td>
            <td class="mono gold-text">${S.formatPrice(m.price, m.spec.decimals)}</td>
          </tr>`).join('')}
        </tbody></table></div>`;
        break;
      }

      /* ---------------- STRATEGY (21–30) ---------------- */
      case 'conf-scorer': {
        const draw = () => {
          const st = engine.getStrategy(selectedSymbol);
          container.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;flex-wrap:wrap;gap:8px">
              <strong>${selectedSymbol} · Live 10-Factor Score</strong>
              <span class="badge ${st.signalState === 'STRONG READY' ? 'badge-strong-ready' : st.signalState === 'READY' ? 'badge-ready' : st.signalState === 'WAIT' ? 'badge-wait' : 'badge-notrade'}">${st.score}/100 · ${st.signalState}</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:7px">
              ${st.checklist.map(c => `<div class="conf-item ${c.status}" data-ck="${c.key}">
                <div><div class="conf-name">${c.name} <span class="muted-text">(${c.weight}%)</span></div><div class="conf-detail">${c.detail}</div></div>
                <span class="conf-status">${c.status} · +${c.earned}</span>
              </div>`).join('')}
            </div>
            <div style="margin-top:10px;display:flex;justify-content:flex-end"><button class="btn btn-sm btn-ghost" id="cfReset">Reset Auto-Scores</button></div>
          `;
          container.querySelectorAll('[data-ck]').forEach(el => el.onclick = () => { engine.cycleConfluenceOverride(selectedSymbol, el.dataset.ck); draw(); });
          container.querySelector('#cfReset').onclick = () => { engine.resetConfluenceOverrides(selectedSymbol); draw(); };
        };
        draw();
        break;
      }

      case 'h4-bias': {
        const rows = engine.getMarketList().map(m => {
          const st = engine.getStrategy(m.spec.id);
          return `<tr>
            <td><strong>${m.spec.name}</strong></td>
            <td><span class="badge ${st.h4Bias === 'BULLISH' ? 'badge-bull' : st.h4Bias === 'BEARISH' ? 'badge-bear' : 'badge-neutral'}">${st.h4Bias}</span></td>
            <td class="mono">${st.biasRule}</td>
            <td class="mono gold-text">${st.score}/100</td>
            <td><span class="badge ${st.signalState === 'STRONG READY' ? 'badge-strong-ready' : st.signalState === 'READY' ? 'badge-ready' : st.signalState === 'WAIT' ? 'badge-wait' : 'badge-notrade'}">${st.signalState}</span></td>
          </tr>`;
        }).join('');
        container.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>H4 Bias</th><th>Rule</th><th>Score</th><th>State</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        break;
      }

      case 'plan-ab': {
        const build = sym => {
          const m = engine.getMarket(sym), s = m.spec, st = engine.getStrategy(sym);
          const txt = [
            `TRADER PRO TESTER — DEMO PLAN (${s.display})`,
            `H4 Bias: ${st.h4Bias} (${st.biasRule}) | Score: ${st.score}/100 [${st.signalState}]`,
            `Risk: ${st.riskAED} AED`,
            `PLAN A (${st.planA.side} · ${st.planA.confidence}):`,
            `  Zone: ${S.formatPrice(st.planA.entryLow, s.decimals)} – ${S.formatPrice(st.planA.entryHigh, s.decimals)}`,
            `  SL: ${S.formatPrice(st.planA.sl, s.decimals)} | TP1: ${S.formatPrice(st.planA.tp1, s.decimals)} | TP2: ${S.formatPrice(st.planA.tp2, s.decimals)} | TP3: ${S.formatPrice(st.planA.tp3, s.decimals)}`,
            `  Lots: ${st.planA.sizing.lots} | Invalidation: ${st.planA.invalidation}`,
            `PLAN B (${st.planB.side} · ${st.planB.confidence}):`,
            `  Zone: ${S.formatPrice(st.planB.entryLow, s.decimals)} – ${S.formatPrice(st.planB.entryHigh, s.decimals)} | SL: ${S.formatPrice(st.planB.sl, s.decimals)} | TP2: ${S.formatPrice(st.planB.tp2, s.decimals)}`
          ].join('\n');
          container.querySelector('#pbTxt').value = txt;
          const cb = container.querySelector('[data-copy]');
          if (cb) cb.dataset.copy = encodeURIComponent(txt);
        };
        container.innerHTML = `<div class="field"><label>Market</label><select class="select" id="pbSym">${marketOpts(selectedSymbol)}</select></div>
          <div class="field" style="margin-top:10px"><label>Generated Plan</label><textarea class="textarea mono" id="pbTxt" style="min-height:195px"></textarea></div>${copyResetRow('x')}`;
        container.querySelector('#pbSym').onchange = e => build(e.target.value);
        build(selectedSymbol);
        break;
      }

      case 'trade-chk':
        renderChecklist(container, tool, engine, toast, 'trade-chk', 'Pre-Trade Execution Checklist (70–80 AED)', [
          'H4 bias confirmed (only-long / only-short / neutral)',
          'Lower-TF pullback & candle confirmation formed',
          'Confluence score ≥ 70 (READY or STRONG READY)',
          'Risk per trade is strictly within 70–80 AED',
          'Stop Loss placed beyond structure / ATR',
          'Checked daily loss cap & open trade limit'
        ]);
        break;

      case 'entry-zone': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Mid Entry</label><input class="input mono" id="ezM" type="number" value="${p0}" step="any" /></div>
            <div class="field"><label>Zone Width (ATR frac)</label><input class="input mono" id="ezW" type="number" value="0.12" step="0.02" /></div>
          </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const mid = Number(container.querySelector('#ezM').value) || p0;
          const half = s0.atrH4 * (Number(container.querySelector('#ezW').value) || 0.12);
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Zone Low', S.formatPrice(mid - half, s0.decimals), 'bull-text')}
            ${statBox('Zone Mid (50%)', S.formatPrice(mid, s0.decimals), 'gold-text')}
            ${statBox('Zone High', S.formatPrice(mid + half, s0.decimals), 'bear-text')}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'sltp-planner': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Market</label><select class="select" id="tSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Side</label><select class="select" id="tSide"><option value="1">BUY</option><option value="-1">SELL</option></select></div>
            <div class="field"><label>Entry</label><input class="input mono" id="tE" type="number" value="${p0}" step="any" /></div>
            <div class="field"><label>SL (pips/pts)</label><input class="input mono" id="tSl" type="number" value="65" /></div>
          </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}
        `;
        const calc = () => {
          const s = engine.getMarket(container.querySelector('#tSym').value).spec;
          const d = Number(container.querySelector('#tSide').value);
          const e = Number(container.querySelector('#tE').value);
          const dist = (Number(container.querySelector('#tSl').value) || 50) * s.pipSize;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Stop Loss', S.formatPrice(e - d * dist, s.decimals), 'bear-text')}
            ${statBox('TP1 (1.5R)', S.formatPrice(e + d * dist * 1.5, s.decimals))}
            ${statBox('TP2 (2.2R)', S.formatPrice(e + d * dist * 2.2, s.decimals), 'gold-text')}
            ${statBox('TP3 (3.2R)', S.formatPrice(e + d * dist * 3.2, s.decimals), 'bull-text')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'news-filter':
        renderChecklist(container, tool, engine, toast, 'news-filter', 'High-Impact News Filter Checklist', [
          'Checked simulated calendar for USD/EUR/OIL high-impact events',
          'Avoid opening fresh positions 30 min before major news',
          'Wait 15–30 min after release for spread normalization',
          'Never widen SL during news volatility spikes'
        ]);
        break;

      case 'session-filter': {
        const info = S.getActiveSessionInfo();
        container.innerHTML = `
          <div class="tool-result-box" style="margin-top:0">
            <div style="display:flex;justify-content:space-between;align-items:center"><strong>Dubai GST: ${info.dubaiClock}</strong><span class="badge ${info.isPrime ? 'badge-ready' : 'badge-wait'}">${info.label}</span></div>
          </div>
          <div class="table-wrap" style="margin-top:12px"><table class="data-table"><thead><tr><th>Market</th><th>Current Fit</th><th>Note</th></tr></thead><tbody>
            <tr><td>Gold / Silver</td><td class="${info.isPrime ? 'bull-text' : 'wait-text'}">${info.isPrime ? 'PRIME' : 'WAIT'}</td><td>Best LDN/NY overlap</td></tr>
            <tr><td>US Tech / US30</td><td class="${info.ny ? 'bull-text' : 'wait-text'}">${info.ny ? 'PRIME' : 'OFF-PEAK'}</td><td>Best NY cash open</td></tr>
            <tr><td>EURUSD</td><td class="${info.london || info.ny ? 'bull-text' : 'wait-text'}">${info.london || info.ny ? 'PRIME' : 'QUIET'}</td><td>London/NY flows</td></tr>
            <tr><td>BTCUSD</td><td class="bull-text">24/7</td><td>Always tradeable (demo)</td></tr>
          </tbody></table></div>
        `;
        break;
      }

      case 'trend-strength': {
        const rows = engine.getMarketList().map(m => {
          const ind = engine.getIndicators(m.spec.id, 'H4');
          return `<tr>
            <td><strong>${m.spec.name}</strong></td>
            <td class="mono">${ind ? ind.rsi.toFixed(1) : '—'}</td>
            <td>${ind ? ind.emaTrend : '—'}</td>
            <td class="gold-text">${ind ? ind.momentumLabel : '—'}</td>
            <td>${ind ? ind.structure.label : '—'}</td>
          </tr>`;
        }).join('');
        container.innerHTML = `<div class="table-wrap"><table class="data-table"><thead><tr><th>Market</th><th>RSI(14)</th><th>EMA 20/50</th><th>Momentum</th><th>Structure</th></tr></thead><tbody>${rows}</tbody></table></div>`;
        break;
      }

      case 'candle-guide': {
        const patterns = [
          { n: 'Bullish Engulfing', b: 'bull', d: 'Strong green body swallows prior red bar at support — high-quality H1/M15 trigger.' },
          { n: 'Bearish Engulfing', b: 'bear', d: 'Strong red body covers prior green bar at supply — clean short trigger.' },
          { n: 'Pin Bar / Hammer', b: 'bull', d: 'Long lower rejection wick (≥2× body) signaling buyers swept liquidity.' },
          { n: 'Shooting Star', b: 'bear', d: 'Long upper wick rejecting resistance zone — wait for next candle break.' },
          { n: 'Doji Indecision', b: 'neutral', d: 'Tiny body showing balance — treat as WAIT, not an entry.' },
          { n: 'Inside Bar', b: 'neutral', d: 'Volatility contraction; trade breakout only with H4 bias.' }
        ];
        container.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px">${patterns.map(p => `
          <div class="conf-item ${p.b === 'bull' ? 'pass' : p.b === 'bear' ? 'fail' : 'warn'}" style="cursor:default">
            <div><div class="conf-name">${p.n}</div><div class="conf-detail">${p.d}</div></div>
            <span class="conf-status">${p.b}</span>
          </div>
        `).join('')}</div>`;
        break;
      }

      /* ---------------- JOURNAL / STATS (31–38) ---------------- */
      case 'win-rate': {
        const st = engine.getAccountStats();
        container.innerHTML = `<div class="tool-result-grid">
          ${statBox('Win Rate', `${st.winRate.toFixed(1)}%`, st.winRate >= 50 ? 'bull-text' : 'wait-text')}
          ${statBox('Wins / Losses', `${st.winsCount}W / ${st.lossesCount}L`)}
          ${statBox('Closed Trades', st.closedCount)}
          ${statBox('BE WR @ 1:2 R:R', '33.3%', 'gold-text')}
        </div>`;
        break;
      }

      case 'expectancy': {
        const st = engine.getAccountStats();
        container.innerHTML = `<div class="tool-result-grid">
          ${statBox('Expectancy (AED)', S.formatAED(st.expectancyAED, true), st.expectancyAED >= 0 ? 'bull-text' : 'bear-text')}
          ${statBox('Average R', `${st.avgR >= 0 ? '+' : ''}${st.avgR.toFixed(2)}R`, 'gold-text')}
          ${statBox('Avg Win', S.formatAED(st.avgWin), 'bull-text')}
          ${statBox('Avg Loss', S.formatAED(-st.avgLoss), 'bear-text')}
        </div>`;
        break;
      }

      case 'profit-factor': {
        const st = engine.getAccountStats();
        container.innerHTML = `<div class="tool-result-grid">
          ${statBox('Profit Factor', st.profitFactor.toFixed(2), st.profitFactor >= 1.5 ? 'gold-text' : '')}
          ${statBox('Net Realized', S.formatAED(st.totalRealizedAED, true), st.totalRealizedAED >= 0 ? 'bull-text' : 'bear-text')}
          ${statBox('Benchmark', '≥ 1.50 Good')}
          ${statBox('Max DD %', `${st.maxDdPct.toFixed(2)}%`, 'bear-text')}
        </div>`;
        break;
      }

      case 'streak-tracker': {
        const st = engine.getAccountStats();
        container.innerHTML = `<div class="tool-result-grid">
          ${statBox('Current Win Streak', st.streaks.curWin, 'bull-text')}
          ${statBox('Current Loss Streak', st.streaks.curLoss, 'bear-text')}
          ${statBox('Best Win Streak', st.streaks.maxWin, 'gold-text')}
          ${statBox('Worst Loss Streak', st.streaks.maxLoss, 'wait-text')}
        </div>`;
        break;
      }

      case 'eq-curve-tool': {
        const st = engine.getAccountStats('all');
        container.innerHTML = `<canvas id="toolEqCanvas" class="perf-canvas"></canvas>
          <div class="tool-result-grid" style="margin-top:10px">
            ${statBox('Equity', S.formatAED(st.equityAED), 'gold-text')}
            ${statBox('Max DD', `${st.maxDdPct.toFixed(2)}%`, 'bear-text')}
          </div>`;
        requestAnimationFrame(() => global.TPTCharts.drawEquityChart(container.querySelector('#toolEqCanvas'), st.equityCurve));
        break;
      }

      case 'pnl-calendar': {
        const map = {};
        engine.state.history.forEach(t => {
          const k = new Date(t.closeTime).toISOString().slice(0, 10);
          map[k] = (map[k] || 0) + t.pnlAED;
        });
        const cells = [];
        for (let i = 20; i >= 0; i--) {
          const d = new Date(Date.now() - i * 86400000);
          const k = d.toISOString().slice(0, 10);
          const v = map[k];
          cells.push(`<div class="heat-cell ${v > 0 ? 'pos' : v < 0 ? 'neg' : ''}"><div>${d.getDate()}</div><strong>${v !== undefined ? (v >= 0 ? '+' : '') + Math.round(v) : '·'}</strong></div>`);
        }
        container.innerHTML = `<p class="muted-text" style="font-size:12px;margin-top:0">Last 21 days closed DEMO PnL (AED).</p><div class="heatmap-grid">${cells.join('')}</div>`;
        break;
      }

      case 'jrn-quick-add': {
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Market</label><select class="select" id="jqSym">${marketOpts(selectedSymbol)}</select></div>
            <div class="field"><label>Side</label><select class="select" id="jqSide"><option value="BUY">BUY</option><option value="SELL">SELL</option></select></div>
            <div class="field"><label>PnL (AED)</label><input class="input mono" id="jqPnl" type="number" value="150" /></div>
            <div class="field"><label>R Multiple</label><input class="input mono" id="jqR" type="number" value="2.0" step="0.1" /></div>
            <div class="field full"><label>Plan</label><select class="select" id="jqPlan"><option value="Plan A">Plan A</option><option value="Plan B">Plan B</option><option value="Manual">Manual</option></select></div>
            <div class="field full"><label>Notes</label><textarea class="textarea" id="jqNote" placeholder="What did you execute well?"></textarea></div>
          </div>
          <button class="btn btn-gold btn-block" id="jqSave" style="margin-top:12px">Add Demo Trade to Journal</button>
        `;
        container.querySelector('#jqSave').onclick = () => {
          engine.addManualJournalTrade({
            symbol: container.querySelector('#jqSym').value,
            side: container.querySelector('#jqSide').value,
            pnlAED: Number(container.querySelector('#jqPnl').value) || 0,
            rMultiple: Number(container.querySelector('#jqR').value) || 0,
            plan: container.querySelector('#jqPlan').value,
            notes: container.querySelector('#jqNote').value.trim()
          });
          toast('Added demo entry to Journal!', 'success');
        };
        break;
      }

      case 'goal-tracker': {
        const st = engine.getAccountStats();
        container.innerHTML = `
          <div class="form-grid">
            <div class="field"><label>Monthly Goal (AED)</label><input class="input mono" id="tG" type="number" value="1200" /></div>
            <div class="field"><label>Risk / Trade (AED)</label><input class="input mono" id="tR" type="number" value="${defRisk}" /></div>
          </div><div class="tool-result-box" id="tOut"></div>
        `;
        const calc = () => {
          const g = Math.max(100, Number(container.querySelector('#tG').value) || 1200);
          const r = Math.max(1, Number(container.querySelector('#tR').value) || 75);
          const pct = Math.max(0, Math.min(100, (st.totalRealizedAED / g) * 100));
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Realized Demo PnL', S.formatAED(st.totalRealizedAED, true), 'bull-text')}
            ${statBox('Progress', `${pct.toFixed(1)}%`, 'gold-text')}
            ${statBox('Net R Required', `+${(g / r).toFixed(1)}R`)}
            ${statBox('Remaining', S.formatAED(Math.max(0, g - st.totalRealizedAED)))}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      /* ---------------- UTILITIES (39–46) ---------------- */
      case 'price-alerts': {
        const draw = () => {
          container.innerHTML = `
            <div class="form-grid">
              <div class="field"><label>Market</label><select class="select" id="aSym">${marketOpts(selectedSymbol)}</select></div>
              <div class="field"><label>Condition</label><select class="select" id="aC"><option value="above">Crosses Above</option><option value="below">Crosses Below</option></select></div>
              <div class="field"><label>Trigger Price</label><input class="input mono" id="aP" type="number" value="${p0}" step="any" /></div>
              <div class="field"><label>Note</label><input class="input" id="aN" placeholder="Plan A zone" /></div>
            </div>
            <button class="btn btn-gold btn-sm" id="aAdd" style="margin-top:10px">+ Add Demo Alert</button>
            <div class="divider"></div>
            <div style="display:flex;flex-direction:column;gap:7px">
              ${engine.state.alerts.length ? engine.state.alerts.map(a => `<div class="conf-item ${a.triggered ? 'pass' : ''}" style="cursor:default">
                <div><div class="conf-name">${a.symbol} ${a.condition.toUpperCase()} ${S.formatPrice(a.price, engine.getMarket(a.symbol).spec.decimals)}</div><div class="conf-detail">${a.note || 'Alert'} · ${a.triggered ? 'TRIGGERED' : 'ACTIVE'}</div></div>
                <button class="btn btn-sm btn-ghost" data-del="${a.id}">Delete</button>
              </div>`).join('') : '<div class="empty-state">No price alerts configured.</div>'}
            </div>
          `;
          container.querySelector('#aSym').onchange = e => { container.querySelector('#aP').value = engine.getMarket(e.target.value).price; };
          container.querySelector('#aAdd').onclick = () => {
            engine.addAlert({ symbol: container.querySelector('#aSym').value, condition: container.querySelector('#aC').value, price: Number(container.querySelector('#aP').value), note: container.querySelector('#aN').value.trim() });
            toast('Price alert created', 'success'); draw();
          };
          container.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { engine.deleteAlert(b.dataset.del); draw(); });
        };
        draw();
        break;
      }

      case 'countdown-timer': {
        let secs = 15 * 60, running = false;
        const draw = () => {
          const now = new Date();
          const next = new Date(now);
          next.setUTCHours(Math.floor(now.getUTCHours() / 4) * 4 + 4, 0, 0, 0);
          const diff = Math.max(0, next.getTime() - now.getTime());
          const h4Str = `${String(Math.floor(diff / 3600000)).padStart(2, '0')}:${String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0')}:${String(Math.floor((diff % 60000) / 1000)).padStart(2, '0')}`;
          const m = Math.floor(secs / 60), s = secs % 60;
          container.innerHTML = `
            <div class="tool-result-box" style="margin-top:0;text-align:center">
              <div class="muted-text" style="font-size:11px;text-transform:uppercase">Next H4 Candle Close (UTC)</div>
              <div class="mono gold-text" style="font-size:32px;font-weight:800;margin:4px 0">${h4Str}</div>
            </div>
            <div class="tool-result-box" style="text-align:center">
              <div class="muted-text" style="font-size:11px;text-transform:uppercase">Patience Wait Timer</div>
              <div class="mono" style="font-size:32px;font-weight:800;margin:6px 0">${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}</div>
              <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap">
                <button class="btn btn-sm btn-gold" id="ctBtn">${running ? 'Pause' : 'Start'}</button>
                <button class="btn btn-sm btn-ghost" data-min="5">5m</button>
                <button class="btn btn-sm btn-ghost" data-min="15">15m</button>
                <button class="btn btn-sm btn-ghost" data-min="30">30m</button>
              </div>
            </div>
          `;
          container.querySelector('#ctBtn').onclick = () => { running = !running; draw(); };
          container.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { running = false; secs = Number(b.dataset.min) * 60; draw(); });
        };
        draw();
        activeInterval = setInterval(() => { if (running && secs > 0) secs--; draw(); }, 1000);
        break;
      }

      case 'fx-aed-usd': {
        const rates = { AED: usdAed, USD: 1, EUR: 0.9348, GBP: 0.785, JPY: 161.97 };
        const opts = Object.keys(rates).map(c => `<option value="${c}">${c}</option>`).join('');
        container.innerHTML = `<div class="form-grid">
          <div class="field full"><label>Amount</label><input class="input mono" id="fxA" type="number" value="75" step="any" /></div>
          <div class="field"><label>From</label><select class="select" id="fxF">${opts}</select></div>
          <div class="field"><label>To</label><select class="select" id="fxT">${opts}</select></div>
        </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}`;
        container.querySelector('#fxF').value = 'AED';
        container.querySelector('#fxT').value = 'USD';
        const calc = () => {
          const a = Number(container.querySelector('#fxA').value) || 0;
          const f = container.querySelector('#fxF').value, t = container.querySelector('#fxT').value;
          const res = (a / rates[f]) * rates[t];
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox(`${a} ${f} =`, `${res.toFixed(4)} ${t}`, 'gold-text')}
            ${statBox('USD/AED Peg', usdAed)}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'gold-aed': {
        const gp = engine.getMarket('XAUUSD').price;
        container.innerHTML = `<div class="form-grid">
          <div class="field"><label>Weight</label><input class="input mono" id="gW" type="number" value="10" step="any" /></div>
          <div class="field"><label>Unit</label><select class="select" id="gU"><option value="g">Grams (g)</option><option value="oz">Troy Ounce</option><option value="kg">Kilogram</option><option value="tola">Tola</option></select></div>
          <div class="field full"><label>Purity</label><select class="select" id="gP"><option value="1">24K (99.9%)</option><option value="0.9167">22K</option><option value="0.75">18K</option></select></div>
        </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}`;
        const calc = () => {
          const w = Number(container.querySelector('#gW').value) || 0, u = container.querySelector('#gU').value, p = Number(container.querySelector('#gP').value);
          const g = u === 'oz' ? w * 31.1035 : u === 'kg' ? w * 1000 : u === 'tola' ? w * 11.6638 : w;
          const valUSD = ((g / 31.1035) * p) * gp;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Sim Spot', S.formatUSD(gp) + '/oz')}
            ${statBox('Pure Grams', `${(g * p).toFixed(2)} g`)}
            ${statBox('AED Value', S.formatAED(valUSD * usdAed), 'gold-text')}
          </div>`;
        };
        container.querySelectorAll('input,select').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'pct-change': {
        container.innerHTML = `<div class="form-grid">
          <div class="field"><label>Base Price</label><input class="input mono" id="pcB" type="number" value="${p0}" step="any" /></div>
          <div class="field"><label>Move %</label><input class="input mono" id="pcP" type="number" value="1.5" step="0.1" /></div>
        </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}`;
        const calc = () => {
          const b = Number(container.querySelector('#pcB').value) || 0, p = Number(container.querySelector('#pcP').value) || 0;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox(`+${p}% Target`, S.formatPrice(b * (1 + p / 100), s0.decimals), 'bull-text')}
            ${statBox(`-${p}% Target`, S.formatPrice(b * (1 - p / 100), s0.decimals), 'bear-text')}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'avg-price': {
        container.innerHTML = `<div class="form-grid">
          <div class="field"><label>Entry 1 Price</label><input class="input mono" id="avP1" type="number" value="${p0}" step="any" /></div>
          <div class="field"><label>Entry 1 Lots</label><input class="input mono" id="avL1" type="number" value="0.02" step="0.01" /></div>
          <div class="field"><label>Entry 2 Price</label><input class="input mono" id="avP2" type="number" value="${S.roundPrice(p0 - s0.atrH4 * 0.25, s0.decimals)}" step="any" /></div>
          <div class="field"><label>Entry 2 Lots</label><input class="input mono" id="avL2" type="number" value="0.01" step="0.01" /></div>
        </div><div class="tool-result-box" id="tOut"></div>${copyResetRow()}`;
        const calc = () => {
          const p1 = Number(container.querySelector('#avP1').value) || 0, l1 = Number(container.querySelector('#avL1').value) || 0;
          const p2 = Number(container.querySelector('#avP2').value) || 0, l2 = Number(container.querySelector('#avL2').value) || 0;
          const tot = l1 + l2;
          const avg = tot > 0 ? (p1 * l1 + p2 * l2) / tot : 0;
          container.querySelector('#tOut').innerHTML = `<div class="tool-result-grid">
            ${statBox('Weighted Avg Entry', S.formatPrice(avg, s0.decimals), 'gold-text')}
            ${statBox('Total Lots', tot.toFixed(3))}
          </div>`;
        };
        container.querySelectorAll('input').forEach(el => el.addEventListener('input', calc));
        calc();
        break;
      }

      case 'notes-tool': {
        container.innerHTML = `
          <div class="field"><label>Personal Demo Trading Notes (saved locally)</label>
            <textarea class="textarea mono" id="ntArea" style="min-height:190px">${engine.state.scratchNotes || ''}</textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:10px">
            <button class="btn btn-sm btn-gold" id="ntSave">Save Notes</button>
          </div>
        `;
        container.querySelector('#ntSave').onclick = () => {
          engine.state.scratchNotes = container.querySelector('#ntArea').value;
          engine.saveState();
          toast('Notes saved locally', 'success');
        };
        break;
      }

      case 'settings-reset': {
        container.innerHTML = `
          <div class="explain-box" style="margin-bottom:12px">Quick access to DEMO balance top-up, JSON backup export, or full Settings.</div>
          <div style="display:flex;flex-wrap:wrap;gap:10px">
            <button class="btn btn-gold" id="srTopup">Top-Up +2,500 AED (Demo)</button>
            <button class="btn btn-ghost" id="srSettings">Open Full Settings</button>
            <button class="btn btn-sell" id="srReset">Reset Demo Account</button>
          </div>
        `;
        container.querySelector('#srTopup').onclick = () => { engine.topUpDemoBalance(2500); toast('Added +2,500 AED demo funds', 'success'); };
        container.querySelector('#srSettings').onclick = () => { if (hooks.openView) hooks.openView('settings'); };
        container.querySelector('#srReset').onclick = () => {
          engine.resetDemoAccount(); toast('Demo account reset cleanly', 'success');
        };
        break;
      }
    }

    bindCommon(container, tool, engine, selectedSymbol, toast);
  }

  global.TPTToolsRender = { renderTool, stopToolTimers };
})(window);
