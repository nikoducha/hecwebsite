/* HECprep statistics page (stats.js), used by stats.html. Everything comes from the signed-in person's own rows:
   study time per day (study_days) and per course (my_study_minutes), sections marked "Got it" (progress),
   exam-mode scores (exam_results) and open mistakes. Nobody else can see it.
   window.HEC_STATS = { mount(root, sb, user) } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, esc = S.esc, tn = S.tn, D = document;
  // [course, key in the progress table, sections, ids of retired sections]: keep in step with COURSES in index.html
  var COURSES = [['statistics', 'progress-statistics', 123], ['mathematics', 'progress-mathematics', 122], ['economics', 'progress-economics', 83], ['financial-accounting', 'progress-accounting', 204],
    ['computer-models', 'progress-computer-models', 188, ['T3-1', 'T4-1', 'T5-1', 'T7-1', 'T7-8', 'T7-9', 'T7-11', 'T8-1', 'T8-15', 'T8-16', 'T8-17', 'T9-1']], ['management-ethics', 'progress-management', 126],
    ['mathematics-two', 'progress-mathematics-two', 34], ['statistics-two', 'progress-statistics-two', 30], ['programming', 'progress-programming', 46], ['organisational-behavior', 'progress-organisational-behavior', 36], ['economics-two', 'progress-economics-two', 33], ['droit-entreprise', 'progress-droit-entreprise', 49]];
  var RANGES = [7, 30, 90], DAY_MIN = 10;
  function loc() { return I.lang === 'fr' ? 'fr-CH' : 'en-GB'; }
  function date(day) { var p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(day, o) { return date(day).toLocaleDateString(loc(), o || { weekday: 'short', day: 'numeric', month: 'short' }); }
  function dur(m) { m = Math.round(m); return m < 60 ? t('sx_m', m) : m % 60 ? t('sx_hm', Math.floor(m / 60), m % 60) : t('sx_h', m / 60); }
  function pct(a, b) { return Math.round(100 * a / b); }
  function data(r) { if (r.error) throw r.error; return r.data; }

  function mount(root, sb, user) {
    var range = 30, base = null, mins = {}, seq = 0;
    root.innerHTML = '<p class="mini">' + esc(t('rv_loading')) + '</p>';
    async function load() {
      var u = user.id, today = S.today();
      var r = await Promise.all([
        sb.from('study_days').select('day,minutes').eq('user_id', u).gte('day', S.addDays(today, -89)).then(data),
        sb.from('progress').select('key,state').eq('user_id', u).in('key', COURSES.map(function (c) { return c[1]; })).then(data),
        sb.from('exam_results').select('taken_at,questions,correct,minutes,chapters').eq('user_id', u).order('taken_at', { ascending: false }).limit(200).then(data),
        S.loadMistakes(false), S.outlines().then(function (o) { return o.courses; }, function () { return {}; })
      ]);
      var days = {}; r[0].forEach(function (d) { days[d.day] = d.minutes || 0; });
      var got = {}; r[1].forEach(function (p) { var c = COURSES.filter(function (x) { return x[1] === p.key; })[0], g = {}; try { g = JSON.parse(p.state || '{}').got || {}; } catch (e) {} got[c[0]] = Object.keys(g).filter(function (k) { return g[k] && (c[3] || []).indexOf(k) < 0; }).length; });
      base = { days: days, got: got, exams: r[2], mistakes: r[3], outlines: r[4] };
      await pick(range);
    }
    async function pick(n) {
      range = n; var my = ++seq;
      if (!mins[n]) { var l = data(await sb.rpc('my_study_minutes', { p_days: n })); mins[n] = {}; l.forEach(function (x) { mins[n][x.course || ''] = +x.minutes; }); }
      if (my === seq) draw();
    }
    function chTitle(c, ch) { var r = ''; (base.outlines[c] || []).some(function (x) { if (x.id === ch) { r = x.title; return true; } return false; }); return r || ch; }
    function examsIn(n) { var from = date(S.addDays(S.today(), 1 - n)).getTime(); return base.exams.filter(function (e) { return new Date(e.taken_at).getTime() >= from; }); }

    function draw() {
      var today = S.today(), list = [], i; for (i = range - 1; i >= 0; i--) { var d = S.addDays(today, -i); list.push({ d: d, m: base.days[d] || 0 }); }
      var total = list.reduce(function (a, x) { return a + x.m; }, 0), active = list.filter(function (x) { return x.m >= DAY_MIN; }).length;
      var ex = examsIn(range), q = ex.reduce(function (a, e) { return a + e.questions; }, 0), ok = ex.reduce(function (a, e) { return a + e.correct; }, 0);
      var h = '<div class="sx-range" role="group" aria-label="' + esc(t('sx_period')) + '">' + RANGES.map(function (n) { return '<button type="button" data-n="' + n + '" aria-pressed="' + (n === range) + '">' + esc(t('sx_days', n)) + '</button>'; }).join('') + '</div>';
      h += '<div class="sx-tiles"><div class="card"><span>' + esc(t('sx_time')) + '</span><b>' + esc(dur(total)) + '</b><small>' + esc(t('sx_perday', dur(total / range))) + '</small></div>' +
        '<div class="card"><span>' + esc(t('sx_active')) + '</span><b>' + active + '</b><small>' + esc(t('sx_active_h', range)) + '</small></div>' +
        '<div class="card"><span>' + esc(t('sx_acc')) + '</span><b>' + (q ? pct(ok, q) + '%' : '–') + '</b><small>' + esc(q ? t('sx_acc_h', ok, q) : t('sx_acc_0')) + '</small></div></div>';
      h += '<section class="card sx-sec"><h2>' + esc(t('sx_chart')) + '</h2>' + chart(list, total) + '</section>';
      h += '<section class="card sx-sec"><h2>' + esc(t('sx_courses')) + '</h2>' + courses(ex) + '</section>';
      h += '<section class="card sx-sec"><h2>' + esc(t('sx_weak')) + '</h2><p class="mini">' + esc(t('sx_weak_p')) + '</p><div id="sx-weak" aria-live="polite"><p class="mini">' + esc(t('rv_loading')) + '</p></div></section>';
      h += '<section class="card sx-sec"><h2>' + esc(t('sx_exams')) + '</h2>' + exams() + '</section>';
      root.innerHTML = h;
      [].forEach.call(root.querySelectorAll('[data-n]'), function (b) { b.addEventListener('click', function () { var n = +b.getAttribute('data-n'); pick(n).then(function () { var x = root.querySelector('[data-n="' + n + '"]'); if (x) x.focus(); }, fail); }); });
      hover(list); weak();
    }

    /* ---------- minutes per day ---------- */
    function step(max) { var s = [10, 20, 30, 60, 120, 180, 240, 360]; for (var i = 0; i < s.length; i++) if (max <= s[i] * 2) return s[i]; return 720; }
    function chart(list, total) {
      if (!total) return '<p class="mini">' + esc(t('sx_nodata')) + '</p>';
      var max = Math.max.apply(null, list.map(function (x) { return x.m; })), st = step(max), top = st * 2, n = list.length, marks = n <= 7 ? list.map(function (x, i) { return i; }) : [0, Math.floor((n - 1) / 2), n - 1];
      var best = list.reduce(function (a, x) { return x.m > a.m ? x : a; }, list[0]);
      return '<p class="sx-tip" id="sx-tip">' + esc(t('sx_best', fmt(best.d), dur(best.m))) + '</p>' +
        '<div class="sx-plot"><div class="sx-y" aria-hidden="true"><span>' + esc(dur(top)) + '</span><span>' + esc(dur(st)) + '</span><span>0</span></div>' +
        '<div class="sx-bars" id="sx-bars" role="img" aria-label="' + esc(t('sx_chart_a', n, dur(total), fmt(best.d), dur(best.m))) + '">' + list.map(function (x) { return '<i><b style="height:' + (100 * x.m / top) + '%"></b></i>'; }).join('') + '</div>' +
        '<div class="sx-x" aria-hidden="true">' + marks.map(function (i) { return '<span>' + esc(n <= 7 ? fmt(list[i].d, { weekday: 'short' }) : fmt(list[i].d, { day: 'numeric', month: 'short' })) + '</span>'; }).join('') + '</div></div>' +
        '<details class="sx-tab"><summary>' + esc(t('sx_table')) + '</summary><table><thead><tr><th scope="col">' + esc(t('sx_day')) + '</th><th scope="col" class="n">' + esc(t('sx_time')) + '</th></tr></thead><tbody>' + list.filter(function (x) { return x.m; }).reverse().map(function (x) { return '<tr><td>' + esc(fmt(x.d)) + '</td><td class="n">' + esc(dur(x.m)) + '</td></tr>'; }).join('') + '</tbody></table></details>';
    }
    function hover(list) {
      var b = D.getElementById('sx-bars'), tip = D.getElementById('sx-tip'); if (!b) return; var first = tip.textContent, on = null;
      function at(e) { var r = b.getBoundingClientRect(), i = Math.max(0, Math.min(list.length - 1, Math.floor((e.clientX - r.left) / r.width * list.length))); if (on) on.className = ''; on = b.children[i]; on.className = 'on'; tip.textContent = fmt(list[i].d) + ' · ' + dur(list[i].m); }
      b.addEventListener('pointermove', at); b.addEventListener('pointerdown', at);
      b.addEventListener('pointerleave', function () { if (on) on.className = ''; on = null; tip.textContent = first; });
    }

    /* ---------- per course ---------- */
    function courses(ex) {
      var acc = {}, mk = {}, m = mins[range]; ex.forEach(function (e) { (e.chapters || []).forEach(function (c) { var a = acc[c.c] = acc[c.c] || [0, 0]; a[0] += +c.ok || 0; a[1] += +c.n || 0; }); });
      base.mistakes.forEach(function (x) { mk[x.course] = (mk[x.course] || 0) + 1; });
      var rows = COURSES.filter(function (c) { return m[c[0]] || base.got[c[0]] || acc[c[0]] || mk[c[0]]; });
      var other = (m[''] || 0), L = ['sx_time', 'sx_got', 'sx_acc', 'sx_mk'].map(function (k) { return esc(t(k)); }); // labels beside the numbers on phones
      if (!rows.length && !other) return '<p class="mini">' + esc(t('sx_nodata')) + '</p>';
      return '<table class="sx-crs"><thead><tr><th scope="col">' + esc(t('f_course')) + '</th><th scope="col" class="n">' + esc(t('sx_time')) + '</th><th scope="col" class="n">' + esc(t('sx_got')) + '</th><th scope="col" class="n">' + esc(t('sx_acc')) + '</th><th scope="col" class="n">' + esc(t('sx_mk')) + '</th></tr></thead><tbody>' +
        rows.map(function (c) { var s = c[0], a = acc[s], g = base.got[s] || 0; return '<tr><th scope="row"><a href="course.html?c=' + s + '">' + esc(t('n:' + s)) + '</a></th><td class="n" data-l="' + L[0] + '">' + esc(m[s] ? dur(m[s]) : '–') + '</td><td class="n" data-l="' + L[1] + '">' + Math.min(100, pct(g, c[2])) + '%</td><td class="n" data-l="' + L[2] + '">' + (a && a[1] ? pct(a[0], a[1]) + '%' : '–') + '</td><td class="n" data-l="' + L[3] + '">' + (mk[s] || 0) + '</td></tr>'; }).join('') +
        (other ? '<tr><th scope="row">' + esc(t('sx_mixed')) + '</th><td class="n" data-l="' + L[0] + '">' + esc(dur(other)) + '</td><td class="n sx-no">–</td><td class="n sx-no">–</td><td class="n sx-no">–</td></tr>' : '') + '</tbody></table><p class="mini">' + esc(t('sx_courses_p')) + '</p>';
    }

    /* ---------- weakest chapters: open mistakes first, then the lowest exam-mode score (all runs) ---------- */
    var bankMap = null;
    async function weak() {
      var box = D.getElementById('sx-weak'), ch = {};
      function at(c, id) { var k = c + '|' + id; return ch[k] = ch[k] || { c: c, ch: id, mk: 0, ok: 0, n: 0 }; }
      base.exams.forEach(function (e) { (e.chapters || []).forEach(function (x) { if (!x.ch) return; var a = at(x.c, x.ch); a.ok += +x.ok || 0; a.n += +x.n || 0; }); });
      if (!bankMap) { // which chapter each open mistake belongs to
        var cs = []; base.mistakes.forEach(function (m) { if (cs.indexOf(m.course) < 0) cs.push(m.course); });
        bankMap = Promise.all(cs.map(function (c) { return S.bank(c, 'en').then(function (b) { var m = {}; (b.quiz || []).concat(b.ex || []).forEach(function (q) { if (q.ch) m[q.id] = q.ch; }); return [c, m]; }, function () { return [c, {}]; }); })).then(function (l) { var o = {}; l.forEach(function (x) { o[x[0]] = x[1]; }); return o; });
      }
      var map = await bankMap; base.mistakes.forEach(function (m) { var id = map[m.course] && map[m.course][m.item_id]; if (id) at(m.course, id).mk++; });
      if (!box.isConnected) return;
      var l = Object.keys(ch).map(function (k) { return ch[k]; }).filter(function (x) { return x.mk || x.n >= 3 && x.ok / x.n < .7; }).sort(function (a, b) { return b.mk - a.mk || (a.n ? a.ok / a.n : 1) - (b.n ? b.ok / b.n : 1); }).slice(0, 8);
      box.innerHTML = l.length ? '<ul class="sx-weak">' + l.map(function (x) { return '<li><a href="' + esc(S.sectionLink(x.c, x.ch)) + '">' + esc(chTitle(x.c, x.ch)) + '</a><small>' + esc(t('n:' + x.c)) + '</small><span>' + esc((x.mk ? tn('mk_open', x.mk) : '') + (x.mk && x.n ? ' · ' : '') + (x.n ? t('sx_exm', x.ok, x.n) : '')) + '</span></li>'; }).join('') + '</ul>' + (base.mistakes.length ? '<p style="margin:12px 0 0"><a class="ghost" href="review.html?deck=mistakes">' + esc(t('mk_review')) + '</a></p>' : '') : '<p class="mini">' + esc(t('sx_weak_0')) + '</p>';
    }

    /* ---------- exam mode ---------- */
    function exams() {
      if (!base.exams.length) return '<p class="mini">' + esc(t('sx_exams_0')) + '</p><p style="margin:10px 0 0"><a class="ghost" href="exam.html">' + esc(t('ex_title')) + '</a></p>';
      var by = {}, order = []; // newest first: the first run seen for a chapter is the latest one
      base.exams.forEach(function (e) { (e.chapters || []).forEach(function (x) { var k = x.c + '|' + x.ch, a = by[k]; if (!a) { a = by[k] = { c: x.c, ch: x.ch, ok: 0, n: 0, last: [+x.ok || 0, +x.n || 0], runs: 0 }; order.push(k); } a.ok += +x.ok || 0; a.n += +x.n || 0; a.runs++; }); });
      order.sort(function (a, b) { var i = ix(by[a].c) - ix(by[b].c); return i || pos(by[a]) - pos(by[b]); });
      function ix(c) { for (var i = 0; i < COURSES.length; i++) if (COURSES[i][0] === c) return i; return 99; }
      function pos(x) { var o = base.outlines[x.c] || []; for (var i = 0; i < o.length; i++) if (o[i].id === x.ch) return i; return 999; }
      return list(base.exams.slice(0, 10)) + '<h3>' + esc(t('sx_bychap')) + '</h3><div class="sx-scroll" tabindex="0" role="region" aria-label="' + esc(t('sx_bychap')) + '"><table><thead><tr><th scope="col">' + esc(t('ex_chapter')) + '</th><th scope="col" class="n">' + esc(t('sx_last')) + '</th><th scope="col" class="n">' + esc(t('sx_all')) + '</th></tr></thead><tbody>' +
        order.map(function (k) { var a = by[k]; return '<tr><th scope="row"><span class="mini">' + esc(t('n:' + a.c)) + '</span><br>' + esc(a.ch ? chTitle(a.c, a.ch) : t('sx_nochap')) + '</th><td class="n">' + (a.last[1] ? pct(a.last[0], a.last[1]) : 0) + '%</td><td class="n">' + (a.n ? pct(a.ok, a.n) : 0) + '% <span class="mini">' + a.ok + ' / ' + a.n + '</span></td></tr>'; }).join('') + '</tbody></table></div>';
    }
    function fail(e) { console.warn('stats:', e && e.message || e); root.innerHTML = '<p class="msg" role="alert">' + esc(t('rv_fail')) + '</p>'; }
    load().catch(fail);
  }
  // the latest exam-mode runs, also shown on the exam-mode page
  function list(rows) {
    return '<ul class="sx-runs">' + rows.map(function (e) {
      var cs = []; (e.chapters || []).forEach(function (c) { if (cs.indexOf(c.c) < 0) cs.push(c.c); });
      return '<li><b>' + pct(e.correct, e.questions) + '%</b><span>' + esc(cs.map(function (c) { return t('n:' + c); }).join(', ')) + '<small>' + esc(new Date(e.taken_at).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + t('sx_right', e.correct, e.questions) + ' · ' + dur(e.minutes)) + '</small></span></li>';
    }).join('') + '</ul>';
  }
  window.HEC_STATS = { mount: mount, list: list };
})();
