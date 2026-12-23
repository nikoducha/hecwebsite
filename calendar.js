/* HECprep calendar and tasks (calendar.js), used by calendar.html.
   Shows, per day: exams (exam_dates), what the student planned and their own tasks (plan_items), the sections
   suggested by the plan (plan.js, the same rule as "Today" on the hub) and the flashcards due (card_reviews).
   Month = five weeks from the week you look at. Ticking a section marks it "Got it" in its course, as on the hub.
   window.HEC_CAL = { init(sb, user) } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, P = window.HEC_PLAN, esc = S.esc, tn = S.tn, D = document;
  // slug, key in the progress table, key in this browser, symbol, colour: keep in step with COURSES in index.html
  var CS = [['statistics', 'progress-statistics', 'stat2.v1', 'σ', 'green'], ['mathematics', 'progress-mathematics', 'math1.v1', '∫', 'blue'], ['economics', 'progress-economics', 'eco1.v3', 'μ', 'gold'],
    ['financial-accounting', 'progress-accounting', 'fa2.v1', 'Σ', 'violet'], ['computer-models', 'progress-computer-models', 'mi.v1', '≡', 'teal'], ['management-ethics', 'progress-management', 'mgmt2.v1', 'M', 'red'],
    ['mathematics-two', 'progress-mathematics-two', 'math2.v1', '∂', 'blue'], ['statistics-two', 'progress-statistics-two', 'statii.v1', 'β', 'green'], ['programming', 'progress-programming', 'prog.v1', 'λ', 'teal'],
    ['organisational-behavior', 'progress-organisational-behavior', 'ob.v1', 'Ω', 'red'], ['economics-two', 'progress-economics-two', 'eco2.v1', 'ε', 'gold'], ['droit-entreprise', 'progress-droit-entreprise', 'droit.v1', '§', 'violet']];
  var BY = {}; CS.forEach(function (c) { BY[c[0]] = c; });
  var PAST = 70; // how many days back the ticked items are loaded
  var sb = null, user = null, data = null, sug = {}, got = {}, sel = S.today(), cur = S.today(), view = 'month', busy = false;
  function $(id) { return D.getElementById(id); }
  function glyph(c) { return c ? BY[c][3] : '✓'; }
  function kls(c) { return c && BY[c] ? 'k-' + BY[c][4] : 'k-none'; }
  function name(c) { return c ? t('n:' + c) : t('cl_personal'); }
  function dt(day) { var p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(day, o) { return dt(day).toLocaleDateString(I.lang === 'fr' ? 'fr-CH' : 'en-GB', o); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function monday(day) { return S.addDays(day, -((dt(day).getDay() + 6) % 7)); }
  function long(day) { return cap(fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })); }
  function badge(c) { return '<span class="kb" aria-hidden="true">' + glyph(c) + '</span>'; }
  function flash(m, info) { var e = $('cal-msg'); e.textContent = m; e.classList.toggle('info', !!info); e.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(function () { e.hidden = true; }, 5000); }

  /* ---------- data ---------- */
  function rows(r) { if (r.error) throw r.error; return r.data; }
  async function load() {
    var u = user.id, since = S.addDays(S.today(), -PAST);
    var r = await Promise.all([
      sb.from('exam_dates').select('course,date').eq('user_id', u).then(rows),
      sb.from('study_settings').select('study_days,minutes_day,confidence,setup_at').eq('user_id', u).maybeSingle().then(rows),
      P.load(null, since),
      sb.from('progress').select('key,state').eq('user_id', u).then(rows),
      sb.from('card_reviews').select('course,card_id,due').eq('user_id', u).lte('due', S.addDays(S.today(), 120)).limit(20000).then(rows).catch(function () { return []; }),
      S.outlines().then(function (o) { return o.courses; }, function () { return null; })
    ]);
    var d = { dates: {}, set: r[1], items: r[2], prog: {}, cards: {}, outlines: r[5] };
    r[0].forEach(function (x) { if (BY[x.course]) d.dates[x.course] = x.date; });
    r[3].forEach(function (x) { d.prog[x.key] = x.state; });
    r[4].forEach(function (x) { // everything overdue is due today
      if (!BY[x.course] || x.card_id.charAt(0) !== 'c') return; var day = x.due < S.today() ? S.today() : x.due, o = d.cards[day] = d.cards[day] || {}; o[x.course] = (o[x.course] || 0) + 1;
    });
    data = d; got = {}; spread(); render();
    d.items.forEach(function (it) { if (!it.done && isGot(it)) { it.done = true; P.update(it.id, { done: true }).catch(function () {}); } });
  }
  // the account's copy, unless this browser has changes the account has not received yet (as on the hub)
  function stateOf(c) {
    try { var own = localStorage.getItem('hec_uid'), pend = JSON.parse(localStorage.getItem('hec_pending') || '{}') || {}; if (pend[c[1]] && (!own || own === user.id)) return localStorage.getItem(c[2]); } catch (e) {}
    return data.prog[c[1]];
  }
  function gotMap(slug) { if (!got[slug]) { try { got[slug] = JSON.parse(stateOf(BY[slug]) || '{}').got || {}; } catch (e) { got[slug] = {}; } } return got[slug]; }
  function isGot(it) { return it.kind === 'section' && !!gotMap(it.course)[it.ref]; }
  async function setGot(slug, sec, on) {
    var c = BY[slug], r = await sb.from('progress').select('state').eq('user_id', user.id).eq('key', c[1]).maybeSingle(); if (r.error) throw r.error; // the latest copy, so nothing done in another tab is lost
    var base = stateOf(c), pend = base !== data.prog[c[1]], st = {}; if (!pend && r.data) base = r.data.state;
    try { st = JSON.parse(base || '{}') || {}; } catch (e) {} st.got = st.got || {}; if (on) st.got[sec] = 1; else delete st.got[sec];
    var str = JSON.stringify(st), w = await sb.from('progress').upsert({ user_id: user.id, key: c[1], state: str, updated: Date.now() }); if (w.error) throw w.error;
    data.prog[c[1]] = str; got[slug] = st.got;
    try { var own = localStorage.getItem('hec_uid'); if (!own || own === user.id) { localStorage.setItem(c[2], str); localStorage.setItem('hec_uid', user.id); } } catch (e) {}
    if (on) S.logStudy(1, 0);
  }
  // recalculated when the plan changes, not when something is ticked: a ticked line stays where it is
  function spread() { sug = P.ahead({ user: user.id, dates: data.dates, set: data.set, items: data.items, outlines: data.outlines, courses: CS.map(function (c) { return c[0]; }), gotMap: gotMap }); }
  function exams(day) { return CS.filter(function (c) { return data.dates[c[0]] === day; }).map(function (c) { return c[0]; }); }
  function mine(day) { return data.items.filter(function (it) { return it.day === day; }); }
  function isDone(it) { return it.done || isGot(it); }
  function suggested(day) { return (sug[day] || []).filter(function (s) { return !data.items.some(function (it) { return it.kind === 'section' && it.course === s.course && it.ref === s.sec; }); }); }
  function groups(day) { var g = {}, out = []; suggested(day).forEach(function (s) { if (!g[s.course]) { g[s.course] = []; out.push(g[s.course]); } g[s.course].push(s); }); return out; }
  function cards(day) { var o = data.cards[day] || {}; return CS.filter(function (c) { return o[c[0]]; }).map(function (c) { return [c[0], o[c[0]]]; }); }
  function titleOf(it) { return P.title(it, data.outlines); }
  function tally(day) { var a = mine(day), b = suggested(day); return { n: a.length + b.length, dn: a.filter(isDone).length + b.filter(function (s) { return gotMap(s.course)[s.sec]; }).length }; }

  /* ---------- drawing ---------- */
  function render() {
    if (!data) return; var k = D.activeElement && D.activeElement.getAttribute('data-f');
    var w0 = monday(cur), w1 = S.addDays(w0, view === 'month' ? 34 : 6);
    var h = $('cal-h'), m = function (d) { return fmt(d, { month: 'long' }); }, sh = function (d) { return fmt(d, { day: 'numeric', month: 'short' }); };
    var title = view === 'week' ? t('cl_range', sh(w0), sh(w1)) : cap(m(w0) === m(w1) ? fmt(w1, { month: 'long', year: 'numeric' }) : t('cl_range', m(w0), m(w1))); if (h.textContent !== title) h.textContent = title;
    $('cal-m').setAttribute('aria-pressed', String(view === 'month')); $('cal-w').setAttribute('aria-pressed', String(view === 'week')); $('cal-main').classList.toggle('week', view === 'week');
    strip(); if (view === 'month') month(w0); else week(w0); panel(); loose();
    $('cal-newl').textContent = sel === S.today() ? t('cl_addtoday') : t('cl_addfor', fmt(sel, { weekday: 'long', day: 'numeric', month: 'short' }));
    if (k) { var e = D.querySelector('[data-f="' + k.replace(/["\\]/g, '\\$&') + '"]'); if (e) e.focus({ preventScroll: true }); }
  }
  function strip() {
    var td = S.today(), l = CS.filter(function (c) { return data.dates[c[0]] >= td; }).sort(function (a, b) { return data.dates[a[0]] < data.dates[b[0]] ? -1 : 1; });
    $('cal-ex').innerHTML = l.length ? l.map(function (c) { var d = data.dates[c[0]], n = S.daysBetween(td, d); return '<button type="button" class="' + kls(c[0]) + '" data-f="x-' + c[0] + '" data-go="' + d + '">' + badge(c[0]) + '<span><span class="d">' + esc(n ? tn('xd_left', n) : t('xd_today')) + '</span><span class="n">' + esc(name(c[0])) + '</span><span class="w">' + esc(fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span></span></button>'; }).join('')
      : '<p class="cal-none"><span>' + esc(t('cl_nodates')) + '</span><a class="primary" style="width:auto" href="index.html?setup=1">' + esc(t('pl_adddates')) + '</a></p>';
    $('cal-ex').style.display = l.length ? '' : 'block';
  }
  function chip(c, label, cl) { return { c: c, h: '<span class="chip ' + kls(c) + (cl ? ' ' + cl : '') + 'DUP" ><i aria-hidden="true">' + glyph(c) + '</i><span>' + esc(label) + '</span></span>' }; }
  function month(w0) {
    var td = S.today(), h = '<div class="cal-wd" aria-hidden="true">' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return '<span>' + esc(t('ps_wd' + i)) + '</span>'; }).join('') + '</div><div class="cal-days">';
    for (var i = 0; i < 35; i++) {
      var d = S.addDays(w0, i), ex = exams(d), l = ex.map(function (c) { return chip(c, t('cl_k_exam'), 'ex'); });
      mine(d).forEach(function (it) { l.push(chip(it.course, titleOf(it), isDone(it) ? 'done' : '')); });
      groups(d).forEach(function (g) { var dn = g.every(function (s) { return gotMap(s.course)[s.sec]; }); l.push(chip(g[0].course, g.length > 1 ? t('cl_secs', g.length) : g[0].title, 'sug' + (dn ? ' done' : ''))); });
      cards(d).forEach(function (c) { l.push(chip(c[0], tn('cl_cards', c[1]), 'sug')); });
      var n = l.length, seen = {}, tl = tally(d), first = dt(d).getDate() === 1 || i === 0;
      var html = l.map(function (x, j) { var k = x.c || '-', big = n > 3 && j > 1, dot = !/ (done|ex)DUP/.test(x.h), dup = seen[k] || Object.keys(seen).length > 2; if (dot) seen[k] = 1; // a phone shows up to three dots, one per course
        return x.h.replace('DUP" ', (dup ? ' dup' : '') + (big ? ' xt' : '') + '"'); }).join('') + (n > 3 ? '<span class="more">' + esc(t('cl_more', n - 2)) + '</span>' : '');
      var lab = long(d) + (ex.length ? ', ' + ex.map(function (c) { return t('ics_exam', name(c)); }).join(', ') : '') + ', ' + (tl.n ? tn('cl_n', tl.n) : t('cl_free'));
      h += '<button type="button" data-f="d-' + d + '" data-day="' + d + '" aria-pressed="' + (d === sel) + '" aria-label="' + esc(lab) + '" class="' + (d < td ? 'past' : d === td ? 'now' : '') + (ex.length ? ' exd ' + kls(ex[0]) : '') + '"><span class="num"><span>' + dt(d).getDate() + (first ? '<span class="mo"> ' + esc(fmt(d, { month: 'short' })) + '</span>' : '') + '</span></span>' + html + '</button>';
    }
    $('cal-grid').innerHTML = h + '</div>';
  }
  function week(w0) {
    var td = S.today(), h = '<div class="cal-week">';
    for (var i = 0; i < 7; i++) {
      var d = S.addDays(w0, i), tl = tally(d);
      h += '<section class="' + (d === sel ? 'on ' : '') + (d === td ? 'now' : d < td ? 'past' : '') + '" aria-label="' + esc(long(d)) + '"><button type="button" class="wk-h" data-f="d-' + d + '" data-day="' + d + '" aria-pressed="' + (d === sel) + '" aria-label="' + esc(long(d)) + '"><span class="t"><span class="num">' + dt(d).getDate() + '</span>' + esc(t('ps_wd' + i)) + '</span><small>' + esc(tl.n ? t('pl_count', tl.dn, tl.n) : t('cl_free')) + '</small><span class="bar" aria-hidden="true"><b style="width:' + (tl.n ? 100 * tl.dn / tl.n : 0) + '%"></b></span></button>';
      exams(d).forEach(function (c) { h += '<div class="wc ex ' + kls(c) + '">' + badge(c) + '<span class="tt">' + esc(t('ics_exam', name(c))) + '</span></div>'; });
      mine(d).forEach(function (it) { h += wcard(it.course, titleOf(it), P.kindLabel(it), isDone(it), 'data-my="' + it.id + '" data-f="w-' + it.id + '"', ''); });
      groups(d).forEach(function (g) {
        if (g.length > 2) { var dn = g.filter(function (s) { return gotMap(s.course)[s.sec]; }).length; h += '<button type="button" class="wc sug ' + kls(g[0].course) + (dn === g.length ? ' done' : '') + '" data-f="g-' + d + g[0].course + '" data-open="' + d + '">' + badge(g[0].course) + '<span class="tt">' + esc(t('cl_secs', g.length)) + '</span><small>' + esc(name(g[0].course)) + '</small></button>'; }
        else g.forEach(function (s) { h += wcard(s.course, s.title, '', !!gotMap(s.course)[s.sec], sec(s) + ' data-f="w-' + s.course + s.sec + '"', ' sug'); });
      });
      cards(d).forEach(function (c) { h += '<button type="button" class="wc sug ' + kls(c[0]) + '" data-f="c-' + d + c[0] + '" data-open="' + d + '">' + badge(c[0]) + '<span class="tt">' + esc(tn('cl_cards', c[1])) + '</span></button>'; });
      h += '</section>';
    }
    $('cal-grid').innerHTML = h + '</div>';
  }
  function sec(s) { return 'data-c="' + s.course + '" data-s="' + esc(s.sec) + '"'; }
  function wcard(c, ti, small, done, attr, cl) { return '<label class="wc ' + kls(c) + cl + (done ? ' done' : '') + '">' + badge(c) + '<input type="checkbox" ' + attr + (done ? ' checked' : '') + '><span class="tt">' + esc(ti) + '</span>' + (small ? '<small>' + esc(small) + '</small>' : '') + '</label>'; }
  var ARROW = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h13M12 6l6 6-6 6M21 5v14"/></svg>', OPEN = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8"/></svg>';
  function line(c, ti, small, done, attr, key, link, next, rm, cl) {
    return '<li class="' + kls(c) + cl + (done ? ' done' : '') + '"><label><input type="checkbox" ' + attr + ' data-f="' + key + '"' + (done ? ' checked' : '') + '>' + badge(c) + '<span class="x"><b>' + esc(ti) + '</b><small>' + esc(small) + '</small></span></label>' +
      (link ? '<a class="ib" href="' + esc(link) + '" aria-label="' + esc(t('pl_open', ti)) + '" title="' + esc(t('pl_go')) + '">' + OPEN + '</a>' : '') + (next ? '<button type="button" class="ib" ' + next + ' aria-label="' + esc(t('cl_tomorrow', ti)) + '" title="' + esc(t('cl_tomorrow_t')) + '">' + ARROW + '</button>' : '') + (rm ? '<button type="button" class="ib rm" ' + rm + ' aria-label="' + esc(t('pl_rm', ti)) + '" title="' + esc(t('ap_remove')) + '">×</button>' : '') + '</li>';
  }
  function panel() {
    var td = S.today(), l = mine(sel), over = sel === td ? data.items.filter(function (it) { return it.day && it.day < td && !isDone(it); }) : [], s = suggested(sel), tl = tally(sel), n = tl.n + over.length, h, ex = exams(sel), cd = cards(sel);
    h = '<div class="dh"><h2 id="cal-dayh" tabindex="-1">' + esc(sel === td ? t('cl_todayis', fmt(sel, { day: 'numeric', month: 'long' })) : cap(fmt(sel, { weekday: 'long', day: 'numeric', month: 'short' }))) + '</h2><span>' + esc(n ? t('pl_count', tl.dn, n) : '') + '</span></div>';
    if (n) h += '<span class="bar" aria-hidden="true"><b style="width:' + 100 * tl.dn / n + '%"></b></span>';
    ex.forEach(function (c) { h += '<div class="exam ' + kls(c) + '"><i aria-hidden="true">' + glyph(c) + '</i>' + esc(t('ics_exam', name(c))) + '</div>'; });
    if (n || cd.length) {
      h += '<ul class="cal-list">';
      cd.forEach(function (c) { h += '<li class="sug ' + kls(c[0]) + '"><span class="row">' + badge(c[0]) + '<span class="x"><b>' + esc(tn('cl_cards', c[1])) + '</b><small>' + esc(name(c[0])) + '</small></span></span>' + (sel === td ? '<a class="ghost" href="review.html?c=' + c[0] + '">' + esc(t('pl_review')) + '</a>' : '') + '</li>'; });
      over.concat(l).forEach(function (it) { var kl = P.kindLabel(it), dn = isDone(it); h += line(it.course, titleOf(it), [name(it.course), it.course || it.kind !== 'task' ? kl : '', it.day < td && sel === td ? t('pl_from', P.fmt(it.day)) : ''].filter(Boolean).join(' · '), dn, 'data-my="' + it.id + '"', 'l-' + it.id, P.link(it), dn ? '' : 'data-next="' + it.id + '" data-f="n-' + it.id + '"', 'data-rm="' + it.id + '"', ''); });
      s.forEach(function (x, i) { var dn = !!gotMap(x.course)[x.sec]; h += line(x.course, x.title, name(x.course) + ' · ' + t('pl_min', x.min), dn, sec(x), 'l-' + x.course + x.sec, S.sectionLink(x.course, x.ch, x.sec), dn ? '' : 'data-later="' + i + '" data-f="n-' + x.course + x.sec + '"', '', ' sug'); });
      h += '</ul>';
    } else if (!ex.length) h += '<p class="empty">' + esc(t(sel < td ? 'cl_empty_past' : 'cl_empty')) + '</p>';
    $('cal-day').innerHTML = h;
  }
  function loose() {
    var l = data.items.filter(function (it) { return !it.day && !it.done; });
    $('cal-loose').innerHTML = l.length ? '<ul class="cal-list">' + l.map(function (it) { var ti = titleOf(it), day = sel < S.today() ? S.today() : sel; return '<li class="' + kls(it.course) + '"><label><input type="checkbox" data-my="' + it.id + '" data-f="o-' + it.id + '">' + badge(it.course) + '<span class="x"><b>' + esc(ti) + '</b><small>' + esc(name(it.course)) + '</small></span></label><button type="button" class="cal-btn" data-plan="' + it.id + '" data-f="p-' + it.id + '" aria-label="' + esc(t('cl_planon', ti, long(day))) + '">' + esc(t('cl_plan')) + '</button><button type="button" class="ib rm" data-rm="' + it.id + '" aria-label="' + esc(t('pl_rm', ti)) + '" title="' + esc(t('ap_remove')) + '">×</button></li>'; }).join('') + '</ul>' : '<p class="empty">' + esc(t('cl_loose_0')) + '</p>';
  }

  /* ---------- actions ---------- */
  function item(id) { return data.items.filter(function (x) { return x.id === id; })[0]; }
  async function act(fn) { if (busy) { render(); return; } busy = true; try { await fn(); } catch (e) { console.warn('calendar:', e && e.message || e); flash(t('save_fail')); } busy = false; render(); }
  function pick(day, jump) { sel = day; var w0 = monday(cur); if (day < w0 || day > S.addDays(w0, view === 'month' ? 34 : 6)) cur = day; render(); if (jump) { var h = $('cal-dayh'); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }
  function onChange(e) {
    var b = e.target; if (b.type !== 'checkbox') return; var on = b.checked;
    if (b.hasAttribute('data-my')) act(async function () {
      var it = item(b.getAttribute('data-my')), td = S.today(); if (it.kind === 'section' && isGot(it) !== on) await setGot(it.course, it.ref, on);
      var f = { done: on }; if (on && (!it.day || it.day < td)) f.day = td; await P.update(it.id, f); it.done = on; if (f.day) it.day = f.day; // done today, so it belongs to today
    });
    else if (b.hasAttribute('data-s')) act(function () { return setGot(b.getAttribute('data-c'), b.getAttribute('data-s'), on); });
  }
  function onClick(e) {
    var b = e.target.closest('button'); if (!b) return; var a = function (k) { return b.getAttribute('data-' + k); };
    if (a('go')) return pick(a('go')); if (a('open')) return pick(a('open'), true); if (a('day')) return pick(a('day'));
    if (a('next')) act(async function () { var it = item(a('next')), td = S.today(), d = S.addDays(it.day < td ? td : it.day, 1); await P.update(it.id, { day: d }); it.day = d; spread(); flash(t('cl_moved', P.fmt(d)), true); });
    if (a('later')) act(async function () { var s = suggested(sel)[+a('later')], d = S.addDays(sel, 1); data.items.push(await P.add({ day: d, kind: 'section', course: s.course, ref: s.sec, chapter: s.ch, title: s.title })); spread(); flash(t('cl_moved', P.fmt(d)), true); });
    if (a('plan')) act(async function () { var it = item(a('plan')), d = sel < S.today() ? S.today() : sel; await P.update(it.id, { day: d }); it.day = d; spread(); flash(t('cl_moved', P.fmt(d)), true); });
    if (a('rm')) act(async function () { var id = a('rm'); await P.remove(id); data.items = data.items.filter(function (x) { return x.id !== id; }); spread(); }).then(function () { if (D.activeElement === D.body) $('cal-dayh').focus({ preventScroll: true }); });
  }
  async function addTask(title, course, day) { data.items.push(await P.add({ day: day || null, kind: 'task', course: course || null, ref: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), title: title })); }

  function openAdd(noDate) {
    var d = $('cal-dlg'), td = S.today(), tm = S.addDays(td, 1), days = [[td, t('ap_today')], [tm, t('ap_tomorrow')]]; if (sel > tm) days.push([sel, cap(P.fmt(sel))]);
    days.push(['other', t('ap_other')], ['', t('cl_nodate')]); var on = noDate ? '' : sel >= td ? sel : td;
    $('cal-ds').innerHTML = days.map(function (x) { return '<label><input type="radio" name="cal-d" value="' + x[0] + '"' + (x[0] === on ? ' checked' : '') + '>' + esc(x[1]) + '</label>'; }).join('');
    $('cal-otherl').hidden = true; $('cal-other').min = td; $('cal-other').value = ''; $('cal-dmsg').hidden = true; $('cal-what').value = '';
    if (d.showModal) d.showModal(); else d.setAttribute('open', ''); $('cal-what').focus();
  }
  function init(client, u) {
    sb = client; user = u;
    var opts = CS.map(function (c) { return [c[0], name(c[0])]; }).concat([['', t('cl_personal')]]);
    $('cal-course').innerHTML = opts.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + '</option>'; }).join('');
    $('cal-cs').innerHTML = opts.slice(0, 6).concat(opts.slice(-1)).concat(opts.slice(6, -1)).map(function (o, i) { return '<label class="' + kls(o[0]) + '"' + (i > 6 ? ' data-s2 hidden' : '') + '><input type="radio" name="cal-c" value="' + o[0] + '"' + (o[0] === '' ? ' checked' : '') + '><i aria-hidden="true">' + glyph(o[0]) + '</i>' + esc(o[1]) + '</label>'; }).join('') + '<button type="button" class="ghost" id="cal-s2">' + esc(t('cl_sem2')) + '</button>';
    $('cal-course').value = ''; $('cal-new').placeholder = $('cal-what').placeholder = t('cl_ph');
    $('cal-s2').addEventListener('click', function () { [].forEach.call(D.querySelectorAll('[data-s2]'), function (x) { x.hidden = false; }); this.remove(); var f = D.querySelector('[data-s2] input'); if (f) f.focus(); });
    $('cal-main').addEventListener('click', onClick); $('cal-main').addEventListener('change', onChange); $('cal-ex').addEventListener('click', onClick);
    $('cal-m').addEventListener('click', function () { view = 'month'; if (sel < monday(cur) || sel > S.addDays(monday(cur), 34)) cur = sel; render(); });
    $('cal-w').addEventListener('click', function () { view = 'week'; cur = sel; render(); });
    function step(n) { return function () { cur = S.addDays(cur, (view === 'month' ? 28 : 7) * n); render(); }; }
    $('cal-prev').addEventListener('click', step(-1)); $('cal-next').addEventListener('click', step(1)); $('cal-today').addEventListener('click', function () { sel = cur = S.today(); render(); });
    $('cal-grid').addEventListener('keydown', function (e) { // arrow keys move from day to day
      var b = e.target.closest('[data-day]'), n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!b || !n || view !== 'month') return; e.preventDefault();
      pick(S.addDays(b.getAttribute('data-day'), n)); var x = D.querySelector('[data-f="d-' + sel + '"]'); if (x) x.focus();
    });
    $('cal-add').addEventListener('submit', function (e) { e.preventDefault(); var i = $('cal-new'), v = i.value.trim(); if (!v || !data) { i.focus(); return; } act(async function () { await addTask(v, $('cal-course').value, sel); i.value = ''; i.focus(); }); });
    $('cal-fab').addEventListener('click', function () { openAdd(false); }); $('cal-addloose').addEventListener('click', function () { openAdd(true); }); $('cal-cancel').addEventListener('click', function () { $('cal-dlg').close(); });
    $('cal-ds').addEventListener('change', function (e) { var o = e.target.value === 'other'; $('cal-otherl').hidden = !o; if (o) $('cal-other').focus(); });
    $('cal-form').addEventListener('submit', async function (e) {
      e.preventDefault(); var v = $('cal-what').value.trim(), m = $('cal-dmsg'), c = D.querySelector('[name=cal-c]:checked').value, d = D.querySelector('[name=cal-d]:checked').value, bt = this.querySelector('[type=submit]');
      if (!v) { m.textContent = t('cl_v_what'); m.hidden = false; $('cal-what').focus(); return; }
      if (d === 'other') { d = $('cal-other').value; if (!/^20\d\d-\d\d-\d\d$/.test(d)) { m.textContent = t('cl_v_day'); m.hidden = false; $('cal-other').focus(); return; } }
      bt.disabled = true;
      try { await addTask(v, c, d); $('cal-dlg').close(); if (d) pick(d); else render(); flash(d ? t('ap_saved', P.fmt(d)) : t('cl_savedloose'), true); }
      catch (er) { console.warn('calendar:', er && er.message || er); m.textContent = t('save_fail'); m.hidden = false; } bt.disabled = false;
    });
    $('cal-ics').addEventListener('click', function () {
      if (!data) return; var td = S.today(), any = Object.keys(data.dates).some(function (c) { return data.dates[c] >= td; }) || data.items.some(function (it) { return !it.done && it.day >= td; });
      if (!any) { flash(t('ics_none')); return; } P.download(P.ics(data.dates, data.items, data.outlines)); flash(t('ics_ok'), true); });
    var last = Date.now(); window.addEventListener('focus', function () { if (Date.now() - last < 5000 || busy || $('cal-dlg').open) return; last = Date.now(); load().catch(function () {}); }); // back from a course or the hub
    load().catch(function (e) { console.warn('calendar:', e && e.message || e); $('cal-msg').textContent = t('rv_fail'); $('cal-msg').hidden = false; });
  }
  window.HEC_CAL = { init: init };
})();
