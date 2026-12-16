/* HECprep study planner on the signed-in hub (planner.js), used by index.html.
   - Due today: flashcards due per course (srs.js) + "Review now" (one mixed session), and My mistakes.
   - Exam dates per course (Supabase exam_dates), countdown chips on the course cards.
   - Today: the sections not yet marked "Got it", spread evenly over the days left before each exam, plus the
     due flashcards. Ticking a section marks it "Got it" in that course.
   - Study streak (days in a row with at least 10 active study minutes: course pages, flashcard reviews, exam mode)
     and a weekly goal (study days). The minutes come from the activity pings (migration 0010_study_minutes).
   - Display: text size (3 steps) and reading font, remembered on this device (display.js).
   window.HEC_PLANNER = { init(hub), render(), chips() }
   hub (from index.html): { sb, user(), courses, gotMap(course) -> {secId:1}, setGot(course, secId, on) -> Promise } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, esc = S.esc, tn = S.tn, D = document;
  var SESSION = { from: '2027-01-15', to: '2027-02-06' }; // default winter exam session, shown as a hint
  var hub = null, data = { dates: {}, days: [], goal: 5, due: {}, mistakes: 0, outlines: null, loaded: false }, busy = {};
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
      sb.from('study_settings').select('weekly_goal').eq('user_id', u.id).maybeSingle().then(function (r) { return r; }, function (e) { return { error: e }; }),
      S.dueCounts().catch(function () { return null; }),
      S.loadMistakes(false).catch(function () { return null; }),
      S.outlines().catch(function () { return null; })
    ]);
    if (!hub.user() || hub.user().id !== u.id) return;
    data.dates = {}; (res[0].data || []).forEach(function (x) { data.dates[x.course] = x.date; });
    data.days = res[1].data || [];
    data.goal = res[2].data && res[2].data.weekly_goal || 5;
    data.due = res[3] || {}; data.dueOk = !!res[3];
    data.mistakes = res[4] ? res[4].length : 0;
    data.mistakeCourses = {}; (res[4] || []).forEach(function (m) { data.mistakeCourses[m.course] = (data.mistakeCourses[m.course] || 0) + 1; });
    data.outlines = res[5] && res[5].courses || null;
    data.loaded = true; data.err = !!(res[0].error || res[1].error);
    render();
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
  function datesSig() { return Object.keys(data.dates).sort().map(function (c) { return c + '=' + data.dates[c]; }).join(','); }
  // Today's sections are fixed once a day (so ticking one does not pull in the next); a new exam date re-spreads them.
  function plan() {
    var day = today(), sig = datesSig(), saved = null;
    try { saved = JSON.parse(localStorage.getItem(planKey()) || 'null'); } catch (e) {}
    if (saved && saved.day === day && saved.sig === sig && saved.v === 2) return saved;
    var items = [], info = {};
    hub.courses.forEach(function (c) {
      var d = data.dates[c.slug]; if (!d) return;
      var left = S.daysBetween(day, d); if (left < 1) { info[c.slug] = { left: left, quota: 0, remaining: 0 }; return; }
      var rest = sectionsLeft(c.slug); if (!rest) return;
      var quota = Math.ceil(rest.length / left); // even spread over the study days before the exam
      info[c.slug] = { left: left, quota: quota, remaining: rest.length };
      rest.slice(0, quota).forEach(function (s) { items.push(s); });
    });
    var p = { v: 2, day: day, sig: sig, items: items, info: info };
    try { localStorage.setItem(planKey(), JSON.stringify(p)); } catch (e) {}
    return p;
  }

  /* ---------- drawing ---------- */
  function courseName(slug) { return t('n:' + slug); }
  function render() {
    var box = $('study'); if (!box || !hub || !hub.user()) return;
    if (!data.loaded) { box.querySelector('.st-due .st-body').innerHTML = '<p class="st-dim">' + esc(t('rv_loading')) + '</p>'; return; }
    renderDue(); renderStreak(); renderToday(); renderDates(); renderDisplay(); chips();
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
    if (!dated.length) h += '<p class="st-dim">' + esc(t('pl_nodates')) + '</p><p><button type="button" class="ghost sm" id="pl-adddates">' + esc(t('pl_adddates')) + '</button></p>';
    var secRows = p.items.map(function (s, i) {
      var got = !!hub.gotMap(s.course)[s.sec], id = 'pl-' + i;
      return '<li class="' + (got ? 'done' : '') + '"><input type="checkbox" id="' + id + '" data-c="' + s.course + '" data-s="' + esc(s.sec) + '"' + (got ? ' checked' : '') + '><label for="' + id + '" class="pl-t">' + esc(s.title) + '<small>' + esc(courseName(s.course)) + ' · ' + esc(s.chTitle) + '</small></label><a class="pl-open" href="' + esc(S.sectionLink(s.course, s.ch, s.sec)) + '" aria-label="' + esc(t('pl_open', s.title)) + '">' + esc(t('pl_go')) + '</a></li>';
    });
    var rowsAll = cardRows.concat(secRows), LIM = 8; // due cards first, then the sections; long lists fold after 8
    if (rowsAll.length > LIM) rowsAll = rowsAll.map(function (r, i) { return i < LIM ? r : r.replace(/^<li class="/, '<li class="pl-x '); });
    if (rowsAll.length) h += '<ul class="pl-list" id="pl-list">' + rowsAll.join('') + '</ul>' + (rowsAll.length > LIM ? '<p class="pl-more"><button type="button" class="ghost sm" id="pl-more" aria-controls="pl-list" aria-expanded="false">' + esc(t('pl_more', rowsAll.length - LIM)) + '</button></p>' : '');
    else if (dated.length) h += '<p class="st-dim">' + esc(t('pl_alldone')) + '</p>';
    var info = Object.keys(p.info).map(function (c) { var x = p.info[c]; return x.left < 1 ? null : '<li>' + esc(t('pl_info', courseName(c), x.remaining, x.left, x.quota)) + '</li>'; }).filter(Boolean);
    if (info.length) h += '<details class="pl-why"><summary>' + esc(t('pl_how')) + '</summary><ul>' + info.join('') + '</ul></details>';
    var done = p.items.filter(function (s) { return hub.gotMap(s.course)[s.sec]; }).length;
    $('st-today-count').textContent = p.items.length ? t('pl_count', done, p.items.length) : '';
    el.innerHTML = h;
    var more = $('pl-more');
    if (more) more.addEventListener('click', function () { var l = $('pl-list'), on = !l.classList.contains('all'); l.classList.toggle('all', on); more.setAttribute('aria-expanded', String(on)); more.textContent = on ? t('pl_less') : t('pl_more', l.querySelectorAll('.pl-x').length); });
    var ad = $('pl-adddates');
    if (ad) ad.addEventListener('click', function () { var d = $('st-dates'); d.open = true; var f = d.querySelector('input[type=date]'); if (f) { f.focus(); d.scrollIntoView({ block: 'nearest' }); } });
    el.querySelectorAll('input[type=checkbox][data-s]').forEach(function (cb) {
      cb.addEventListener('change', async function () {
        var c = cb.getAttribute('data-c'), s = cb.getAttribute('data-s'), on = cb.checked, k = c + '|' + s;
        if (busy[k]) return; busy[k] = 1; cb.disabled = true;
        try { await hub.setGot(c, s, on); if (on) S.logStudy(1, 0); }
        catch (e) { cb.checked = !on; flash(t('save_fail')); }
        busy[k] = 0; cb.disabled = false;
        cb.closest('li').classList.toggle('done', cb.checked);
        var dn = p.items.filter(function (x) { return hub.gotMap(x.course)[x.sec]; }).length;
        $('st-today-count').textContent = t('pl_count', dn, p.items.length);
        cb.focus();
      });
    });
  }
  function renderDates() {
    var el = $('st-dates-body');
    var rows = hub.courses.map(function (c) {
      var d = data.dates[c.slug] || '', id = 'xd-' + c.slug;
      return '<li><label for="' + id + '">' + esc(courseName(c.slug)) + '</label><input type="date" id="' + id + '" data-c="' + c.slug + '" value="' + d + '" min="' + today() + '" max="2035-12-31"><span class="xd-st" aria-live="polite"></span></li>';
    });
    el.innerHTML = '<p class="st-dim">' + esc(t('xd_hint', fmt(SESSION.from, true), fmt(SESSION.to, true))) + '</p><ul class="xd-list">' + rows.join('') + '</ul>';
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
  function flash(msg) { var m = $('st-msg'); if (!m) return; m.textContent = msg; m.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(function () { m.hidden = true; }, 4000); }

  var reloadT = 0;
  function soon() { clearTimeout(reloadT); reloadT = setTimeout(load, 600); }
  window.addEventListener('hec-study', function () { soon(); });
  window.addEventListener('focus', function () { if (data.loaded) soon(); }); // back from a course or a review session
  window.HEC_PLANNER = {
    init: function (h) { hub = h; data = { dates: {}, days: [], goal: 5, due: {}, mistakes: 0, outlines: null, loaded: false }; render(); return load(); },
    render: render, chips: chips, reload: load
  };
})();
