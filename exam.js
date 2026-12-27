/* HECprep exam mode (exam.js), used by exam.html.
   Pick courses and chapters, the number of questions and a timer. Questions are drawn at random from the
   mini tests and the exercises of the chosen chapters: never the same question twice in one run, and never two
   from the same chapter in a row when that can be avoided. At the end: the score per chapter, and every wrong
   answer with a link to the section that explains it. Wrong answers go to "My mistakes" (srs.js).
   Each score (total and per chapter, no questions and no answers) is saved in exam_results and listed under the form.
   window.HEC_EXAM = { mount(root), draw(pool, n), parseNum(text) } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, esc = S.esc, tn = S.tn;
  var SEM1 = ['statistics', 'mathematics', 'economics', 'financial-accounting', 'computer-models', 'management-ethics'];
  var SEM2 = ['mathematics-two', 'statistics-two', 'programming', 'organisational-behavior', 'economics-two', 'droit-entreprise'];
  var TIMERS = [0, 10, 20, 30, 45, 60, 90, 120];
  var CFGKEY = 'hec_exam_cfg';

  /* ---------- the draw ---------- */
  function shuffle(a) { return S.shuffle(a); }
  // n different questions, then ordered so that no two neighbours share a chapter when it can be avoided
  function draw(pool, n) {
    var seen = {}, uniq = pool.filter(function (p) { var k = p.course + '|' + p.item.id; if (seen[k]) return false; seen[k] = 1; return true; });
    var pick = shuffle(uniq.slice()).slice(0, Math.max(0, Math.min(n, uniq.length)));
    var groups = {}, keys = [];
    pick.forEach(function (p) { var k = p.course + '|' + (p.ch || '?'); if (!groups[k]) { groups[k] = []; keys.push(k); } groups[k].push(p); });
    shuffle(keys);
    var out = [], last = null;
    while (out.length < pick.length) {
      var live = keys.filter(function (k) { return groups[k].length; });
      live.sort(function (a, b) { return groups[b].length - groups[a].length; }); // stable: ties stay in shuffled order
      var k = live.filter(function (x) { return x !== last; })[0] || live[0];
      out.push(groups[k].shift()); last = k;
    }
    return out;
  }

  /* ---------- answers ---------- */
  function parseNum(s) {
    s = String(s == null ? '' : s).trim().toLowerCase().replace(/chf|%/g, '').replace(/[\s'’]/g, '').replace(/[−–]/g, '-');
    if (/^-?\d+,\d+$/.test(s) && !/^-?\d{1,3},\d{3}$/.test(s)) s = s.replace(',', '.'); // 0,25 → 0.25 (but 1,000 stays a thousand)
    else s = s.replace(/,/g, '');
    if (/^-?[\d.]+\/[\d.]+$/.test(s)) { var p = s.split('/'); return +p[0] / +p[1]; }
    if (s === '' || s === '-' || s === '.') return null;
    var x = Number(s); return isFinite(x) ? x : NaN;
  }
  function fieldOk(f, v) {
    if (v == null || v === '') return false;
    if (f.sel) return String(v) === String(f.a);
    var a = Number(f.a), x = window.HEC_ANSWER && isFinite(a) ? HEC_ANSWER.pick(v, a) : parseNum(v), tol = Number(f.tol != null && f.tol !== '' ? f.tol : 0.5);
    if (x == null || isNaN(x) || !isFinite(a)) return String(v).trim().toLowerCase() === String(f.a).trim().toLowerCase();
    return Math.abs(x - a) <= tol + 1e-9;
  }
  function kindOf(p) {
    if (p.kind === 'quiz') return 'mcq';
    var e = p.item;
    if ((e.fields || []).length) return 'fields';
    if (e.mi && e.mi.accept && e.mi.accept.length) return 'typed';
    return 'self';
  }
  function grade(p, a) {
    var k = kindOf(p), e = p.item;
    if (!a) return false;
    if (k === 'mcq') return a.choice === e.a;
    if (k === 'fields') return (e.fields || []).every(function (f) { return fieldOk(f, a.f && a.f[f.id]); });
    if (k === 'typed') { var v = String(a.text || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/;$/, ''); return e.mi.accept.some(function (x) { return String(x).trim().toLowerCase().replace(/\s+/g, ' ').replace(/;$/, '') === v; }); }
    return a.self === true;
  }
  function answered(p, a) {
    if (!a) return false;
    var k = kindOf(p);
    if (k === 'mcq') return a.choice != null;
    if (k === 'fields') return (p.item.fields || []).some(function (f) { return a.f && a.f[f.id] != null && a.f[f.id] !== ''; });
    if (k === 'typed') return !!String(a.text || '').trim();
    return a.self === true || a.self === false;
  }

  /* ---------- page ---------- */
  function mount(root) {
    var cfg = { courses: [], chapters: {}, n: 20, minutes: 30 };
    try { var sv = JSON.parse(localStorage.getItem(CFGKEY) || 'null'); if (sv && sv.courses) cfg = sv; } catch (e) {}
    var banks = {}, run = null, timer = 0;

    function poolFor(c) {
      var b = banks[c]; if (!b) return [];
      var on = cfg.chapters[c], out = [];
      var chT = {}; (b.chapters || []).forEach(function (h) { chT[h.id] = h.title; });
      (b.quiz || []).forEach(function (q) { if (q.ch && (!on || on.indexOf(q.ch) >= 0)) out.push({ course: c, kind: 'quiz', item: q, ch: q.ch, sec: q.sec, chTitle: chT[q.ch] || '' }); });
      (b.ex || []).forEach(function (e) {
        if (!e.ch || !(e.q || e.title)) return;
        if (!(e.fields || []).length && !(e.steps || []).length && !e.fin && !(e.mi && e.mi.accept)) return; // nothing to check it against
        if (!on || on.indexOf(e.ch) >= 0) out.push({ course: c, kind: 'ex', item: e, ch: e.ch, sec: e.sec, chTitle: chT[e.ch] || '' });
      });
      return out;
    }
    function pool() { var all = []; cfg.courses.forEach(function (c) { all = all.concat(poolFor(c)); }); return all; }
    function save() { try { localStorage.setItem(CFGKEY, JSON.stringify(cfg)); } catch (e) {} }
    function counts(c) { var m = {}; var b = banks[c]; if (!b) return m; (b.quiz || []).concat(b.ex || []).forEach(function (x) { if (x.ch) m[x.ch] = (m[x.ch] || 0) + 1; }); return m; }

    /* set-up */
    function setup(msg) {
      clearInterval(timer); run = null;
      var h = '<form class="ex-set card" novalidate><fieldset><legend>' + esc(t('ex_courses')) + '</legend>';
      [[SEM1, 'sem1'], [SEM2, 'sem2']].forEach(function (g) {
        h += '<p class="eyebrow" style="margin:8px 0 6px">' + esc(t(g[1])) + '</p><div class="ex-courses">';
        g[0].forEach(function (c) {
          var on = cfg.courses.indexOf(c) >= 0;
          h += '<div><label class="check"><input type="checkbox" name="course" value="' + c + '"' + (on ? ' checked' : '') + '><span>' + esc(t('n:' + c)) + '</span></label><div class="ex-chbox" data-c="' + c + '"></div></div>';
        });
        h += '</div>';
      });
      h += '</fieldset><div class="ex-row"><label class="f">' + esc(t('ex_n')) + '<input type="number" id="ex-n" min="1" max="100" step="1" value="' + cfg.n + '" inputmode="numeric"></label>' +
        '<label class="f">' + esc(t('ex_timer')) + '<select id="ex-min">' + TIMERS.map(function (m) { return '<option value="' + m + '"' + (m === cfg.minutes ? ' selected' : '') + '>' + esc(m ? t('ex_min', m) : t('ex_notimer')) + '</option>'; }).join('') + '</select></label></div>' +
        '<p class="ex-pool" id="ex-pool" aria-live="polite"></p><div class="msg" id="ex-msg" role="alert"' + (msg ? '' : ' hidden') + '>' + esc(msg || '') + '</div>' +
        '<p style="margin:16px 0 0"><button class="primary" type="submit" id="ex-go">' + esc(t('ex_start')) + '</button></p></form><section id="ex-hist" class="ex-hist" hidden></section>';
      root.innerHTML = h;
      var form = root.querySelector('form');
      cfg.courses.forEach(function (c) { loadCourse(c); });
      form.addEventListener('change', function (e) {
        var x = e.target;
        if (x.name === 'course') {
          var i = cfg.courses.indexOf(x.value);
          if (x.checked && i < 0) { cfg.courses.push(x.value); loadCourse(x.value); }
          if (!x.checked && i >= 0) { cfg.courses.splice(i, 1); root.querySelector('.ex-chbox[data-c="' + x.value + '"]').innerHTML = ''; }
        }
        if (x.name === 'chap') {
          var c = x.getAttribute('data-c'), list = [].map.call(root.querySelectorAll('input[name=chap][data-c="' + c + '"]:checked'), function (y) { return y.value; });
          cfg.chapters[c] = list;
        }
        if (x.id === 'ex-min') cfg.minutes = +x.value;
        save(); poolInfo();
      });
      form.addEventListener('input', function (e) { if (e.target.id === 'ex-n') { cfg.n = Math.max(1, Math.min(100, Math.round(+e.target.value || 0))) || 20; save(); poolInfo(); } });
      form.addEventListener('click', function (e) {
        var b = e.target.closest('[data-all]'); if (!b) return; e.preventDefault();
        var c = b.getAttribute('data-c'), on = b.getAttribute('data-all') === '1';
        [].forEach.call(root.querySelectorAll('input[name=chap][data-c="' + c + '"]'), function (y) { y.checked = on; });
        cfg.chapters[c] = on ? [].map.call(root.querySelectorAll('input[name=chap][data-c="' + c + '"]'), function (y) { return y.value; }) : [];
        save(); poolInfo();
      });
      form.addEventListener('submit', function (e) { e.preventDefault(); start(); });
      poolInfo(); history();
    }
    /* the last saved scores, under the form */
    async function history() {
      var box = root.querySelector('#ex-hist'), sb = S.client(), u = await S.uid(); if (!box || !sb || !u || !window.HEC_STATS) return;
      var r = await sb.from('exam_results').select('taken_at,questions,correct,minutes,chapters').eq('user_id', u).order('taken_at', { ascending: false }).limit(5);
      if (r.error) { console.warn('exam_results:', r.error.message); return; }
      if (!r.data.length || !box.isConnected) return;
      box.innerHTML = '<h2>' + esc(t('ex_hist')) + '</h2>' + HEC_STATS.list(r.data) + '<p style="margin:12px 0 0"><a class="ghost" href="stats.html">' + esc(t('ex_histall')) + '</a></p>'; box.hidden = false;
    }
    async function saveResult(row, el) {
      try { var sb = S.client(), u = await S.uid(); if (!sb || !u) throw new Error('signed out'); row.user_id = u; var r = await sb.from('exam_results').insert(row); if (r.error) throw r.error; el.innerHTML = esc(t('ex_saved')) + ' <a href="stats.html">' + esc(t('ex_histall')) + '</a>'; }
      catch (e) { console.warn('exam_results:', e && e.message || e); el.className = 'msg'; el.innerHTML = esc(t('ex_savefail')) + ' <button type="button" class="ghost">' + esc(t('ex_retry')) + '</button>'; el.querySelector('button').addEventListener('click', function () { el.className = 'mini'; el.textContent = t('xd_saving'); saveResult(row, el); }); }
    }
    function loadCourse(c) {
      var box = root.querySelector('.ex-chbox[data-c="' + c + '"]'); if (!box) return;
      if (banks[c]) { chapters(c); return; }
      box.innerHTML = '<p class="mini" style="margin:2px 0 0 28px">' + esc(t('rv_loading')) + '</p>';
      S.bank(c).catch(function () { return S.bank(c, 'en'); }).then(function (b) { banks[c] = b; chapters(c); poolInfo(); }, function () { box.innerHTML = '<p class="mini" style="margin:2px 0 0 28px;color:var(--err)">' + esc(t('ex_bankfail')) + '</p>'; });
    }
    function chapters(c) {
      var box = root.querySelector('.ex-chbox[data-c="' + c + '"]'); if (!box || cfg.courses.indexOf(c) < 0) return;
      var b = banks[c], n = counts(c), on = cfg.chapters[c];
      var list = (b.chapters || []).filter(function (h) { return n[h.id]; });
      if (!list.length) { box.innerHTML = '<p class="mini" style="margin:2px 0 0 28px">' + esc(t('ex_noq')) + '</p>'; return; }
      if (!on) cfg.chapters[c] = on = list.map(function (h) { return h.id; });
      box.innerHTML = '<div class="ex-chtools"><button type="button" data-all="1" data-c="' + c + '">' + esc(t('ex_all')) + '</button><button type="button" data-all="0" data-c="' + c + '">' + esc(t('ex_none')) + '</button></div><div class="ex-chaps" role="group" aria-label="' + esc(t('ex_chapters') + ' · ' + t('n:' + c)) + '">' +
        list.map(function (h) { return '<label class="check"><input type="checkbox" name="chap" data-c="' + c + '" value="' + esc(h.id) + '"' + (on.indexOf(h.id) >= 0 ? ' checked' : '') + '><span>' + esc((h.n && h.n !== h.title ? h.n + ' · ' : '') + h.title) + ' <span class="mini">(' + n[h.id] + ')</span></span></label>'; }).join('') + '</div>';
    }
    function poolInfo() {
      var el = root.querySelector('#ex-pool'); if (!el) return;
      var loading = cfg.courses.some(function (c) { return !banks[c]; });
      var p = pool().length;
      el.textContent = !cfg.courses.length ? t('ex_pick') : loading ? t('rv_loading') : t('ex_poolinfo', p, Math.min(cfg.n, p));
    }

    /* the run */
    function start() {
      var msg = root.querySelector('#ex-msg');
      if (!cfg.courses.length) { msg.textContent = t('ex_pick'); msg.hidden = false; return; }
      if (cfg.courses.some(function (c) { return !banks[c]; })) { msg.textContent = t('rv_loading'); msg.hidden = false; return; }
      var p = pool();
      if (!p.length) { msg.textContent = t('ex_empty'); msg.hidden = false; return; }
      var qs = draw(p, cfg.n);
      run = { qs: qs, ans: qs.map(function () { return null; }), i: 0, start: Date.now(), end: cfg.minutes ? Date.now() + cfg.minutes * 60000 : 0, shown: {} };
      clearInterval(timer); timer = setInterval(tick, 1000);
      paint(); window.scrollTo(0, 0);
    }
    function clock() {
      var ms = run.end ? Math.max(0, run.end - Date.now()) : Date.now() - run.start, s = Math.floor(ms / 1000);
      return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    function tick() {
      if (!run) return;
      var c = root.querySelector('.ex-clock');
      if (c) { c.textContent = clock(); c.classList.toggle('low', !!run.end && run.end - Date.now() < 60000); }
      if (run.end && Date.now() >= run.end) finish(true);
    }
    function paint() {
      var q = run.qs[run.i], it = q.item, a = run.ans[run.i] || {}, k = kindOf(q);
      var nav = run.qs.map(function (x, i) { return '<button type="button" data-go="' + i + '" class="' + (answered(x, run.ans[i]) ? 'ans' : '') + '"' + (i === run.i ? ' aria-current="true"' : '') + ' aria-label="' + esc(t('ex_qn', i + 1) + (answered(x, run.ans[i]) ? ' · ' + t('ex_answered') : '')) + '">' + (i + 1) + '</button>'; }).join('');
      var h = '<div class="ex-bar"><span class="ex-clock" role="timer" aria-label="' + esc(run.end ? t('ex_left') : t('ex_elapsed')) + '">' + clock() + '</span><nav class="ex-nav" aria-label="' + esc(t('ex_questions')) + '">' + nav + '</nav><button type="button" class="ghost" id="ex-fin">' + esc(t('ex_finish')) + '</button></div>';
      h += '<div class="ex-q" tabindex="-1"><div class="ex-meta"><span class="tag">' + esc(t('ex_qn', run.i + 1) + ' / ' + run.qs.length) + '</span><span>' + esc(t('n:' + q.course)) + ' · ' + esc(q.chTitle) + '</span><span>' + esc(q.kind === 'quiz' ? t('Mini test') : t('ex_exercise') + (it.tag ? ' ' + it.tag : '')) + '</span></div>';
      if (q.kind === 'ex' && it.title) h += '<h3>' + it.title + '</h3>';
      h += '<div class="ex-qbox"><span class="ex-qlab">' + esc(t('rv_question')) + '</span>' + (q.kind === 'quiz' ? '<div>' + it.q + '</div>' : it.q) + '</div>';
      var name = 'q' + run.i;
      if (k === 'mcq') {
        h += '<div class="ex-opts" role="radiogroup" aria-label="' + esc(t('ex_choose')) + '">' + it.o.map(function (o, j) { return '<label class="ex-opt"><input type="radio" name="' + name + '" value="' + j + '"' + (a.choice === j ? ' checked' : '') + '><span>' + o + '</span></label>'; }).join('') + '</div>';
      } else if (k === 'fields') {
        h += '<div class="ex-fields">' + it.fields.map(function (f) {
          var v = a.f && a.f[f.id] != null ? a.f[f.id] : '';
          return '<label>' + '<span>' + f.label + (f.unit ? ' <span class="mini">(' + esc(f.unit) + ')</span>' : '') + '</span>' + (f.sel ? '<select data-f="' + esc(f.id) + '"><option value="">' + esc(t('ex_pickone')) + '</option>' + f.sel.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(String(o[1]).replace(/<[^>]+>/g, '')) + '</option>'; }).join('') + '</select>'
            : '<input type="text" inputmode="decimal" autocomplete="off" data-f="' + esc(f.id) + '" value="' + esc(v) + '">') + '</label>';
        }).join('') + '</div>';
      } else if (k === 'typed') {
        h += '<label class="f">' + esc(t('ex_youranswer')) + '<input type="text" autocomplete="off" spellcheck="false" id="ex-typed" value="' + esc(a.text || '') + '"></label>';
      } else {
        var shown = !!run.shown[run.i];
        h += '<p class="mini">' + esc(t('ex_selfhint')) + '</p>' + (shown ? '<div class="rv-sol">' + (it.steps || []).map(function (s) { return '<div class="rv-step"><h4>' + s[0] + '</h4>' + s[1] + '</div>'; }).join('') + (it.fin ? '<div class="rv-fin">' + it.fin + '</div>' : '') + '</div>' +
          '<div class="ex-self" role="group" aria-label="' + esc(t('ex_selfq')) + '"><button type="button" class="ghost" data-self="1" aria-pressed="' + (a.self === true) + '">' + esc(t('ex_selfright')) + '</button><button type="button" class="ghost" data-self="0" aria-pressed="' + (a.self === false) + '">' + esc(t('ex_selfwrong')) + '</button></div>'
          : '<p><button type="button" class="ghost" id="ex-show">' + esc(t('ex_showsol')) + '</button></p>');
      }
      h += '<div class="ex-step"><button type="button" class="ghost" id="ex-prev"' + (run.i ? '' : ' disabled') + '>← ' + esc(t('ex_prev')) + '</button>' + (run.i < run.qs.length - 1 ? '<button type="button" class="primary" id="ex-next">' + esc(t('ex_next')) + ' →</button>' : '<button type="button" class="primary" id="ex-fin2">' + esc(t('ex_finish')) + '</button>') + '</div></div><div class="msg" id="ex-confirm" role="alert" hidden></div>';
      root.innerHTML = h;
      var box = root.querySelector('.ex-q');
      box.addEventListener('change', function (e) {
        var x = e.target, ans = run.ans[run.i] = run.ans[run.i] || {};
        if (x.type === 'radio') ans.choice = +x.value;
        if (x.getAttribute('data-f')) { ans.f = ans.f || {}; ans.f[x.getAttribute('data-f')] = x.value; }
        navState();
      });
      box.addEventListener('input', function (e) {
        var x = e.target, ans = run.ans[run.i] = run.ans[run.i] || {};
        if (x.getAttribute('data-f')) { ans.f = ans.f || {}; ans.f[x.getAttribute('data-f')] = x.value; }
        if (x.id === 'ex-typed') ans.text = x.value;
        navState();
      });
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.id === 'ex-show') { run.shown[run.i] = true; paint(); var sb = root.querySelector('[data-self="1"]'); if (sb) sb.focus(); return; }
        if (b.hasAttribute('data-self')) { var ans = run.ans[run.i] = run.ans[run.i] || {}; ans.self = b.getAttribute('data-self') === '1'; paint(); root.querySelector('[data-self="' + (ans.self ? 1 : 0) + '"]').focus(); return; }
        if (b.id === 'ex-prev') go(run.i - 1);
        if (b.id === 'ex-next') go(run.i + 1);
        if (b.id === 'ex-fin2') askFinish();
      });
      root.querySelector('.ex-nav').addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(+b.getAttribute('data-go')); });
      root.querySelector('#ex-fin').addEventListener('click', askFinish);
    }
    function navState() { var b = root.querySelector('.ex-nav [data-go="' + run.i + '"]'); if (b) b.classList.toggle('ans', answered(run.qs[run.i], run.ans[run.i])); }
    function go(i) { if (i < 0 || i >= run.qs.length) return; run.i = i; paint(); var q = root.querySelector('.ex-q'); if (q) q.focus({ preventScroll: true }); var top = root.querySelector('.ex-bar'); if (top && top.getBoundingClientRect().top < 0) window.scrollTo(0, 0); }
    function askFinish() {
      var left = run.qs.filter(function (q, i) { return !answered(q, run.ans[i]); }).length, m = root.querySelector('#ex-confirm');
      if (!left || m.getAttribute('data-armed') === '1') { finish(false); return; }
      m.setAttribute('data-armed', '1'); m.hidden = false;
      m.innerHTML = esc(tn('ex_unanswered', left)) + ' <button type="button" class="ghost" id="ex-yes">' + esc(t('ex_finish_anyway')) + '</button>';
      m.querySelector('#ex-yes').addEventListener('click', function () { finish(false); });
      m.querySelector('#ex-yes').focus();
    }

    /* results */
    function finish(timeUp) {
      clearInterval(timer);
      var r = run; if (!r) return; run = null;
      var per = {}, order = [], wrong = [], ok = 0;
      r.qs.forEach(function (q, i) {
        var good = grade(q, r.ans[i]), k = q.course + '|' + q.ch;
        if (!per[k]) { per[k] = { course: q.course, title: q.chTitle, ch: q.ch, n: 0, ok: 0 }; order.push(k); }
        per[k].n++; if (good) { per[k].ok++; ok++; } else wrong.push({ q: q, a: r.ans[i], i: i });
      });
      wrong.forEach(function (w) { S.addMistake(w.q.course, w.q.item.id); });
      var pct = Math.round(100 * ok / r.qs.length), mins = Math.round((Date.now() - r.start) / 60000);
      var h = '<div class="ex-res">' + (timeUp ? '<p class="msg info" role="status">' + esc(t('ex_timeup')) + '</p>' : '') +
        '<div class="card" style="text-align:center"><p class="eyebrow">' + esc(t('ex_result')) + '</p><p class="ex-score">' + ok + ' / ' + r.qs.length + '</p><p class="lead" style="margin:6px auto 0">' + esc(t('ex_pct', pct, mins)) + '</p><p class="mini" id="ex-saved" role="status" style="margin:8px 0 0">' + esc(t('xd_saving')) + '</p></div>' +
        '<h2 style="margin:28px 0 10px;font-size:24px">' + esc(t('ex_perchap')) + '</h2><div class="card" style="padding:8px 16px;overflow-x:auto"><table><thead><tr><th scope="col">' + esc(t('ex_chapter')) + '</th><th scope="col" class="n">' + esc(t('ex_score')) + '</th></tr></thead><tbody>' +
        order.map(function (k) { var p = per[k]; return '<tr><td><span class="mini">' + esc(t('n:' + p.course)) + '</span><br>' + esc(p.title) + '</td><td class="n"><b>' + p.ok + ' / ' + p.n + '</b> <span class="mini">' + Math.round(100 * p.ok / p.n) + '%</span></td></tr>'; }).join('') + '</tbody></table></div>';
      if (wrong.length) {
        h += '<h2 style="margin:28px 0 6px;font-size:24px">' + esc(t('ex_wrongh')) + '</h2><p class="mini" style="margin:0 0 12px">' + esc(t('ex_wrongp')) + '</p><ul class="ex-wrong">' + wrong.map(function (w) {
          var it = w.q.item, b = banks[w.q.course], sec = w.q.sec ? S.secTitle(b, w.q.sec) : '';
          var title = w.q.kind === 'quiz' ? it.q : (it.title || it.q);
          var right = w.q.kind === 'quiz' ? it.o[it.a] : kindOf(w.q) === 'fields' ? it.fields.map(function (f) { return String(f.label).replace(/<[^>]+>/g, '') + ': ' + (f.sel ? String((f.sel.filter(function (o) { return o[0] === f.a; })[0] || [0, f.a])[1]).replace(/<[^>]+>/g, '') : f.a); }).join(' · ') : kindOf(w.q) === 'typed' ? it.mi.accept[0] : '';
          return '<li><span class="mini">' + esc(t('ex_qn', w.i + 1)) + ' · ' + esc(t('n:' + w.q.course)) + ' · ' + esc(w.q.chTitle) + '</span><div>' + String(title).replace(/<(?!\/?(i|b|sub|sup|em|strong|code)\b)[^>]*>/g, ' ') + '</div>' +
            (right ? '<div class="why">' + esc(t('ex_correct')) + ' <b>' + String(right).replace(/<(?!\/?(i|b|sub|sup|em|strong|code)\b)[^>]*>/g, ' ') + '</b></div>' : '') +
            (w.q.kind === 'quiz' && it.why ? '<div class="why">' + it.why + '</div>' : '') +
            (w.q.sec || w.q.ch ? '<div class="why"><a href="' + esc(S.sectionLink(w.q.course, w.q.ch, w.q.sec)) + '">' + esc(t('rv_open')) + (sec ? ' · ' + esc(sec) : '') + '</a></div>' : '') + '</li>';
        }).join('') + '</ul>';
      }
      h += '<p style="display:flex;flex-wrap:wrap;gap:10px;margin:24px 0 0"><button type="button" class="primary" id="ex-again">' + esc(t('ex_again')) + '</button>' + (wrong.length ? '<a class="ghost" href="review.html?deck=mistakes">' + esc(t('mk_review')) + '</a>' : '') + '<a class="ghost" href="index.html">' + esc(t('rv_back')) + '</a></p></div>';
      root.innerHTML = h;
      if (!r.qs.some(function (q, i) { return answered(q, r.ans[i]); })) root.querySelector('#ex-saved').remove(); // nothing answered: not a score
      else saveResult({ questions: r.qs.length, correct: ok, minutes: Math.min(1440, Math.max(0, mins)), time_limit: r.end ? Math.round((r.end - r.start) / 60000) : 0, chapters: order.map(function (k) { var p = per[k]; return { c: p.course, ch: p.ch || null, n: p.n, ok: p.ok }; }) }, root.querySelector('#ex-saved'));
      root.querySelector('#ex-again').addEventListener('click', function () { setup(); window.scrollTo(0, 0); });
      var c = root.querySelector('.ex-res .card'); if (c) { c.setAttribute('tabindex', '-1'); c.focus(); }
      window.scrollTo(0, 0);
    }
    root.addEventListener('keydown', function (e) {
      if (!run || e.ctrlKey || e.metaKey || e.altKey) return;
      var a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'radio') return;
      if (e.key === 'ArrowRight' && a && a.type !== 'radio') { e.preventDefault(); go(run.i + 1); }
      if (e.key === 'ArrowLeft' && a && a.type !== 'radio') { e.preventDefault(); go(run.i - 1); }
    });
    window.addEventListener('beforeunload', function (e) { if (run) { e.preventDefault(); e.returnValue = ''; } });
    setup();
  }

  window.HEC_EXAM = { mount: mount, draw: draw, parseNum: parseNum, grade: grade, kindOf: kindOf };
})();
