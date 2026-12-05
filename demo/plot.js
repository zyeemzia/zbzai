/* ZyeemZia graphs: draws ```plot, ```bar and ```plot3d blocks in answers as SVG.
   Safe by design: expressions go through a small maths parser that only knows numbers,
   x, y, t, pi, e and the Math functions listed below; nothing else is ever run.
   Shared by ZyeemZia AI, ZBZAI and BDMAI (copied into their web folders).
     ```plot                 ```bar                       ```plot3d
     y = sin(x)              title: Runs per over         z = sin(x)*cos(y)
     y = x^2/4               Over 1: 6                    x: -3 to 3
     x: -6.3 to 6.3          Over 2: 11                   y: -3 to 3
     points: (0,0) (2,1)     ```                          ```
   Copyright © ZyeemZia */
(function () {
  'use strict';
  const FN = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
    exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, floor: Math.floor,
    ceil: Math.ceil, round: Math.round, sign: Math.sign, min: Math.min, max: Math.max, pow: Math.pow,
    sec: v => 1 / Math.cos(v), csc: v => 1 / Math.sin(v), cot: v => 1 / Math.tan(v)
  };
  const CONST = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* Compile "2x^2 + sin(x)" into a function of the given variables, or throw. */
  function compile(src, vars) {
    const s = String(src).replace(/\*\*/g, '^').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/−/g, '-').trim();
    const toks = [];
    for (let i = 0; i < s.length;) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
      if (num) { toks.push({ k: 'n', v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const id = s.slice(i).match(/^[a-z][a-z0-9]*/i);
      if (id) { toks.push({ k: 'id', v: id[0].toLowerCase() }); i += id[0].length; continue; }
      if ('+-*/^(),'.includes(c)) { toks.push({ k: c }); i++; continue; }
      throw new Error('unknown symbol ' + c);
    }
    let p = 0;
    const peek = () => toks[p], take = k => { if (toks[p] && toks[p].k === k) return toks[p++]; return null; };
    const startsValue = t => t && (t.k === 'n' || t.k === 'id' || t.k === '(');
    function expr() { let a = term(); for (;;) { if (take('+')) { const b = term(), l = a; a = v => l(v) + b(v); } else if (take('-')) { const b = term(), l = a; a = v => l(v) - b(v); } else return a; } }
    function term() {
      let a = unary();
      for (;;) {
        if (take('*')) { const b = unary(), l = a; a = v => l(v) * b(v); }
        else if (take('/')) { const b = unary(), l = a; a = v => l(v) / b(v); }
        else if (startsValue(peek())) { const b = unary(), l = a; a = v => l(v) * b(v); }   /* 2x, 3sin(x), (x+1)(x-1) */
        else return a;
      }
    }
    function unary() { if (take('-')) { const a = unary(); return v => -a(v); } if (take('+')) return unary(); return power(); }
    function power() { const base = atom(); if (take('^')) { const ex = unary(); return v => Math.pow(base(v), ex(v)); } return base; }
    function atom() {
      const t = toks[p++];
      if (!t) throw new Error('expression ends early');
      if (t.k === 'n') return () => t.v;
      if (t.k === '(') { const a = expr(); if (!take(')')) throw new Error('missing )'); return a; }
      if (t.k === 'id') {
        if (vars.includes(t.v)) return v => v[t.v];
        if (Object.hasOwn(CONST, t.v)) return () => CONST[t.v];
        if (Object.hasOwn(FN, t.v)) {
          const f = FN[t.v];
          if (take('(')) { const args = [expr()]; while (take(',')) args.push(expr()); if (!take(')')) throw new Error('missing )'); return v => f(...args.map(a => a(v))); }
          const a = power(); return v => f(a(v));                                                   /* sin x */
        }
        throw new Error('unknown name ' + t.v);
      }
      throw new Error('unexpected ' + t.k);
    }
    const f = expr();
    if (p < toks.length) throw new Error('could not read the whole expression');
    return f;
  }

  const range = (line, a, b) => { const m = line && line.match(/(-?2pi|-?pi|-?[\d.]+(?:e-?\d+)?)\s*(?:to|\.\.|,|–|—)\s*(-?2pi|-?pi|-?[\d.]+(?:e-?\d+)?)/i); if (!m) return [a, b]; const v = x => { x = x.toLowerCase(); const neg = x.startsWith('-'); x = x.replace('-', ''); const n = x === 'pi' ? Math.PI : x === '2pi' ? 2 * Math.PI : parseFloat(x); return neg ? -n : n; }; const r = [v(m[1]), v(m[2])]; return r[0] < r[1] && isFinite(r[0]) && isFinite(r[1]) ? r : [a, b]; };
  const nice = (lo, hi, n = 6) => { const span = hi - lo || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => span / k <= n + 1) || mag * 10; const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10)); return out; };
  const fmt = v => Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v) ? v.toExponential(1) : +v.toPrecision(4) + '';
  const COLORS = ['#7c5cff', '#16a3b8', '#e0962b', '#e0486c', '#2fa36b', '#5b7cfa'];
  const wrap = (svg, title, note) => `<figure class="zz-plot">${title ? `<figcaption>${esc(title)}</figcaption>` : ''}${svg}${note ? `<p class="zz-plot-note">${esc(note)}</p>` : ''}</figure>`;
  const fail = msg => `<p class="zz-plot-note">Graph not drawn: ${esc(msg)}.</p>`;

  function plot2d(code) {
    const lines = code.split('\n').map(l => l.trim()).filter(Boolean);
    let title = '', xr = [-10, 10], yr = null, curves = [], pts = [], errors = [];
    for (const l of lines) {
      let m;
      if ((m = l.match(/^title\s*:\s*(.+)$/i))) title = m[1];
      else if (/^x\s*(:|range|from)/i.test(l) && !/^x\s*=/.test(l)) xr = range(l, -10, 10);
      else if (/^y\s*(:|range|from)/i.test(l) && !/^y\s*=/.test(l)) yr = range(l, -10, 10);
      else if ((m = l.match(/^points?\s*:\s*(.+)$/i))) for (const q of m[1].matchAll(/\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)/g)) pts.push([+q[1], +q[2]]);
      else if ((m = l.match(/^(?:y|f\(x\)|[a-z]\(x\))\s*=\s*(.+)$/i)) || (m = l.match(/^([^:=]*x[^:=]*)$/i))) {
        try { const f = compile(m[1], ['x']); curves.push({ label: l.replace(/\s+/g, ' ').slice(0, 40), f }); } catch (e) { errors.push(l + ' (' + e.message + ')'); }
      }
    }
    if (!curves.length && !pts.length) return fail(errors[0] || 'no y = … line or points found');
    const W = 640, H = 400, P = { l: 52, r: 16, t: 16, b: 40 }, N = 600;
    const series = curves.map(c => { const s = []; for (let i = 0; i <= N; i++) { const x = xr[0] + (xr[1] - xr[0]) * i / N; let y; try { y = c.f({ x }); } catch { y = NaN; } s.push([x, isFinite(y) ? y : NaN]); } return s; });
    if (!yr) {
      const ys = [...series.flat().map(p => p[1]), ...pts.map(p => p[1])].filter(isFinite).sort((a, b) => a - b);
      const lo = ys[Math.floor(ys.length * 0.02)] ?? -1, hi = ys[Math.ceil(ys.length * 0.98) - 1] ?? 1;
      const pad = (hi - lo || 2) * 0.08; yr = [lo - pad, hi + pad];
    }
    const X = x => P.l + (x - xr[0]) / (xr[1] - xr[0]) * (W - P.l - P.r), Y = y => H - P.b - (y - yr[0]) / (yr[1] - yr[0]) * (H - P.t - P.b);
    let g = '';
    for (const v of nice(xr[0], xr[1])) g += `<line x1="${X(v)}" y1="${P.t}" x2="${X(v)}" y2="${H - P.b}" class="g"/><text x="${X(v)}" y="${H - P.b + 16}" text-anchor="middle">${fmt(v)}</text>`;
    for (const v of nice(yr[0], yr[1])) g += `<line x1="${P.l}" y1="${Y(v)}" x2="${W - P.r}" y2="${Y(v)}" class="g"/><text x="${P.l - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    if (xr[0] < 0 && xr[1] > 0) g += `<line x1="${X(0)}" y1="${P.t}" x2="${X(0)}" y2="${H - P.b}" class="ax"/>`;
    if (yr[0] < 0 && yr[1] > 0) g += `<line x1="${P.l}" y1="${Y(0)}" x2="${W - P.r}" y2="${Y(0)}" class="ax"/>`;
    series.forEach((s, k) => {
      let d = '', pen = false;
      for (const [x, y] of s) {
        if (!isFinite(y) || y < yr[0] - (yr[1] - yr[0]) * 2 || y > yr[1] + (yr[1] - yr[0]) * 2) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(Math.max(Math.min(y, yr[1] + (yr[1] - yr[0])), yr[0] - (yr[1] - yr[0]))).toFixed(1); pen = true;
      }
      g += `<path d="${d}" fill="none" stroke="${COLORS[k % COLORS.length]}" stroke-width="2.2" clip-path="url(#zzc)"/>`;
    });
    for (const [x, y] of pts) g += `<circle cx="${X(x)}" cy="${Y(y)}" r="4" fill="${COLORS[curves.length % COLORS.length]}"/>`;
    const legend = curves.map((c, k) => `<span><i style="background:${COLORS[k % COLORS.length]}"></i>${esc(c.label)}</span>`).join('');
    const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title || curves.map(c => c.label).join(', ') || 'points')}"><defs><clipPath id="zzc"><rect x="${P.l}" y="${P.t}" width="${W - P.l - P.r}" height="${H - P.t - P.b}"/></clipPath></defs>${g}</svg>${legend ? `<div class="zz-plot-legend">${legend}</div>` : ''}`;
    return wrap(svg, title, errors.length ? 'Skipped: ' + errors.join('; ') : '');
  }

  function bars(code) {
    const lines = code.split('\n').map(l => l.trim()).filter(Boolean);
    let title = '';
    const data = [];
    for (const l of lines) {
      let m;
      if ((m = l.match(/^title\s*:\s*(.+)$/i))) title = m[1];
      else if ((m = l.match(/^(.+?)\s*[:=|,]\s*(-?[\d,.]+)\s*%?\s*$/))) data.push([m[1].replace(/^[-*•]\s*/, ''), parseFloat(m[2].replace(/,/g, ''))]);
    }
    if (!data.length) return fail('no "label: number" lines found');
    const W = 640, rowH = 30, P = { l: 150, r: 70, t: 10 }, H = P.t * 2 + data.length * rowH;
    const max = Math.max(...data.map(d => Math.abs(d[1]))) || 1;
    let g = '';
    data.forEach(([label, v], i) => {
      const w = Math.abs(v) / max * (W - P.l - P.r), y = P.t + i * rowH;
      g += `<text x="${P.l - 8}" y="${y + 19}" text-anchor="end">${esc(label.slice(0, 22))}</text><rect x="${P.l}" y="${y + 5}" width="${w.toFixed(1)}" height="${rowH - 10}" rx="4" fill="${v < 0 ? COLORS[3] : COLORS[i % 2 ? 1 : 0]}"/><text x="${P.l + w + 6}" y="${y + 19}">${fmt(v)}</text>`;
    });
    return wrap(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title || 'bar chart')}">${g}</svg>`, title);
  }

  function plot3d(code) {
    const lines = code.split('\n').map(l => l.trim()).filter(Boolean);
    let title = '', xr = [-3, 3], yr = [-3, 3], f = null, err = '';
    for (const l of lines) {
      let m;
      if ((m = l.match(/^title\s*:\s*(.+)$/i))) title = m[1];
      else if (/^x\s*(:|range|from)/i.test(l)) xr = range(l, -3, 3);
      else if (/^y\s*(:|range|from)/i.test(l)) yr = range(l, -3, 3);
      else if ((m = l.match(/^(?:z|f\(x,\s*y\))\s*=\s*(.+)$/i))) { try { f = compile(m[1], ['x', 'y']); title = title || l; } catch (e) { err = e.message; } }
    }
    if (!f) return fail(err || 'no z = … line found');
    const n = 28, grid = [];
    let zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i <= n; i++) { grid.push([]); for (let j = 0; j <= n; j++) { const x = xr[0] + (xr[1] - xr[0]) * i / n, y = yr[0] + (yr[1] - yr[0]) * j / n; let z; try { z = f({ x, y }); } catch { z = NaN; } if (!isFinite(z)) z = NaN; else { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); } grid[i].push([x, y, z]); } }
    if (!isFinite(zmin)) return fail('the surface has no real values in this range');
    const W = 640, H = 440, a = Math.PI / 6, sx = 220, sz = 150;
    const proj = (x, y, z) => { const u = (x - xr[0]) / (xr[1] - xr[0]) - 0.5, v = (y - yr[0]) / (yr[1] - yr[0]) - 0.5, w = zmax > zmin ? (z - zmin) / (zmax - zmin) - 0.5 : 0; return [W / 2 + (u - v) * Math.cos(a) * sx * 1.6, H / 2 + (u + v) * Math.sin(a) * sx * 1.6 - w * sz * 1.6]; };
    const quads = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const c = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
      if (c.some(p => !isFinite(p[2]))) continue;
      const zm = c.reduce((s, p) => s + p[2], 0) / 4, depth = c.reduce((s, p) => s + (p[0] - xr[0]) / (xr[1] - xr[0]) + (p[1] - yr[0]) / (yr[1] - yr[0]), 0);
      quads.push({ c, zm, depth });
    }
    quads.sort((p, q) => q.depth - p.depth);
    let g = '';
    /* Fit the whole surface inside the frame, whatever its shape. */
    const all = quads.flatMap(q => q.c.map(p => proj(...p)));
    const bx = [Math.min(...all.map(p => p[0])), Math.max(...all.map(p => p[0]))], by = [Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[1]))];
    const k = Math.min((W - 30) / (bx[1] - bx[0] || 1), (H - 30) / (by[1] - by[0] || 1));
    const fit = ([x, y]) => [15 + (x - bx[0]) * k + ((W - 30) - (bx[1] - bx[0]) * k) / 2, 15 + (y - by[0]) * k + ((H - 30) - (by[1] - by[0]) * k) / 2];
    for (const q of quads) {
      const t = zmax > zmin ? (q.zm - zmin) / (zmax - zmin) : 0.5, hue = 260 - t * 220;
      g += `<path d="M${q.c.map(p => fit(proj(...p)).map(v => v.toFixed(1)).join(' ')).join('L')}Z" fill="hsl(${hue.toFixed(0)} 70% 58%)" stroke="rgba(0,0,0,.25)" stroke-width=".5"/>`;
    }
    const note = `x ${fmt(xr[0])} to ${fmt(xr[1])}, y ${fmt(yr[0])} to ${fmt(yr[1])}, z ${fmt(zmin)} (blue, low) to ${fmt(zmax)} (orange, high)`;
    return wrap(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg>`, title, note);
  }

  function html(lang, code) {
    lang = String(lang || '').toLowerCase();
    try {
      if (lang === 'plot3d' || lang === 'surface') return plot3d(code);
      if (lang === 'bar' || lang === 'chart') return bars(code);
      return plot2d(code);
    } catch (e) { return fail(e.message || 'error'); }
  }
  const LANGS = new Set(['plot', 'graph', 'plot3d', 'surface', 'bar', 'chart']);
  window.ZZPlot = { html, handles: lang => LANGS.has(String(lang || '').toLowerCase()), compile };
})();
