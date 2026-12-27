/* HECprep practice (practice.js), loaded into every course by course.html after srs.js.

   1. Answer box: every exercise gets a place to write the working and the answer, a check,
      and "Find my mistake" (which step the mistake starts in, calculation slips, typical errors).
   2. Photo: the student compares a photo of the working with the solution, step by step.
      The photo stays in memory on the device. The optional AI reading (edge function check-answer)
      only shows up when that function says it is switched on.
   3. Past papers: a player for the papers stored in the page (<script id="hec-papers">).

   What is typed is saved in this browser and in the account (progress row "progress-ans-<course>").
   Strings: i18n.js, keys pr_* and pp_*. */
(function () {
  'use strict';
  if (window.HEC_PRACTICE) return;
  var D = document, I = window.HEC_I18N || { t: function (k) { return k; }, lang: 'en' };
  function t() { return I.t.apply(null, arguments); }
  var SLUG = (new URLSearchParams(location.search).get('c') || '').replace(/[^a-z-]/g, '');
  var CFG = window.HEC_CONFIG || {}, uidn = 0;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, txt) { var b = el('button', cls); b.type = 'button'; b.textContent = txt; return b; }
  function srs() { return window.HEC_SRS || null; }

  /* ---------- numbers and formulas ---------- */
  var A = window.HEC_ANSWER; // answers.js: the many ways to type the same answer
  function clean(s) { return A.clean(s); }
  var FN = { ln: Math.log, log: Math.log, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs, '√': Math.sqrt, racine: Math.sqrt };
  /* small, safe formula reader: + − × ÷ ^ ( ) %, ln, exp, sqrt, e, π, x, and "2x". Returns function(x) or null. */
  function compile(src) {
    var s = clean(src).replace(/\bCHF\b|\bfrancs?\b|\bfr\.?(?=\s|$)|[$€]/gi, '').replace(/\[/g, '(').replace(/\]/g, ')').trim();
    if (!s || s.length > 400) return null;
    var tk = [], m, re = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|(ln|log|exp|sqrt|racine|abs|pi|π|√|e|x)|([-+*\/^()%]))/iy, i = 0;
    while (i < s.length) { if (/^\s*$/.test(s.slice(i))) break; re.lastIndex = i; m = re.exec(s); if (!m) return null; i = re.lastIndex; tk.push(m[1] != null ? { n: +m[1] } : m[2] != null ? { w: m[2].toLowerCase() } : { o: m[3] }); }
    var p = 0, bad = false;
    function peek(o) { return tk[p] && tk[p].o === o; }
    function add() { var a = mul(); while (peek('+') || peek('-')) { var o = tk[p++].o, b = mul(); a = (function (a, b, o) { return function (x) { return o === '+' ? a(x) + b(x) : a(x) - b(x); }; })(a, b, o); } return a; }
    function mul() {
      var a = neg();
      for (;;) {
        if (peek('*') || peek('/')) { var o = tk[p++].o, b = neg(); a = (function (a, b, o) { return function (x) { return o === '*' ? a(x) * b(x) : a(x) / b(x); }; })(a, b, o); }
        else if (tk[p] && (tk[p].w || tk[p].o === '(' || tk[p].n != null)) { var c = pow(); a = (function (a, c) { return function (x) { return a(x) * c(x); }; })(a, c); }
        else return a;
      }
    }
    function neg() { if (peek('-')) { p++; var a = neg(); return function (x) { return -a(x); }; } if (peek('+')) { p++; return neg(); } return pow(); }
    function pow() { var a = pct(); if (peek('^')) { p++; var b = neg(); return function (x) { return Math.pow(a(x), b(x)); }; } return a; }
    function pct() { var a = atom(); while (peek('%')) { p++; a = (function (a) { return function (x) { return a(x) / 100; }; })(a); } return a; }
    function atom() {
      var k = tk[p++]; if (!k) { bad = true; return function () { return NaN; }; }
      if (k.n != null) return function () { return k.n; };
      if (k.o === '(') { var a = add(); if (peek(')')) p++; else bad = true; return a; }
      if (k.w === 'e') return function () { return Math.E; };
      if (k.w === 'pi' || k.w === 'π') return function () { return Math.PI; };
      if (k.w === 'x') return function (x) { return x; };
      if (FN[k.w]) { var f = FN[k.w], g = peek('(') ? atom() : pow(); return function (x) { return f(g(x)); }; }
      bad = true; return function () { return NaN; };
    }
    var f; try { f = add(); } catch (e) { return null; }
    if (bad || p < tk.length) return null;
    f.hasX = tk.some(function (k) { return k.w === 'x'; }); return f;
  }
  function value(src) { var f = compile(src); if (!f || f.hasX) return null; var v = f(0); return isFinite(v) ? v : null; }
  /* a typed number: 1/4, 0,25, 25 %, x = 0.25 …: the reading closest to the target */
  function typed(src, target) { var v = A.pick(src, target == null ? 0 : target); return v == null || isNaN(v) ? null : v; }
  function near(a, b, tol) { return Math.abs(a - b) <= Math.max(tol || 0, 1e-9 + Math.abs(b) * (tol == null ? 0.004 : 0)); }
  function fmt(v) { var a = Math.abs(v), d = a >= 1000 ? 2 : a >= 1 ? 4 : 6; return (+v.toFixed(d)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, function (m, g, o, s) { return s.indexOf('.') >= 0 && o > s.indexOf('.') ? '' : ' '; }).replace('-', '−'); }

  /* text of a piece of the solution with fractions and powers written on one line */
  function flat(html) {
    var d = el('div', '', html);
    [].forEach.call(d.querySelectorAll('svg,script,style,.eqn,dl.where'), function (x) { x.remove(); });
    [].forEach.call(d.querySelectorAll('sub'), function (x) { x.textContent = ''; });
    [].forEach.call(d.querySelectorAll('sup'), function (x) { x.textContent = '^(' + x.textContent + ')'; });
    [].slice.call(d.querySelectorAll('.fq,.fr')).reverse().forEach(function (x) { if (x.children.length === 2) x.textContent = '(' + x.children[0].textContent + ')/(' + x.children[1].textContent + ')'; });
    [].forEach.call(d.querySelectorAll('p,div,li,tr,br,h5'), function (x) { x.insertAdjacentText('afterend', '\n'); });
    [].forEach.call(d.querySelectorAll('td,th'), function (x) { x.insertAdjacentText('afterend', ' ; '); });
    return d.textContent;
  }
  function nums(s) { var out = [], m, re = /(^|[^\w.^(])?(-?\d+(?:\.\d+)?)(\s*%)?/g; s = clean(s).replace(/\^\([^)]*\)/g, ' '); while ((m = re.exec(s))) out.push({ v: +m[2], pc: !!m[3] }); return out; }
  /* the values a piece of solution arrives at: after "=", "≈" or in bold; every number if there is none */
  function results(html) {
    var txt = clean(flat(html)).replace(/=\s*0\s*(?=⇒)/g, ' '), out = [], m, re = /[=≈:]\s*(?:CHF|\$|€|USD)?\s*(-?\d+(?:\.\d+)?)(\s*%)?(?![\d.]*(?:\s*[*\/^]|\())/g;
    while ((m = re.exec(txt))) out.push(+m[1]);
    var d = el('div', '', html); [].forEach.call(d.querySelectorAll('b,strong,.rs,.k3'), function (b) { if (/^\s*\(?\w{1,3}\)\s*$/.test(b.textContent)) return; nums(b.textContent).forEach(function (n) { out.push(n.v); }); });
    var V = A.values(html); // 2/3 in the solution is the value 0.6667, not a 2 and a 3
    if (!out.length) nums(V.list.length ? V.rest : txt).forEach(function (n) { out.push(n.v); });
    V.list.forEach(function (v) { if (!out.some(function (w) { return near(w, v); })) out.push(v); });
    return out.filter(function (v, i) { return out.indexOf(v) === i; });
  }
  /* 0.67 for 2/3: rounded to two decimals or more, with at least two digits that count */
  function short(a, b) { var m = /^-?(\d*)\.(\d{2,4})$/.exec(String(a)); return !!m && (m[1] + m[2]).replace(/^0+/, '').length > 1 && Math.abs(a - b) <= 0.5001 * Math.pow(10, -m[2].length); }
  function hit(v, list) { for (var i = 0; i < list.length; i++) { var w = list[i]; if (near(v, w) || near(v * 100, w) || (Math.abs(w) >= 1 && near(v, w * 100))) return true; } return false; }
  function pattern(v, targets) {
    for (var i = 0; i < targets.length; i++) {
      var w = targets[i]; if (!w || !v) continue; var r = v / w, a = Math.abs(r);
      if (near(r, -1)) return t('pr_p_sign');
      if (a > 0.97 && a < 1.03) return t('pr_p_round');
      if (near(a, 100) || near(a, 0.01)) return t('pr_p_100');
      if (near(a, 12) || near(a, 1 / 12)) return t('pr_p_12');
      if (near(a, 10) || near(a, 0.1) || near(a, 1000) || near(a, 0.001)) return t('pr_p_10');
      if (Math.abs(w) !== 1 && near(v * w, 1)) return t('pr_p_inv');
      if (near(a, 2) || near(a, 0.5)) return t('pr_p_2');
    }
    return '';
  }

  /* ---------- find the mistake ----------
     q: question html · steps: [[title, html]] · fin: html · work: what the student wrote */
  function diagnose(o) {
    var lines = String(o.work || '').split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var steps = o.steps || [], R = steps.map(function (s) { return results(s[0] + ' ' + s[1]); });
    var fin = o.targets && o.targets.length ? o.targets : (o.fin ? results(o.fin) : []);
    var given = nums(flat(o.q || '')).map(function (n) { return n.v; });
    var cand = [], res = { lines: lines.length, slip: null, reached: -1, bad: null, any: false };
    var stepOf = function (v) { for (var k = 0; k < R.length; k++) if (R[k].some(function (w) { return near(v, w); }) || hit(v, R[k])) return k; return -1; };
    var formula = A.stepFinder(steps), rows = [];
    lines.forEach(function (ln, i) { var l = A.split(clean(ln).replace(/^\s*\(?([a-h]|\d{1,2})\)\s*(?![-+*\/^=\s])/, '')); (l.length ? l : [ln]).forEach(function (x) { rows.push([x, i]); }); });
    rows.forEach(function (row) {
      var ln = row[0], i = row[1], kf = formula(ln); if (kf >= 0) { res.any = true; if (kf > res.reached) { res.reached = kf; cand = []; } }
      var okEq = false, parts = ln.replace(/^[a-z]\s*[).]\s+|^\d+\s*[).]\s+/i, '').split(/\s*(?:=|≈|→)\s*/), prev = null;
      parts.forEach(function (p) {
        var v = parts.length > 1 && /^\s*[a-z]\s*$/i.test(p) ? null : value(p); if (v == null) v = value(p.replace(/[a-zA-ZÀ-ÿ_.]+\s*$/, '')); if (v == null) { prev = null; return; }
        if (prev != null && !res.slip && !near(prev.v, v, Math.max(Math.abs(prev.v) * 0.006, roundOf(p))) && !near(prev.v * 100, v, Math.abs(v) * 0.006)) res.slip = { line: i + 1, a: prev.s, b: p.trim(), v: prev.v }; else if (prev != null) okEq = true;
        prev = { v: v, s: p.trim() };
      });
      if (prev == null) return;
      var v = prev.v, k = stepOf(v), okFin = hit(v, fin);
      if (k < 0 && okFin) k = R.length - 1;
      if (k >= 0) { res.any = true; if (k > res.reached) { res.reached = k; cand = []; } }
      else if (!hit(v, given) && !(Number.isInteger(v) && Math.abs(v) <= 3)) cand.push({ line: i + 1, v: v, s: prev.s, sure: !okEq });
    });
    // a value the solution does not show only counts when nothing later agrees again; a correct extra calculation comes last
    res.bad = cand.filter(function (c) { return c.sure; })[0] || (res.reached < steps.length - 1 ? cand[0] : null) || null;
    if (res.slip && (!res.bad || res.slip.line <= res.bad.line)) res.bad = { line: res.slip.line, v: res.slip.v, s: '', slip: true };
    if (res.bad && !res.bad.slip) {
      var next = Math.min(res.reached + 1, Math.max(steps.length - 1, 0));
      res.step = next; res.hint = pattern(res.bad.v, (R[next] || []).concat(fin));
    } else if (res.slip) res.step = Math.min(res.reached + 1, Math.max(steps.length - 1, 0));
    res.fin = fin; res.given = given; res.R = R; res.done = res.reached >= steps.length - 1 && steps.length > 0;
    return res;
  }
  function roundOf(p) { var m = /\.(\d+)/.exec(clean(p)); return m ? 0.51 * Math.pow(10, -m[1].length) : 0.51; }
  function stepName(steps, k) { return '<b>' + (steps[k] ? steps[k][0].replace(/<\/?p>/g, '') : '') + '</b>'; }
  function report(r, steps) {
    var h = '';
    if (!r.lines) return '<p>' + t('pr_need_work') + '</p>';
    if (r.slip) h += '<p class="hp-bad"><b>' + t('pr_slip', r.slip.line) + '</b> ' + t('pr_slip_t', '<span class="hp-m">' + esc(r.slip.a) + '</span>', '<span class="hp-m">' + esc(r.slip.b) + '</span>', '<b class="hp-m">' + fmt(r.slip.v) + '</b>') + '</p>';
    if (!steps.length) return h;
    if (r.bad && !r.bad.slip) {
      if (r.reached >= 0) h += '<p>' + (r.reached === 0 ? t('pr_ok_1') : t('pr_ok_upto', r.reached + 1)) + '</p>';
      h += '<p class="hp-bad">' + (r.any || steps.length > 1 ? t('pr_starts', r.step + 1, stepName(steps, r.step)) : t('pr_nostep', stepName(steps, 0))) + '</p>';
      h += '<p>' + t('pr_starts_line', r.bad.line, '<b class="hp-m">' + (/^[-−]?[\d\s.,'’%]*$/.test(r.bad.s) ? fmt(r.bad.v) : esc(r.bad.s)) + '</b>') + (r.hint ? ' ' + r.hint : '') + '</p>';
    } else if (r.slip) { if (r.reached >= 0 && r.reached < steps.length - 1) h += '<p>' + (r.reached === 0 ? t('pr_ok_1') : t('pr_ok_upto', r.reached + 1)) + ' ' + t('pr_starts', r.step + 1, stepName(steps, r.step)) + '</p>'; }
    else if (r.done) h += '<p class="hp-good">' + t('pr_all_steps') + '</p>';
    else if (r.any) h += '<p class="hp-good">' + t('pr_all_steps') + '</p><p>' + t('pr_stop', r.reached + 1, stepName(steps, r.reached + 1)) + '</p>';
    else h += '<p>' + t('pr_nostep', stepName(steps, 0)) + '</p>';
    return h;
  }

  /* words of a model answer that carry the meaning */
  var STOP = /^(this|that|these|those|with|from|have|been|because|their|there|which|when|what|where|than|then|also|only|more|less|into|over|each|every|both|between|does|must|will|would|should|could|about|after|before|under|same|other|such|here|they|them|your|dans|avec|pour|plus|moins|cette|celui|celle|sont|elle|elles|mais|donc|comme|tout|tous|toute|toutes|entre|leur|leurs|quand|chaque|même|aussi|être|avoir|fait|sans|sous|deux|votre|nous|vous|parce|alors|ainsi|après|avant)$/i;
  function words(s) { var o = [], seen = {}; (flat(s).toLowerCase().match(/[a-zà-ÿ][a-zà-ÿ-]{3,}/g) || []).forEach(function (w) { if (STOP.test(w)) return; var k = w.slice(0, 6); if (!seen[k]) { seen[k] = 1; o.push(w); } }); return o; }

  /* ---------- saved work ---------- */
  var KEY = 'hec.ans.' + SLUG, ROW = 'progress-ans-' + SLUG, S = { a: {}, p: {}, r: null }, timer = null, loaded = false;
  try { var raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && raw.a) S = raw; S.p = S.p || {}; } catch (e) {}
  function keep(now) {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    clearTimeout(timer); timer = setTimeout(push, now ? 0 : 2500);
  }
  async function push() {
    var x = srs(), sb = x && x.client(); if (!sb || !loaded || !SLUG) return;
    try { var u = await x.uid(); if (u) await sb.from('progress').upsert({ user_id: u, key: ROW, state: JSON.stringify(S), updated: Date.now() }); } catch (e) {}
  }
  async function pull() {
    var x = srs(), sb = x && x.client(); if (!sb || !SLUG) return;
    try {
      var u = await x.uid(); if (!u) return;
      var r = await sb.from('progress').select('state').eq('user_id', u).eq('key', ROW).maybeSingle();
      if (r.error) return;
      if (r.data && r.data.state) {
        var o = JSON.parse(r.data.state), ch = false;
        Object.keys(o.a || {}).forEach(function (k) { if (!S.a[k] || (S.a[k].t || 0) < (o.a[k].t || 0)) { S.a[k] = o.a[k]; ch = true; } });
        Object.keys(o.p || {}).forEach(function (k) { if (!S.p[k] || (S.p[k].t || 0) < (o.p[k].t || 0)) { S.p[k] = o.p[k]; ch = true; } });
        if (ch) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} D.dispatchEvent(new CustomEvent('hec-ans')); }
      }
      loaded = true;
    } catch (e) {}
  }
  function item(id) { return S.a[id] || (S.a[id] = {}); }
  function setItem(id, o) { var x = item(id); for (var k in o) x[k] = o[k]; x.t = Date.now(); keep(); }

  /* ---------- writing equations: a row of maths keys, and what was typed shown as maths ---------- */
  var KEYS = [['frac', '<span class="hp-fr"><span>a</span><span>b</span></span>', '(', ')/(', ')'], ['pow', '<i>x</i><sup>n</sup>', '', '^(', ')'], ['sqrt', '√<span class="hp-rt"><i>x</i></span>', 'sqrt(', '', ')'], ['sub', '<i>x</i><sub>1</sub>', '', '_', ''], ['paren', '( )', '(', '', ')'], ['mul', '×', '', '*', ''], ['eq', '=', '', ' = ', ''], ['approx', '≈', '', ' ≈ ', ''], ['prime', '<i>f</i> ′', '', "'", ''], ['ln', 'ln', 'ln(', '', ')'], ['exp', '<i>e</i><sup>x</sup>', 'e^(', '', ')'], ['lambda', 'λ', '', 'λ', '']];
  function keys(fields) {
    var b = el('div', 'hp-keysbar'), last = fields[fields.length - 1]; b.setAttribute('role', 'group'); b.setAttribute('aria-label', t('mk_bar'));
    [].forEach.call(fields, function (f) { f.addEventListener('focus', function () { last = f; }); });
    KEYS.forEach(function (k) {
      var x = btn('hp-key', ''); x.innerHTML = k[1]; x.setAttribute('aria-label', t('mk_' + k[0])); x.title = t('mk_' + k[0]); x.addEventListener('mousedown', function (e) { e.preventDefault(); });
      x.onclick = function () {
        var v = last.value, a = last.selectionStart, z = last.selectionEnd, sel = v.slice(a, z), ins, at;
        if (k[2] && k[3]) { ins = k[2] + sel + k[3] + k[4]; at = sel ? (k[2] + sel + k[3]).length : k[2].length; } // fraction
        else if (k[2]) { ins = k[2] + sel + k[4]; at = sel ? ins.length : k[2].length; }
        else { ins = sel + k[3] + k[4]; at = (sel + k[3]).length; }
        last.focus(); last.setRangeText(ins, a, z, 'end'); last.setSelectionRange(a + at, a + at); last.dispatchEvent(new Event('input', { bubbles: true }));
      }; b.appendChild(x);
    }); return b;
  }
  function look(f) {
    var p = el('div', 'hp-pv'), wait = null; p.hidden = true; p.setAttribute('role', 'group'); p.setAttribute('aria-label', t('mk_seen')); f.insertAdjacentElement('afterend', p);
    function draw() {
      var h = ''; f.value.slice(0, 6000).split('\n').forEach(function (ln) {
        var l = A.split(clean(ln)); if (!l.length) return; var o = '';
        l.forEach(function (c) { var v = null; try { v = A.preview(c); } catch (e) {} if (!v || v.state === 'words') return;
          var m = v.state === 'true' ? '<b class="ok">✓ ' + t('mk_true') + '</b>' : v.state === 'always' ? '<b class="ok">✓ ' + t('mk_always') + '</b>' : v.state === 'false' ? '<b class="no">✕ ' + t('mk_false', fmt(v.value)) + '</b>' : v.state === 'differ' ? '<b class="no">✕ ' + t('mk_differ') + '</b>' : '';
          o += '<span class="hp-eq">' + (v.html ? '<span class="hp-mt">' + v.html + '</span>' : '<span class="hp-open"><span class="hp-m">' + esc(c) + '</span> · ' + t('mk_open') + '</span>') + m + '</span>'; });
        if (o) h += '<div>' + o + '</div>';
      }); p.innerHTML = h; p.hidden = !h;
    }
    f.addEventListener('input', function () { clearTimeout(wait); wait = setTimeout(draw, 180); }); f.hpDraw = draw; setTimeout(draw, 0);
  }

  /* ---------- the answer box ----------
     o: {id, q, steps, fin, final (show the "your answer" field), targets, sec:[id,title], mistake (srs item id), compact} */
  function box(host, o) {
    var st = item(o.id), n = ++uidn, w = el('div', 'hp-box');
    w.innerHTML = '<label class="hp-l" for="hpw' + n + '">' + t('pr_work') + '</label><textarea id="hpw' + n + '" class="hp-work" rows="4" spellcheck="false" autocapitalize="off" placeholder="' + esc(t('pr_work_hint')) + '"></textarea>' +
      (o.final ? '<label class="hp-l" for="hpf' + n + '">' + t('pr_final') + '</label><textarea id="hpf' + n + '" class="hp-final" rows="1" spellcheck="false" placeholder="' + esc(t('pr_final_hint')) + '" aria-describedby="hph' + n + '"></textarea><p class="hp-small hp-how" id="hph' + n + '">' + t('pr_type_hint') + '</p>' : '') +
      '<div class="hp-row"></div><div class="hp-photo" hidden></div><div class="hp-fb" role="status" aria-live="polite"></div>';
    var all = (o.q || '') + (o.fin || '') + (o.steps || []).join(' '); if (/class="(m|mx|eq|fx)"|\d\s*[×÷=]|[=≈]\s*-?\d/.test(all)) w.insertBefore(keys(w.querySelectorAll('textarea')), w.firstChild); [].forEach.call(w.querySelectorAll('textarea'), look);
    var work = w.querySelector('.hp-work'), fin = w.querySelector('.hp-final'), row = w.querySelector('.hp-row'), fb = w.querySelector('.hp-fb'), ph = w.querySelector('.hp-photo');
    work.value = st.w || ''; if (fin) fin.value = st.v || '';
    function grow(x) { x.style.height = 'auto'; x.style.height = Math.max(x.scrollHeight + 2, x === work ? 96 : 44) + 'px'; }
    [work, fin].forEach(function (x) { if (!x) return; x.addEventListener('input', function () { grow(x); var d = {}; d[x === work ? 'w' : 'v'] = x.value.slice(0, 6000); setItem(o.id, d); }); });
    D.addEventListener('hec-ans', function () { var s = item(o.id); if (!w.contains(D.activeElement)) { work.value = s.w || ''; if (fin) fin.value = s.v || ''; [work, fin].forEach(function (x) { if (x && x.hpDraw) x.hpDraw(); }); } });
    var go = btn('btn hp-go', t(o.final ? 'pr_check' : 'pr_find')); row.appendChild(go);
    var file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.className = 'hp-file'; file.id = 'hpp' + n; file.setAttribute('aria-label', t('pr_photo'));
    var fl = el('label', 'btn sec2 hp-cam', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>' + t('pr_photo') + '</span>'); fl.htmlFor = file.id;
    if ((o.steps || []).length) { row.appendChild(file); row.appendChild(fl); }
    go.addEventListener('click', function () { check(); });
    file.addEventListener('change', function () { var f = file.files && file.files[0]; if (f) openPhoto(f); file.value = ''; });
    setTimeout(function () { grow(work); if (fin) grow(fin); }, 0);

    function links(step) {
      var h = '';
      if (step != null && o.steps[step]) h += '<details class="hp-step"><summary>' + t('pr_show_step', step + 1) + '</summary><div class="hp-stepb">' + o.steps[step][1] + '</div></details>';
      if (o.sec && o.sec[0]) h += '<p class="hp-read"><a href="#" data-sec="' + esc(o.sec[0]) + '">' + t('pr_reread', esc(o.sec[1] || '')) + '</a></p>';
      return h;
    }
    function wrong() { setItem(o.id, { ok: 0 }); if (o.mistake && srs()) { try { srs().addMistake(SLUG, o.mistake); } catch (e) {} return '<p class="hp-small">' + t('pr_to_mist') + '</p>'; } return ''; }
    function show(kind, h) { fb.className = 'hp-fb on ' + kind; fb.innerHTML = h; }
    fb.addEventListener('click', function (e) { var a = e.target.closest('a[data-sec]'); if (a) { e.preventDefault(); openSection(a.dataset.sec); } });

    function check() {
      var W = work.value.trim(), F = fin ? fin.value.trim() : '';
      if (!W && !F) { show('info', '<p>' + t('pr_empty') + '</p>'); (fin || work).focus(); return; }
      var G = fin ? A.grade({ q: o.q, fin: o.fin, steps: o.steps || [], text: F || W, working: !F }) : null;
      if (G && F && W && G.missing.length && !G.wrong.length) { var G2 = A.grade({ q: o.q, fin: o.fin, steps: o.steps || [], text: F + '\n' + W }); if (G2.ok > G.ok) G = G2; }
      if (G) { formulas(G, F || W); return; }
      var r = diagnose({ q: o.q, steps: o.steps || [], fin: o.fin, targets: o.targets, work: W });
      if (!fin) { // the course's own fields already mark the result
        var bad = r.slip || r.bad; show(bad ? 'bad' : 'good', report(r, o.steps || []) + (bad ? links(r.step) + wrong() : '')); return;
      }
      if (!F && W) { var last = W.split('\n').pop().split(/=|≈/).pop(); F = last; }
      var want = r.fin.filter(function (v) { return !hit(v, r.given) || r.fin.length === 1; }); if (!want.length) want = r.fin;
      var got = nums(F).map(function (x) { return x.v; }), fv = value(F); if (fv != null) got.push(fv);
      F.split('\n').forEach(function (l) { A.split(clean(l)).forEach(function (c) { A.numbers(c).forEach(function (v) { got.push(v); }); }); });
      if (!want.length || (!got.length && words(F).length)) { textCheck(F || W, r); return; }
      var okn = want.filter(function (v) { return got.some(function (g) { return near(g, v) || near(g * 100, v) || near(g, v * 100, Math.abs(v) * 0.4) || short(g, v) || short(v, g); }); }).length;
      if (okn === want.length) { setItem(o.id, { ok: 1 }); show('good', '<p class="hp-good"><b>' + t('pr_right_all') + '</b></p>' + (r.slip ? report(r, []) : '')); return; }
      var Q = A.equations({ fin: o.fin, steps: o.steps || [], text: F }); // the equation is right, the number is not there yet
      if (Q.length && (!okn || Q.length === A.split(clean(F)).length)) { setItem(o.id, { ok: 0 }); show('info', '<p class="hp-good"><b>' + t('pr_eq_right', Q.map(function (c) { return '<span class="hp-m">' + esc(c.raw) + '</span>'; }).join(', ')) + '</b></p>'); differently(F); return; }
      var h = '<p class="hp-bad"><b>' + (okn ? t('pr_part', okn, want.length) : t('pr_wrong')) + '</b>', extra = got.filter(function (g) { return !hit(g, want) && !hit(g, r.fin) && !want.some(function (v) { return short(g, v) || short(v, g); }); });
      if (okn && !extra.length) { h += ' ' + (want.length - okn === 1 ? t('pr_missing_1') : t('pr_missing', want.length - okn)) + '</p>'; show('info', h + (W ? report(r, o.steps || []) : '')); setItem(o.id, { ok: 0 }); return; }
      h += '</p>';
      var g = extra[0], k = -1; if (g != null) for (var i = 0; i < r.R.length; i++) if (hit(g, r.R[i])) k = i;
      if (g != null) { var p = pattern(g, want); if (p) h += '<p>' + p + '</p>'; else if (k >= 0 && k < r.R.length - 1) h += '<p>' + t('pr_p_step', k + 1) + '</p>'; else if (hit(g, r.given)) h += '<p>' + t('pr_p_given') + '</p>'; }
      h += W ? report(r, o.steps || []) : '<p>' + t('pr_need_work') + '</p>';
      show('bad', h + links(W ? r.step : null) + wrong()); differently(F || W);
    }
    /* answers with letters (MRS = a/b): answers.js says which results fit, however they are written */
    function formulas(G, F) {
      var m = function (c) { return '<span class="hp-m">' + esc(c.raw) + '</span>'; }, h = '', pw = G.power ? '<p class="hp-small">' + t('pr_power') + '</p>' : '';
      if (G.right.length && !G.ok && !G.wrong.length) { show('info', '<p class="hp-good"><b>' + t('pr_eq_right', G.right.map(m).join(', ')) + '</b></p>'); differently(F); return; }
      if (G.right.length) h += '<p class="hp-good">' + t('pr_eq_ok', G.right.slice(0, 4).map(m).join(', ')) + '</p>';
      if (!G.claims || (!G.ok && !G.wrong.length)) { textCheck(F, null, G.unread.length ? t('pr_unread', G.unread.map(m).join(', ')) + ' ' + t('pr_type_hint') : ''); return; }
      if (G.wrong.length) h += '<p>' + t('pr_look') + '</p><ul class="hp-look">' + G.wrong.slice(0, 6).map(function (c) { return '<li>' + (c.item ? esc(c.item) + ') ' : '') + m(c) + '</li>'; }).join('') + '</ul>';
      if (G.unread.length) h += '<p>' + t('pr_unread', G.unread.slice(0, 4).map(m).join(', ')) + ' ' + t('pr_type_hint') + '</p>';
      if (G.ok === G.n) {
        if (G.wrong.length) { setItem(o.id, { ok: 0 }); show('info', '<p class="hp-good"><b>' + t('pr_right_all') + '</b></p>' + h + pw); differently(F); return; }
        if (G.open) { textCheck(F, null, '<b class="hp-good">' + t('pr_formulas_ok') + '</b>' + (G.power ? ' ' + t('pr_power') : '')); return; }
        setItem(o.id, { ok: 1 }); show('good', '<p class="hp-good"><b>' + t('pr_right_all') + '</b></p>' + h + pw); return;
      }
      setItem(o.id, { ok: 0 }); var head = '<p class="' + (G.wrong.length ? 'hp-bad' : 'hp-good') + '"><b>' + (G.ok ? t('pr_part', G.ok, G.n) : t('pr_wrong')) + '</b>' + (G.wrong.length ? '' : ' ' + (G.missing.length === 1 ? t('pr_missing_1') : t('pr_missing', G.missing.length))) + '</p>';
      if (G.wrong.length) show('bad', head + h + pw + links(null) + wrong()); else show('info', head + h + pw);
      differently(F);
    }
    /* never a dead end: the student can compare with the model answer and decide */
    function differently(F) { var rw = el('div', 'hp-row'), b = btn('btn sec2', t('pr_differently')); rw.appendChild(b); fb.appendChild(rw); b.onclick = function () { textCheck(F, null, ' '); var y = fb.querySelector('.hp-row .btn'); if (y) y.focus({ preventScroll: true }); }; }
    function textCheck(F, r, lead) {
      var model = o.fin && words(o.fin).length ? o.fin : (o.steps && o.steps.length ? o.steps.map(function (s) { return s[1]; }).join('') : o.fin || '');
      var mw = words(model).slice(0, 14), low = F.toLowerCase(), have = mw.filter(function (x) { return low.indexOf(x.slice(0, 5)) >= 0; }), miss = mw.filter(function (x) { return have.indexOf(x) < 0; });
      var h = lead != null ? (lead.trim() ? '<p>' + lead + '</p>' : '') + '<p>' + t('pr_compare') + '</p>' : '<p>' + t('pr_text_cmp') + '</p>' + (have.length ? '<p class="hp-words"><b>' + t('pr_text_have') + '</b> ' + have.map(function (x) { return '<span class="ok">' + esc(x) + '</span>'; }).join(' ') + '</p>' : '') + (miss.length ? '<p class="hp-words"><b>' + t('pr_text_miss') + '</b> ' + miss.slice(0, 8).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join(' ') + '</p>' : '');
      h += '<div class="hp-model"><b>' + t('pr_text_model') + '</b><div>' + model + '</div></div><p><b>' + t('pr_text_q') + '</b></p>';
      show('info', h); var rw = el('div', 'hp-row'), y = btn('btn', t('pr_yes')), no = btn('btn sec2', t('pr_no')); rw.appendChild(y); rw.appendChild(no); fb.appendChild(rw);
      y.onclick = function () { setItem(o.id, { ok: 1 }); if (o.mistake && srs() && srs().resolveMistake) try { srs().resolveMistake(SLUG, o.mistake); } catch (e) {} show('good', '<p class="hp-good"><b>' + t('pr_right') + '</b></p>'); };
      no.onclick = function () { show('bad', '<p class="hp-bad"><b>' + t('pr_wrong') + '</b></p>' + links(null) + wrong()); };
    }

    /* photo: shown next to the solution, one step at a time */
    function openPhoto(f) {
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        fl.querySelector('span').textContent = t('pr_photo_again'); ph.hidden = false;
        ph.innerHTML = '<div class="hp-pic"><img alt="' + esc(t('pr_photo_alt')) + '"><p class="hp-small">' + t('pr_photo_note') + '</p></div><div class="hp-walk"></div>'; ph.querySelector('img').src = url;
        var wk = ph.querySelector('.hp-walk'), a = btn('btn', t('pr_photo_go')), d = btn('btn sec2', t('pr_photo_drop')), rw = el('div', 'hp-row'); rw.appendChild(a); rw.appendChild(d); wk.appendChild(rw);
        d.onclick = function () { ph.hidden = true; ph.innerHTML = ''; URL.revokeObjectURL(url); fl.querySelector('span').textContent = t('pr_photo'); };
        a.onclick = function () { walk(wk, 0, []); };
        aiStatus().then(function (s) { if (!s || !s.enabled || !a.isConnected) return; var b = btn('btn sec2', t('pr_ai')); rw.insertBefore(b, d); b.onclick = function () { askAI(wk, img, s); }; });
      };
      img.onerror = function () { URL.revokeObjectURL(url); show('info', '<p>' + t('pr_photo_bad') + '</p>'); };
      img.src = url;
    }
    function walk(wk, k, skipped) {
      var N = o.steps.length;
      if (k >= N) {
        wk.innerHTML = '<div class="hp-fb on good"><p class="hp-good"><b>' + (skipped.length ? t('pr_walk_skip', skipped.map(function (i) { return t('pr_walk', i + 1, N); }).join(', ')) : t('pr_walk_ok')) + '</b></p></div>'; setItem(o.id, { ok: 1 });
        var rr = btn('btn sec2', t('pr_again')); rr.onclick = function () { walk(wk, 0, []); }; wk.appendChild(rr); return;
      }
      wk.innerHTML = '<p class="hp-small">' + t('pr_walk', k + 1, N) + '</p><div class="hp-one"><h5 tabindex="-1">' + o.steps[k][0] + '</h5>' + o.steps[k][1] + '</div><p><b>' + t('pr_walk_q') + '</b></p>';
      var rw = el('div', 'hp-row'), a = btn('btn', t('pr_same')), b = btn('btn sec2', t('pr_diff')), c = btn('btn sec2', t('pr_skip')); [a, b, c].forEach(function (x) { rw.appendChild(x); }); wk.appendChild(rw);
      a.onclick = function () { walk(wk, k + 1, skipped); }; c.onclick = function () { walk(wk, k + 1, skipped.concat(k)); };
      b.onclick = function () {
        wk.innerHTML = '<div class="hp-fb on bad"><p class="hp-bad">' + t('pr_starts', k + 1, stepName(o.steps, k)) + '</p><p><b>' + t('pr_why') + '</b></p><div class="hp-row hp-why"></div><div class="hp-tip"></div></div>';
        ['formula', 'number', 'calc', 'sign', 'idea'].forEach(function (r) { var x = btn('btn sec2', t('pr_r_' + r)); x.setAttribute('aria-pressed', 'false'); x.onclick = function () { [].forEach.call(wk.querySelectorAll('.hp-why button'), function (y) { y.setAttribute('aria-pressed', String(y === x)); }); wk.querySelector('.hp-tip').innerHTML = '<p>' + t('pr_t_' + r) + '</p>'; }; wk.querySelector('.hp-why').appendChild(x); });
        var box2 = wk.querySelector('.hp-fb'); box2.insertAdjacentHTML('beforeend', links(k) + wrong()); box2.addEventListener('click', function (e) { var y = e.target.closest('a[data-sec]'); if (y) { e.preventDefault(); openSection(y.dataset.sec); } });
        var rr = btn('btn sec2', t('pr_again')); rr.onclick = function () { walk(wk, 0, []); }; wk.appendChild(rr);
      };
      if (k) { var h5 = wk.querySelector('h5'); h5.focus({ preventScroll: true }); }
    }
    function askAI(wk, img, s) {
      wk.innerHTML = '<p>' + t('pr_ai_ask') + '</p><p class="hp-small">' + t('pr_ai_left', s.left) + '</p>';
      var rw = el('div', 'hp-row'), a = btn('btn', t('pr_ai_go')), c = btn('btn sec2', t('pr_cancel')); rw.appendChild(a); rw.appendChild(c); wk.appendChild(rw);
      c.onclick = function () { walk(wk, 0, []); };
      a.onclick = async function () {
        wk.innerHTML = '<p role="status">' + t('pr_ai_wait') + '</p>';
        try {
          var sc = Math.min(1, 1500 / Math.max(img.naturalWidth, img.naturalHeight)), cv = D.createElement('canvas'); cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          var r = await callFn('POST', { course: SLUG, lang: I.lang, question: flat(o.q || '').slice(0, 4000), steps: o.steps.map(function (x) { return [flat(x[0]).trim(), flat(x[1]).trim()]; }), final: flat(o.fin || '').slice(0, 2000), image: cv.toDataURL('image/jpeg', 0.85).split(',')[1] });
          if (r.status === 429) { aiP = null; wk.innerHTML = '<p>' + t('pr_ai_none') + '</p>'; more(); return; }
          if (!r.ok) throw 0; var j = await r.json(); aiP = null;
          var k = typeof j.step === 'number' && j.step >= 1 && j.step <= o.steps.length ? j.step - 1 : null;
          wk.innerHTML = '<div class="hp-fb on ' + (j.correct ? 'good' : 'bad') + '"><p class="' + (j.correct ? 'hp-good' : 'hp-bad') + '">' + (j.correct ? '<b>' + t('pr_right_all') + '</b>' : k != null ? t('pr_starts', k + 1, stepName(o.steps, k)) : '<b>' + t('pr_wrong') + '</b>') + '</p>' + (j.explain ? '<p>' + esc(j.explain) + '</p>' : '') + '<p class="hp-small">' + t('pr_ai_warn') + '</p>' + (j.correct ? '' : links(k) + wrong()) + '</div>'; more();
        } catch (e) { wk.innerHTML = '<p>' + t('pr_ai_fail') + '</p>'; more(); }
        function more() { var b = btn('btn sec2', t('pr_photo_go')); b.onclick = function () { walk(wk, 0, []); }; wk.appendChild(b); }
      };
    }
    host.appendChild(w);
    return { el: w, check: check };
  }
  var aiP = null;
  async function callFn(method, body) { var x = srs(), sb = x && x.client(), s = (await sb.auth.getSession()).data.session; return fetch(CFG.SUPABASE_URL + '/functions/v1/check-answer', { method: method, headers: { Authorization: 'Bearer ' + s.access_token, apikey: CFG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); }
  function aiStatus() { if (!CFG.AI_CHECK) return Promise.resolve(null); if (!aiP) aiP = callFn('GET').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); return aiP; }

  function openSection(id) {
    var a = D.getElementById(id), nt = D.querySelector('[role=tab][data-tab=notes]'); if (!a) return;
    var tp = a.closest('.topic'); if (nt) nt.click();
    if (tp) { var link = D.querySelector('.pagebar a[data-t="' + tp.id + '"]') || D.querySelector('.pagebar a[data-p="' + tp.id + '"]'); if (link) link.click(); else location.hash = 'notes-' + tp.id.toLowerCase(); }
    setTimeout(function () { a.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); var h = a.querySelector('h3'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, 80);
  }

  /* ---------- every exercise gets an answer box ---------- */
  var bankMap = null;
  function bank() { if (!bankMap) bankMap = (srs() ? srs().bank(SLUG) : Promise.reject()).then(function (b) { var m = { b: b, ex: {}, quiz: {} }; (b.ex || []).forEach(function (e) { m.ex[e.id] = e; }); (b.quiz || []).forEach(function (q) { m.quiz[q.q.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()] = q; }); return m; }).catch(function () { return { b: null, ex: {}, quiz: {} }; }); return bankMap; }
  function stepsOf(root) { return [].map.call(root.querySelectorAll('.steps > .st'), function (s) { var h = s.querySelector('h5'), c = s.cloneNode(true), hh = c.querySelector('h5'); if (hh) hh.remove(); return [h ? h.innerHTML : '', c.innerHTML]; }).filter(function (s) { return s[0] || s[1]; }); }
  async function dress(d) {
    if (d.__hp) return; d.__hp = 1;
    var body = d.querySelector('.body') || d, id = d.dataset.id, prob = body.querySelector('.prob'); if (!id || !prob) return;
    var M = await bank(), e = M.ex['e-' + id] || null; if (!d.isConnected) return;
    var steps = stepsOf(body), fe = body.querySelector('.steps .fin'), fin = fe ? fe.innerHTML : ''; if (!steps.length && e) { steps = e.steps || []; fin = fin || e.fin || ''; }
    if (!steps.length && fin) steps = [[t('pp_sol'), fin]];
    var xf = body.querySelector('.xfb');
    if (xf && e && e.sec) new MutationObserver(function () { // Computer Models: a wrong answer says which part of the notes to read again
      if (!xf.querySelector('.nomsg') || xf.querySelector('.hp-read')) return;
      var a = el('a', 'hp-read'); a.href = '#'; a.textContent = t('pr_reread', srs().secTitle(M.b, e.sec)); a.onclick = function (ev) { ev.preventDefault(); openSection(e.sec); };
      xf.appendChild(D.createTextNode(' ')); xf.appendChild(a);
    }).observe(xf, { attributes: true, childList: true });
    if (!steps.length) return;
    var own = body.querySelector('.ans,.ans-sel,.xin,.xopt,.mcq input,.mcq button,select,textarea,.xwrap button.xo'), sec = e && e.sec ? [e.sec, srs().secTitle(M.b, e.sec)] : null;
    var o = { id: 'e-' + id, q: prob.innerHTML, steps: steps, fin: fin, final: !own, sec: sec, mistake: e ? 'e-' + id : null };
    var place = body.querySelector('.sol') || body.querySelector('.markrow'), host = el('div', 'hp-host');
    if (place) place.parentNode.insertBefore(host, place); else body.appendChild(host);
    if (!own) { box(host, o); return; }
    // the exercise already has answer fields: the working comes behind one button
    var b = btn('hp-more', t('pr_open')); b.setAttribute('aria-expanded', 'false'); host.appendChild(b); var made = false, inner = el('div'); inner.hidden = true; host.appendChild(inner);
    b.onclick = function () { if (!made) { made = true; box(inner, o); } inner.hidden = !inner.hidden; b.setAttribute('aria-expanded', String(!inner.hidden)); };
    if (item(o.id).w) b.click();
  }
  D.addEventListener('keydown', function (e) { // Enter checks a one-line answer (Computer Models)
    if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('.xwrap input.xin')) return;
    var b = e.target.closest('.xwrap').querySelector('[data-act=check]'); if (b) { e.preventDefault(); b.click(); }
  });
  function scan() {
    [].forEach.call(D.querySelectorAll('#v-exercises details[data-id][open]'), dress);
    [].forEach.call(D.querySelectorAll('#paper.reviewing .part, .paper.reviewing .part'), dressPart);
  }
  /* long questions of the older papers: after handing in, the working can be checked too */
  function dressPart(p) {
    if (p.__hp) return; p.__hp = 1; var ta = p.querySelector('textarea[data-a]'), hs = p.querySelector('.hidden-sol'); if (!ta || !hs) return;
    var steps = stepsOf(hs), fe = hs.querySelector('.fin'), qc = p.closest('.qcard'), pr = qc && qc.querySelector('.prob'); if (!steps.length) return;
    var b = btn('hp-more', t('pr_find')), out = el('div', 'hp-fb'); out.setAttribute('role', 'status'); ta.insertAdjacentElement('afterend', b); b.insertAdjacentElement('afterend', out);
    b.onclick = function () { var r = diagnose({ q: (pr ? pr.innerHTML : '') + (p.firstElementChild ? p.firstElementChild.innerHTML : ''), steps: steps, fin: fe ? fe.innerHTML : '', work: ta.value }); out.className = 'hp-fb on ' + (r.lines ? r.slip || r.bad ? 'bad' : 'good' : 'info'); out.innerHTML = report(r, steps); };
  }
  /* mini test: a wrong answer says which part of the notes to read again */
  async function quizHelp(w) {
    var why = w.querySelector('.qz-why'); if (!why || why.hidden || !why.classList.contains('wrong') || why.querySelector('.hp-read')) return;
    var M = await bank(), tx = w.querySelector('.qz-text'), q = tx && M.quiz[tx.textContent.replace(/\s+/g, ' ').trim()]; if (!q || !q.sec || why.querySelector('.hp-read')) return;
    var a = el('a', 'hp-read'); a.href = '#'; a.textContent = t('pr_reread', srs().secTitle(M.b, q.sec)); a.onclick = function (e) { e.preventDefault(); openSection(q.sec); }; why.appendChild(D.createTextNode(' ')); why.appendChild(a);
  }

  /* ---------- past papers ---------- */
  var P = null, run = null, tick = null, root = null;
  function shuffled(q, i) { return q.f[i].o; }
  function pkey(k) { return S.p[k] || (S.p[k] = {}); }
  function ans(k, qn) { var x = pkey(k); x.v = x.v || {}; return x.v[qn] || (x.v[qn] = []); }
  function topicName(id) { return P.topics[id] || id; }
  function mount() {
    var s = D.getElementById('hec-papers'); if (!s) return; try { P = JSON.parse(s.textContent); } catch (e) { return; }
    var v = D.getElementById('v-papers'); if (!v) return; root = el('div', 'hp-papers'); root.id = 'hec-pp';
    var old = v.querySelector('#pptop,.pp-top,.paperpick'); var hd = v.querySelector('h2'); if (hd) hd.insertAdjacentElement('afterend', root); else v.insertBefore(root, v.firstChild);
    if (old) { var h = el('h3', 'hp-old', t('pp_older')); root.insertAdjacentElement('afterend', h); }
    root.addEventListener('click', function (e) { var a = e.target.closest('a[data-sec]'); if (a) { e.preventDefault(); openSection(a.dataset.sec); } });
    list();
  }
  function count(k, n) { return n === 1 ? t(k + '_1') : t(k, n); }
  function list() {
    stop(); run = null; root.classList.remove('running'); var h = '<p class="hp-lead">' + t('pp_lead') + '</p>', tp = {};
    P.papers.forEach(function (p) { p.qs.forEach(function (q) { tp[q.tp] = (tp[q.tp] || 0) + 1; }); });
    h += '<div class="hp-pick"><label for="hp-topic">' + t('pp_topic') + '</label><select id="hp-topic"><option value="">' + t('pp_all') + '</option>' + P.order.filter(function (x) { return tp[x]; }).map(function (x) { return '<option value="' + x + '">' + esc(topicName(x)) + ' (' + tp[x] + ')</option>'; }).join('') + '</select></div>';
    ['F', 'M', 'R', 'X'].forEach(function (kind) {
      var l = P.papers.filter(function (p) { return p.kind === kind; }); if (!l.length) return;
      h += '<h3 class="hp-gh">' + t('pp_' + kind) + '</h3><ul class="hp-list">' + l.map(function (p) {
        var s = S.p[p.k] || {}, open = s.v && Object.keys(s.v).length && !s.done;
        return '<li><div class="hp-pt"><b>' + esc(p.t) + '</b><span>' + count('pp_q', p.qs.length) + ' · ' + t('pp_min', p.min) + '</span></div><span class="hp-st' + (s.best != null ? ' done' : open ? ' open' : '') + '">' + (s.best != null ? t('pp_best', s.best) : open ? t('pp_open') : t('pp_new')) + '</span>' +
          '<div class="hp-pb"><button type="button" class="btn" data-p="' + p.k + '" aria-label="' + esc((open ? t('pp_go') : t('pp_start')) + ': ' + p.t) + '">' + (open ? t('pp_go') : t('pp_start')) + '</button><button type="button" class="btn sec2" data-p="' + p.k + '" data-timed="1" aria-label="' + esc(t('pp_timed') + ': ' + p.t) + '">' + t('pp_timed') + '</button></div></li>';
      }).join('') + '</ul>';
    });
    root.innerHTML = h;
    root.querySelector('#hp-topic').onchange = function () { if (this.value) openTopic(this.value); };
    [].forEach.call(root.querySelectorAll('[data-p]'), function (b) { b.onclick = function () { openPaper(b.dataset.p, !!b.dataset.timed); }; });
  }
  function openTopic(x) { var qs = []; P.papers.forEach(function (p) { p.qs.forEach(function (q) { if (q.tp === x) qs.push({ p: p, q: q }); }); }); start({ k: 't-' + x, t: t('pp_topic_t', topicName(x)), qs: qs, topic: true }); }
  function openPaper(k, timed) {
    var p = P.papers.filter(function (x) { return x.k === k; })[0], s = pkey(k); if (s.done || timed) { s.v = {}; s.done = 0; s.m = {}; s.t = Date.now(); keep(); }
    start({ k: k, t: p.t, qs: p.qs.map(function (q) { return { p: p, q: q }; }), timed: timed ? p.min : 0 });
  }
  function stop() { clearInterval(tick); tick = null; }
  function hasVal(v) { return v && v.some(function (x) { return x != null && x !== '' && !(Array.isArray(x) && !x.length); }); }
  function start(r) {
    run = r; root.classList.add('running'); var G = null;
    var h = '<div class="hp-bar"><button type="button" class="btn sec2 hp-back">← ' + t('pp_back') + '</button><b class="hp-t" tabindex="-1">' + esc(r.t) + '</b><span class="hp-cnt"></span>' + (r.timed ? '<span class="hp-clock" role="timer" aria-label="' + t('pp_left') + '"></span>' : '') + '</div><div class="hp-qs"></div>' + (r.topic ? '' : '<div class="hp-end"><button type="button" class="btn hp-sub">' + t('pp_submit') + '</button><div class="hp-res" role="status" aria-live="polite"></div></div>');
    root.innerHTML = h; var box0 = root.querySelector('.hp-qs');
    r.cards = r.qs.map(function (x, i) { if (x.q.g && !r.topic) box0.appendChild(el('div', 'hp-group', x.q.g)); var c = card(x, i); box0.appendChild(c.el); return c; });
    root.querySelector('.hp-back').onclick = function () { list(); scrollTo(0, 0); };
    var sb = root.querySelector('.hp-sub'); if (sb) sb.onclick = function () { ask(sb); };
    tally();
    if (r.timed) { r.end = Date.now() + r.timed * 60000; var ck = root.querySelector('.hp-clock'); var f = function () { var m = Math.max(0, r.end - Date.now()), s = Math.floor(m / 1000); ck.textContent = Math.floor(s / 3600) + ':' + ('0' + Math.floor(s % 3600 / 60)).slice(-2) + ':' + ('0' + s % 60).slice(-2); ck.classList.toggle('low', m < 600000); if (m <= 0) { stop(); submit(t('pp_time_up')); } }; f(); tick = setInterval(f, 500); }
    var pg = root.getBoundingClientRect().top + scrollY - ((D.querySelector('.top') || {}).offsetHeight || 70) - 16; scrollTo(0, Math.max(0, pg)); root.querySelector('.hp-t').focus({ preventScroll: true });
  }
  function tally() { var n = run.cards.filter(function (c) { return c.filled(); }).length, e = root.querySelector('.hp-cnt'); if (e) e.textContent = t('pp_answered', n, run.cards.length); }
  function ask(b) { var left = run.cards.filter(function (c) { return !c.filled(); }).length; if (left && !b.dataset.sure) { b.dataset.sure = 1; root.querySelector('.hp-res').innerHTML = '<p>' + (left === 1 ? t('pp_submit_q1') : t('pp_submit_q', left)) + '</p>'; return; } submit(''); }
  function submit(msg) {
    stop(); var got = 0, max = 0; run.cards.forEach(function (c) { max += c.pts; got += c.mark(true); }); got = Math.round(got * 10) / 10;
    var pc = max ? Math.round(got / max * 100) : 0, s = pkey(run.k); s.best = Math.max(s.best || 0, pc); s.last = pc; s.done = 1; s.t = Date.now(); keep(true);
    var r = root.querySelector('.hp-res'); r.innerHTML = (msg ? '<p>' + msg + '</p>' : '') + '<p class="hp-score">' + t('pp_score') + ': <b>' + t('pp_result', got, max, pc) + '</b></p>'; var b = btn('btn', t('pp_redo')); b.onclick = function () { openPaper(run.k, false); }; r.appendChild(b); root.querySelector('.hp-sub').hidden = true; var ck = root.querySelector('.hp-clock'); if (ck) ck.remove();
    r.scrollIntoView({ block: 'center' });
  }
  function card(x, i) {
    var q = x.q, p = x.p, c = el('article', 'hp-q'), A = ans(p.k, q.n), n = ++uidn, marked = false;
    var tag = p.t + ' · ' + t('pp_question') + ' ' + q.n;
    c.innerHTML = '<header><span class="hp-tag">' + esc(run.topic ? tag : t('pp_question') + ' ' + q.n) + '</span><span class="hp-tag">' + count('pp_pts', q.pts) + '</span>' + (run.topic ? '' : '<span class="hp-tag">' + esc(topicName(q.tp)) + '</span>') + (q.by ? '<span class="hp-tag warn">' + t('pp_beyond') + '</span>' : '') + '</header>' + (q.t ? '<h4>' + q.t + '</h4>' : '') + '<div class="hp-ask" role="group" aria-label="' + t('pp_question') + '">' + (run.topic && q.gi != null ? p.gis[q.gi] : '') + q.q + '</div><div class="hp-fs"></div><div class="hp-row"></div><div class="hp-extra"></div><div class="hp-sol" hidden></div>';
    var fs = c.querySelector('.hp-fs'), row = c.querySelector('.hp-row'), sol = c.querySelector('.hp-sol');
    q.f.forEach(function (f, j) {
      var id = 'hq' + n + '_' + j, d = el('div', 'hp-f hp-' + f.t);
      if (f.t === 'm') {
        var multi = f.a.length > 1 || q.pts >= 10 || f.mu; d.setAttribute('role', multi ? 'group' : 'radiogroup'); if (multi) d.appendChild(el('p', 'hp-small', t('pp_multi')));
        f.o.forEach(function (op, k) { var l = el('label', 'hp-o'), inp = el('input'); inp.type = multi ? 'checkbox' : 'radio'; inp.name = id; inp.value = k; inp.checked = (A[j] || []).indexOf(k) >= 0; l.appendChild(inp); l.appendChild(el('span', '', op)); d.appendChild(l); inp.onchange = function () { A[j] = [].filter.call(d.querySelectorAll('input'), function (y) { return y.checked; }).map(function (y) { return +y.value; }); touched(); }; });
      } else {
        var lb = el('label', '', f.l || t('pr_final')); lb.htmlFor = id; d.appendChild(lb); var w = el('span', 'hp-in'), inp2;
        if (f.t === 'o') { inp2 = el('select'); inp2.innerHTML = '<option value="">' + t('pp_choose') + '</option>' + f.o.map(function (op, k) { return '<option value="' + k + '">' + esc(op) + '</option>'; }).join(''); if (A[j] != null) inp2.value = A[j]; inp2.onchange = function () { A[j] = inp2.value; touched(); }; }
        else { inp2 = el('input'); inp2.type = 'text'; inp2.autocomplete = 'off'; inp2.spellcheck = false; if (f.t === 'n') inp2.inputMode = 'text'; else inp2.placeholder = t('pp_x_hint'); inp2.value = A[j] || ''; inp2.oninput = function () { A[j] = inp2.value; touched(); }; inp2.onkeydown = function (e) { if (e.key === 'Enter' && !run.timed) mark(false); }; }
        inp2.id = id; w.appendChild(inp2); d.appendChild(w); d.appendChild(el('span', 'hp-v')); if (f.t === 'x') { w.insertBefore(keys([inp2]), inp2); look(inp2); }
      }
      fs.appendChild(d);
    });
    function touched() { pkey(p.k).t = Date.now(); if (!run.topic) pkey(p.k).done = 0; keep(); tally(); }
    function right(f, v) {
      if (f.t === 'm') { v = v || []; return v.length === f.a.length && f.a.every(function (k) { return v.indexOf(k) >= 0; }); }
      if (v == null || v === '') return null;
      if (f.t === 'o') return +v === f.a;
      if (f.t === 'n') { var g = typed(v, f.a); if (g == null) return undefined; return Math.abs(g - f.a) <= Math.max(f.tol, 1e-9) * 1.0001; }
      return sameFn(v, f);
    }
    function mark(all) {
      var ok = 0, tot = q.f.length, some = false;
      q.f.forEach(function (f, j) {
        var d = fs.children[j], r = right(f, A[j]), out = d.querySelector('.hp-v'); d.classList.remove('ok', 'no');
        if (f.t === 'm') {
          if (!hasVal(A[j] || []) && !all) return; some = true; var miss = f.o.filter(function (_, k) { return (f.a.indexOf(k) >= 0) !== ((A[j] || []).indexOf(k) >= 0); }).length;
          ok += r ? 1 : q.pts >= 10 && miss === 1 && hasVal(A[j] || []) ? 0.5 : 0; d.classList.add('shown');
          [].forEach.call(d.querySelectorAll('.hp-o'), function (l, k) { l.classList.toggle('good', f.a.indexOf(k) >= 0); l.classList.toggle('bad', f.a.indexOf(k) < 0 && (A[j] || []).indexOf(k) >= 0); }); return;
        }
        if (r === null) { if (all) { d.classList.add('no'); out.textContent = '✕'; } else out.textContent = ''; return; }
        some = true; if (r === undefined) { out.textContent = f.t === 'n' ? t('pp_n_bad') : t('pp_x_bad'); return; }
        if (r) ok++; d.classList.add(r ? 'ok' : 'no'); out.textContent = r ? '✓' : '✕';
        if (!r && f.t === 'n') { var h = pattern(typed(A[j], f.a), [f.a]); if (h) out.textContent = '✕ ' + h; }
      });
      if (!some && !all) { fs.querySelector('input,select').focus(); return 0; }
      var full = ok === tot, m = pkey(p.k); m.m = m.m || {}; m.m[q.n] = ok / tot; marked = true; keep(); c.classList.toggle('right', full); c.classList.toggle('wrong', !full);
      if (!full && some && srs()) try { srs().addMistake(SLUG, 'e-' + p.k + '-' + q.n); } catch (e) {}
      if (all || (q.mc && some)) openSol(true); else if (!q.mc) solB.hidden = false; return q.pts * ok / tot;
    }
    var filled = false;
    function openSol(v) {
      sol.hidden = !v; if (solB) { solB.textContent = t(v ? 'pp_sol_hide' : 'pp_sol'); solB.setAttribute('aria-expanded', String(v)); }
      if (v && !filled) {
        filled = true; var h = q.s.map(function (s, k) { return '<div class="hp-stp">' + (q.mc ? '' : '<h5><i>' + (k + 1) + '</i>' + s[0] + '</h5>') + s[1] + '</div>'; }).join('');
        var ks = q.f.filter(function (f) { return f.t !== 'm'; }).map(function (f) { return '<li><span>' + (f.l || '') + '</span> <b>' + (f.t === 'n' ? fmt(f.a) : f.t === 'o' ? esc(f.o[f.a]) : esc(f.s || f.e)) + '</b></li>'; }).join('');
        sol.innerHTML = (ks ? '<ul class="hp-keys">' + ks + '</ul>' : '') + h + (q.nt ? '<p class="hp-note"><b>' + t('pp_note') + '.</b> ' + q.nt + '</p>' : '') + (P.secs && P.secs[q.tp] ? '<p class="hp-read"><a href="#" data-sec="' + P.secs[q.tp] + '">' + t('pr_reread', esc(topicName(q.tp))) + '</a></p>' : '');
      }
    }
    var solB = btn('btn sec2', t('pp_sol')); solB.setAttribute('aria-expanded', 'false'); solB.onclick = function () { openSol(sol.hidden); };
    if (!run.timed) { var cb = btn('btn', t('pp_check')); cb.onclick = function () { mark(false); }; row.appendChild(cb); }
    row.appendChild(solB); if (run.timed) solB.hidden = true;
    if (!q.mc) {
      var ex = c.querySelector('.hp-extra'), b = btn('hp-more', t('pr_open')), inner = el('div'), made = false; inner.hidden = true; b.setAttribute('aria-expanded', 'false'); ex.appendChild(b); ex.appendChild(inner);
      var o = { id: 'p-' + p.k + '-' + q.n, q: q.q, steps: q.s, fin: '', targets: q.f.filter(function (f) { return f.t === 'n'; }).map(function (f) { return f.a; }), final: false, mistake: 'e-' + p.k + '-' + q.n };
      b.onclick = function () { if (!made) { made = true; box(inner, o); } inner.hidden = !inner.hidden; b.setAttribute('aria-expanded', String(!inner.hidden)); }; if (item(o.id).w) b.click();
    }
    if (pkey(p.k).m && pkey(p.k).m[q.n] != null && hasVal(A) && !run.timed) setTimeout(function () { if (!q.mc) mark(false); }, 0);
    return { el: c, pts: q.pts, mark: mark, filled: function () { return hasVal(A); } };
  }
  function sameFn(src, f) { // every way to read the formula: one that fits is enough
    var s = clean(src).replace(/^.*=/, '').replace(/\+\s*[Cck]\s*$/, ''), b = compile(f.e), l = [compile(s)].concat(A.functions(s, ['x']).map(function (g) { return function (x) { return g({ x: x }); }; })).filter(Boolean); if (!b || !l.length) return undefined;
    return l.some(function (a) { return fitsFn(a, b, f); });
  }
  function fitsFn(a, b, f) {
    var xs = [0.7, 1.3, 2.4, 5.6, 6.3, 7.1, 9.2], d = [], n = 0;
    for (var i = 0; i < xs.length; i++) { var u = a(xs[i]), v = b(xs[i]); if (!isFinite(v)) continue; if (!isFinite(u)) return false; n++; d.push(u - v); if (!f.pr && Math.abs(u - v) > 1e-3 * Math.max(1e-3, Math.abs(v))) return false; }
    if (f.pr) return d.every(function (z) { return Math.abs(z - d[0]) < 2e-3 * Math.max(1, Math.abs(d[0])); }); return n > 0;
  }

  /* ---------- look (same variables as the course pages) ---------- */
  var css = D.createElement('style'); css.id = 'hec-practice-css';
  css.textContent = [
    '.hp-host{margin:16px 0}.hp-box{border:1px solid var(--line);border-radius:14px;background:var(--bg2);padding:14px 16px 16px}',
    '.hp-l{display:block;font:700 14px/1.4 var(--sans,system-ui);margin:0 0 5px}.hp-final{margin-top:0}',
    '.hp-box textarea,.hp-in input,.hp-in select,.hp-pick select{width:100%;box-sizing:border-box;font:16px/1.5 var(--sans,system-ui);color:var(--fg);background:var(--card);border:1.5px solid var(--line);border-radius:10px;padding:9px 12px;margin:0 0 12px;resize:vertical}',
    '.hp-box textarea:focus-visible,.hp-in input:focus-visible,.hp-in select:focus-visible,.hp-pick select:focus-visible,.hp-more:focus-visible,.hp-file:focus-visible+.hp-cam{outline:2px solid var(--acc);outline-offset:2px}',
    '.hp-box ::placeholder,.hp-in ::placeholder{color:var(--fg3,var(--fg2));opacity:1}',
    '.hp-keysbar{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.hp-key{min-width:44px;min-height:44px;padding:4px 8px;border:1px solid var(--line);border-radius:9px;background:var(--card);color:var(--fg);font:17px/1.1 var(--math,serif);cursor:pointer}.hp-key:hover{border-color:var(--acc);background:var(--accbg)}.hp-key:focus-visible{outline:2px solid var(--acc);outline-offset:2px}.hp-key .hp-fr{font-size:14px}.hp-in .hp-keysbar{margin:0 0 8px}.hp-in .hp-pv{margin:8px 0 0}',
    '.hp-fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 .15em;line-height:1.25}.hp-fr>span{padding:0 4px}.hp-fr>span:first-child{border-bottom:1px solid currentColor}.hp-rt{border-top:1px solid currentColor;padding:1px 2px 0}.hp-pv{margin:-4px 0 12px;padding:8px 12px;border:1px dashed var(--line);border-radius:10px;overflow-x:auto;color:var(--fg)}.hp-pv[hidden]{display:none}.hp-pv>div{display:flex;flex-wrap:wrap;gap:6px 22px;align-items:center;min-height:32px}.hp-eq{display:inline-flex;flex-wrap:wrap;gap:4px 10px;align-items:center}.hp-mt{font:19px/1.5 var(--math,serif);white-space:nowrap}.hp-mt sub,.hp-mt sup,.hp-key sub,.hp-key sup{font-size:.72em;line-height:0}.hp-rel{margin:0 .35em}.hp-eq b{font:700 14px/1.4 var(--sans,system-ui)}.hp-eq .ok{color:var(--green)}.hp-eq .no{color:var(--red)}.hp-open{font-size:14px;color:var(--fg2)}',
    '.hp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.hp-row .btn,.hp-papers .btn,.hp-walk>.btn{min-height:42px;display:inline-flex;align-items:center;justify-content:center;gap:8px;font:700 15px/1.2 var(--sans,system-ui);border-radius:10px;padding:9px 16px;cursor:pointer;border:1px solid var(--acc);background:var(--acc);color:var(--card);margin:0;text-decoration:none}',
    '.hp-row .btn.sec2,.hp-papers .btn.sec2,.hp-walk>.btn.sec2{background:var(--card);color:var(--acc);border-color:var(--acc)}.hp-row .btn[aria-pressed=true]{background:var(--accbg)}.hp-row .btn[hidden],.hp-papers .btn[hidden]{display:none}',
    '.hp-row .btn:hover,.hp-papers .btn:hover{filter:brightness(1.06)}.hp-row .btn.sec2:hover,.hp-papers .btn.sec2:hover{background:var(--accbg);filter:none}.hp-row .btn:focus-visible,.hp-papers .btn:focus-visible{outline:2px solid var(--fg);outline-offset:2px}',
    '.hp-cam svg{width:18px;height:18px;flex:none}.hp-file{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}',
    '.hp-more{border:0;background:none;color:var(--acc);font:700 15px/1.4 var(--sans,system-ui);text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:10px 2px;min-height:42px;text-align:left}.hp-more::before{content:"✎ ";text-decoration:none}',
    '.hp-fb{display:none}.hp-fb.on{display:block;margin-top:12px;border-radius:12px;padding:12px 14px;background:var(--card);border:1px solid var(--line);border-left:5px solid var(--ochre,var(--acc))}.hp-fb.good{border-left-color:var(--green)}.hp-fb.bad{border-left-color:var(--red)}.hp-fb p{margin:0 0 8px;max-width:72ch}.hp-fb>:last-child{margin-bottom:0}.hp-good{color:var(--green)}.hp-bad{color:var(--red)}.hp-good b,.hp-bad b{color:inherit}.hp-m{font-family:var(--math,serif);font-size:1.06em;white-space:nowrap}.hp-small{font-size:14px;color:var(--fg2);margin:0 0 8px}',
    '.hp-read a,a.hp-read{color:var(--acc);font-weight:700}.hp-step{border:1px dashed var(--line);border-radius:10px;padding:8px 12px;margin:0 0 8px;background:var(--bg2)}.hp-step summary{cursor:pointer;font-weight:700}.hp-stepb{margin-top:8px;overflow-x:auto}',
    '.hp-look{margin:0 0 8px;padding-left:20px}.hp-look li{margin:2px 0}.hp-look .hp-m,.hp-fb p .hp-m{white-space:normal;overflow-wrap:anywhere}.hp-words span{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:1px 10px;margin:2px 0;font-size:14px}.hp-words .ok{border-color:var(--green);color:var(--green)}.hp-model{background:var(--bg2);border-radius:10px;padding:10px 12px;margin:0 0 10px}',
    '.hp-photo{margin-top:14px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}.hp-photo[hidden]{display:none}.hp-pic img{display:block;width:100%;max-height:560px;object-fit:contain;border:1px solid var(--line);border-radius:12px;background:var(--card);margin-bottom:8px}.hp-one{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;overflow-x:auto;margin-bottom:10px}.hp-one h5{margin:0 0 6px;font-size:16px;outline:0}.hp-tip:not(:empty){margin:10px 0}.hp-walk>.btn{margin-top:10px}',
    '.hp-papers pre{white-space:pre-wrap!important;overflow-wrap:anywhere;max-width:100%;margin:0}.hp-papers .hp-f{min-width:0}.hp-papers fieldset,.hp-papers label,.hp-papers label>*{min-width:0}.hp-papers{margin:6px 0 30px}.hp-lead{max-width:72ch;color:var(--fg2)}.hp-pick{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:14px 0 6px}.hp-pick label{font-weight:700}.hp-pick select{width:auto;max-width:100%;margin:0;min-height:44px}',
    '.hp-gh,.hp-old{margin:26px 0 8px;font-size:21px}.hp-list{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:hidden}.hp-list li{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px 16px;align-items:center;padding:11px 16px;margin:0;border-top:1px solid var(--line)}.hp-list li:first-child{border-top:0}.hp-pt b{display:block;font-size:17px;line-height:1.3}.hp-pt span{color:var(--fg2);font-size:14px}.hp-st{font:600 13.5px/1.4 var(--sans,system-ui);color:var(--fg2);white-space:nowrap}.hp-st.done{color:var(--green)}.hp-st.open{color:var(--ochre,var(--acc))}.hp-pb{display:flex;gap:8px}',
    '.hp-bar{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;border:1px solid var(--line);background:var(--card);border-radius:14px;padding:10px 14px;margin:0 0 18px}.hp-bar .hp-t{flex:1 1 200px;font-size:19px;outline:0}.hp-cnt{color:var(--fg2);font-size:14.5px}.hp-clock{font:700 18px var(--mono,ui-monospace,monospace);font-variant-numeric:tabular-nums}.hp-clock.low{color:var(--red)}.running~.hp-old,.running~.pp-top,.running~#pptop,.running~#paper{display:none}',
    '.hp-group{margin:30px 0 12px}.hp-group h3{margin:0 0 6px;font-size:21px}.hp-group p{max-width:74ch}',
    '.hp-q{border:1px solid var(--line);border-radius:16px;background:var(--card);padding:18px 20px;margin:0 0 16px;border-left:5px solid var(--line)}.hp-q.right{border-left-color:var(--green)}.hp-q.wrong{border-left-color:var(--red)}.hp-q header{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 8px;padding:0;background:none;border:0}.hp-tag{font:600 12.5px/1.5 var(--sans,system-ui);border:1px solid var(--line);border-radius:7px;padding:1px 8px;color:var(--fg2);background:var(--bg2)}.hp-tag.warn{color:var(--ochre);border-color:var(--ochre)}.hp-q h4{margin:0 0 8px;font-size:19px}',
    '.hp-ask{margin:0 0 14px}.hp-ask p{margin:0 0 10px;max-width:74ch}.hp-papers .fx{font-family:var(--math);font-size:18px;line-height:1.5;color:var(--violet);background:var(--card);border:1px dashed var(--violet);border-radius:8px;padding:8px 14px;margin:0 0 12px;overflow-x:auto;max-width:78ch;white-space:normal}.hp-papers .fx .eq{display:flex;flex-wrap:wrap;align-items:center;gap:0 .9em;min-height:2em;margin:2px 0;padding:0;border:0;background:none}.hp-papers .eqn{font:14px/1.4 var(--sans);color:var(--fg2)}.hp-papers .mx{font-family:var(--math);font-size:1.04em}.hp-papers .fq{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 .15em;line-height:1.25}.hp-papers .fq>span{padding:1px 4px}.hp-papers .fq>span:first-child{border-bottom:1px solid currentColor}.hp-papers .rq{white-space:nowrap;border-top:1px solid currentColor;padding:1px 2px 0}.hp-papers sub,.hp-papers sup{font-size:.72em;line-height:0}',
    '.hp-fs{display:grid;gap:8px;margin:0 0 12px}.hp-f:not(.hp-m){display:grid;grid-template-columns:minmax(130px,260px) minmax(0,320px) minmax(0,1fr);gap:4px 12px;align-items:center}.hp-f label{font-weight:600;font-size:15.5px}.hp-in input,.hp-in select{margin:0;min-height:44px}.hp-v{font-weight:700;font-size:15px}.hp-f.ok .hp-v{color:var(--green)}.hp-f.no .hp-v{color:var(--red)}.hp-f.ok .hp-in>*{border-color:var(--green)}.hp-f.no .hp-in>*{border-color:var(--red)}',
    '.hp-m.hp-f{font-family:inherit;white-space:normal;font-size:inherit}.hp-m .hp-o{display:flex;gap:10px;align-items:flex-start;border:1.5px solid var(--line);border-radius:10px;padding:10px 12px;margin:0 0 8px;font-weight:400;cursor:pointer;background:var(--card);max-width:860px;font-size:16.5px;line-height:1.5}.hp-m .hp-o:hover{border-color:var(--acc)}.hp-m .hp-o:focus-within{outline:2px solid var(--acc);outline-offset:1px}.hp-o input{flex:none;width:18px;height:18px;margin:3px 0 0;accent-color:var(--acc)}.hp-o span{min-width:0}.shown .hp-o.good{border-color:var(--green);background:var(--greenbg)}.shown .hp-o.bad{border-color:var(--red);background:var(--redbg)}.shown .hp-o.good>span::after{content:" ✓";color:var(--green);font-weight:700}.shown .hp-o.bad>span::after{content:" ✕";color:var(--red);font-weight:700}',
    '.hp-o pre,.hp-ask pre{margin:0;font:13.5px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre;overflow-x:auto;background:none;color:inherit;padding:0;border:0}.hp-o>span:has(pre){flex:1;overflow-x:auto}',
    '.hp-sol{margin-top:14px;border-top:1px solid var(--line);padding-top:14px}.hp-sol[hidden]{display:none}.hp-stp{margin:0 0 14px}.hp-stp h5{display:flex;gap:9px;align-items:baseline;margin:0 0 6px;font-size:16.5px}.hp-stp h5 i{flex:none;font:700 13px/22px var(--sans,system-ui);width:22px;height:22px;text-align:center;border-radius:50%;background:var(--accbg);color:var(--acc2,var(--acc))}.hp-stp p{margin:0 0 8px;max-width:74ch}.hp-keys{list-style:none;margin:0 0 14px;padding:10px 14px;background:var(--greenbg);border-radius:10px;display:grid;gap:4px}.hp-keys li{margin:0}.hp-note{background:var(--ochrebg);border-radius:10px;padding:10px 14px;max-width:78ch}',
    '.hp-end{margin:22px 0}.hp-res{margin-top:12px}.hp-score{font-size:21px}',
    '@media(max-width:760px){.hp-photo{grid-template-columns:1fr}.hp-list li{grid-template-columns:minmax(0,1fr) auto;padding:12px 14px}.hp-pb{grid-column:1/-1}.hp-pb .btn{flex:1}.hp-q{padding:15px 14px}.hp-f:not(.hp-m){grid-template-columns:1fr}.hp-v:empty{display:none}.hp-pick select{width:100%}.hp-box{padding:12px}.hp-row .btn{flex:1 1 auto}}',
    '@media print{.hp-host,.hp-extra,.hp-row{display:none}}'
  ].join('\n');
  function init() {
    D.head.appendChild(css); mount(); scan(); pull();
    var q = 0, ob = new MutationObserver(function () { if (q) return; q = requestAnimationFrame(function () { q = 0; scan(); }); });
    ob.observe(D.querySelector('main') || D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'class'] });
    D.addEventListener('click', function (e) { var z = e.target.closest && e.target.closest('.qz'); if (z) setTimeout(function () { quizHelp(z); }, 30); });
    addEventListener('pagehide', function () { if (timer) push(); });
  }
  window.HEC_PRACTICE = { compile: compile, value: value, diagnose: diagnose, results: results, box: box };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
})();
