/* Heclaus answers (answers.js): reads what a student typed and compares it with the solution.
   Loaded before practice.js (course pages) and before exam.js (exam mode).

   The same answer can be typed in many ways, and all of them count:
     x1 = x_1 = x_{1} = x₁ · a*b = a·b = ab · x^(1/2) = sqrt(x) = √x = x^0.5 · 0.5 = 0,5 = 1/2 = ½
     1/2x read as 1/(2x) or (1/2)x · any order of terms and factors · expanded or factorised.
   Two formulas are "the same" when they give the same numbers for several sets of values.

   HEC_ANSWER.numbers(text)          every way to read a typed number
   HEC_ANSWER.pick(text, target)     the reading closest to the target (null: empty, NaN: not a number)
   HEC_ANSWER.functions(text, vars)  readings of a formula as functions of {name: value}
   HEC_ANSWER.grade({fin, steps, text})  compares typed formulas with the solution; null when it has no formulas */
(function () {
  'use strict';
  if (window.HEC_ANSWER) return;
  var D = document, BAD = '\u0002';
  var SUB = '₀₁₂₃₄₅₆₇₈₉', SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', FRAC = { '½': '(1/2)', '¼': '(1/4)', '¾': '(3/4)', '⅓': '(1/3)', '⅔': '(2/3)' };
  var GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', eps: 'ε', lambda: 'λ', mu: 'μ', sigma: 'σ', theta: 'θ', rho: 'ρ', pi: 'π', tau: 'τ', phi: 'φ' };
  var FN = { ln: Math.log, log: Math.log, exp: Math.exp, sqrt: Math.sqrt, racine: Math.sqrt, abs: Math.abs };

  /* ---------- characters ---------- */
  /* 1'000 · 1 000 · 1,000 · 1.234,50 · 0,25: one spelling. A comma followed by three digits is a thousand, unless the number starts with 0. */
  function digits(s) {
    s = s.replace(/(\d)[ \u00a0\u202f\u2009'’](?=\d{3}(?!\d))/g, '$1');
    return s.replace(/\d[\d.,]*\d/g, function (m) {
      if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(m)) return m.replace(/,/g, '');
      if (/^\d{1,3}(\.\d{3})+,\d+$/.test(m)) return m.replace(/\./g, '').replace(',', '.');
      if (/^\d+,\d+$/.test(m)) return m.replace(',', '.');
      return m;
    });
  }
  function clean(s) {
    s = String(s == null ? '' : s).replace(/[−–—]/g, '-').replace(/\*\*/g, '^').replace(/[×·∙⋅∗]/g, '*').replace(/[÷⁄]/g, '/').replace(/[′´`‘’ʹ]/g, "'").replace(/″/g, "''").replace(/[\u2009\u00a0\u202f\t]/g, ' ').replace(/µ/g, 'μ');
    s = s.replace(/[½¼¾⅓⅔]/g, function (c) { return FRAC[c]; });
    s = s.replace(/[₀-₉]+/g, function (m) { return '_' + m.replace(/./g, function (c) { return SUB.indexOf(c); }); });
    s = s.replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, function (m) { return '^(' + m.replace(/./g, function (c) { return c === '⁻' ? '-' : c === '⁺' ? '+' : SUP.indexOf(c); }) + ')'; });
    s = s.replace(/(\^|sqrt)\s*\{([^{}]*)\}/g, '$1($2)').replace(/_\{([^{}]*)\}(?=[^]*\})/g, function (m, a) { return /\\d?frac/.test(s) ? '_' + a : m; });
    s = s.replace(/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))').replace(/\\(cdot|times)/g, '*').replace(/\\(left|right)/g, '').replace(/\\([a-zA-Z]+)/g, '$1');
    s = s.replace(/(\^|sqrt)\s*\{([^{}]*)\}/g, '$1($2)').replace(/\[/g, '(').replace(/\]/g, ')');
    return digits(s);
  }
  function noUnit(s) { return s.replace(/\b(CHF|EUR|USD|Fr|francs?|euros?)\b\.?/gi, ' ').replace(/[$€£]/g, ' '); }

  /* ---------- formula reader ----------
     known: {flat name: canonical name}. opt.tight: "a/bc" is a/(bc) (1), or "3a/2bc" is 3a/(2b) times c (2). opt.loose: "x^1/2" is x^(1/2), "x2" is x² when there is no x₂. */
  function read(src, known, opt) {
    var s = src.replace(/_\{([^{}]*)\}/g, '_$1').replace(/_\(([^()]*)\)/g, '_$1').replace(/([A-Za-zα-ω'])\s*_/g, '$1').replace(/[{}]/g, '');
    if (opt.loose) s = s.replace(/\^\s*(-?\s*\d+)\s*\/\s*(\d+)/g, function (m, a, b) { return a.replace(/\s/g, '') % b ? '^(' + a + '/' + b + ')' : m; });
    s = s.replace(/\*(?=\s*([+=\/),]|$))/g, ''); // q* : the star of an optimum
    if (!s.trim() || s.length > 400) return null;
    var names = Object.keys(known).sort(function (a, b) { return b.length - a.length; }), low = {}; names.forEach(function (n) { var l = n.toLowerCase(); low[l] = low[l] ? 0 : known[n]; });
    var tk = [], i = 0, m;
    while (i < s.length) {
      var c = s[i], rest = s.slice(i);
      if (/\s/.test(c)) { i++; continue; }
      if ((m = /^(\d+(\.\d+)?|\.\d+)/.exec(rest))) { if (/^\.\d/.test(rest.slice(m[0].length))) return null; tk.push({ n: +m[0], lost: opt.loose && tk.length && tk[tk.length - 1].v && /[A-Za-z']/.test(s[i - 1] || '') }); i += m[0].length; continue; }
      if (/[-+*\/^()%√]/.test(c)) { tk.push({ o: c }); i++; continue; }
      if (/[A-Za-zα-ωΑ-ΩÀ-ÿ]/.test(c)) {
        var run = /^[A-Za-zÀ-ÿ]+/.exec(rest), w = run ? run[0] : '';
        if ((m = /^(ln|log|exp|sqrt|racine|abs)/i.exec(rest))) { tk.push({ f: m[0].toLowerCase() }); i += m[0].length; continue; }
        var hit = null; for (var k = 0; k < names.length && !hit; k++) if (rest.indexOf(names[k]) === 0 && !(/\d$/.test(names[k]) && /^\d/.test(rest.slice(names[k].length))) && !(rest[names[k].length] === "'")) hit = names[k];
        if (hit) { tk.push({ v: known[hit] }); i += hit.length; continue; }
        var g = null; Object.keys(GREEK).forEach(function (n) { if (w.toLowerCase().indexOf(n) === 0 && (!g || n.length > g.length)) g = n; });
        if (g && GREEK[g] === 'π') { tk.push({ n: Math.PI }); i += g.length; continue; }
        if (g && known[GREEK[g]]) { tk.push({ v: known[GREEK[g]] }); i += g.length; continue; }
        if (c === 'e') { tk.push({ n: Math.E, e: 1 }); i++; continue; }
        if (c === 'π') { tk.push({ n: Math.PI }); i++; continue; }
        for (k = 0; k < names.length && !hit; k++) if (rest.toLowerCase().indexOf(names[k].toLowerCase()) === 0 && low[names[k].toLowerCase()] && rest[names[k].length] !== "'") hit = names[k];
        if (hit) { tk.push({ v: known[hit] }); i += hit.length; continue; }
      }
      return null;
    }
    var p = 0, bad = false;
    function bin(f, a, b) { return function (E) { return f(a(E), b(E)); }; }
    function mulf(a, b) { return a * b; } function divf(a, b) { return a / b; }
    function peek(o) { return tk[p] && tk[p].o === o; }
    function starts() { var k = tk[p]; return k && (k.v || k.f || k.n != null || k.o === '(' || k.o === '√'); }
    function add() { var a = mul(); while (peek('+') || peek('-')) { var o = tk[p++].o; a = bin(o === '+' ? function (x, y) { return x + y; } : function (x, y) { return x - y; }, a, mul()); } return a; }
    function mul() {
      var a = fac();
      for (;;) {
        if (peek('*')) { p++; a = bin(mulf, a, fac()); }
        else if (peek('/')) { p++; a = bin(divf, a, fac()); }
        else if (starts()) a = bin(mulf, a, pow());
        else return a;
      }
    }
    function fac() { var k = tk[p], a = neg(); if (opt.tight === 1) while (starts()) a = bin(mulf, a, pow()); if (opt.tight === 2 && k && k.n != null && starts()) a = bin(mulf, a, pow()); return a; }
    function neg() { if (peek('-')) { p++; var a = neg(); return function (E) { return -a(E); }; } if (peek('+')) { p++; return neg(); } return pow(); }
    function pow() {
      var a = atom(); while (peek('%')) { p++; a = bin(divf, a, function () { return 100; }); }
      if (peek('^')) { p++; return bin(Math.pow, a, neg()); }
      if (tk[p] && tk[p].lost) { var n = tk[p++].n; return bin(Math.pow, a, function () { return n; }); }
      return a;
    }
    function atom() {
      var k = tk[p++]; if (!k) { bad = true; return function () { return NaN; }; }
      if (k.n != null) return function () { return k.n; };
      if (k.v) return function (E) { return E[k.v]; };
      if (k.o === '(') { var a = add(); if (peek(')')) p++; else bad = true; return a; }
      if (k.f || k.o === '√') {
        var f = k.f ? FN[k.f] : Math.sqrt, q = 1; if (peek('^')) { p++; var e = neg(); q = e; }
        var g = peek('(') ? atom() : pow(); if (!peekPow(k) && peek('^')) { p++; var r = neg(); return function (E) { return Math.pow(f(g(E)), r(E)); }; }
        return q === 1 ? function (E) { return f(g(E)); } : function (E) { return Math.pow(f(g(E)), q(E)); };
      }
      bad = true; return function () { return NaN; };
    }
    function peekPow() { return false; }
    var f; try { f = add(); } catch (e) { return null; }
    if (bad || p < tk.length) return null;
    f.vars = tk.filter(function (k) { return k.v; }).map(function (k) { return k.v; }); f.src = s; return f;
  }
  /* every sensible reading of a typed formula */
  function readings(src, known) {
    var out = [], seen = 0; [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]].forEach(function (o) { var f = read(src, known, { tight: o[0], loose: o[1] }); if (f) { f.loose = !!o[1] && seen === 0; if (!o[1]) seen++; f.guess = !!o[1]; out.push(f); } });
    return out;
  }

  /* ---------- same value? ---------- */
  function hash(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; }
  function env(vars, k) { var E = {}; vars.forEach(function (v) { var r = (hash(v) + 0.618034 * (k + 1) + 0.131 * (k + 1) * hash(v + 'z')) % 1; E[v] = k < 5 ? 0.35 + 2.8 * r : 5 + 60 * r; }); return E; }
  function decimals(s) { var m = /\.(\d+)/.exec(s); return m ? m[1].length : 0; }
  function same(a, b, sign) {
    var vars = a.vars.concat(b.vars).filter(function (v, i, l) { return l.indexOf(v) === i; }), da = decimals(a.src), n = 0;
    if (!vars.length) {
      var x = a({}), y = b({}); if (!isFinite(x) || !isFinite(y)) return false;
      var sig = a.src.replace(/[^\d.]/g, '').replace(/^[0.]+/, '').replace('.', '').length, tol = Math.max(1e-9, Math.abs(y) * (da || decimals(b.src) ? 0.004 : 1e-6), da && sig > 1 ? 0.51 * Math.pow(10, -da) : 0);
      return Math.abs(x - y) <= tol || (!!sign && Math.abs(x + y) <= tol);
    }
    var tl = da > 1 ? 0.015 : da || decimals(b.src) ? 0.006 : 1e-6, plus = true, minus = !!sign;
    for (var k = 0; k < 9; k++) {
      var E = env(vars, k), u = a(E), v = b(E); if (!isFinite(v) && !isFinite(u)) continue; if (!isFinite(v) || !isFinite(u)) return false;
      n++; var t = Math.max(1e-12, Math.abs(v) * tl); if (Math.abs(u - v) > t) plus = false; if (Math.abs(u + v) > t) minus = false; if (!plus && !minus) return false;
    }
    return n > 2;
  }

  /* ---------- the solution, from its HTML ---------- */
  function flatMath(node) {
    var o = ''; [].forEach.call(node.childNodes, function (x) {
      if (x.nodeType === 3) { o += x.nodeValue; return; } if (x.nodeType !== 1) return;
      var c = x.classList, tag = x.tagName.toLowerCase(), k = x.children;
      if (tag === 'sub') { var sb = x.textContent.replace(/\s/g, ''); o += '_{' + sb + '}'; return; }
      if (tag === 'sup') { var t = x.textContent.trim(); o += /^[*∗]$/.test(t) ? '' : /^[′'’]+$/.test(t) ? t : '^(' + flatMath(x) + ')'; return; }
      if ((c.contains('fr') || c.contains('fq')) && k.length === 2) { o += '((' + flatMath(k[0]) + ')/(' + flatMath(k[1]) + '))'; return; }
      if (c.contains('rq') || c.contains('rt')) { o = o.replace(/√\s*$/, '') + ' sqrt(' + flatMath(x) + ')'; return; }
      if (c.contains('fn')) { o += ' ' + x.textContent + ' '; return; }
      if (c.contains('sp')) { o += ' '; return; }
      if (['tx', 'ov', 'int', 'bigop', 'lm', 'ld'].some(function (n) { return c.contains(n); })) { o += BAD; return; }
      o += flatMath(x);
    }); return o;
  }
  /* {pieces: [{item, aside, src}], text}: the formulas of a piece of HTML with the "(a)" or "(3)" in front of them */
  function pieces(html) {
    var d = D.createElement('div'); d.innerHTML = html; [].forEach.call(d.querySelectorAll('svg,script,style,.eqn,dl.where'), function (x) { x.remove(); });
    var M = []; [].forEach.call(d.querySelectorAll('.m,.mx'), function (x) { if (x.parentNode.closest('.m,.mx') || !d.contains(x)) return; M.push(flatMath(x)); x.textContent = '\u0001' + (M.length - 1) + '\u0001'; });
    var out = [], item = null, depth = 0;
    d.textContent.split('\u0001').forEach(function (s, i) {
      if (i % 2) { out.push({ item: item, aside: depth > 0, src: M[+s] }); return; }
      s = s.replace(/(^|[^\wà-ÿ])\(?([a-h]|\d{1,2}|[ivx]{1,4})\)/g, function (m, a, b) { item = b; depth = 0; return a; });
      for (var k = 0; k < s.length; k++) { if (s[k] === '(') depth++; else if (s[k] === ')') depth = Math.max(0, depth - 1); }
    });
    return { list: out, text: d.textContent.replace(/\u0001\d+\u0001/g, ' ') };
  }

  /* ---------- "name = formula = value" ---------- */
  function outside(s, test) { // cut where test(char, rest, before) is true, never inside brackets
    var out = [], dep = 0, cur = ''; for (var i = 0; i < s.length; i++) { var c = s[i]; if (c === '(') dep++; if (c === ')') dep = Math.max(0, dep - 1); var n = dep === 0 ? test(c, s.slice(i), cur) : 0; if (n) { out.push(cur); cur = ''; i += n - 1; } else cur += c; } out.push(cur); return out;
  }
  var NAME = "\\|?\\s*[A-Za-zα-ωΑ-Ω][A-Za-zα-ωΑ-Ω0-9_{}']*(?:\\^\\(?-1\\)?)?\\s*\\|?\\s*\\*?\\s*(\\([^()=]*\\)\\s*)?", LABEL = new RegExp('^\\s*(' + NAME + '|\\(?\\(?' + NAME + '\\)?\\s*/\\s*\\(?' + NAME + '\\)?\\)?)\\s*$'), NEXT = new RegExp('^\\s+' + NAME + '\\s*[=≈]');
  function label(s) {
    s = s.replace(/\^\(?-1\)?/, 'inv').replace(/[|\s_{}*]/g, '').replace(/^(.*[^/(])\([^()]*\)$/, '$1').replace(/^\((.*)\)$/, '$1').replace(/[()]/g, '');
    if (/^(mrs|tms)[xy12,]*$/i.test(s)) return 'MRS'; if (/^(mrts|tmst|mrst)[klKL12,]*$/i.test(s)) return 'MRTS';
    return s;
  }
  function chains(src, typed) {
    var out = [];
    outside(src, function (c, rest, cur) {
      if (c === ';' || c === '\n' || c === '⇒' || c === '→' || c === '⟹') return 1; if (rest.indexOf('=>') === 0) return 2;
      if (c === ',' && !(/\d$/.test(cur) && /^,\d/.test(rest))) return 1;
      if (/^\s{3,}/.test(rest) && /[\w)']$/.test(cur) && !/^\s*[-+*\/=^)≈]/.test(rest)) return /^\s+/.exec(rest)[0].length;
      if (typed && /\s/.test(c) && cur.indexOf('=') >= 0 && !/[-+*\/=^(≈]\s*$/.test(cur) && NEXT.test(rest)) return 1;
      if (typed && (/^\s(and|et|so|donc)\s/i.test(rest))) return /^\s\w+\s/.exec(rest)[0].length;
      return 0;
    }).forEach(function (s) {
      s = s.trim(); if (!s) return;
      if (/[<>≤≥≠]/.test(s)) { out.push({ raw: s, skip: 1 }); return; }
      var parts = s.split(/[=≈]/).map(function (x) { return x.trim(); }), lab = null, eq = null; if (typed && parts.length > 1) parts[0] = parts[0].replace(/^([A-Za-zÀ-ÿ']{2,}:?\s+)+(?=\|?\(?[A-Za-zα-ωΑ-Ω][^\s]*$)/, ''); // "so MRS = …"
      var tl = /^\(([^(),]+),([^(),]+)\)$/.exec(parts[0]), tv = parts.length === 2 && /^\((.+),(.+)\)/.exec(parts[1]);
      if (tl && tv) { out.push({ raw: s, lab: label(tl[1]), ex: [tv[1]] }); out.push({ raw: s, lab: label(tl[2]), ex: [tv[2]] }); return; }
      if (typed && parts.length > 1 && parts[0] && parts[parts.length - 1]) eq = [parts[0], parts[parts.length - 1]];
      if (parts.length > 1 && LABEL.test(parts[0])) lab = label(parts.shift());
      else if (parts.length > 1 && +parts[parts.length - 1] === 0) { out.push({ raw: s, skip: eq ? 0 : 1, ex: [], eq: eq }); return; } // an equation, not a result
      out.push({ raw: s, lab: lab, ex: parts.filter(Boolean), eq: eq });
    });
    return out;
  }
  /* the names used in the solution: x_{1} → {x1: 'x_1'} */
  function namesIn(src, known) {
    var s = clean(src).replace(/\b(ln|log|exp|sqrt)\b/g, ' ').replace(/(ln|exp|sqrt)(?=[\s(])/g, ' '), m, re = /([A-Za-zα-ωΑ-Ω])('*)(?:_\{([^{}]*)\})?('*)/g;
    while ((m = re.exec(s))) { if ((m[1] === 'e' || m[1] === 'π') && !m[3] && !m[2]) continue; var b = m[1] + m[2] + m[4], sb = m[3] || ''; known[m[1] + sb + m[2] + m[4]] = known[b + sb] = b + (sb ? '_' + sb : ''); }
    return known;
  }
  function noConst(e) { return e.replace(/([^\s])\s*\+\s*C\s*$/, '$1'); } // an integral with or without + C
  function solution(html, known) {
    var out = []; html.list.forEach(function (p) {
      chains(clean(p.src), false).forEach(function (c) {
        if (c.skip) return; var fs = [];
        c.ex.forEach(function (e) { e = noConst(e); if (e.indexOf(BAD) >= 0 || /[A-Za-z]{4,}/.test(e.replace(/_\{[^}]*\}|sqrt/g, ''))) return; var f = read(e, known, {}); if (f) { f.sq = squash(e); f.txt = e; fs.push(f); } });
        if (fs.length) out.push({ item: p.item, aside: p.aside, lab: c.lab, f: fs, abs: /\|/.test(c.raw), src: c.raw });
      });
    }); return out;
  }
  /* "(ax1a−1)/(bx2b−1)": copied from the page, the powers are gone. Same letters in the same order, and no + or − outside the powers. */
  function squash(s) { return s.replace(/[\s()*_{}^]/g, ''); }
  function lostPower(e, f) { return f.txt.indexOf('^') >= 0 && !/[\^√]|sqrt/.test(e) && !/[-+]/.test(f.txt.replace(/\^\((?:[^()]|\([^()]*\))*\)/g, '')) && squash(e) === f.sq; }

  /* what the student typed → [{item, line, lab, f, raw}] */
  function typedClaims(text, known) {
    var out = [], item = null;
    String(text || '').split(/\n/).forEach(function (ln, li) {
      ln = clean(ln).replace(/^\s*[-•]\s+/, '');
      // "3)" at the start of a line, or later in the line when no bracket is open
      var dep = 0, cur = '', segs = [], it = item, m = /^\s*(?:\(([a-h]|\d{1,2}|[ivx]{1,4})\)(?!\s*[+*\/^=]|-)|([a-h]|\d{1,2}|[ivx]{1,4})\s*(?:\)|[.:](?!\d))(?!\s*[+*\/^=]))/.exec(ln), i = 0;
      if (m) { it = m[1] || m[2]; i = m[0].length; }
      for (; i < ln.length; i++) {
        var q = dep === 0 && /[\s;,]/.test(ln[i]) && /^[\s;,]+([a-h]|\d{1,2})\)\s*(?=[^\s])/.exec(ln.slice(i)); // "… 2) …"
        if (!q && dep === 0 && ln[i] === '(' && (m && m[1] || /[,;.]\s*$/.test(cur))) { q = /^\(([a-h]|\d{1,2}|[ivx]{1,4})\)\s*(?=[^\s+*\/^=)])/.exec(ln.slice(i)); if (q && !/[\s,;.]$/.test(cur)) q = null; } // "(a) … (b) …"
        if (q) { segs.push([it, cur]); cur = ''; it = q[1]; i += q[0].length - 1; continue; }
        if (ln[i] === '(') dep++; if (ln[i] === ')') dep = Math.max(0, dep - 1); cur += ln[i];
      }
      segs.push([it, cur]); item = it;
      segs.forEach(function (s) {
        chains(noUnit(s[1]), true).forEach(function (c) {
          if (c.skip) return; var fs = [], raws = [], last = null;
          c.ex.forEach(function (e) { var x = noConst(e.replace(/[.;:!]+\s*$/, '')), r = readings(x, known), n = 0; while (!r.length && /\s[A-Za-zÀ-ÿ(]{2,}\S*\s*$/.test(x) && n++ < 8) { x = x.replace(/\s+\S+\s*$/, ''); r = readings(noConst(x), known); }
            n = 0; if (!r.length) x = e; while (!r.length && /^\s*[A-Za-zÀ-ÿ]{2,}:?\s+\S/.test(x) && n++ < 6) { x = x.replace(/^\s*\S+\s+/, ''); r = readings(x.replace(/[.;:!]+\s*$/, ''), known); } raws.push(x); fs = fs.concat(r); if (r.length) last = r; });
          out.push({ item: s[0], line: li + 1, lab: c.lab, f: fs, last: last, raws: raws, raw: c.raw, eq: c.eq ? c.eq.map(function (e) { return readings(e, known); }) : null });
        });
      });
    }); return out;
  }

  /* compare a claim with one result of the solution: 0 no, 1 yes, 2 yes but the powers were not clear */
  function fits(c, t, sign) {
    var ok = 0; c.f.forEach(function (a) { if (ok !== 1 && t.f.some(function (b) { return same(a, b, sign); })) ok = a.guess ? 2 : 1; });
    // "ln(25/8) = 3": the end of the line must fit too (a number put into a formula with letters is fine)
    if (ok && c.last && !c.last.some(function (a) { return t.f.some(function (b) { return same(a, b, sign); }); }) && (c.last[0].vars.length || !t.f.some(hasVar))) return 0;
    if (!ok && c.raws.some(function (e) { return t.f.some(function (b) { return lostPower(e, b); }); })) ok = 2;
    return ok;
  }
  function solve(o) {
    var known = {}, F = pieces(o.fin || ''), ST = (o.steps || []).map(function (s) { return pieces(s[0] + ' ' + s[1]); });
    [F].concat(ST).forEach(function (p) { p.list.forEach(function (x) { namesIn(x.src, known); }); });
    return { known: known, F: F, fin: solution(F, known), steps: ST.map(function (p) { return solution(p, known); }) };
  }
  function hasVar(f) { return f.vars.length > 0; }
  function targetsOf(S) {
    var T = S.fin.filter(function (t) { return !t.aside && !/^\s*\+?\s*C\s*$|mathcal/.test(t.src); }), lab = T.filter(function (t) { return t.lab; });
    if (lab.length) T = lab; else T = T.filter(function (t) { return !(T.length > 1 && /^\s*[A-Za-z](_\{[^}]*\})?\s*$/.test(t.src)); });
    return T.some(function (t) { return t.f.some(function (f) { return f.vars.length; }); }) ? T : [];
  }
  /* An equation is right when it is true with the values of the solution: 3p₁x₁ = R is true for x₁ = R/(3p₁), 2x + 1 = 7 for x = 3.
     subs: results "name = formula" to put in. 1 true, 0 false, -1 cannot tell (none of the names is in it, or it is always true) */
  function holds(eq, subs, known) {
    if (!eq || !eq[0].length || !eq[1].length) return -1; var out = -1;
    var L = subs.filter(function (x) { return x.lab && known[x.lab] && x.f[0].vars.indexOf(known[x.lab]) < 0; }).map(function (x) { return { v: known[x.lab], f: x.f[x.f.length - 1], d: x.f.some(function (g) { return decimals(g.src); }) }; });
    eq[0].forEach(function (a) { eq[1].forEach(function (b) {
      if (out === 1) return; var vars = a.vars.concat(b.vars), n = 0, good = 0, plain = 0; if (!L.some(function (x) { return vars.indexOf(x.v) >= 0; })) return;
      L.forEach(function (x) { vars = vars.concat(x.f.vars); }); vars = vars.filter(function (v, i) { return vars.indexOf(v) === i; });
      for (var k = 0; k < 9; k++) {
        var E = env(vars, k), u = a(E), v = b(E); if (isFinite(u) && isFinite(v) && Math.abs(u - v) <= 1e-6 * Math.max(Math.abs(u), Math.abs(v))) plain++;
        for (var q = 0; q < 3; q++) L.forEach(function (x) { E[x.v] = x.f(E); }); u = a(E); v = b(E); if (!isFinite(u) || !isFinite(v)) continue; n++;
        var big = Math.max(Math.abs(u), Math.abs(v), 1e-9); if (Math.abs(v) < 1e-9 || Math.abs(u) < 1e-9) big = size(Math.abs(v) < 1e-9 ? a : b, E); if (Math.abs(u - v) <= big * (L.some(function (x) { return x.d; }) || decimals(a.src + b.src) ? 0.006 : 1e-6)) good++;
      }
      if (plain > 6 || !n) return; out = good === n ? 1 : 0;
    }); }); return out;
  }
  /* how large the terms of "… = 0" are: the same formula with every variable a little larger */
  function size(f, E) { var m = 1e-9; f.vars.forEach(function (v) { var o = E[v]; E[v] = o * 2 || 1; var y = f(E); if (isFinite(y)) m = Math.max(m, Math.abs(y)); E[v] = o; }); return m; }
  function allSubs(S) { var one = S.fin.concat.apply(S.fin, S.steps).filter(function (x) { return x.lab; }).map(function (x) { return [x]; }), seen = {}, all = S.fin.filter(function (x) { return x.lab && !seen[x.lab] && (seen[x.lab] = 1); }); return [all].concat(one).filter(function (l) { return l.length; }); }
  function eqRight(c, S) { return allSubs(S).some(function (l) { return holds(c.eq, l, S.known) === 1; }); }
  /* for answers that are numbers: the typed equations that are true at the solution */
  function equations(o) {
    var S = solve(o); return typedClaims(o.text, S.known).filter(function (c) { var hv = c.eq && c.eq[0].concat(c.eq[1]).some(hasVar); return hv && !(c.lab && c.last && !c.last.some(hasVar)) && eqRight(c, S); });
  }

  function grade(o) {
    var S = solve(o), T = targetsOf(S); if (!T.length) return null;
    var C = typedClaims(o.text, S.known), sign = /absolute value|absolute terms|valeurs? absolues?/i.test((o.q || '') + (o.fin || '')) || T.some(function (t) { return t.abs; });
    var all = S.steps.reduce(function (a, b) { return a.concat(b); }, []).concat(S.fin), tl = T.map(function (t) { return t.lab; }), res = { n: T.length, ok: 0, right: [], wrong: [], unread: [], missing: [], power: false, words: false, claims: C.length };
    var nums = C.map(function (c) { return c.item; }).filter(function (x) { return /^\d+$/.test(x || ''); }), listed = !T.some(function (t) { return t.lab || t.item; }) && nums.length && Math.max.apply(null, nums) <= T.length;
    function twice(l) { return tl.filter(function (x) { return x === l; }).length > 1; }
    var used = [], loose = [];
    T.forEach(function (t, i) {
      var best = 0; C.forEach(function (c, j) {
        if (best === 1) return; var ci = c.item, ti = listed ? String(i + 1) : t.item;
        if (t.lab && c.lab && c.lab !== t.lab && all.some(function (x) { return x.lab === c.lab; })) return; // the name of another result
        if (ci && ti && (/\d/.test(ci) === /\d/.test(ti)) && ci !== ti && (!t.lab || twice(t.lab))) return;
        var r = fits(c, t, sign && (!t.lab || t.abs || t.lab === 'MRS' || t.lab === 'MRTS')); if (r) { best = best === 1 ? 1 : r; used[j] = 1; }
      });
      if (!best && t.lab && t.f.some(hasVar)) C.forEach(function (c, j) { // the same result, not solved for the name: 3p1*x1 = R
        if (!best && c.eq && !(c.item && t.item && c.item !== t.item) && holds(c.eq, [t], S.known) === 1) { best = 1; used[j] = 1; }
      });
      if (best) res.ok++; else res.missing.push(t); if (best === 2) res.power = true;
    });
    C.forEach(function (c, j) {
      if (used[j]) return;
      if (c.eq && !c.lab) { // an equation: true with the solution, or not
        if (!c.eq[0].length || !c.eq[1].length) { res.unread.push(c); return; }
        if (c.eq[0].concat(c.eq[1]).some(hasVar)) { if (eqRight(c, S)) res.right.push(c); else if (!o.working && holds(c.eq, allSubs(S)[0] || [], S.known) === 0) res.wrong.push(c); return; }
      }
      if (c.lab && c.eq && !all.some(function (x) { return x.lab === c.lab; }) && eqRight(c, S)) { res.right.push(c); return; }
      var peers = c.lab ? all.filter(function (x) { return x.lab === c.lab && !(c.item && x.item && /\d/.test(c.item) === /\d/.test(x.item) && c.item !== x.item); }) : [];
      if (!c.f.length) { var lp = peers.concat(c.lab ? [] : all).some(function (x) { return fits(c, x, false); }); if (lp) res.power = true; else if (/[\d=^\/*+()]/.test(c.raw)) res.unread.push(c); else res.words = true; return; }
      if (peers.length) { if (!c.f.some(hasVar) && !peers.some(function (x) { return x.f.some(function (f) { return !hasVar(f); }); })) return; // CM = 12: the value of a formula at one point
        var r = peers.reduce(function (a, x) { return a === 1 ? a : fits(c, x, x.abs || (sign && c.lab === 'MRS')) || a; }, 0); if (r === 2) res.power = true; if (!r) res.wrong.push(c); return; }
      if (listed && c.item && (!c.lab || !all.some(function (x) { return x.lab === c.lab; }))) { res.wrong.push(c); return; }
      if (!c.lab && !all.some(function (x) { return fits(c, x, sign); })) (o.working ? loose : res.wrong).push(c);
    });
    if (!res.ok && !res.wrong.length && loose.length) res.wrong.push(loose[loose.length - 1]); // in the working, an extra step is not a mistake
    // model answers that also have a part in words: that part the student compares
    res.open = (F_words(S.F.text).length >= 3);
    return res;
  }
  function F_words(s) { return (s.replace(/\([^)]{4,}\)/g, ' ').match(/[A-Za-zÀ-ÿ]{4,}/g) || []); }
  /* for "find my mistake": the last step a typed line agrees with, for formulas with letters (-1: none) */
  function stepFinder(steps) {
    var S = null; return function (line) {
      if (!S) S = solve({ steps: steps }); var k = -1;
      typedClaims(line, S.known).forEach(function (c) { if (!c.f.some(function (f) { return f.vars.length; })) return; S.steps.forEach(function (l, i) { if (l.some(function (x) { return (!x.lab || !c.lab || x.lab === c.lab) && fits(c, x, x.abs); })) k = Math.max(k, i); }); }); return k;
    };
  }

  /* ---------- typed numbers ---------- */
  function numbers(src) {
    var raw = noUnit(String(src == null ? '' : src)).trim(); if (!raw) return [];
    var out = [], alt = [raw]; if (/(^|[^\d.,])[1-9]\d{0,2},\d{3}(?![\d.,])/.test(raw)) alt.push(raw.replace(/(\d),(\d{3})/, '$1.$2')); // 1,234 can be 1234 or 1.234
    alt.forEach(function (r) {
      var s = clean(r).replace(/^.*[=≈:]/, '').replace(/\.-+$/, '').trim(), pc = /%\s*$/.test(s) || /\b(per ?cent|percent|pour ?cent)\s*$/i.test(s); s = s.replace(/%\s*$|\b(per ?cent|percent|pour ?cent)\s*$/i, '').trim();
      var f = read(s, {}, {}), n = 0; while (!f && /\d.*\s*[A-Za-zÀ-ÿ²³.]+\s*$/.test(s) && n++ < 3) { s = s.replace(/\s*[A-Za-zÀ-ÿ²³.]+\s*$/, ''); f = read(s, {}, {}); }
      if (!f) return; var v = f({}); if (!isFinite(v)) return; if (out.indexOf(v) < 0) out.push(v); if (pc) out.push(v / 100);
    });
    return out;
  }
  function pick(src, target) {
    if (src == null || !String(src).trim()) return null; var l = numbers(src); if (!l.length) return NaN;
    return l.reduce(function (a, b) { return Math.abs(b - target) < Math.abs(a - target) ? b : a; });
  }
  function functions(src, vars) {
    var known = {}; vars.forEach(function (v) { known[v] = v; }); var s = noUnit(clean(src)).replace(/^.*[=≈]/, '');
    return readings(s, known);
  }
  /* numbers a piece of the solution arrives at when they are written as a formula: 2/3, √2, 5·ln 3 */
  function values(html) {
    var p = pieces(html), out = [], rest = p.text; p.list.forEach(function (x) {
      chains(clean(x.src), false).forEach(function (c) {
        if (c.skip) return; var v = null; c.ex.forEach(function (e) { if (e.indexOf(BAD) >= 0) return; var f = read(e, {}, {}); if (f && isFinite(f({}))) v = [f({}), e]; });
        if (!v) return; if (/^-?[\d.\s%]+$/.test(v[1])) rest += ' ; ' + v[1]; else if (!out.some(function (w) { return Math.abs(w - v[0]) <= 0.004 * Math.abs(w); })) out.push(v[0]);
      });
    }); return { list: out, rest: rest };
  }

  /* ---------- the typed line as it is read: {html, state, value} ----------
     state: '' (nothing to say), 'true', 'false' (value: what the left side gives), 'always', 'open' (not finished) */
  function own(s) { var k = {}, m, re = /([A-Za-zα-ωΑ-Ω])(?:_\{?([A-Za-z0-9]+)\}?|(\d+))?('*)/g; s = s.replace(/ln|log|exp|sqrt|racine|abs/gi, ' '); while ((m = re.exec(s))) { if (m[1] === 'e' && !m[2] && !m[3]) continue; var b = m[2] || m[3] || ''; k[m[1] + b + m[4]] = m[1] + m[4] + (b ? '_' + b : ''); } return k; }
  function preview(line) {
    var s = clean(line).replace(/^\s*\(?([a-h]|\d{1,2})\)\s*(?![-+*\/^=\s])/, ''); if (!/[=≈+*\/^√<>]|sqrt|ln|_|\d-|[a-z]\d/.test(s)) return null;
    var known = own(s), parts = s.split(/([=≈])/), h = '', bad = false;
    parts.forEach(function (p, i) { if (i % 2) { h += '<span class="hp-rel">' + p + '</span>'; return; } var x = draw(noUnit(p)); if (x == null) bad = true; else h += x; });
    if (bad) return { html: '', state: /[A-Za-zÀ-ÿ]{4,}/.test(s.replace(/sqrt|racine/g, '')) ? 'words' : 'open' };
    var ps = parts.filter(function (_, i) { return i % 2 === 0; }), lab = ps.length > 1 && LABEL.test(ps[0]) && own(ps[0]) && /[A-Za-zα-ω]/.test(ps[0]), R = (lab ? ps.slice(1) : ps).map(function (p) { return readings(noUnit(p), known); }), st = '', val = null;
    for (var i = 1; i < R.length; i++) {
      var a = R[i - 1], b = R[i]; if (!a.length || !b.length) continue;
      var eq = a.some(function (x) { return b.some(function (y) { return same(x, y) || same(y, x) || rounded(x, y) || rounded(y, x); }); }), hv = a.concat(b).some(hasVar);
      if (!hv) { if (!eq) { st = 'false'; val = a[0]({}); break; } st = st || 'true'; }
      else if (eq) st = st || 'always'; else if (lab && a.some(hasVar) && b.some(hasVar)) { st = 'differ'; break; }
    }
    return { html: h, state: st, value: val };
  }
  function rounded(x, y) { if (x.vars.length || y.vars.length) return false; var d = decimals(y.src); return d > 0 && /^\s*-?\s*[\d.]+\s*%?\s*$/.test(y.src) && Math.abs(x({}) - y({})) <= 0.5001 * Math.pow(10, -d) * (/%/.test(y.src) ? 0.01 : 1); }
  /* a small typesetter: fractions, powers, roots, indices. null when the formula is not finished */
  function draw(s) {
    s = s.trim(); if (!s) return null; if (/[A-Za-zÀ-ÿ]{4,}/.test(s.replace(/sqrt|racine/gi, ''))) return null;
    var tk = [], i = 0, m; while (i < s.length) {
      var r = s.slice(i);
      if ((m = /^\s+/.exec(r))) { i += m[0].length; continue; }
      if ((m = /^(\d+(\.\d+)?|\.\d+)/.exec(r))) tk.push({ h: m[0] });
      else if ((m = /^(sqrt|racine|√)/i.exec(r))) tk.push({ r: 1 });
      else if ((m = /^(ln|log|exp|abs)/i.exec(r))) tk.push({ f: m[0] });
      else if ((m = /^([A-Za-zα-ωΑ-Ω])('*)(?:_\{([^{}]*)\}|_([A-Za-z0-9])(\d*)|(\d+))?('*)/.exec(r))) { var sb = m[3] || (m[4] ? m[4] + (m[5] || '') : m[6]) || ''; tk.push({ h: '<i>' + m[1] + '</i>' + (m[2] || m[6 + 1] || '').replace(/'/g, '′') + (sb ? '<sub>' + sb.replace(/[<>&]/g, '') + '</sub>' : '') }); }
      else if ((m = /^[-+*\/^()%|∞,]/.exec(r))) tk.push({ o: m[0] }); else return null;
      i += m[0].length;
    }
    var p = 0, bad = false; function is(o) { return tk[p] && tk[p].o === o; }
    function sum() { var h = ''; if (is('-') || is('+')) h += tk[p++].o === '-' ? '−' : '+'; h += prod(); while (is('+') || is('-') || is(',')) { var o = tk[p++].o; h += o === ',' ? ', ' : ' ' + (o === '-' ? '−' : '+') + ' '; h += prod(); } return h; }
    function go() { var k = tk[p]; return k && (k.h || k.r || k.f || k.o === '(' || k.o === '|' && !bar || k.o === '∞'); }
    var bar = false;
    function prod() { var a = pw(); for (;;) { if (is('*')) { p++; if (!tk[p] || is('+') || is(')')) { a.h += '*'; continue; } var b = sg(); a = { h: a.h + ' · ' + b.h }; } else if (is('/')) { p++; var c = sg(), cut = a.h.lastIndexOf('\u0003'); a = { h: a.h.slice(0, cut + 1) + '<span class="hp-fr"><span>' + peel(cut >= 0 ? a.h.slice(cut + 1) : a.in || a.h) + '</span><span>' + peel(c.in || c.h) + '</span></span>' }; } else if (go()) { var d = pw(); a = { h: a.h + (/<\/i>$/.test(a.h) && /^<i>/.test(d.h) ? '' : ' ') + d.h }; } else return a.h; } }
    function peel(h) { return h; }
    function sg() { if (is('-')) { p++; return { h: '−' + sg().h }; } return pw(); }
    function pw() { var a = at(); while (is('%')) { p++; a = { h: a.h + ' %' }; } if (is('^')) { p++; var b = sg(); a = { h: a.h + '<sup>' + (b.in || b.h) + '</sup>' }; } return a; }
    function at() {
      var k = tk[p++]; if (!k) { bad = true; return { h: '' }; } if (k.h) return { h: k.h }; if (k.o === '∞') return { h: '∞' };
      if (k.o === '(') { var x = sum(); if (is(')')) p++; else bad = true; return { h: '(' + x + ')', in: x }; }
      if (k.o === '|') { bar = true; var y = sum(); bar = false; if (is('|')) p++; else bad = true; return { h: '|' + y + '|' }; }
      if (k.r) { var z = at(); return { h: '√<span class="hp-rt">' + (z.in || z.h) + '</span>' }; }
      if (k.f) { var e = ''; if (is('^')) { p++; var w = at(); e = '<sup>' + (w.in || w.h) + '</sup>'; } var g = pw(); return { h: k.f + e + ' ' + g.h }; }
      bad = true; return { h: '' };
    }
    var out = sum(); return bad || p < tk.length ? null : out;
  }
  /* a line with several results: "a = 2; b = 3" → ["a = 2", "b = 3"] */
  function split(line) { return chains(line, true).map(function (c) { return c.raw; }); }

  window.HEC_ANSWER = { clean: clean, numbers: numbers, pick: pick, functions: functions, grade: grade, stepFinder: stepFinder, split: split, values: values, preview: preview, equations: equations };

  /* The number fields of the older exercises read only plain numbers (0,25 was read as 25).
     While such a field holds another way to write a number, the page is given the plain number instead. */
  var PROTO = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  function plain(x) {
    if (x.__ha || x.type === 'number' || !x.hasAttribute('data-a') || !isFinite(+x.getAttribute('data-a')) || x.getAttribute('data-a') === '') return; x.__ha = 1;
    Object.defineProperty(x, 'value', { configurable: true, set: function (v) { PROTO.set.call(this, v); }, get: function () {
      var v = PROTO.get.call(this); if (!v.trim() || /^\s*-?\d+(\.\d+)?\s*$/.test(v)) return v;
      var n = pick(v, +this.getAttribute('data-a')); return n == null || isNaN(n) ? v : String(n);
    } });
  }
  D.addEventListener('input', function (e) { var x = e.target; if (x && x.matches && x.matches('input.ans')) plain(x); }, true);
})();
