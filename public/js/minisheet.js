/* MiniSheet: a small in-game spreadsheet for Data Labs (replaces Google Sheets copies on Quest Hub).
   Supports numbers, text, and formulas: =A1+B2*3, =SUM(B2:F2), =AVERAGE(...), =MIN, =MAX, =COUNT.
   MiniSheet.open(doc, spec, data, onSave) shows it as an overlay; MiniSheet.grade(specId, data) -> {score, feedback} */
(function () {
  const COLS = 'ABCDEFGHIJ';
  const ref = (c, r) => COLS[c] + (r + 1);
  function parseRef(s) { const m = /^([A-J])(\d{1,2})$/.exec(s); return m ? [COLS.indexOf(m[1]), +m[2] - 1] : null; }

  // ---------- formula engine
  function evaluate(data, cellRef, seen) {
    seen = seen || {};
    if (seen[cellRef]) return '#ERROR'; // circular
    const raw = (data[cellRef] == null ? '' : String(data[cellRef])).trim();
    if (!raw.startsWith('=')) { if (raw === '') return 0; const n = Number(raw.replace(/,/g, '')); return isNaN(n) ? raw : n; }
    seen = Object.assign({}, seen, { [cellRef]: 1 });
    try { return calc(raw.slice(1), data, seen); } catch (e) { return '#ERROR'; }
  }
  function rangeVals(a, b, data, seen) {
    const p = parseRef(a), q = parseRef(b); if (!p || !q) throw new Error('bad range');
    const out = [];
    for (let c = Math.min(p[0], q[0]); c <= Math.max(p[0], q[0]); c++)
      for (let r = Math.min(p[1], q[1]); r <= Math.max(p[1], q[1]); r++) out.push(evaluate(data, ref(c, r), seen));
    return out;
  }
  function calc(expr, data, seen) {
    // tokenize
    const toks = expr.toUpperCase().match(/\s*([A-J]\d{1,2}:[A-J]\d{1,2}|[A-J]\d{1,2}|\d+(\.\d+)?|SUM|AVERAGE|MIN|MAX|COUNT|[-+*/(),])\s*/g);
    if (!toks || toks.join('').replace(/\s/g, '') !== expr.toUpperCase().replace(/\s/g, '')) throw new Error('bad formula');
    let i = 0; const t = toks.map(x => x.trim()); const peek = () => t[i], next = () => t[i++];
    function num(v) { if (typeof v === 'number') return v; throw new Error('not a number'); }
    function primary() {
      const x = next();
      if (x === '(') { const v = sum(); if (next() !== ')') throw new Error(')'); return v; }
      if (x === '-') return -primary();
      if (/^\d/.test(x)) return +x;
      if (/^(SUM|AVERAGE|MIN|MAX|COUNT)$/.test(x)) {
        if (next() !== '(') throw new Error('(');
        let vals = [];
        while (peek() !== ')') {
          const a = next();
          if (a.includes(':')) { const [p, q] = a.split(':'); vals = vals.concat(rangeVals(p, q, data, seen)); }
          else { i--; vals.push(sum()); }
          if (peek() === ',') next();
          if (i > t.length) throw new Error('end');
        }
        next();
        const nums = vals.filter(v => typeof v === 'number');
        if (x === 'SUM') return nums.reduce((a, b) => a + b, 0);
        if (x === 'AVERAGE') return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
        if (x === 'MIN') return nums.length ? Math.min(...nums) : 0;
        if (x === 'MAX') return nums.length ? Math.max(...nums) : 0;
        return nums.length;
      }
      if (parseRef(x)) return num(evaluate(data, x, seen));
      throw new Error('bad token');
    }
    function prod() { let v = primary(); while (peek() === '*' || peek() === '/') { const o = next(), w = primary(); v = o === '*' ? v * w : v / w; } return v; }
    function sum() { let v = prod(); while (peek() === '+' || peek() === '-') { const o = next(), w = prod(); v = o === '+' ? v + w : v - w; } return v; }
    const v = sum(); if (i !== t.length) throw new Error('extra'); return Math.round(v * 1000) / 1000;
  }

  // ---------- Data Lab specs (directions, starting cells, which cells students fill, grader)
  const isFormula = v => /^=/.test(String(v || '').trim());
  const SPECS = {
    MediaBalancePlanner: {
      title: 'Media Balance Planner', cols: 8, rows: 9,
      widths: [150, 60, 60, 60, 60, 60, 80, 190],
      start: { A1: 'Activity', B1: 'Mon', C1: 'Tue', D1: 'Wed', E1: 'Thu', F1: 'Fri', G1: 'Total', H1: 'How it made me feel', A7: 'Weekly total', A9: 'My SMART goal' },
      locked: ['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'G1', 'H1', 'A7', 'A9'],
      directions: [
        'In A2–A5, list four ways you use media (for example: gaming, video calls, short videos, music).',
        'In B2–F5, type how many minutes you spend on each one, Monday to Friday. Estimate if you need to.',
        'In G2–G5, use a formula to total each row. Example for row 2: =SUM(B2:F2)',
        'In G7, use a formula to add up all four totals.',
        'In H2–H5, write one word for how each activity made you feel.',
        'In B9, write one SMART goal with a number and a time (example: No phone after 9 p.m. on school nights for two weeks).'
      ],
      grade(d) {
        const fb = []; let pts = 0;
        const rows = [2, 3, 4, 5];
        const acts = rows.filter(r => String(d['A' + r] || '').trim().length >= 3).length;
        pts += acts / 4 * 15; fb.push((acts === 4 ? '✓' : '✗') + ` Activities listed: ${acts} of 4`);
        let mins = 0; rows.forEach(r => 'BCDEF'.split('').forEach(c => { const v = Number(d[c + r]); if (String(d[c + r] || '').trim() !== '' && !isNaN(v) && v >= 0 && v <= 900) mins++; }));
        pts += mins / 20 * 20; fb.push((mins === 20 ? '✓' : '✗') + ` Minutes entered: ${mins} of 20`);
        let tot = 0; rows.forEach(r => { const want = 'BCDEF'.split('').reduce((a, c) => a + (Number(d[c + r]) || 0), 0); if (isFormula(d['G' + r]) && evaluate(d, 'G' + r) === want) tot++; });
        pts += tot / 4 * 25; fb.push((tot === 4 ? '✓' : '✗') + ` Row totals that use a correct formula: ${tot} of 4`);
        const grand = rows.reduce((a, r) => a + 'BCDEF'.split('').reduce((b, c) => b + (Number(d[c + r]) || 0), 0), 0);
        const gOk = isFormula(d.G7) && evaluate(d, 'G7') === grand;
        pts += gOk ? 15 : 0; fb.push((gOk ? '✓' : '✗') + ' Weekly total in G7 uses a formula and is correct');
        const feel = rows.filter(r => String(d['H' + r] || '').trim().length >= 3).length;
        pts += feel / 4 * 10; fb.push((feel === 4 ? '✓' : '✗') + ` Feelings written: ${feel} of 4`);
        const goal = String(d.B9 || '');
        const gGood = goal.split(/\s+/).length >= 6 && /\d|one|two|three|four|five|six|seven|ten/i.test(goal) && /(day|night|week|month|p\.?m|a\.?m|minute|hour|school)/i.test(goal);
        pts += gGood ? 15 : 0; fb.push((gGood ? '✓' : '✗') + ' SMART goal has a number and a time' + (gGood ? '' : ' (and at least 6 words)'));
        return { score: Math.round(pts), feedback: fb };
      }
    },
    CredibilityScorecard: {
      title: 'Source Credibility Scorecard', cols: 4, rows: 10,
      widths: [230, 90, 90, 90],
      intro: '<b>Source A:</b> A city newspaper article from this week, written by a named reporter. It quotes two scientists, links to the study, and the site has a corrections page. Two TV stations reported the same facts.<br><b>Source B:</b> A blog post with no author and no date. It cites no sources and ends with a link to buy vitamin gummies. No other outlet reports it.<br><b>Source C:</b> A press release from this month, signed by a named spokesperson, with a link to the board meeting notes. The organization\'s site has an About page and a corrections policy. No other outlet has reported it yet.',
      start: { A1: 'Credibility check (1 = yes, 0 = no)', B1: 'Source A', C1: 'Source B', D1: 'Source C', A2: 'Named author or spokesperson', A3: 'Recent date', A4: 'Cites sources or links evidence', A5: 'About page / corrections policy', A6: 'Other trusted outlets agree', A7: 'Total score', A9: 'Most credible source (A, B or C)', A10: 'Why? (one sentence)' },
      locked: ['A1', 'B1', 'C1', 'D1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A9', 'A10'],
      directions: [
        'Read the three sources above the grid.',
        'In B2–D6, type 1 if the source meets the check and 0 if it does not.',
        'In B7, C7 and D7, use a formula to total each source. Example: =SUM(B2:B6)',
        'In B9, type the letter of the most credible source.',
        'In B10, explain your choice in one full sentence.'
      ],
      key: { B: [1, 1, 1, 1, 1], C: [0, 0, 0, 0, 0], D: [1, 1, 1, 1, 0] },
      grade(d) {
        const fb = []; let pts = 0, right = 0;
        ['B', 'C', 'D'].forEach(c => this.key[c].forEach((k, i) => { if (String(d[c + (i + 2)] || '').trim() === String(k)) right++; }));
        pts += right / 15 * 50; fb.push((right === 15 ? '✓' : '✗') + ` Checks marked correctly: ${right} of 15`);
        let tot = 0; ['B', 'C', 'D'].forEach(c => { const want = [2, 3, 4, 5, 6].reduce((a, r) => a + (Number(d[c + r]) || 0), 0); if (isFormula(d[c + 7]) && evaluate(d, c + 7) === want) tot++; });
        pts += tot / 3 * 20; fb.push((tot === 3 ? '✓' : '✗') + ` Totals that use a correct formula: ${tot} of 3`);
        const pick = String(d.B9 || '').trim().toUpperCase().replace(/^SOURCE\s*/, '');
        pts += pick === 'A' ? 15 : 0; fb.push((pick === 'A' ? '✓' : '✗') + ' Most credible source chosen' + (pick === 'A' ? '' : ' (look at the totals)'));
        const why = String(d.B10 || '').trim();
        const wOk = why.split(/\s+/).length >= 8;
        pts += wOk ? 15 : 0; fb.push((wOk ? '✓' : '✗') + ' Explanation is a full sentence (8+ words)');
        return { score: Math.round(pts), feedback: fb };
      }
    }
  };

  // ---------- UI
  function open(doc, specId, data, onSave) {
    const spec = SPECS[specId]; if (!spec) throw new Error('Unknown Data Lab ' + specId);
    data = Object.assign({}, spec.start, data || {});
    const ov = doc.createElement('div');
    ov.id = 'minisheet';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', spec.title);
    ov.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,8,5,.85);overflow:auto;font:15px/1.45 "Segoe UI",Roboto,sans-serif;color:#1d1a16';
    const head = Array.from({ length: spec.cols }, (_, c) => `<th style="width:${spec.widths[c]}px;background:#e9e4da;border:1px solid #bbb;font-weight:600">${COLS[c]}</th>`).join('');
    let body = '';
    for (let r = 0; r < spec.rows; r++) {
      body += `<tr><th style="background:#e9e4da;border:1px solid #bbb;width:34px">${r + 1}</th>`;
      for (let c = 0; c < spec.cols; c++) {
        const k = ref(c, r), lock = spec.locked.includes(k);
        body += `<td style="border:1px solid #ccc;padding:0;${lock ? 'background:#f3f1ec;font-weight:600' : 'background:#fff'}"><input data-cell="${k}" aria-label="Cell ${k}" ${lock ? 'readonly tabindex="-1"' : ''} style="width:100%;border:0;padding:6px;font:inherit;background:transparent;${lock ? 'font-weight:600' : ''}"></td>`;
      }
      body += '</tr>';
    }
    ov.innerHTML = `<div style="max-width:1000px;margin:24px auto;background:#fffdf8;border-radius:12px;padding:20px 22px;box-shadow:0 10px 40px rgba(0,0,0,.5)">
      <div style="display:flex;align-items:center;gap:10px"><h2 style="margin:0;flex:1;font-family:Georgia,serif">📊 ${spec.title}</h2>
      <span id="msSaved" style="color:#5b6b3a;font-size:13px"></span><button id="msClose" style="font:inherit;padding:8px 16px;border-radius:8px;border:0;background:#7a3e12;color:#fff;cursor:pointer">Save &amp; close</button></div>
      ${spec.intro ? `<p style="background:#f6f1e6;border-radius:8px;padding:10px 12px">${spec.intro}</p>` : ''}
      <ol style="margin:10px 0 12px 20px;padding:0">${spec.directions.map(x => `<li>${x}</li>`).join('')}</ol>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><b id="msRef" style="min-width:34px">A1</b><input id="msBar" aria-label="Formula bar" style="flex:1;font:inherit;padding:6px;border:1px solid #bbb;border-radius:6px"></div>
      <div style="overflow:auto"><table style="border-collapse:collapse;table-layout:fixed"><thead><tr><th style="width:34px;background:#e9e4da;border:1px solid #bbb"></th>${head}</tr></thead><tbody>${body}</tbody></table></div>
      <p style="color:#6b5d4f;font-size:13px">Tip: start a formula with = . Click a cell to see its formula in the bar above. Your work saves automatically.</p></div>`;
    doc.body.appendChild(ov);
    const inputs = Array.from(ov.querySelectorAll('[data-cell]'));
    let active = null, timer = null;
    const show = () => inputs.forEach(inp => { if (inp === active) return; const k = inp.dataset.cell, raw = data[k] == null ? '' : String(data[k]); const v = isFormula(raw) ? evaluate(data, k) : raw; inp.value = typeof v === 'number' ? String(v) : v; inp.style.color = v === '#ERROR' ? '#b3261e' : ''; });
    const saveSoon = () => { clearTimeout(timer); timer = setTimeout(() => { onSave && onSave(data); ov.querySelector('#msSaved').textContent = 'Saved ✓'; }, 500); };
    const bar = ov.querySelector('#msBar');
    inputs.forEach(inp => {
      inp.addEventListener('focus', () => { active = inp; inp.value = data[inp.dataset.cell] == null ? '' : data[inp.dataset.cell]; bar.value = inp.value; ov.querySelector('#msRef').textContent = inp.dataset.cell; });
      inp.addEventListener('input', () => { data[inp.dataset.cell] = inp.value; bar.value = inp.value; ov.querySelector('#msSaved').textContent = ''; saveSoon(); });
      inp.addEventListener('blur', () => { active = null; show(); });
      inp.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); const [c, r] = parseRef(inp.dataset.cell); const n = ov.querySelector(`[data-cell="${ref(c, r + 1)}"]`); (n || inp).focus(); }
        e.stopPropagation(); // keep game hotkeys from firing while typing
      });
      inp.addEventListener('keyup', e => e.stopPropagation()); inp.addEventListener('keypress', e => e.stopPropagation());
    });
    bar.addEventListener('input', () => { const k = ov.querySelector('#msRef').textContent; if (spec.locked.includes(k)) return; data[k] = bar.value; saveSoon(); show(); });
    bar.addEventListener('keydown', e => e.stopPropagation());
    ov.querySelector('#msClose').onclick = () => { clearTimeout(timer); onSave && onSave(data); ov.remove(); };
    show();
    return ov;
  }
  function grade(specId, data) { const spec = SPECS[specId]; return spec.grade(Object.assign({}, spec.start, data || {})); }

  window.MiniSheet = { open, grade, evaluate, SPECS };
})();
