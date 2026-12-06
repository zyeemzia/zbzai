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


  /* ---------- sports layouts (```field blocks): official sizes, drawn to scale ---------- */
  const DEG = Math.PI / 180;
  const SPORTS = {
    football: { re: /football|soccer|futsal/, title: 'Football pitch (FIFA recommended 105 × 68 m)', ground: '#2e7d32',
      note: 'Pitch 90–120 m × 45–90 m (internationals 100–110 × 64–75 m). Goal 7.32 × 2.44 m. Penalty area 16.5 m deep, 40.32 m wide; goal area 5.5 m; penalty mark 11 m; centre circle and penalty arc 9.15 m; corner arc 1 m.',
      draw(g) {
        g.r(0, 0, 105, 68); g.l(52.5, 0, 52.5, 68); g.c(52.5, 34, 9.15); g.d(52.5, 34);
        for (const [x, s] of [[0, 1], [105, -1]]) {
          g.r(s > 0 ? 0 : 105 - 16.5, 34 - 20.16, 16.5, 40.32); g.r(s > 0 ? 0 : 105 - 5.5, 34 - 9.16, 5.5, 18.32);
          g.d(x + s * 11, 34); g.a(x + s * 11, 34, 9.15, s > 0 ? -53.13 : 126.87, s > 0 ? 53.13 : 233.13);
          g.r(s > 0 ? -2 : 105, 34 - 3.66, 2, 7.32, { fill: 'rgba(255,255,255,.25)' });
        }
        g.a(0, 0, 1, 0, 90); g.a(105, 0, 1, 90, 180); g.a(105, 68, 1, 180, 270); g.a(0, 68, 1, 270, 360);
        g.m(0, 68, 105, 68, '105 m', 5); g.m(105, 68, 105, 0, '68 m', 5);
        g.m(0, 13.84, 16.5, 13.84, '16.5 m', 0); g.t(11, 31.5, '11 m'); g.t(52.5, 23.5, 'r 9.15 m');
        return [-4, -3, 113, 76];
      } },
    cricketpitch: { re: /cricket\s*(pitch|wicket|crease)|pitch\s*(of\s*)?cricket|crease/, title: 'Cricket pitch and creases', ground: '#5d7f3a',
      note: '22 yards (20.12 m) between the stumps; pitch 10 ft (3.05 m) wide. Popping crease 4 ft (1.22 m) in front of the bowling crease; return creases 4 ft 4 in (1.32 m) either side of the middle stump. Stumps 28 in (71.1 cm) high, wicket 9 in (22.86 cm) wide.',
      draw(g) {
        g.r(0, 0, 22.56, 3.05, { fill: '#c9b27c' });
        for (const [bx, px] of [[1.22, 2.44], [21.34, 20.12]]) {
          g.l(bx, 1.525 - 1.32, bx, 1.525 + 1.32); g.l(px, 1.525 - 1.83, px, 1.525 + 1.83);
          for (const dy of [-0.1143, 0, 0.1143]) g.d(bx, 1.525 + dy, { dark: 1 });
        }
        for (const y of [1.525 - 1.32, 1.525 + 1.32]) { g.l(0, y, 2.44, y); g.l(20.12, y, 22.56, y); }
        g.m(1.22, 3.05, 21.34, 3.05, '20.12 m (22 yd) stump to stump', 1.6); g.m(22.56, 0, 22.56, 3.05, '3.05 m', -0.9);
        g.m(1.22, -0.35, 2.44, -0.35, '1.22 m', 0); g.t(1.22, -1.4, 'bowling crease', { small: 1 }); g.t(2.9, -1.4, 'popping crease', { small: 1, a: 'start' });
        return [-0.6, -2.3, 24.2, 5.6];
      } },
    cricket: { re: /cricket/, title: 'Cricket field (men\'s international limits)', ground: '#2e7d32',
      note: 'Boundary at least 65 yd (59.43 m) and at most 90 yd (82.29 m) from the centre of the pitch (drawn at 70 m). Fielding circle 30 yd (27.43 m) from each middle stump. Pitch 22 yd (20.12 m) between the stumps, 3.05 m wide.',
      draw(g) {
        g.c(75, 75, 70); g.c(75, 75, 82.29, { dash: 1 }); g.c(75, 75, 59.43, { dash: 1 });
        g.a(75, 64.94, 27.43, 180, 360); g.a(75, 85.06, 27.43, 0, 180); g.l(47.57, 64.94, 47.57, 85.06); g.l(102.43, 64.94, 102.43, 85.06);
        g.r(73.475, 63.72, 3.05, 22.56, { fill: '#c9b27c' });
        g.m(75, 75, 145, 75, 'boundary 59.4–82.3 m', 0); g.t(75, 33, '30-yard circle (27.43 m)'); g.t(75, 2, 'outer dashed: 90 yd max · inner dashed: 65 yd min', { small: 1 });
        return [-9, -9, 159, 159];
      } },
    hockey: { re: /hockey/, title: 'Field hockey pitch (91.4 × 55 m)', ground: '#1f6fb2',
      note: '91.4 × 55 m (100 × 60 yd). Goal 3.66 m wide, 2.14 m high. Shooting circle 14.63 m (16 yd) from the goal posts; penalty spot 6.4 m; 23 m lines.',
      draw(g) {
        g.r(0, 0, 91.4, 55); g.l(45.7, 0, 45.7, 55); g.l(22.9, 0, 22.9, 55); g.l(68.5, 0, 68.5, 55);
        g.a(0, 25.67, 14.63, 270, 360); g.a(0, 29.33, 14.63, 0, 90); g.l(14.63, 25.67, 14.63, 29.33); g.d(6.4, 27.5);
        g.a(91.4, 25.67, 14.63, 180, 270); g.a(91.4, 29.33, 14.63, 90, 180); g.l(76.77, 25.67, 76.77, 29.33); g.d(85, 27.5);
        g.r(-1.2, 25.67, 1.2, 3.66, { fill: 'rgba(255,255,255,.25)' }); g.r(91.4, 25.67, 1.2, 3.66, { fill: 'rgba(255,255,255,.25)' });
        g.m(0, 55, 91.4, 55, '91.4 m', 4); g.m(91.4, 55, 91.4, 0, '55 m', 4); g.t(22.9, -1.2, '23 m line', { small: 1 }); g.t(14, 10, 'circle 14.63 m', { small: 1 });
        return [-3, -3, 95, 62];
      } },
    rugby: { re: /rugby/, title: 'Rugby union pitch (maximum size)', ground: '#2e7d32',
      note: 'Up to 100 m between the try lines and up to 70 m wide; in-goal 6–22 m deep (drawn 10 m). Posts 5.6 m apart, crossbar 3 m high. Lines at 22 m and 10 m from halfway.',
      draw(g) {
        g.r(0, 0, 120, 70); g.l(10, 0, 10, 70); g.l(110, 0, 110, 70); g.l(60, 0, 60, 70); g.l(32, 0, 32, 70); g.l(88, 0, 88, 70);
        g.l(50, 0, 50, 70, { dash: 1 }); g.l(70, 0, 70, 70, { dash: 1 }); g.l(0, 5, 120, 5, { dash: 1 }); g.l(0, 65, 120, 65, { dash: 1 }); g.l(0, 15, 120, 15, { dash: 1 }); g.l(0, 55, 120, 55, { dash: 1 });
        for (const x of [10, 110]) { g.d(x, 32.2); g.d(x, 37.8); }
        g.m(10, 70, 110, 70, 'up to 100 m, try line to try line', 5); g.m(120, 70, 120, 0, 'up to 70 m', 5); g.t(5, -1.5, 'in-goal', { small: 1 }); g.t(32, -1.5, '22 m', { small: 1 }); g.t(60, -1.5, 'halfway', { small: 1 });
        return [-3, -4, 124, 78];
      } },
    tennis: { re: /^(?!.*(table|ping)).*tennis/, title: 'Tennis court (23.77 × 10.97 m)', ground: '#3a6ea5',
      note: '23.77 m (78 ft) long; 8.23 m (27 ft) wide for singles, 10.97 m (36 ft) for doubles. Service line 6.40 m (21 ft) from the net. Net 0.914 m high at the centre, 1.07 m at the posts.',
      draw(g) {
        g.r(0, 0, 23.77, 10.97); g.l(0, 1.37, 23.77, 1.37); g.l(0, 9.6, 23.77, 9.6);
        g.l(5.485, 1.37, 5.485, 9.6); g.l(18.285, 1.37, 18.285, 9.6); g.l(5.485, 5.485, 18.285, 5.485);
        g.l(0, 5.485, 0.2, 5.485); g.l(23.57, 5.485, 23.77, 5.485); g.l(11.885, -0.914, 11.885, 11.884, { w: 3 });
        g.m(0, 10.97, 23.77, 10.97, '23.77 m', 1.6); g.m(23.77, 10.97, 23.77, 0, '10.97 m doubles', 1.6); g.m(0, 1.37, 0, 9.6, '8.23 m singles', 1.4);
        g.m(5.485, 3, 11.885, 3, '6.40 m', 0); g.t(11.885, -1.4, 'net 0.914 m centre / 1.07 m posts', { small: 1 });
        return [-2.6, -2.4, 26.4, 14];
      } },
    badminton: { re: /badminton|shuttle/, title: 'Badminton court (13.4 × 6.1 m)', ground: '#2a7a5a',
      note: '13.4 m long; 6.1 m wide for doubles, 5.18 m for singles. Short service line 1.98 m from the net; doubles long service line 0.76 m inside the back line. Net 1.55 m at the posts, 1.524 m at the centre.',
      draw(g) {
        g.r(0, 0, 13.4, 6.1); g.l(0, 0.46, 13.4, 0.46); g.l(0, 5.64, 13.4, 5.64); g.l(6.7, -0.3, 6.7, 6.4, { w: 3 });
        g.l(4.72, 0, 4.72, 6.1); g.l(8.68, 0, 8.68, 6.1); g.l(0.76, 0, 0.76, 6.1); g.l(12.64, 0, 12.64, 6.1);
        g.l(0, 3.05, 4.72, 3.05); g.l(8.68, 3.05, 13.4, 3.05);
        g.m(0, 6.1, 13.4, 6.1, '13.4 m', 0.9); g.m(13.4, 6.1, 13.4, 0, '6.1 m doubles', 0.9); g.m(4.72, 1.5, 6.7, 1.5, '1.98 m', 0); g.t(6.7, -0.75, 'net', { small: 1 });
        return [-1, -1.3, 15, 7.9];
      } },
    tabletennis: { re: /table\s*tennis|ping\s*pong/, title: 'Table tennis table (2.74 × 1.525 m)', ground: '#1d4f8a',
      note: 'Table 2.74 m × 1.525 m, 76 cm high. Net 15.25 cm high. Ball 40 mm, 2.7 g. Games to 11 points, win by 2.',
      draw(g) {
        g.r(0, 0, 2.74, 1.525, { fill: '#0f5a9e' }); g.l(0, 0.7625, 2.74, 0.7625, { thin: 1 }); g.l(1.37, -0.15, 1.37, 1.675, { w: 3 });
        g.m(0, 1.525, 2.74, 1.525, '2.74 m', 0.22); g.m(2.74, 1.525, 2.74, 0, '1.525 m', 0.22); g.t(1.37, -0.25, 'net 15.25 cm high · table 76 cm high', { small: 1 });
        return [-0.2, -0.38, 3.2, 1.95];
      } },
    squash: { re: /squash/, title: 'Squash court floor (9.75 × 6.4 m)', ground: '#b8864b',
      note: '9.75 m long, 6.4 m wide. Short line 5.49 m from the front wall; service boxes 1.6 m square. Front-wall out line 4.57 m high, service line 1.78 m, tin 0.48 m.',
      draw(g) {
        g.r(0, 0, 9.75, 6.4, { red: 1 }); g.l(5.49, 0, 5.49, 6.4, { red: 1 }); g.l(5.49, 3.2, 9.75, 3.2, { red: 1 });
        g.r(5.49, 0, 1.6, 1.6, { red: 1 }); g.r(5.49, 4.8, 1.6, 1.6, { red: 1 }); g.l(0, -0.15, 0, 6.55, { w: 4 });
        g.m(0, 6.4, 9.75, 6.4, '9.75 m', 0.6); g.m(9.75, 6.4, 9.75, 0, '6.4 m', 0.6); g.m(0, 2.4, 5.49, 2.4, '5.49 m to the short line', 0); g.t(-0.2, 3.2, 'front wall', { small: 1, a: 'end' });
        return [-1.7, -0.6, 11, 7.4];
      } },
    basketball: { re: /basket\s*ball|nba|fiba/, title: 'Basketball court (FIBA 28 × 15 m)', ground: '#c98a4b',
      note: 'FIBA 28 × 15 m (NBA 94 × 50 ft). Ring 3.05 m high, 1.575 m in from the end line. Three-point line 6.75 m (6.6 m in the corners); key 4.9 m wide; free-throw line 5.8 m from the end line; centre circle radius 1.8 m.',
      draw(g) {
        g.r(0, 0, 28, 15); g.l(14, 0, 14, 15); g.c(14, 7.5, 1.8);
        for (const [h, s] of [[1.575, 1], [26.425, -1]]) {
          const e = s > 0 ? 0 : 28; g.r(s > 0 ? 0 : 22.2, 5.05, 5.8, 4.9); g.c(e + s * 5.8, 7.5, 1.8);
          g.l(e, 0.9, e + s * 2.99, 0.9); g.l(e, 14.1, e + s * 2.99, 14.1);
          g.a(h, 7.5, 6.75, s > 0 ? -77.9 : 102.1, s > 0 ? 77.9 : 257.9); g.a(h, 7.5, 1.25, s > 0 ? -90 : 90, s > 0 ? 90 : 270);
          g.c(h, 7.5, 0.225, { thin: 1 }); g.l(e + s * 1.2, 6.6, e + s * 1.2, 8.4, { w: 3 });
        }
        g.m(0, 15, 28, 15, '28 m', 1.4); g.m(28, 15, 28, 0, '15 m', 1.4); g.m(1.575, 7.5, 8.325, 7.5, '6.75 m', 0); g.t(5.8, 4.4, 'free-throw line 5.8 m', { small: 1 });
        return [-1.2, -1.2, 30.4, 17.6];
      } },
    volleyball: { re: /volley/, title: 'Volleyball court (18 × 9 m)', ground: '#d9822b',
      note: '18 × 9 m with a free zone of at least 3 m (dashed). Attack lines 3 m from the net. Net 2.43 m high for men, 2.24 m for women. Beach volleyball: 16 × 8 m.',
      draw(g) {
        g.r(-3, -3, 24, 15, { dash: 1 }); g.r(0, 0, 18, 9); g.l(9, -0.6, 9, 9.6, { w: 3 }); g.l(6, 0, 6, 9); g.l(12, 0, 12, 9);
        g.m(0, 9, 18, 9, '18 m', 1.4); g.m(18, 9, 18, 0, '9 m', 1.4); g.m(6, 2, 9, 2, '3 m', 0); g.t(9, -1, 'net 2.43 m (men) / 2.24 m (women)', { small: 1 });
        return [-4, -4, 22, 13.5];
      } },
    kabaddi: { re: /kabaddi|kabadi/, title: 'Kabaddi court (men, 13 × 10 m)', ground: '#a8743f',
      note: 'Men 13 × 10 m including 1 m lobbies on each side (women 12 × 8 m). Baulk line 3.75 m and bonus line 4.75 m from the mid line. Seven players on court; two halves of 20 minutes.',
      draw(g) {
        g.r(0, 0, 13, 10); g.l(0, 1, 13, 1); g.l(0, 9, 13, 9); g.l(6.5, 0, 6.5, 10, { w: 3 });
        g.l(2.75, 1, 2.75, 9); g.l(10.25, 1, 10.25, 9); g.l(1.75, 1, 1.75, 9, { dash: 1 }); g.l(11.25, 1, 11.25, 9, { dash: 1 });
        g.m(0, 10, 13, 10, '13 m', 0.9); g.m(13, 10, 13, 0, '10 m', 0.9); g.m(2.75, 5, 6.5, 5, '3.75 m baulk', 0); g.t(1.75, 0.6, 'bonus', { small: 1 }); g.t(6.5, -0.4, 'mid line', { small: 1 }); g.t(12, 0.6, 'lobby 1 m', { small: 1 });
        return [-0.8, -1, 14.6, 11.6];
      } },
    netball: { re: /netball/, title: 'Netball court (30.5 × 15.25 m)', ground: '#2f6d8f',
      note: '30.5 × 15.25 m in three equal thirds. Goal circle radius 4.9 m; centre circle 0.9 m across; goal ring 3.05 m high.',
      draw(g) {
        g.r(0, 0, 30.5, 15.25); g.l(10.167, 0, 10.167, 15.25); g.l(20.333, 0, 20.333, 15.25); g.c(15.25, 7.625, 0.45);
        g.a(0, 7.625, 4.9, -90, 90); g.a(30.5, 7.625, 4.9, 90, 270); g.d(0.15, 7.625); g.d(30.35, 7.625);
        g.m(0, 15.25, 30.5, 15.25, '30.5 m', 1.5); g.m(30.5, 15.25, 30.5, 0, '15.25 m', 1.5); g.t(2.5, 6.6, 'r 4.9 m', { small: 1 });
        return [-1.2, -1.2, 32.6, 18.2];
      } },
    athletics: { re: /athlet|running\s*track|track\b|400\s*m/, title: 'Standard 400 m athletics track', ground: '#2e7d32',
      note: '400 m in lane 1 (measured 0.30 m out from the kerb). Straights 84.39 m; bend radius 36.5 m to the kerb; nine lanes of 1.22 m.',
      draw(g) {
        const c1 = 47.48, c2 = 47.48 + 84.39, cy = 47.48;
        g.r(0, 0, 179.35, 94.96, { none: 1, fill: '#b5513a' });
        for (let i = 0; i <= 9; i++) { const r = 36.5 + i * 1.22; g.l(c1, cy - r, c2, cy - r, { thin: i % 9 }); g.l(c1, cy + r, c2, cy + r, { thin: i % 9 }); g.a(c1, cy, r, 90, 270, { thin: i % 9 }); g.a(c2, cy, r, -90, 90, { thin: i % 9 }); }
        g.r(c1, cy - 36.5, 84.39, 73, { none: 1, fill: '#2e7d32' }); g.c(c1, cy, 36.5, { none: 1, fill: '#2e7d32' }); g.c(c2, cy, 36.5, { none: 1, fill: '#2e7d32' });
        g.m(c1, cy + 50, c2, cy + 50, '84.39 m straight', 0); g.m(c1, cy, c1 - 36.5, cy, 'r 36.5 m', 0); g.t((c1 + c2) / 2, cy, 'infield: football pitch and field events', { small: 1 }); g.t((c1 + c2) / 2, 4, '9 lanes × 1.22 m', { small: 1 });
        return [-4, -4, 183, 104];
      } },
    swimming: { re: /swim|pool/, title: 'Olympic swimming pool (50 × 25 m)', ground: '#0e5f86',
      note: '50 m long and 25 m wide; 10 lanes of 2.5 m (8 used in races, outer two as buffers); depth at least 2 m, 3 m recommended. Backstroke flags 5 m from each end; 15 m marks limit underwater swimming. Short-course pools are 25 m.',
      draw(g) {
        g.r(0, 0, 50, 25, { fill: '#2b9bd1' }); for (let i = 1; i < 10; i++) g.l(0, i * 2.5, 50, i * 2.5, { dash: 1 });
        g.l(5, 0, 5, 25, { thin: 1 }); g.l(45, 0, 45, 25, { thin: 1 }); g.l(15, 0, 15, 25, { thin: 1, dash: 1 }); g.l(35, 0, 35, 25, { thin: 1, dash: 1 });
        g.m(0, 25, 50, 25, '50 m', 2.4); g.m(50, 25, 50, 0, '25 m', 2.4); g.t(2.5, -0.8, '5 m flags', { small: 1 }); g.t(15, -0.8, '15 m', { small: 1 }); g.t(25, 3.75, 'lane 2.5 m', { small: 1 });
        return [-2, -2.2, 54, 29.6];
      } },
    baseball: { re: /baseball|softball/, title: 'Baseball infield', ground: '#2e7d32',
      note: 'Bases 90 ft (27.43 m) apart; pitcher\'s plate 60 ft 6 in (18.44 m) from home plate; foul lines run out from home at right angles to each other (drawn to 60 m; fences are usually 99–122 m away).',
      draw(g) {
        const hx = 45, hy = 62, h = 19.396;
        g.p([[hx, hy], [hx + h, hy - h], [hx, hy - 2 * h], [hx - h, hy - h]], { fill: '#b98a55' });
        g.l(hx, hy, hx + 42.4, hy - 42.4); g.l(hx, hy, hx - 42.4, hy - 42.4); g.c(hx, hy - 18.44, 2.74, { fill: '#b98a55' }); g.d(hx, hy - 18.44);
        for (const [x, y] of [[hx + h, hy - h], [hx, hy - 2 * h], [hx - h, hy - h], [hx, hy]]) g.d(x, y);
        g.m(hx, hy, hx + h, hy - h, '27.43 m (90 ft)', 3); g.m(hx, hy, hx, hy - 18.44, '18.44 m', 0); g.t(hx, hy + 3, 'home plate', { small: 1 });
        return [-1, 10, 91, 67];
      } },
    golf: { re: /golf/, title: 'Golf hole and ball, to scale (millimetres)', ground: '#3d8b3d',
      note: 'Hole 108 mm (4.25 in) across and at least 101.6 mm deep. Ball at least 42.67 mm (1.68 in) across and at most 45.93 g. At most 14 clubs. Typical men\'s hole lengths: par 3 up to about 250 yd, par 4 about 251–470 yd, par 5 about 471 yd or more.',
      draw(g) {
        g.c(55, 60, 54, { fill: '#1b3d1b' }); g.c(140, 60, 21.335, { fill: '#ffffff', dark: 1 });
        g.m(1, 125, 109, 125, 'hole 108 mm', 0); g.m(118.665, 95, 161.335, 95, 'ball 42.67 mm', 0);
        return [-6, -2, 176, 134];
      } }
  };
  function field(code) {
    const want = (code.split('\n').map(x => x.trim()).find(x => x && !/^title\s*:/i.test(x)) || '').toLowerCase();
    const key = Object.keys(SPORTS).find(k => SPORTS[k].re.test(want));
    if (!key) throw new Error('no layout for "' + want.slice(0, 40) + '"; drawn sports: football, cricket, cricket pitch, hockey, rugby, tennis, badminton, table tennis, squash, basketball, volleyball, kabaddi, netball, athletics, swimming, baseball, golf');
    const sp = SPORTS[key], items = [];
    const g = { r: (...a) => items.push(['r', ...a]), l: (...a) => items.push(['l', ...a]), c: (...a) => items.push(['c', ...a]), a: (...a) => items.push(['a', ...a]),
      d: (...a) => items.push(['d', ...a]), t: (...a) => items.push(['t', ...a]), m: (...a) => items.push(['m', ...a]), p: (...a) => items.push(['p', ...a]) };
    const box = sp.draw(g);
    const W = 640, pad = 8, k = (W - 2 * pad) / (box[2] - box[0]), H = Math.round((box[3] - box[1]) * k + 2 * pad);
    const X = x => (pad + (x - box[0]) * k).toFixed(1), Y = y => (pad + (y - box[1]) * k).toFixed(1);
    const line = '#ffffff', dim = '#ffd54a';
    const st = (o = {}) => o.none ? `fill="${o.fill || 'none'}" stroke="none"` : `fill="${o.fill || 'none'}" stroke="${o.red ? '#d32f2f' : o.dark ? '#222' : line}" stroke-width="${o.w || (o.thin ? 1 : 2)}"${o.dash ? ' stroke-dasharray="6 5"' : ''}`;
    let s = `<rect width="${W}" height="${H}" fill="${sp.ground}" rx="10"/>`;
    for (const it of items) {
      const [t, ...v] = it;
      if (t === 'r') s += `<rect x="${X(v[0])}" y="${Y(v[1])}" width="${(v[2] * k).toFixed(1)}" height="${(v[3] * k).toFixed(1)}" ${st(v[4])}/>`;
      else if (t === 'l') s += `<line x1="${X(v[0])}" y1="${Y(v[1])}" x2="${X(v[2])}" y2="${Y(v[3])}" ${st(v[4])} stroke-linecap="round"/>`;
      else if (t === 'c') s += `<circle cx="${X(v[0])}" cy="${Y(v[1])}" r="${(v[2] * k).toFixed(1)}" ${st(v[3])}/>`;
      else if (t === 'p') s += `<path d="M${v[0].map(([x, y]) => X(x) + ' ' + Y(y)).join('L')}Z" ${st(v[1])}/>`;
      else if (t === 'a') {
        const [cx, cy, r, a1, a2, o] = v, P = a => [X(cx + r * Math.cos(a * DEG)), Y(cy + r * Math.sin(a * DEG))];
        const [x1, y1] = P(a1), [x2, y2] = P(a2);
        s += `<path d="M${x1} ${y1}A${(r * k).toFixed(1)} ${(r * k).toFixed(1)} 0 ${(a2 - a1) % 360 > 180 ? 1 : 0} 1 ${x2} ${y2}" ${st(o)}/>`;
      } else if (t === 'd') s += `<circle cx="${X(v[0])}" cy="${Y(v[1])}" r="3" fill="${v[2]?.dark ? '#222' : line}"/>`;
      else if (t === 't') s += `<text x="${X(v[0])}" y="${Y(v[1])}" fill="${line}" font-size="${v[3]?.small ? 11 : 12.5}" text-anchor="${v[3]?.a || 'middle'}" dominant-baseline="middle" style="opacity:.95">${esc(v[2])}</text>`;
      else if (t === 'm') {
        const [x1, y1, x2, y2, label, off] = v, len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len, nx = -uy, ny = ux;
        const a = [x1 + nx * off, y1 + ny * off], b = [x2 + nx * off, y2 + ny * off];
        const ang = Math.atan2(uy, ux) / DEG, flip = ang > 90 || ang <= -90, rot = flip ? ang + 180 : ang;
        const mx = +X((a[0] + b[0]) / 2), my = +Y((a[1] + b[1]) / 2), side = off >= 0 ? 1 : -1, tx = mx + nx * 11 * side, ty = my + ny * 11 * side;
        s += `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${dim}" stroke-width="1.5" marker-start="url(#zzfa)" marker-end="url(#zzfa)"/>`;
        s += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" fill="${dim}" font-size="12" font-weight="600" text-anchor="middle" dominant-baseline="middle" transform="rotate(${rot.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})">${esc(label)}</text>`;
      }
    }
    const defs = `<defs><marker id="zzfa" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="${dim}"/></marker></defs>`;
    const title = (code.match(/^\s*title\s*:\s*(.+)$/im) || [])[1] || sp.title;
    return wrap(`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" style="font-family:system-ui,sans-serif">${defs}${s}</svg>`, title, sp.note + ' Drawn to scale.');
  }

  function html(lang, code) {
    lang = String(lang || '').toLowerCase();
    try {
      if (lang === 'field' || lang === 'court' || lang === 'pitch') return field(code);
      if (lang === 'plot3d' || lang === 'surface') return plot3d(code);
      if (lang === 'bar' || lang === 'chart') return bars(code);
      return plot2d(code);
    } catch (e) { return fail(e.message || 'error'); }
  }
  const LANGS = new Set(['plot', 'graph', 'plot3d', 'surface', 'bar', 'chart', 'field', 'court', 'pitch']);
  window.ZZPlot = { html, handles: lang => LANGS.has(String(lang || '').toLowerCase()), compile };
})();
