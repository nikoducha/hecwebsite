/* HECprep "Add to my plan" (plan.js), used by the hub (index.html), the calendar (calendar.html) and every course page (course.html).
   1. Data: the plan_items table (sections, exercise sets, past papers and own tasks; a day, or no date yet),
      and the daily plan: which sections to study today and on the next days (day(), today(), ahead()).
   2. The phone calendar file (.ics): exam dates and planned items, as all-day events.
   3. Course pages: an "Add to my plan" button on every section, exercise set and past paper,
      and ?ex= / ?pp= links that open the right exercise set or past paper.
   window.HEC_PLAN = { load, add, update, remove, link, title, today, ahead, ics, download } */
(function () {
  'use strict';
  if (window.HEC_PLAN) return;
  var I = window.HEC_I18N || { t: function (k) { return k; }, lang: 'en' }, S = window.HEC_SRS, D = document;
  var t = function () { return I.t.apply(null, arguments); }, esc = S.esc;
  var COLS = 'id,day,kind,course,ref,chapter,title,done';

  /* ---------- 1. data ---------- */
  function ok(r) { if (r.error) throw r.error; return r.data; }
  async function sb() { var c = window.HEC_SB, s = c && (await c.auth.getSession()).data.session; if (!s) throw new Error('signed out'); return { c: c, u: s.user.id }; }
  // open items, plus the ones ticked for today or later (they stay in today's list, crossed out), or since a given day
  async function load(course, since) {
    var x = await sb(), q = x.c.from('plan_items').select(COLS).eq('user_id', x.u).or('done.eq.false,day.gte.' + (since || S.today()));
    if (course) q = q.eq('course', course);
    return ok(await q.order('day', { ascending: true }).order('created_at', { ascending: true }).limit(1000)) || [];
  }
  async function add(it) {
    var x = await sb();
    return ok(await x.c.from('plan_items').insert({ user_id: x.u, day: it.day || null, kind: it.kind, course: it.course || null, ref: it.ref, chapter: it.chapter || null, title: String(it.title).slice(0, 200) }).select(COLS).single());
  }
  async function update(id, f) { var x = await sb(); ok(await x.c.from('plan_items').update(f).eq('user_id', x.u).eq('id', id)); }
  async function remove(id) { var x = await sb(); ok(await x.c.from('plan_items').delete().eq('user_id', x.u).eq('id', id)); }
  function link(it) {
    if (it.kind === 'task') return it.course ? 'course.html?c=' + encodeURIComponent(it.course) : '';
    if (it.kind === 'section') return S.sectionLink(it.course, it.chapter, it.ref);
    return 'course.html?c=' + encodeURIComponent(it.course) + (it.kind === 'paper' ? '&pp=' + encodeURIComponent(it.ref) + '#papers' : '&ex=' + encodeURIComponent(it.ref) + '#exercises');
  }
  // section titles follow the language of the site when the outline is known; the other titles stay as they were saved
  function title(it, outlines) {
    var o = it.kind === 'section' && outlines && outlines[it.course], r = '';
    if (o) o.some(function (c) { return c.secs.some(function (s) { if (s[0] === it.ref) { r = s[1]; return true; } return false; }); });
    return r || it.title;
  }
  function kindLabel(it) { return it.kind === 'section' ? '' : t(it.kind === 'paper' ? 'ap_k_paper' : it.kind === 'task' ? 'cl_task' : 'ap_k_ex'); }
  function fmt(day) { var p = day.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString(I.lang === 'fr' ? 'fr-CH' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }

  /* ---------- the daily plan ----------
     c = { user, dates {course: exam day}, set (study_settings row), items (plan_items), outlines, courses [slug], gotMap(course) } */
  var EST = { 1: 15, 2: 10, 3: 6 }; // minutes planned for a section: weak, so-so and strong chapters
  function setting(c) { var x = c.set || {}; return { days: x.study_days || 127, minutes: x.minutes_day || 0, conf: x.confidence || {} }; }
  function studyDay(day, mask) { var p = day.split('-'); return !!(mask & (1 << ((new Date(+p[0], +p[1] - 1, +p[2]).getDay() + 6) % 7))); }
  function studyDaysLeft(day, exam, mask) { var n = 0, d = day; while (d < exam) { if (studyDay(d, mask)) n++; d = S.addDays(d, 1); } return n; }
  function sig(c) { var x = setting(c); return Object.keys(c.dates).sort().map(function (k) { return k + '=' + c.dates[k]; }).join(',') + ';' + x.days + ';' + x.minutes + ';' + JSON.stringify(x.conf); }
  // the sections for one day; "used" (course|section) are already given to an earlier day
  function dayPlan(c, day, used) {
    var x = setting(c), items = [], info = {}, list = [], rest = !studyDay(day, x.days), need = 0;
    var booked = {}; c.items.forEach(function (it) { if (it.kind === 'section' && !it.done) booked[it.course + '|' + it.ref] = 1; }); // already on a day of your plan
    c.courses.forEach(function (slug) {
      var d = c.dates[slug], o = c.outlines && c.outlines[slug]; if (!d) return;
      var left = S.daysBetween(day, d); if (left < 1) { info[slug] = { left: left, quota: 0, remaining: 0 }; return; }
      if (!o) return;
      var got = c.gotMap(slug), secs = [];
      o.forEach(function (ch) {
        if (ch.beyond) return; var v = +x.conf[slug + '|' + ch.id], cf = v === 1 || v === 3 ? v : 2;
        ch.secs.forEach(function (s) { var k = slug + '|' + s[0]; if (!got[s[0]] && !booked[k] && !(used && used[k])) secs.push({ course: slug, sec: s[0], title: s[1], ch: ch.id, chTitle: ch.title, cf: cf, min: EST[cf], i: secs.length }); });
      });
      secs.sort(function (a, b) { return a.cf - b.cf || a.i - b.i; }); // weak chapters first
      var n = studyDaysLeft(day, d, x.days) || left, total = secs.reduce(function (a, s) { return a + s.min; }, 0);
      list.push({ slug: slug, secs: secs, n: n, per: total / n, used: 0, out: [] });
      info[slug] = { left: n, quota: 0, remaining: secs.length }; need += total / n;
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
    return { items: items, info: info, rest: rest, need: Math.ceil(need), cap: x.minutes };
  }
  // Today's sections are fixed once a day (so ticking one does not pull in the next); a new exam date or setting re-spreads them.
  function todayPlan(c) {
    var day = S.today(), s = sig(c), key = 'hec_plan.' + c.user, saved = null;
    try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    if (saved && saved.day === day && saved.sig === s && saved.v === 3) return saved;
    var p = dayPlan(c, day); p.v = 3; p.day = day; p.sig = s;
    try { localStorage.setItem(key, JSON.stringify(p)); } catch (e) {}
    return p;
  }
  // the suggested sections of today and the days up to the last exam: { day: [sections] }
  function ahead(c) {
    var out = {}, used = {}, day = S.today(), last = Object.keys(c.dates).map(function (k) { return c.dates[k]; }).sort().pop(), n = 0;
    if (!last || !c.outlines) return out;
    for (; day < last && n < 200; day = S.addDays(day, 1), n++) {
      var l = (n ? dayPlan(c, day, used) : todayPlan(c)).items; if (l.length) out[day] = l;
      l.forEach(function (s) { used[s.course + '|' + s.sec] = 1; });
    }
    return out;
  }

  /* ---------- 2. calendar file (RFC 5545) ---------- */
  function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function fold(line) { // at most 75 bytes per line, never cutting a character
    var out = '', n = 0, enc = new TextEncoder();
    Array.from(line).forEach(function (ch) { var b = enc.encode(ch).length; if (n + b > 74) { out += '\r\n '; n = 1; } out += ch; n += b; });
    return out;
  }
  function ics(dates, items, outlines) {
    var stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), base = location.origin + location.pathname.replace(/[^/]*$/, '');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HECprep//Study plan//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:HECprep'];
    function ev(uid, day, sum, desc, alarm) {
      L.push('BEGIN:VEVENT', 'UID:' + uid + '@hecprep', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + day.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + S.addDays(day, 1).replace(/-/g, ''), 'SUMMARY:' + icsText(sum), 'DESCRIPTION:' + icsText(desc), 'TRANSP:TRANSPARENT');
      if (alarm) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(sum), 'TRIGGER:' + alarm, 'END:VALARM');
      L.push('END:VEVENT');
    }
    Object.keys(dates).sort().forEach(function (c) { if (dates[c] >= S.today()) ev('exam-' + c, dates[c], t('ics_exam', t('n:' + c)), base + 'course.html?c=' + c, '-PT6H'); }); // reminder at 18:00 the evening before
    items.forEach(function (it) { if (it.done || !it.day || it.day < S.today()) return; var k = it.kind === 'task' ? '' : kindLabel(it), l = link(it); ev('plan-' + it.id, it.day, (it.course ? t('n:' + it.course) + ' · ' : '') + (k ? k + ': ' : '') + title(it, outlines), l ? base + l : ''); });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }
  function download(text) {
    var a = D.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    a.href = u; a.download = 'hecprep-calendar.ics'; D.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  window.HEC_PLAN = { load: load, add: add, update: update, remove: remove, link: link, title: title, kindLabel: kindLabel, fmt: fmt, today: todayPlan, ahead: ahead, EST: EST, ics: ics, download: download };

  /* ---------- 3. course pages ---------- */
  var q = new URLSearchParams(location.search), SLUG = q.get('c') || '';
  if (!/^[a-z-]{3,40}$/.test(SLUG) || !D.getElementById('v-notes')) return;
  var st = D.createElement('style'); st.id = 'hec-plan-css';
  st.textContent = '.hec-addb{display:inline-flex;align-items:center;gap:6px;margin:10px 0 0 14px;padding:4px 0;border:0;background:none;color:var(--acc);font:600 13.5px/1.3 var(--sans);text-decoration:underline;text-underline-offset:2px;cursor:pointer;vertical-align:middle}' +
    '.hec-addb:hover{text-decoration-thickness:2px}.hec-addb:focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:4px}.hec-addb svg{width:14px;height:14px;flex:none}' +
    '.exgrp>.hec-addb{margin:0 0 10px;display:flex}.hp-list .hec-addb,.hec-addb.pp{margin-left:0}#hec-pp .hp-list li>.hec-addb{grid-column:1/-1;flex:0 0 100%;width:auto;justify-content:flex-start}#hec-pp .hp-list li{flex-wrap:wrap}#hec-pp .hp-list li>.hec-addp{grid-column:1/-1}' +
    '.hec-addp{flex-basis:100%;box-sizing:border-box;max-width:440px;margin:8px 0 12px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--fg);font:15px/1.45 var(--sans);text-align:left}' +
    '.hec-addp p{margin:0 0 8px!important;font-size:15px;font-weight:600}.hec-addp .r{display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
    '.hec-addp button,.hec-addp input{font:600 14.5px var(--sans);color:var(--fg);border:1px solid var(--line);background:var(--bg);border-radius:9px;padding:7px 12px;min-height:38px;box-sizing:border-box;cursor:pointer}' +
    '.hec-addp button:hover{border-color:var(--acc)}.hec-addp :focus-visible{outline:2px solid var(--acc);outline-offset:2px}.hec-addp button[disabled]{opacity:.6;cursor:progress}' +
    '.hec-addp label{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:14px;color:var(--fg2)}.hec-addp .s{margin:8px 0 0!important;font-weight:400;font-size:14px;color:var(--fg2)}.hec-addp .s:empty{display:none}.hec-addp .s.err{color:var(--err,#a4262c);font-weight:700}.hec-addp .s a{color:var(--acc)}' +
    '@media print{.hec-addb,.hec-addp{display:none!important}}';
  (D.head || D.documentElement).appendChild(st);
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M12 13v4M10 15h4"/></svg>';
  var open = {}, panel = null, owner = null; // open: kind|ref -> item
  function k(it) { return it.kind + '|' + it.ref; }
  function paint(b) {
    var x = open[k(b.__it)], lab = x ? t('ap_in', fmt(x.day)) : t('ap_add');
    b.querySelector('span').textContent = lab; b.setAttribute('aria-label', lab + ': ' + b.__it.title);
  }
  function paintAll() { [].forEach.call(D.querySelectorAll('.hec-addb'), paint); }
  function make(it, cls) {
    var b = D.createElement('button'); b.type = 'button'; b.className = 'hec-addb' + (cls ? ' ' + cls : ''); b.innerHTML = ICON + '<span></span>'; b.__it = it;
    b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', function (e) { e.stopPropagation(); if (owner === b) close(true); else show(b); }); paint(b); return b;
  }
  function close(focus) { if (panel) panel.remove(); panel = null; if (owner) { owner.setAttribute('aria-expanded', 'false'); if (focus) owner.focus(); } owner = null; }
  function show(b, msg) {
    close(); owner = b; b.setAttribute('aria-expanded', 'true');
    var x = open[k(b.__it)], td = S.today();
    panel = D.createElement('div'); panel.className = 'hec-addp'; panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', t(x ? 'ap_move' : 'ap_when'));
    panel.innerHTML = '<p>' + esc(t(x ? 'ap_move' : 'ap_when')) + '</p><div class="r"><button type="button" data-d="' + td + '">' + esc(t('ap_today')) + '</button><button type="button" data-d="' + S.addDays(td, 1) + '">' + esc(t('ap_tomorrow')) + '</button>' +
      '<label>' + esc(t('ap_other')) + ' <input type="date" min="' + td + '" max="2035-12-31"' + (x ? ' value="' + x.day + '"' : '') + '></label>' + (x ? '<button type="button" data-rm="1">' + esc(t('ap_remove')) + '</button>' : '') +
      (window.HEC_TIMER ? '<button type="button" data-timer="1">' + esc(t('ft_start_this')) + '</button>' : '') + '</div><p class="s" role="status" aria-live="polite"></p>';
    b.insertAdjacentElement('afterend', panel);
    if (msg) panel.querySelector('.s').innerHTML = esc(msg) + ' <a href="index.html">' + esc(t('ap_see')) + '</a>';
    panel.addEventListener('click', function (e) {
      e.stopPropagation(); var c = e.target.closest('button'); if (!c) return;
      if (c.hasAttribute('data-timer')) { HEC_TIMER.start(b.__it.title); close(true); return; }
      save(b, c.hasAttribute('data-rm') ? null : c.getAttribute('data-d'));
    });
    panel.addEventListener('change', function (e) { var v = e.target.value; if (/^20\d\d-\d\d-\d\d$/.test(v) && v >= td) save(b, v); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(true); } });
    panel.querySelector(msg ? '.s a' : 'button').focus({ preventScroll: true });
  }
  async function save(b, day) {
    var it = b.__it, x = open[k(it)], me = panel, all = me.querySelectorAll('button,input');
    [].forEach.call(all, function (e) { e.disabled = true; });
    try {
      if (!day) { await remove(x.id); delete open[k(it)]; }
      else if (x) { await update(x.id, { day: day }); x.day = day; }
      else {
        try { open[k(it)] = await add({ day: day, kind: it.kind, course: SLUG, ref: it.ref, chapter: it.chapter, title: it.title }); }
        catch (e) { // already planned from another tab or device: move that one
          if (e.code !== '23505') throw e;
          await refresh(); if (!open[k(it)]) throw e; await update(open[k(it)].id, { day: day }); open[k(it)].day = day;
        }
      }
      paintAll(); if (panel === me) { if (day) show(b, t('ap_saved', fmt(day))); else close(true); }
    } catch (e) {
      console.warn('plan:', e && e.message || e); [].forEach.call(all, function (y) { y.disabled = false; });
      var s = me.querySelector('.s'); s.className = 's err'; s.textContent = t('save_fail');
    }
  }
  async function refresh() { var l = await load(SLUG); open = {}; l.forEach(function (x) { if (!x.done) open[k(x)] = x; }); paintAll(); }
  function txt(el, drop) { if (!el) return ''; var c = el.cloneNode(true); [].forEach.call(c.querySelectorAll(drop || 'small'), function (x) { x.remove(); }); return c.textContent.replace(/\s+/g, ' ').trim(); }
  var REF = /^[A-Za-z0-9_.:-]{1,80}$/;
  function buttons() {
    // sections: next to "Report a mistake", at the end of the section
    [].forEach.call(D.querySelectorAll('.got[data-got]'), function (g) {
      if (g.__plan) return; var sec = g.closest('article.sec,article.glsec,[data-sec]'), h = sec && sec.querySelector('h3,h2'), ref = sec && sec.id || g.getAttribute('data-got');
      if (!h || !REF.test(ref)) return; g.__plan = 1;
      var tp = g.closest('section.topic'), spot = g.closest('.secfoot') || g, rep = spot.nextElementSibling; if (rep && rep.classList.contains('hec-report')) spot = rep;
      spot.insertAdjacentElement('afterend', make({ kind: 'section', ref: ref, chapter: tp && /^[A-Za-z0-9_-]{1,20}$/.test(tp.id) ? tp.id : null, title: txt(h) || ref }));
    });
    // exercise sets: under the heading of each group. The reference is the first exercise of the whole set.
    [].forEach.call(D.querySelectorAll('#exlist .exgrp'), function (g) {
      if (g.querySelector(':scope>.hec-addb')) return; var h = g.querySelector('h3'), d = g.querySelector('details[data-id]'); if (!h || !d) return;
      var name = txt(h); if (!SETS[name]) SETS[name] = d.getAttribute('data-id'); if (!REF.test(SETS[name])) return;
      h.insertAdjacentElement('afterend', make({ kind: 'exercises', ref: SETS[name], title: name }));
    });
    // past papers: the player's list (practice.js) and the older papers built into some courses
    [].forEach.call(D.querySelectorAll('#hec-pp .hp-list li'), function (li) {
      if (li.querySelector('.hec-addb')) return; var b = li.querySelector('[data-p]'), h = li.querySelector('.hp-pt b'); if (!b || !h || !REF.test(b.getAttribute('data-p'))) return;
      li.appendChild(make({ kind: 'paper', ref: b.getAttribute('data-p'), title: txt(h) }, 'pp'));
    });
    var seen = {};
    [].forEach.call(D.querySelectorAll('#v-papers [data-sit]'), function (b) {
      var id = b.getAttribute('data-sit'), box = b.parentNode; if (seen[id] || !REF.test(id)) return; seen[id] = 1;
      if (box.querySelector('.hec-addb') || box.nextElementSibling && box.nextElementSibling.classList.contains('hec-addb')) return;
      var c = box, h = null; while (c && c.id !== 'v-papers' && !h) { h = c.querySelector('h3,h4,b,strong'); if (!h) c = c.parentNode; }
      box.insertAdjacentElement('afterend', make({ kind: 'paper', ref: id, title: txt(h) || id }, 'pp'));
    });
  }
  var SETS = {}, due = 0;
  function soon() { if (due) return; due = requestAnimationFrame(function () { due = 0; buttons(); if (owner && !owner.isConnected) { panel = null; owner = null; } }); }
  buttons();
  ['exlist', 'v-papers'].forEach(function (id) { var e = D.getElementById(id); if (e) try { new MutationObserver(soon).observe(e, { childList: true, subtree: true }); } catch (x) {} });
  refresh().catch(function (e) { console.warn('plan:', e && e.message || e); });

  /* ?ex=<exercise id> and ?pp=<paper key>: show that exercise set or past paper */
  var ex = q.get('ex'), pp = q.get('pp'), want = ex || pp;
  if (want && REF.test(want)) setTimeout(function go(n) {
    n = +n || 0;
    var el = ex ? D.querySelector('#exlist details[data-id="' + want + '"]') : D.querySelector('#hec-pp [data-p="' + want + '"],#v-papers [data-sit="' + want + '"]');
    el = el && (ex ? el.closest('.exgrp') : el.closest('li') || el.parentNode);
    if (!el || el.offsetParent === null) { if (n < 8) setTimeout(function () { go(n + 1); }, 250); return; }
    el.scrollIntoView({ block: ex ? 'start' : 'center' }); el.classList.add('hec-flash'); setTimeout(function () { el.classList.remove('hec-flash'); }, 2400);
    var h = el.querySelector('h3,button'); if (h) { if (h.tagName === 'H3') { h.setAttribute('tabindex', '-1'); h.setAttribute('data-hec-target', ''); } h.focus({ preventScroll: true }); }
  }, 400);
})();
