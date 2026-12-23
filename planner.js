/* HECprep study planner on the signed-in hub (planner.js), used by index.html.
   - Due today: flashcards due per course (srs.js) + "Review now" (one mixed session), and My mistakes.
   - Exam dates per course (Supabase exam_dates), countdown chips on the course cards.
   - Today: the sections not yet marked "Got it", spread evenly over the days left before each exam, plus the
     due flashcards. Ticking a section marks it "Got it" in that course.
   - Study streak (days in a row with at least 10 active study minutes: course pages, flashcard reviews, exam mode)
     and a weekly goal (study days). The minutes come from the activity pings (migration 0010_study_minutes).
   - Plan setup: exam dates, study weekdays, minutes per day and confidence per chapter (study_settings). Asked once,
     at the first visit; "Plan settings" opens it again. Without answers the plan works as before.
   - My plan: items put on a day with "Add to my plan" (plan.js, table plan_items), and the phone calendar file.
   - Display: text size (3 steps) and reading font, remembered on this device (display.js).
   window.HEC_PLANNER = { init(hub), render(), chips() }
   hub (from index.html): { sb, user(), courses, gotMap(course) -> {secId:1}, setGot(course, secId, on) -> Promise } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, P = window.HEC_PLAN, esc = S.esc, tn = S.tn, D = document;
  var SESSION = { from: '2027-01-15', to: '2027-02-06' }; // default winter exam session, shown as a hint
  var hub = null, data = { dates: {}, days: [], goal: 5, due: {}, mistakes: 0, outlines: null, loaded: false, items: [], set: null }, busy = {};
  function $(id) { return D.getElementById(id); }
  function today() { return S.today(); }
  function fmt(day, long) { var p = day.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString(I.lang === 'fr' ? 'fr-CH' : 'en-GB', long ? { weekday: 'short', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' }); }

  /* ---------- load ---------- */
  async function load() {
    var sb = hub.sb, u = hub.user(); if (!sb || !u) return;
    var since = S.addDays(today(), -400);
    var res = await Promise.all([
      sb.from('exam_dates').select('course,date').eq('user_id', u.id).then(function (r) { return r; }, function (e) { return { error: e }; }),
      sb.from('study_days').select('day,sections,cards,minutes').eq('user_id', u.id).gte('day', since).order('day', { ascending: false }).then(function (r) { return r; }, function (e) { return { error: e }; }),
      sb.from('study_settings').select('weekly_goal,study_days,minutes_day,confidence,setup_at').eq('user_id', u.id).maybeSingle().then(function (r) { return r; }, function (e) { return { error: e }; }),
      S.dueCounts().catch(function () { return null; }),
      S.loadMistakes(false).catch(function () { return null; }),
      S.outlines().catch(function () { return null; }),
      P.load().catch(function (e) { console.warn('plan:', e && e.message || e); return null; })
    ]);
    if (!hub.user() || hub.user().id !== u.id) return;
    data.dates = {}; (res[0].data || []).forEach(function (x) { data.dates[x.course] = x.date; });
    data.days = res[1].data || [];
    data.goal = res[2].data && res[2].data.weekly_goal || 5;
    data.set = res[2].data || null; data.setOk = !res[2].error;
    data.items = res[6] || []; data.itemsOk = !!res[6];
    data.due = res[3] || {}; data.dueOk = !!res[3];
    data.mistakes = res[4] ? res[4].length : 0;
    data.mistakeCourses = {}; (res[4] || []).forEach(function (m) { data.mistakeCourses[m.course] = (data.mistakeCourses[m.course] || 0) + 1; });
    data.outlines = res[5] && res[5].courses || null;
    data.loaded = true; data.err = !!(res[0].error || res[1].error);
    render(); settleDone(); askSetup();
  }
  // a planned section marked "Got it" inside its course is done in the plan too
  function gotIt(it) { return it.kind === 'section' && !!hub.gotMap(it.course)[it.ref]; }
  function settleDone() {
    if (hub.ready && !hub.ready()) return;
    data.items.forEach(function (it) { if (!it.done && gotIt(it)) { it.done = true; P.update(it.id, { done: true }).catch(function () {}); } });
  }

  /* ---------- streak and weekly goal ---------- */
  var DAY_MIN = 10; // active study minutes that make a study day (one ping per active minute)
  function qualifies(d) { return !!d && (d.minutes || 0) >= DAY_MIN; }
  function byDay() { var m = {}; data.days.forEach(function (d) { m[d.day] = d; }); return m; }
  function streak() {
    var m = byDay(), day = today(), n = 0;
    if (!qualifies(m[day])) day = S.addDays(day, -1); // today still open: the streak lives on until midnight
    while (qualifies(m[day])) { n++; day = S.addDays(day, -1); }
    return { n: n, todayDone: qualifies(m[today()]), today: m[today()] || { sections: 0, cards: 0, minutes: 0 } };
  }
  function weekDays() { // Monday to Sunday of this week
    var d = new Date(), dow = (d.getDay() + 6) % 7, mon = S.addDays(today(), -dow), out = [];
    for (var i = 0; i < 7; i++) out.push(S.addDays(mon, i));
    return out;
  }

  /* ---------- the plan ---------- */
  function sectionsLeft(course) {
    var o = data.outlines && data.outlines[course]; if (!o) return null;
    var got = hub.gotMap(course), out = [];
    o.forEach(function (ch) { if (ch.beyond) return; ch.secs.forEach(function (s) { if (!got[s[0]]) out.push({ course: course, sec: s[0], title: s[1], ch: ch.id, chTitle: ch.title }); }); });
    return out;
  }
  function planKey() { var u = hub.user(); return 'hec_plan.' + (u ? u.id : ''); }
  var ALLDAYS = 127, EST = { 1: 15, 2: 10, 3: 6 }; // minutes planned for a section: weak, so-so and strong chapters
  function setting() { var x = data.set || {}; return { days: x.study_days || ALLDAYS, minutes: x.minutes_day || 0, conf: x.confidence || {} }; }
  function studyDay(day, mask) { var p = day.split('-'); return !!(mask & (1 << ((new Date(+p[0], +p[1] - 1, +p[2]).getDay() + 6) % 7))); }
  function studyDaysLeft(day, exam, mask) { var n = 0, d = day; while (d < exam) { if (studyDay(d, mask)) n++; d = S.addDays(d, 1); } return n; }
  function confOf(course, ch) { var v = +setting().conf[course + '|' + ch]; return v === 1 || v === 3 ? v : 2; }
  function planSig() { var x = setting(); return Object.keys(data.dates).sort().map(function (c) { return c + '=' + data.dates[c]; }).join(',') + ';' + x.days + ';' + x.minutes + ';' + JSON.stringify(x.conf); }
  // Today's sections are fixed once a day (so ticking one does not pull in the next); a new exam date or setting re-spreads them.
  function plan() {
    var day = today(), sig = planSig(), saved = null, x = setting();
    try { saved = JSON.parse(localStorage.getItem(planKey()) || 'null'); } catch (e) {}
    if (saved && saved.day === day && saved.sig === sig && saved.v === 3) return saved;
    var items = [], info = {}, list = [], rest = !studyDay(day, x.days), need = 0;
    var booked = {}; data.items.forEach(function (it) { if (it.kind === 'section' && !it.done) booked[it.course + '|' + it.ref] = 1; }); // already on a day of your plan
    hub.courses.forEach(function (c) {
      var d = data.dates[c.slug]; if (!d) return;
      var left = S.daysBetween(day, d); if (left < 1) { info[c.slug] = { left: left, quota: 0, remaining: 0 }; return; }
      var secs = sectionsLeft(c.slug); if (!secs) return;
      secs = secs.filter(function (s) { return !booked[s.course + '|' + s.sec]; });
      secs.forEach(function (s, i) { s.cf = confOf(s.course, s.ch); s.min = EST[s.cf]; s.i = i; });
      secs.sort(function (a, b) { return a.cf - b.cf || a.i - b.i; }); // weak chapters first
      var n = studyDaysLeft(day, d, x.days) || left, total = secs.reduce(function (a, s) { return a + s.min; }, 0);
      list.push({ slug: c.slug, secs: secs, n: n, per: total / n, used: 0, out: [] });
      info[c.slug] = { left: n, quota: 0, remaining: secs.length }; need += total / n;
    });
    if (!rest) {
      if (!x.minutes) list.forEach(function (l) { l.out = l.secs.slice(0, Math.ceil(l.secs.length / l.n)); }); // no time limit set: even spread
      else { // share the minutes of the day between the courses, the most urgent first
        var aim = Math.min(x.minutes, Math.ceil(need)), sum = 0, k = need ? aim / need : 0, go = true;
        while (go && sum < aim) {
          var best = null;
          list.forEach(function (l) { if (l.out.length >= l.secs.length) return; var gap = l.per * k - l.used; if (!best || gap > best.gap) best = { l: l, gap: gap }; });
          if (!best) break;
          var s = best.l.secs[best.l.out.length];
          if (sum && sum + s.min > x.minutes) { go = false; break; }
          best.l.out.push(s); best.l.used += s.min; sum += s.min;
        }
      }
      list.forEach(function (l) { info[l.slug].quota = l.out.length; l.out.forEach(function (s) { items.push({ course: s.course, sec: s.sec, title: s.title, ch: s.ch, chTitle: s.chTitle, min: s.min }); }); });
    }
    var p = { v: 3, day: day, sig: sig, items: items, info: info, rest: rest, need: Math.ceil(need), cap: x.minutes };
    try { localStorage.setItem(planKey(), JSON.stringify(p)); } catch (e) {}
    return p;
  }

  /* ---------- drawing ---------- */
  function courseName(slug) { return t('n:' + slug); }
  function render() {
    var box = $('study'); if (!box || !hub || !hub.user()) return;
    if (!data.loaded) { box.querySelector('.st-due .st-body').innerHTML = '<p class="st-dim">' + esc(t('rv_loading')) + '</p>'; return; }
    renderDue(); renderStreak(); renderToday(); renderSetup(); renderDates(); renderDisplay(); chips();
  }
  function renderDue() {
    var el = $('st-due-body'), total = 0, mk = 0, rows = [];
    Object.keys(data.due).forEach(function (c) { total += data.due[c].cards; mk += data.due[c].mistakes; });
    hub.courses.forEach(function (c) { var d = data.due[c.slug]; if (d && d.cards + d.mistakes) rows.push('<li><a href="review.html?c=' + c.slug + '">' + esc(courseName(c.slug)) + '</a><b>' + (d.cards + d.mistakes) + '</b></li>'); });
    var h = '<p class="st-big"><b>' + (total + mk) + '</b> <span>' + esc(tn('due_cards', total + mk)) + '</span></p>';
    if (!data.dueOk) h = '<p class="st-dim">' + esc(t('due_fail')) + '</p>';
    else if (rows.length) h += '<ul class="st-list">' + rows.join('') + '</ul>';
    else h += '<p class="st-dim">' + esc(t('due_none')) + '</p>';
    h += '<p class="st-act"><a class="primary' + (total + mk ? '' : ' off') + '" href="review.html" id="st-review"' + (total + mk ? '' : ' aria-disabled="true"') + '>' + esc(t('due_review')) + '</a></p>';
    h += '<div class="st-mk"><span>' + esc(tn('mk_open', data.mistakes)) + '</span>' + (data.mistakes ? '<a href="review.html?deck=mistakes">' + esc(t('mk_review')) + '</a>' : '') + '</div>';
    el.innerHTML = h;
    var a = $('st-review'); if (a && !(total + mk)) a.addEventListener('click', function (e) { e.preventDefault(); });
  }
  function renderStreak() {
    var s = streak(), wk = weekDays(), m = byDay(), on = wk.filter(function (d) { return qualifies(m[d]); }).length;
    var dots = wk.map(function (d, i) {
      var q = qualifies(m[d]), lab = fmt(d, true) + ' · ' + (q ? t('st_dayok') : d > today() ? t('st_dayfuture') : t('st_dayno'));
      return '<li class="' + (q ? 'on' : '') + (d === today() ? ' now' : '') + '" title="' + esc(lab) + '"><span class="hec-sr">' + esc(lab) + '</span><i aria-hidden="true">' + esc(t('wd' + i)) + '</i></li>';
    }).join('');
    var pct = Math.min(100, Math.round(100 * on / data.goal));
    $('st-streak-body').innerHTML =
      '<p class="st-big"><svg class="st-flame" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.6 1 2.6 2 3 0-3-.5-5.5 1-8.5z"/></svg><b>' + s.n + '</b> <span>' + esc(tn('st_days', s.n)) + '</span></p>' +
      '<p class="st-dim">' + esc(s.todayDone ? t('st_today_ok') : tn('st_today_need', Math.max(1, DAY_MIN - (s.today.minutes || 0)))) + '</p>' +
      '<ol class="st-week" aria-label="' + esc(t('st_week')) + '">' + dots + '</ol>' +
      '<div class="st-goal"><div class="st-gbar" role="progressbar" aria-valuemin="0" aria-valuemax="' + data.goal + '" aria-valuenow="' + on + '" aria-label="' + esc(t('st_goal_lbl')) + '"><b style="width:' + pct + '%"></b></div>' +
      '<label><span>' + esc(t('st_goal', on, data.goal)) + '</span><select id="st-goal" aria-label="' + esc(t('st_goal_set')) + '">' + [1, 2, 3, 4, 5, 6, 7].map(function (n) { return '<option value="' + n + '"' + (n === data.goal ? ' selected' : '') + '>' + esc(tn('st_goal_opt', n)) + '</option>'; }).join('') + '</select></label></div>';
    $('st-goal').addEventListener('change', async function () {
      var v = +this.value, prev = data.goal; data.goal = v; renderStreak(); $('st-goal').focus();
      var r = await hub.sb.from('study_settings').upsert({ user_id: hub.user().id, weekly_goal: v });
      if (r.error) { data.goal = prev; renderStreak(); flash(t('save_fail')); }
    });
  }
  function renderToday() {
    var el = $('st-today-body');
    var dated = hub.courses.filter(function (c) { return data.dates[c.slug]; });
    if (!data.outlines) { el.innerHTML = '<p class="st-dim">' + esc(t('pl_nooutline')) + '</p>'; return; }
    if (hub.ready && !hub.ready()) { el.innerHTML = '<p class="st-dim">' + esc(t('rv_loading')) + '</p>'; return; } // wait for the account's progress
    var p = plan(), h = '';
    var cardRows = hub.courses.filter(function (c) { var d = data.due[c.slug]; return d && d.cards; }).map(function (c) {
      return '<li class="pl-cards"><span class="pl-ico" aria-hidden="true">▤</span><span class="pl-t">' + esc(tn('pl_cards', data.due[c.slug].cards)) + '<small>' + esc(courseName(c.slug)) + '</small></span><a class="ghost sm" href="review.html?c=' + c.slug + '">' + esc(t('pl_review')) + '</a></li>';
    });
    if (!dated.length) h += '<p class="st-dim">' + esc(t('pl_nodates')) + '</p><p><button type="button" class="ghost sm" id="pl-adddates">' + esc(t('ps_open')) + '</button></p>';
    else if (p.rest) h += '<p class="st-dim">' + esc(t('pl_rest')) + '</p>';
    else if (p.cap && p.need > p.cap) h += '<p class="st-dim pl-over">' + esc(t('pl_over', p.need, p.cap)) + '</p>';
    var day = today(), mine = data.items.filter(function (it) { return it.day === day || it.day < day && !it.done; }), later = data.items.filter(function (it) { return it.day > day && !it.done; });
    var timer = function (title) { return window.HEC_TIMER ? '<button type="button" class="pl-tm" data-tm="' + esc(title) + '" aria-label="' + esc(t('ft_start_for', title)) + '" title="' + esc(t('ft_start_for', title)) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2h5"/></svg></button>' : ''; };
    var mineRows = mine.map(function (it) {
      var done = it.done || gotIt(it), id = 'my-' + it.id, ti = P.title(it, data.outlines), kl = P.kindLabel(it);
      return '<li class="pl-mine' + (done ? ' done' : '') + '"><input type="checkbox" id="' + id + '" data-my="' + it.id + '"' + (done ? ' checked' : '') + '><label for="' + id + '" class="pl-t">' + esc(ti) + '<small>' + esc(courseName(it.course)) + (kl ? ' · ' + esc(kl) : '') + ' · ' + esc(it.day < day ? t('pl_from', P.fmt(it.day)) : t('pl_added')) + '</small></label>' + timer(ti) + '<a class="pl-open" href="' + esc(P.link(it)) + '" aria-label="' + esc(t('pl_open', ti)) + '">' + esc(t('pl_go')) + '</a><button type="button" class="pl-rm" data-rm="' + it.id + '" aria-label="' + esc(t('pl_rm', ti)) + '" title="' + esc(t('ap_remove')) + '">×</button></li>';
    });
    var auto = p.items.filter(function (s) { return !data.items.some(function (it) { return it.kind === 'section' && it.course === s.course && it.ref === s.sec; }); });
    var secRows = auto.map(function (s, i) {
      var got = !!hub.gotMap(s.course)[s.sec], id = 'pl-' + i;
      return '<li class="' + (got ? 'done' : '') + '"><input type="checkbox" id="' + id + '" data-c="' + s.course + '" data-s="' + esc(s.sec) + '"' + (got ? ' checked' : '') + '><label for="' + id + '" class="pl-t">' + esc(s.title) + '<small>' + esc(courseName(s.course)) + ' · ' + esc(s.chTitle) + (p.cap ? ' · ' + esc(t('pl_min', s.min)) : '') + '</small></label>' + timer(s.title) + '<a class="pl-open" href="' + esc(S.sectionLink(s.course, s.ch, s.sec)) + '" aria-label="' + esc(t('pl_open', s.title)) + '">' + esc(t('pl_go')) + '</a></li>';
    });
    var rowsAll = cardRows.concat(mineRows, secRows), LIM = Math.max(8, cardRows.length + mineRows.length); // due cards and your own items first; long lists fold
    var wasAll = el.querySelector('.pl-list.all');
    if (rowsAll.length > LIM) rowsAll = rowsAll.map(function (r, i) { return i < LIM ? r : r.replace(/^<li class="/, '<li class="pl-x '); });
    if (rowsAll.length) h += '<ul class="pl-list' + (wasAll ? ' all' : '') + '" id="pl-list">' + rowsAll.join('') + '</ul>' + (rowsAll.length > LIM ? '<p class="pl-more"><button type="button" class="ghost sm" id="pl-more" aria-controls="pl-list" aria-expanded="' + !!wasAll + '">' + esc(wasAll ? t('pl_less') : t('pl_more', rowsAll.length - LIM)) + '</button></p>' : '');
    else if (dated.length && !p.rest) h += '<p class="st-dim">' + esc(t('pl_alldone')) + '</p>';
    if (!data.itemsOk) h += '<p class="st-dim">' + esc(t('pl_itemsfail')) + '</p>';
    if (later.length) h += '<details class="pl-later"' + (laterOpen ? ' open' : '') + '><summary>' + esc(tn('pl_later', later.length)) + '</summary><ul>' + later.map(function (it) {
      var ti = P.title(it, data.outlines), kl = P.kindLabel(it);
      return '<li><a class="pl-t" href="' + esc(P.link(it)) + '">' + esc(ti) + '<small>' + esc(courseName(it.course)) + (kl ? ' · ' + esc(kl) : '') + '</small></a><input type="date" data-mv="' + it.id + '" value="' + it.day + '" min="' + day + '" max="2035-12-31" aria-label="' + esc(t('pl_mv', ti)) + '"><button type="button" class="pl-rm" data-rm="' + it.id + '" aria-label="' + esc(t('pl_rm', ti)) + '" title="' + esc(t('ap_remove')) + '">×</button></li>';
    }).join('') + '</ul></details>';
    var info = Object.keys(p.info).map(function (c) { var x = p.info[c]; return x.left < 1 ? null : '<li>' + esc(p.rest ? t('pl_info_rest', courseName(c), x.remaining, x.left) : t('pl_info', courseName(c), x.remaining, x.left, x.quota)) + '</li>'; }).filter(Boolean);
    if (info.length) h += '<details class="pl-why"><summary>' + esc(t('pl_how')) + '</summary><ul>' + info.join('') + '</ul>' + (p.cap ? '<p>' + esc(t('pl_est', EST[2], EST[1], EST[3])) + '</p>' : '') + '</details>';
    function tally() {
      var n = mine.length + auto.length, dn = mine.filter(function (it) { return it.done || gotIt(it); }).length + auto.filter(function (s) { return hub.gotMap(s.course)[s.sec]; }).length;
      $('st-today-count').textContent = n ? t('pl_count', dn, n) : '';
    }
    el.innerHTML = h; tally();
    var more = $('pl-more');
    if (more) more.addEventListener('click', function () { var l = $('pl-list'), on = !l.classList.contains('all'); l.classList.toggle('all', on); more.setAttribute('aria-expanded', String(on)); more.textContent = on ? t('pl_less') : t('pl_more', l.querySelectorAll('.pl-x').length); });
    var ad = $('pl-adddates'); if (ad) ad.addEventListener('click', function () { openSetup(); });
    var lt = el.querySelector('.pl-later'); if (lt) lt.addEventListener('toggle', function () { laterOpen = lt.open; });
    el.querySelectorAll('[data-tm]').forEach(function (b) { b.addEventListener('click', function () { HEC_TIMER.start(b.getAttribute('data-tm')); }); });
    function item(id) { return data.items.filter(function (x) { return x.id === id; })[0]; }
    el.querySelectorAll('[data-my]').forEach(function (cb) {
      cb.addEventListener('change', async function () {
        var it = item(cb.getAttribute('data-my')), on = cb.checked; if (!it) return; cb.disabled = true;
        try {
          if (it.kind === 'section' && gotIt(it) !== on) { await hub.setGot(it.course, it.ref, on); if (on) S.logStudy(1, 0); }
          await P.update(it.id, { done: on, day: on && it.day < day ? day : it.day }); it.done = on; if (on && it.day < day) it.day = day;
        } catch (e) { cb.checked = !on; flash(t('save_fail')); }
        cb.disabled = false; cb.closest('li').classList.toggle('done', cb.checked); tally(); cb.focus();
      });
    });
    el.querySelectorAll('[data-rm]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = b.getAttribute('data-rm'); b.disabled = true;
        try { await P.remove(id); data.items = data.items.filter(function (x) { return x.id !== id; }); renderToday(); $('st-today-h').setAttribute('tabindex', '-1'); $('st-today-h').focus({ preventScroll: true }); }
        catch (e) { b.disabled = false; flash(t('save_fail')); }
      });
    });
    el.querySelectorAll('[data-mv]').forEach(function (inp) {
      inp.addEventListener('change', async function () {
        var it = item(inp.getAttribute('data-mv')), v = inp.value; if (!it || !/^20\d\d-\d\d-\d\d$/.test(v) || v < day) return;
        try { await P.update(it.id, { day: v }); it.day = v; data.items.sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; }); renderToday(); var again = el.querySelector('[data-mv="' + it.id + '"]') || $('my-' + it.id); if (again) again.focus(); }
        catch (e) { inp.value = it.day; flash(t('save_fail')); }
      });
    });
    el.querySelectorAll('input[type=checkbox][data-s]').forEach(function (cb) {
      cb.addEventListener('change', async function () {
        var c = cb.getAttribute('data-c'), s = cb.getAttribute('data-s'), on = cb.checked, k = c + '|' + s;
        if (busy[k]) return; busy[k] = 1; cb.disabled = true;
        try { await hub.setGot(c, s, on); if (on) S.logStudy(1, 0); }
        catch (e) { cb.checked = !on; flash(t('save_fail')); }
        busy[k] = 0; cb.disabled = false;
        cb.closest('li').classList.toggle('done', cb.checked); tally();
        cb.focus();
      });
    });
  }
  var laterOpen = false;

  /* ---------- plan setup ---------- */
  function renderSetup() {
    var b = $('st-setup'); if (b && !b.__on) { b.__on = 1; b.addEventListener('click', function () { openSetup(); }); }
    var f = $('st-timer'); if (f && !f.__on) { f.__on = 1; f.addEventListener('click', function () { HEC_TIMER.start(''); }); }
  }
  // asked once: a person with no exam date who has never answered or skipped it
  function askSetup() {
    if (!data.setOk || data.err || !data.outlines || data.set && data.set.setup_at || Object.keys(data.dates).length || askSetup.done === hub.user().id) return;
    askSetup.done = hub.user().id;
    var td = $('termsdlg'), go = function () { if (td && td.open) td.addEventListener('close', go, { once: true }); else if (hub.user() && !$('study').hidden && !Object.keys(data.dates).length) openSetup(true); };
    setTimeout(go, 1500); // the terms are asked first
  }
  function openSetup(first) {
    var d = $('setupdlg'); if (!d || !data.loaded || d.open) return;
    var x = setting(), step = 1, dates = {}, conf = {}, days = x.days, mins = x.minutes || (data.set && data.set.setup_at ? 0 : 60), back = D.activeElement;
    Object.keys(data.dates).forEach(function (c) { dates[c] = data.dates[c]; }); Object.keys(x.conf).forEach(function (c) { conf[c] = x.conf[c]; });
    function chosen() { return hub.courses.filter(function (c) { return dates[c.slug] && dates[c.slug] >= today(); }); }
    function draw() {
      var h = '<p class="eyebrow">' + esc(t('ps_step', step, 3)) + '</p><h2 id="ps-h" tabindex="-1">' + esc(t('ps_h' + step)) + '</h2><p>' + esc(step === 1 ? t('ps_p1', fmt(SESSION.from, true), fmt(SESSION.to, true)) : t('ps_p' + step)) + '</p>';
      if (step === 1) h += '<ul class="xd-list">' + hub.courses.map(function (c) { return '<li><label for="ps-' + c.slug + '">' + esc(courseName(c.slug)) + '</label><input type="date" id="ps-' + c.slug + '" data-c="' + c.slug + '" value="' + (dates[c.slug] || '') + '" min="' + today() + '" max="2035-12-31"></li>'; }).join('') + '</ul>';
      if (step === 2) h += '<fieldset class="ps-days"><legend>' + esc(t('ps_days')) + '</legend>' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return '<label><input type="checkbox" data-bit="' + i + '"' + (days & (1 << i) ? ' checked' : '') + '><span>' + esc(t('ps_wd' + i)) + '</span></label>'; }).join('') + '</fieldset>' +
        '<label class="ps-min" for="ps-min">' + esc(t('ps_min')) + '<select id="ps-min">' + [0, 30, 45, 60, 90, 120, 180, 240, 300, 360].map(function (m) { return '<option value="' + m + '"' + (m === mins ? ' selected' : '') + '>' + esc(m ? m < 60 ? t('ps_m', m) : m % 60 ? t('ps_hm', Math.floor(m / 60), m % 60) : t('ps_hr', m / 60) : t('ps_nolimit')) + '</option>'; }).join('') + '</select></label>';
      if (step === 3) {
        var l = chosen();
        h += l.length ? l.map(function (c, ci) {
          return '<details class="ps-c"' + (ci ? '' : ' open') + '><summary>' + esc(courseName(c.slug)) + '</summary><ul>' + (data.outlines && data.outlines[c.slug] || []).filter(function (ch) { return !ch.beyond; }).map(function (ch) {
            var k = c.slug + '|' + ch.id, v = +conf[k] || 2, id = 'cf-' + c.slug + '-' + ch.id;
            return '<li role="radiogroup" aria-labelledby="' + id + '"><span id="' + id + '">' + esc(ch.title) + '</span><span class="ps-seg">' + [1, 2, 3].map(function (n) { return '<label><input type="radio" name="' + id + '" value="' + n + '" data-k="' + k + '"' + (v === n ? ' checked' : '') + '><span>' + esc(t('ps_cf' + n)) + '</span></label>'; }).join('') + '</span></li>';
          }).join('') + '</ul></details>';
        }).join('') : '<p class="st-dim">' + esc(t('ps_nocourse')) + '</p>';
      }
      h += '<div class="msg" id="ps-msg" role="alert" hidden></div><div class="row">' + (step > 1 ? '<button type="button" class="ghost" data-go="-1">' + esc(t('ps_back')) + '</button>' : '') + '<button type="button" class="primary" data-go="1">' + esc(t(step < 3 ? 'ps_next' : 'ps_save')) + '</button><button type="button" class="ghost" data-x="1">' + esc(t(first ? 'ps_later' : 'ps_cancel')) + '</button></div>';
      d.innerHTML = h; d.scrollTop = 0; d.querySelector('#ps-h').focus({ preventScroll: true });
    }
    async function store(skip) {
      var u = hub.user().id, sb = hub.sb, ch = [];
      if (!skip) hub.courses.forEach(function (c) { var s = c.slug, v = dates[s], o = data.dates[s]; if (v && v !== o) ch.push(sb.from('exam_dates').upsert({ user_id: u, course: s, date: v })); if (!v && o) ch.push(sb.from('exam_dates').delete().eq('user_id', u).eq('course', s)); });
      var row = { user_id: u, setup_at: new Date().toISOString() }; if (!skip) { row.study_days = days; row.minutes_day = mins || null; row.confidence = conf; }
      ch.push(sb.from('study_settings').upsert(row));
      var r = await Promise.all(ch), bad = r.filter(function (y) { return y.error; })[0]; if (bad) throw bad.error;
    }
    function shut() { d.close(); if (back && back.isConnected && back !== D.body) back.focus(); }
    d.onclick = async function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-x')) { if (first) store(true).catch(function () {}); shut(); return; }
      if (step + +b.getAttribute('data-go') <= 3) { step += +b.getAttribute('data-go'); draw(); return; }
      b.disabled = true;
      try { await store(false); shut(); await load(); flash(t('ps_saved'), true); }
      catch (er) { console.warn('setup:', er && er.message || er); b.disabled = false; var m = $('ps-msg'); m.textContent = t('save_fail'); m.hidden = false; }
    };
    d.onchange = function (e) {
      var i = e.target;
      if (i.type === 'date') { if (/^20\d\d-\d\d-\d\d$/.test(i.value)) dates[i.getAttribute('data-c')] = i.value; else delete dates[i.getAttribute('data-c')]; }
      if (i.hasAttribute('data-bit')) { var n = days ^ (1 << +i.getAttribute('data-bit')); if (!n) { i.checked = true; return; } days = n; } // at least one day
      if (i.id === 'ps-min') mins = +i.value;
      if (i.type === 'radio') { var k = i.getAttribute('data-k'); if (i.value === '2') delete conf[k]; else conf[k] = +i.value; }
    };
    d.oncancel = function () { if (first) store(true).catch(function () {}); };
    draw(); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); d.querySelector('#ps-h').focus({ preventScroll: true });
  }

  function renderDates() {
    var el = $('st-dates-body');
    var rows = hub.courses.map(function (c) {
      var d = data.dates[c.slug] || '', id = 'xd-' + c.slug;
      return '<li><label for="' + id + '">' + esc(courseName(c.slug)) + '</label><input type="date" id="' + id + '" data-c="' + c.slug + '" value="' + d + '" min="' + today() + '" max="2035-12-31"><span class="xd-st" aria-live="polite"></span></li>';
    });
    el.innerHTML = '<p class="st-dim">' + esc(t('xd_hint', fmt(SESSION.from, true), fmt(SESSION.to, true))) + '</p><ul class="xd-list">' + rows.join('') + '</ul><div class="xd-cal"><button type="button" class="ghost sm" id="xd-ics">' + esc(t('ics_btn')) + '</button><p class="st-dim">' + esc(t('ics_hint')) + '</p></div>';
    $('xd-ics').addEventListener('click', function () {
      var any = Object.keys(data.dates).some(function (c) { return data.dates[c] >= today(); }) || data.items.some(function (it) { return !it.done && it.day >= today(); });
      if (!any) { flash(t('ics_none')); return; }
      P.download(P.ics(data.dates, data.items, data.outlines)); flash(t('ics_ok'), true);
    });
    el.querySelectorAll('input[type=date]').forEach(function (inp) {
      inp.addEventListener('change', async function () {
        var c = inp.getAttribute('data-c'), v = inp.value, st = inp.parentNode.querySelector('.xd-st'), prev = data.dates[c];
        if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
        st.textContent = t('xd_saving');
        var r = v ? await hub.sb.from('exam_dates').upsert({ user_id: hub.user().id, course: c, date: v }) : await hub.sb.from('exam_dates').delete().eq('user_id', hub.user().id).eq('course', c);
        if (r.error) { st.textContent = t('save_fail'); inp.value = prev || ''; return; }
        if (v) data.dates[c] = v; else delete data.dates[c];
        st.textContent = t('xd_saved');
        setTimeout(function () { st.textContent = ''; }, 1800);
        renderToday(); chips(); // the plan is spread again over the new dates
      });
    });
  }
  function renderDisplay() {
    var el = $('st-display-body'); if (!el || !window.HEC_DISPLAY) return;
    var cur = HEC_DISPLAY.get();
    el.innerHTML = '<div class="ds-row"><span id="ds-size-l">' + esc(t('ds_size')) + '</span><div class="ds-seg" role="group" aria-labelledby="ds-size-l">' +
      [1, 2, 3].map(function (n) { return '<button type="button" data-size="' + n + '" aria-pressed="' + (cur.size === n) + '" aria-label="' + esc(t('ds_size' + n)) + '"><span aria-hidden="true" style="font-size:' + (13 + n * 2) + 'px">A</span></button>'; }).join('') + '</div></div>' +
      '<label class="ds-row ds-font"><input type="checkbox" id="ds-read"' + (cur.read ? ' checked' : '') + '><span>' + esc(t('ds_font')) + '<small>' + esc(t('ds_font_hint')) + '</small></span></label>' +
      '<p class="st-dim">' + esc(t('ds_note')) + '</p>';
    el.querySelectorAll('[data-size]').forEach(function (b) { b.addEventListener('click', function () { HEC_DISPLAY.set({ size: +b.getAttribute('data-size') }); renderDisplay(); el.querySelector('[data-size="' + b.getAttribute('data-size') + '"]').focus(); }); });
    $('ds-read').addEventListener('change', function () { HEC_DISPLAY.set({ read: this.checked }); });
  }
  function chips() {
    var day = today();
    hub.courses.forEach(function (c) {
      var card = D.querySelector('#grid [data-slug="' + c.slug + '"]'); if (!card) return;
      var chip = card.querySelector('.xchip'), d = data.dates[c.slug];
      var left = d ? S.daysBetween(day, d) : -1;
      if (left < 0) { if (chip) chip.remove(); return; }
      if (!chip) { chip = D.createElement('span'); chip.className = 'xchip'; card.querySelector('header').appendChild(chip); }
      chip.textContent = left === 0 ? t('xd_today') : tn('xd_left', left);
      chip.title = t('xd_on', fmt(d, true));
      chip.classList.toggle('soon', left <= 7);
    });
  }
  function flash(msg, info) { var m = $('st-msg'); if (!m) return; m.textContent = msg; m.classList.toggle('info', !!info); m.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(function () { m.hidden = true; }, 4000); }

  var reloadT = 0;
  function soon() { clearTimeout(reloadT); reloadT = setTimeout(load, 600); }
  window.addEventListener('hec-study', function () { soon(); });
  window.addEventListener('focus', function () { if (data.loaded) soon(); }); // back from a course or a review session
  window.HEC_PLANNER = {
    init: function (h) { hub = h; data = { dates: {}, days: [], goal: 5, due: {}, mistakes: 0, outlines: null, loaded: false, items: [], set: null }; render(); return load(); },
    render: render, chips: chips, reload: load
  };
})();
