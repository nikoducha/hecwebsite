/* HECprep spaced repetition (srs.js)
   Loaded by course.html (inside every course), by index.html (due counts) and by review.html / exam.html.

   1. schedule(): the ONLY scheduling rule. Swap this one function to move to FSRS later.
   2. Data: card_reviews (one row per reviewed card, and per "My mistakes" item) and mistakes, both in Supabase,
      so every device sees the same queue. The day is the student's own local date.
   3. In a course: "Got it / Review again" become Again / Hard / Good / Easy. Wrong answers in the mini test and
      in typed exercises are saved to "My mistakes". "Got it" on a section is logged per day (study_days.sections); the streak itself counts active minutes.
      ?sec=<section id> opens that section.
   4. review.html: one mixed session across courses (due cards first, then due mistakes).

   Card ids are stable: they come from the page's <script id="hec-srs-ids"> map (built from the English
   card data: course + topic + question text), so they are the same in English and French. */
(function () {
  'use strict';
  if (window.HEC_SRS) return;
  var D = document;
  var I = window.HEC_I18N || { t: function (k) { return k; }, lang: 'en' };
  function t() { return I.t.apply(null, arguments); }
  // counts: uses key_0 / key_1 when they exist ("1 day", "no mistakes"), else key
  function tn(k, n) { var x = n === 0 ? k + '_0' : n === 1 ? k + '_1' : null, s = x ? I.t(x, n) : x; return x && s !== x ? s : I.t(k, n); }
  var CFG = window.HEC_CONFIG || {};

  /* ---------- dates (the student's local calendar) ---------- */
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function today() { return ymd(new Date()); }
  function addDays(day, n) { var p = day.split('-'); return ymd(new Date(+p[0], +p[1] - 1, +p[2] + n)); }
  function daysBetween(a, b) { var x = a.split('-'), y = b.split('-'); return Math.round((Date.UTC(+y[0], +y[1] - 1, +y[2]) - Date.UTC(+x[0], +x[1] - 1, +x[2])) / 86400000); }
  function fmtDay(day) {
    var p = day.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString(I.lang === 'fr' ? 'fr-CH' : 'en-GB', { day: 'numeric', month: 'short' });
  }

  /* ---------- 1. the scheduling rule (SM-2 style) ----------
     prev: the card's row or null (new card). rating: 1 Again, 2 Hard, 3 Good, 4 Easy. day: 'YYYY-MM-DD'.
     Again → due today, ease −0.20 · Hard → interval × 1.2, ease −0.15 · Good → interval × ease ·
     Easy → interval × ease × 1.3, ease +0.15. Ease starts at 2.5 and never drops below 1.3.
     A new card (or one just failed) starts from 1 day (Hard, Good) or 4 days (Easy). After rounding to whole days,
     Hard is never later than Good and Easy is always at least one day later than Good. */
  var EASE0 = 2.5, EASE_MIN = 1.3, EASE_MAX = 5;
  function schedule(prev, rating, day) {
    var ease = prev && prev.ease ? +prev.ease : EASE0;
    var ivl = prev && prev.interval_days ? +prev.interval_days : 0;
    var reps = prev ? (+prev.reps || 0) : 0, lapses = prev ? (+prev.lapses || 0) : 0;
    var next;
    if (rating === 1) {
      ease = Math.max(EASE_MIN, ease - 0.2);
      if (reps > 0) lapses += 1;
      reps = 0; next = 0;
    } else {
      var good = Math.max(1, ivl > 0 ? ivl * ease : 1);
      if (rating === 2) { ease = Math.max(EASE_MIN, ease - 0.15); next = Math.min(ivl > 0 ? ivl * 1.2 : 1, good); }
      else if (rating === 3) { next = good; }
      else { next = Math.max(ivl > 0 ? ivl * ease * 1.3 : 4, Math.round(good) + 1); ease = Math.min(EASE_MAX, ease + 0.15); } // Easy is always at least a day later than Good
      next = Math.max(1, Math.min(36500, next));
      reps += 1;
    }
    next = Math.round(next * 100) / 100;
    return { due: addDays(day, Math.round(next)), interval_days: next, ease: Math.round(ease * 100) / 100, reps: reps, lapses: lapses };
  }
  function preview(prev, day) { return [1, 2, 3, 4].map(function (r) { return schedule(prev, r, day); }); }
  function ivlLabel(s, day) { var n = daysBetween(day, s.due); return n <= 0 ? t('srs_today') : t('srs_days', n); }

  /* ---------- 2. data ---------- */
  function client() {
    if (window.HEC_SB) return window.HEC_SB;
    if (window.supabase && CFG.SUPABASE_URL) { window.HEC_SB = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY); return window.HEC_SB; }
    return null;
  }
  var uidP = null;
  function uid() {
    if (!uidP) uidP = (async function () { var sb = client(); if (!sb) return null; var s = (await sb.auth.getSession()).data.session; return s ? s.user.id : null; })();
    return uidP;
  }
  var cache = {}; // course|card_id -> row
  function key(course, id) { return course + '|' + id; }
  async function loadReviews(course) {
    var sb = client(), u = await uid(); if (!sb || !u) return [];
    var q = sb.from('card_reviews').select('course,card_id,due,interval_days,ease,reps,lapses,last_review').eq('user_id', u);
    if (course) q = q.eq('course', course);
    var r = await q.limit(20000);
    if (r.error) throw r.error;
    (r.data || []).forEach(function (row) { cache[key(row.course, row.card_id)] = row; });
    return r.data || [];
  }
  async function saveRow(course, id, s) {
    var sb = client(), u = await uid(); if (!sb || !u) throw new Error('signed out');
    var row = { user_id: u, course: course, card_id: id, due: s.due, interval_days: s.interval_days, ease: s.ease, reps: s.reps, lapses: s.lapses, last_review: new Date().toISOString() };
    cache[key(course, id)] = row;
    var r = await sb.from('card_reviews').upsert(row);
    if (r.error) throw r.error;
    return row;
  }
  /* rate one card (or mistake item): returns the new row */
  async function review(course, id, rating) {
    var day = today(), prev = cache[key(course, id)] || null;
    var s = schedule(prev, rating, day);
    var row = await saveRow(course, id, s);
    logStudy(0, 1);
    if (id.charAt(0) !== 'c' && rating > 1 && row.reps >= 2) resolveMistake(course, id); // right twice in a row
    return row;
  }
  var logQ = Promise.resolve();
  function logStudy(sections, cards) {
    var sb = client(); if (!sb) return;
    logQ = logQ.then(function () { return sb.rpc('log_study', { p_day: today(), p_sections: sections || 0, p_cards: cards || 0 }).then(function () {}, function () {}); });
    try { window.dispatchEvent(new CustomEvent('hec-study', { detail: { sections: sections || 0, cards: cards || 0 } })); } catch (e) {}
  }
  var seenMistake = {};
  async function addMistake(course, itemId) {
    if (!/^[a-z]-[A-Za-z0-9_.:-]{1,80}$/.test(itemId)) return;
    var k = key(course, itemId), now = Date.now();
    if (seenMistake[k] && now - seenMistake[k] < 15000) return; // one save per answer
    seenMistake[k] = now;
    var sb = client(), u = await uid(); if (!sb || !u) return;
    var r = await sb.from('mistakes').upsert({ user_id: u, course: course, item_id: itemId, created_at: new Date().toISOString(), resolved: false });
    if (r.error) { console.warn('mistakes:', r.error.message); return; }
    var prev = cache[key(course, itemId)];
    if (!prev) { try { var x = await sb.from('card_reviews').select('*').eq('user_id', u).eq('course', course).eq('card_id', itemId).maybeSingle(); prev = x.data || null; } catch (e) {} }
    var s = schedule(prev, 1, today()); // a new mistake is due today
    try { await saveRow(course, itemId, s); } catch (e) { console.warn('card_reviews:', e.message || e); }
    try { window.dispatchEvent(new CustomEvent('hec-mistake', { detail: { course: course, id: itemId } })); } catch (e) {}
  }
  async function resolveMistake(course, itemId) {
    var sb = client(), u = await uid(); if (!sb || !u) return;
    await sb.from('mistakes').update({ resolved: true }).eq('user_id', u).eq('course', course).eq('item_id', itemId);
    await sb.from('card_reviews').delete().eq('user_id', u).eq('course', course).eq('card_id', itemId);
    delete cache[key(course, itemId)];
  }
  async function loadMistakes(all) {
    var sb = client(), u = await uid(); if (!sb || !u) return [];
    var q = sb.from('mistakes').select('course,item_id,created_at,resolved').eq('user_id', u).order('created_at', { ascending: false }).limit(2000);
    if (!all) q = q.eq('resolved', false);
    var r = await q; if (r.error) throw r.error; return r.data || [];
  }
  /* due today, per course: {course: {cards: n, mistakes: m}} (mistakes = unresolved items due today) */
  async function dueCounts() {
    var sb = client(), u = await uid(); if (!sb || !u) return {};
    var r = await sb.from('card_reviews').select('course,card_id').eq('user_id', u).lte('due', today()).limit(20000);
    if (r.error) throw r.error;
    var out = {};
    (r.data || []).forEach(function (x) { var o = out[x.course] = out[x.course] || { cards: 0, mistakes: 0 }; if (x.card_id.charAt(0) === 'c') o.cards++; else o.mistakes++; });
    return out;
  }

  /* banks: the course's flashcards, mini-test questions and exercises, from the private store */
  var bankP = {};
  function fetchJSON(qs) {
    return (async function () {
      var sb = client(); if (!sb) throw new Error('no backend');
      var s = (await sb.auth.getSession()).data.session; if (!s) throw new Error('signed out');
      var r = await fetch(CFG.SUPABASE_URL + '/functions/v1/course?' + qs, { headers: { Authorization: 'Bearer ' + s.access_token, apikey: CFG.SUPABASE_ANON_KEY } });
      if (!r.ok) throw new Error('bank ' + r.status);
      return r.json();
    })();
  }
  function bank(course, lang) {
    lang = lang || I.lang; var k = course + '.' + lang;
    if (!bankP[k]) bankP[k] = fetchJSON('c=' + encodeURIComponent(course) + '&bank=1' + (lang !== 'en' ? '&lang=' + lang : '')).catch(function (e) { delete bankP[k]; throw e; });
    return bankP[k];
  }
  var outlineP = {};
  function outlines(lang) {
    lang = lang || I.lang;
    if (!outlineP[lang]) outlineP[lang] = fetchJSON('outline=1' + (lang !== 'en' ? '&lang=' + lang : '')).catch(function (e) { delete outlineP[lang]; throw e; });
    return outlineP[lang];
  }
  function findItem(b, id) {
    if (!b) return null;
    var list = id.charAt(0) === 'c' ? b.cards : id.charAt(0) === 'q' ? b.quiz : b.ex, i;
    for (i = 0; i < (list || []).length; i++) if (list[i].id === id) return { kind: id.charAt(0) === 'c' ? 'card' : id.charAt(0) === 'q' ? 'quiz' : 'ex', item: list[i] };
    return null;
  }
  function chapterOf(b, chId) { for (var i = 0; i < (b.chapters || []).length; i++) if (b.chapters[i].id === chId) return b.chapters[i]; return null; }
  function secTitle(b, secId) { var r = ''; (b.chapters || []).some(function (c) { return c.secs.some(function (s) { if (s[0] === secId) { r = s[1]; return true; } }); }); return r; }
  function sectionLink(course, ch, sec) {
    return 'course.html?c=' + encodeURIComponent(course) + (sec ? '&sec=' + encodeURIComponent(sec) : '') + (ch ? '#notes-' + String(ch).toLowerCase() : '');
  }

  /* ---------- shared look (uses each page's own colours) ---------- */
  var CSS = '.hec-srs{display:flex;flex-direction:column;align-items:center;gap:8px;margin:14px 0 4px;max-width:720px}' +
    '.rv .hec-srs{margin:16px auto 4px}' +
    '.hec-srs .q{font-size:14px;color:var(--fg2);margin:0}' +
    '.hec-srs .rw{width:100%}.hec-srs .row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%}' +
    '.hec-rate{display:flex;flex-direction:column;align-items:center;gap:2px;border:1.5px solid var(--line);background:var(--card);color:var(--fg);border-radius:12px;padding:10px 6px 9px;font:inherit;font-weight:700;font-size:16px;cursor:pointer;min-height:52px;line-height:1.2}' +
    '.hec-rate small{font-weight:600;font-size:12.5px;color:var(--fg2);font-variant-numeric:tabular-nums}' +
    '.hec-rate:hover{border-color:var(--acc)}.hec-rate:focus-visible{outline:2px solid var(--acc);outline-offset:2px}' +
    '.hec-rate[data-r="1"]{border-color:color-mix(in srgb,#c0392b 55%,var(--line))}.hec-rate[data-r="4"]{border-color:color-mix(in srgb,var(--acc) 60%,var(--line))}' +
    '.hec-rate[disabled]{opacity:.55;cursor:progress}' +
    '.hec-srs .st{font-size:13.5px;color:var(--fg2);min-height:1.3em;margin:0;text-align:center}.hec-srs .st.err{color:#c0392b;font-weight:700}' +
    '.hec-srs-hide{display:none!important}' +
    '[data-hec-target]:focus{outline:none}' +
    '.hec-flash{animation:hecflash 2.2s ease-out 1}@keyframes hecflash{0%{box-shadow:0 0 0 4px color-mix(in srgb,var(--acc) 55%,transparent)}100%{box-shadow:0 0 0 4px transparent}}' +
    '@media(prefers-reduced-motion:reduce){.hec-flash{animation:none;outline:3px solid var(--acc)}}' +
    '@media(max-width:420px){.hec-rate{font-size:14.5px;padding:8px 2px 7px}.hec-srs .row{gap:6px}}';
  function style() { if (D.getElementById('hec-srs-css')) return; var s = D.createElement('style'); s.id = 'hec-srs-css'; s.textContent = CSS; (D.head || D.documentElement).appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rateButtons(prev, day) {
    var p = preview(prev, day), names = ['srs_again', 'srs_hard', 'srs_good', 'srs_easy'];
    return '<div class="row" role="group" aria-label="' + esc(t('srs_rate')) + '">' + p.map(function (s, i) {
      var lab = ivlLabel(s, day);
      return '<button type="button" class="hec-rate" data-r="' + (i + 1) + '" aria-label="' + esc(t(names[i]) + ' (' + (i + 1) + ') · ' + lab) + '" aria-keyshortcuts="' + (i + 1) + '">' + esc(t(names[i])) + '<small>' + esc(lab) + '</small></button>';
    }).join('') + '</div>';
  }
  var norm = function (s) { return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim(); };

  /* ---------- 3. inside a course ---------- */
  function courseSlug() { var c = new URLSearchParams(location.search).get('c') || ''; return /^[a-z-]{3,40}$/.test(c) ? c : ''; }
  function courseHook() {
    var slug = courseSlug(); if (!slug || !D.getElementById('v-notes')) return;
    var mapEl = D.getElementById('hec-srs-ids'), MAP = null;
    try { MAP = mapEl ? JSON.parse(mapEl.textContent) : null; } catch (e) { MAP = null; }
    style();
    var ready = loadReviews(slug).catch(function () { return []; });

    // flashcards: the course's own markup (statistics template, accounting, computer models)
    var ui = D.getElementById('fcGood') ? { front: 'fcFront', back: 'fcBack', good: 'fcGood', again: 'fcAgain', view: D.getElementById('fcCard') }
      : D.getElementById('got') && D.getElementById('cQ') ? { front: 'cQ', back: 'cA', good: 'got', again: 'miss', view: D.getElementById('card') } : null;
    if (ui && MAP) {
      var good = D.getElementById(ui.good), again = D.getElementById(ui.again), front = D.getElementById(ui.front), back = D.getElementById(ui.back);
      var box = D.createElement('div'); box.className = 'hec-srs';
      box.innerHTML = '<p class="q" id="hec-srs-q"></p><div class="rw"></div><p class="st" role="status" aria-live="polite"></p>';
      var anchor = good.parentNode; anchor.parentNode.insertBefore(box, anchor);
      // the course's "how it works" line still names the old buttons: it now explains the four ratings
      var oldLabel = (again.textContent || '').trim().toLowerCase(), scope = good.closest('.view, .subpage, section') || D.body;
      if (oldLabel) [].forEach.call(scope.querySelectorAll('p, .views-note, .ksub'), function (n) {
        if (!n.closest('.hec-srs') && n.textContent.toLowerCase().indexOf(oldLabel) >= 0 && !n.querySelector('button, input')) n.textContent = t('srs_help');
      });
      good.classList.add('hec-srs-hide'); again.classList.add('hec-srs-hide');
      var busy = false;
      var cur = function () {
        var f = norm(front.textContent), id = MAP.cards[f];
        if (id === '*') id = MAP.cards2[f + '\u0001' + norm(back.textContent)];
        return id || null;
      };
      var paint = function (msg, err) {
        var id = cur(), day = today(), prev = id ? cache[key(slug, id)] || null : null;
        box.querySelector('.q').textContent = t('srs_rate');
        box.querySelector('.rw').innerHTML = id ? rateButtons(prev, day) : '';
        var st = box.querySelector('.st');
        st.className = 'st' + (err ? ' err' : '');
        st.textContent = msg || (!id ? '' : !prev ? t('srs_new') : prev.due <= day ? t('srs_due') : t('srs_next', fmtDay(prev.due)));
        box.hidden = !id;
      };
      box.addEventListener('click', async function (e) {
        var b = e.target.closest('.hec-rate'); if (!b || busy) return;
        var id = cur(); if (!id) return;
        var r = +b.getAttribute('data-r'); busy = true;
        [].forEach.call(box.querySelectorAll('.hec-rate'), function (x) { x.disabled = true; });
        try {
          await ready; var row = await review(slug, id, r);
          (r === 1 ? again : good).click(); // the course's own marks (tracker) and the next card
          paint(t('srs_saved', r === 1 ? t('srs_today') : fmtDay(row.due)));
          setTimeout(function () { paint(); }, 2200);
        } catch (err) { console.warn('srs:', err && err.message || err); paint(t('srs_offline'), true); }
        busy = false;
      });
      try { new MutationObserver(function () { if (!busy) paint(); }).observe(front, { childList: true, characterData: true, subtree: true }); } catch (e) {}
      ready.then(function () { paint(); });
      paint();
      D.addEventListener('keydown', function (e) {
        if (!/^[1-4]$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
        var a = D.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a && a.isContentEditable) return;
        if (!ui.view || !ui.view.offsetParent || box.hidden) return; // only while the flashcards are on screen
        var b = box.querySelector('.hec-rate[data-r="' + e.key + '"]'); if (b) { e.preventDefault(); b.click(); }
      });
    }

    // wrong answers in the mini test → My mistakes
    D.addEventListener('click', function (e) {
      var opt = e.target.closest && e.target.closest('.qz-opt'); if (!opt || !MAP) return;
      setTimeout(function () {
        if (!opt.classList.contains('wrong')) return;
        var box = opt.closest('.qz'), tx = box && box.querySelector('.qz-text'); if (!tx) return;
        var id = MAP.quiz[norm(tx.textContent)]; if (id) addMistake(slug, id);
      }, 0);
    }, true);
    // wrong typed answers in exercises (checked when the field is left) → My mistakes
    D.addEventListener('change', function (e) {
      var f = e.target; if (!f.matches || !f.matches('.ans, .ans-sel')) return;
      setTimeout(function () {
        if (!f.classList.contains('bad')) return;
        var d = f.closest('details[data-id]'); if (d) addMistake(slug, 'e-' + String(d.getAttribute('data-id')).replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 80));
      }, 0);
    }, true);
    // a section marked "Got it" is logged per day (study_days.sections)
    D.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.got[data-got]'); if (!b) return;
      setTimeout(function () { if (b.getAttribute('aria-pressed') === 'true') logStudy(1, 0); }, 0);
    }, true);

    // ?sec=<id>: open that section (the hash already opened its chapter)
    var want = new URLSearchParams(location.search).get('sec');
    if (want && /^[A-Za-z0-9_.:-]{1,80}$/.test(want)) {
      var go = function (n) {
        var el = D.getElementById(want); if (!el) return;
        var top = el.closest('section.topic');
        if (top && !top.classList.contains('pg') && n === 0) { location.hash = 'notes-' + top.id.toLowerCase(); }
        if (el.offsetParent === null && n < 6) { setTimeout(function () { go(n + 1); }, 200); return; }
        el.scrollIntoView({ block: 'start', behavior: 'auto' });
        setTimeout(function () { var r = el.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight / 2) el.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 900); // late layout shifts
        el.classList.add('hec-flash'); setTimeout(function () { el.classList.remove('hec-flash'); }, 2400);
        var h = el.querySelector('h3, h2'); if (h) { h.setAttribute('tabindex', '-1'); h.setAttribute('data-hec-target', ''); h.focus({ preventScroll: true }); } // screen readers start here
      };
      setTimeout(function () { go(0); }, 350);
    }
  }

  /* ---------- 4. review session (review.html) ---------- */
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  // mix courses: never two in a row from the same course when it can be avoided
  function interleave(items, keyOf) {
    var groups = {}; items.forEach(function (x) { (groups[keyOf(x)] = groups[keyOf(x)] || []).push(x); });
    var out = [], last = null;
    while (out.length < items.length) {
      var ks = Object.keys(groups).filter(function (k) { return groups[k].length; });
      ks.sort(function (a, b) { return groups[b].length - groups[a].length; });
      var k = ks.filter(function (x) { return x !== last; })[0] || ks[0];
      out.push(groups[k].shift()); last = k;
    }
    return out;
  }
  function courseName(slug) { return t('n:' + slug); }
  async function session(root, opts) {
    opts = opts || {};
    style();
    var day = today();
    root.innerHTML = '<p class="rv-load" role="status">' + esc(t('rv_loading')) + '</p>';
    var rows, mistakes;
    try {
      rows = await loadReviews(opts.course || null);
      mistakes = opts.deck === 'mistakes' ? await loadMistakes(false) : [];
    } catch (e) { root.innerHTML = '<p class="rv-err" role="alert">' + esc(t('rv_fail')) + '</p>'; return; }
    var due;
    if (opts.deck === 'mistakes') {
      var open = {}; mistakes.forEach(function (m) { if (!opts.course || m.course === opts.course) open[key(m.course, m.item_id)] = m; });
      due = Object.keys(open).map(function (k) { var m = open[k]; return cache[k] || { course: m.course, card_id: m.item_id, due: day, interval_days: 0, ease: 2.5, reps: 0, lapses: 0 }; });
    } else {
      due = rows.filter(function (r) { return r.due <= day && (!opts.course || r.course === opts.course); });
      // due cards first, then due mistakes
      var cardsDue = due.filter(function (r) { return r.card_id.charAt(0) === 'c'; }), mkDue = due.filter(function (r) { return r.card_id.charAt(0) !== 'c'; });
      due = interleave(shuffle(cardsDue), function (r) { return r.course; }).concat(interleave(shuffle(mkDue), function (r) { return r.course; }));
    }
    if (opts.deck === 'mistakes') due = interleave(shuffle(due), function (r) { return r.course; });
    if (!due.length) { done(root, 0, rows, opts); return; }
    var courses = []; due.forEach(function (r) { if (courses.indexOf(r.course) < 0) courses.push(r.course); });
    var banks = {};
    await Promise.all(courses.map(function (c) { return bank(c).then(function (b) { banks[c] = b; }, function () { return bank(c, 'en').then(function (b) { banks[c] = b; }, function () {}); }); }));
    var queue = [], missing = 0;
    due.forEach(function (r) { var f = findItem(banks[r.course], r.card_id); if (f) queue.push({ row: r, kind: f.kind, item: f.item, course: r.course, tries: 0 }); else missing++; });
    var total = queue.length, doneN = 0;
    if (!total) { done(root, 0, rows, opts, missing); return; }
    function next() {
      if (!queue.length) { done(root, doneN, rows, opts, missing); return; }
      show(queue.shift());
    }
    function show(q) {
      var b = banks[q.course], it = q.item, ch = it.ch ? chapterOf(b, it.ch) : null;
      var grp = q.kind === 'card' ? (b.groups && b.groups[it.t]) || (ch && ch.title) || '' : (ch && ch.title) || '';
      var link = it.sec || it.ch ? '<a class="rv-link" href="' + esc(sectionLink(q.course, it.ch, it.sec)) + '" target="_blank" rel="noopener">' + esc(t('rv_open')) + (it.sec ? ' · ' + esc(secTitle(b, it.sec)) : '') + ' <span class="hec-sr">' + esc(t('report_newtab')) + '</span></a>' : '';
      var head = '<div class="rv-top"><span class="rv-pos">' + esc(t('rv_progress', Math.min(doneN + 1, total), total)) + '</span><div class="rv-bar" aria-hidden="true"><b style="width:' + Math.round(100 * doneN / total) + '%"></b></div></div>' +
        '<p class="rv-tag"><span class="rv-course">' + esc(courseName(q.course)) + '</span>' + (grp ? ' · ' + esc(grp) : '') + (q.kind !== 'card' ? ' · <span class="rv-mk">' + esc(t('rv_mistake')) + '</span>' : '') + '</p>';
      var body = '';
      if (q.kind === 'card') {
        body = '<div class="rv-card" tabindex="-1"><div class="rv-front">' + esc(it.f) + '</div><div class="rv-back" hidden>' + it.b + '</div></div>' +
          '<div class="rv-act"><button type="button" class="primary rv-show">' + esc(t('rv_show')) + '</button></div>';
      } else if (q.kind === 'quiz') {
        body = '<div class="rv-card" tabindex="-1"><div class="rv-qtext">' + it.q + '</div><div class="rv-opts" role="group">' + it.o.map(function (o, i) { return '<button type="button" class="rv-opt" data-i="' + i + '">' + o + '</button>'; }).join('') + '</div><p class="rv-why" hidden></p></div>';
      } else {
        body = '<div class="rv-card" tabindex="-1"><h3 class="rv-extitle">' + it.title + '</h3><div class="rv-qbox"><span class="rv-qlab">' + esc(t('rv_question')) + '</span>' + it.q + '</div><div class="rv-sol" hidden>' +
          (it.steps || []).map(function (s) { return '<div class="rv-step"><h4>' + s[0] + '</h4>' + s[1] + '</div>'; }).join('') + (it.fin ? '<div class="rv-fin">' + it.fin + '</div>' : '') +
          ((it.fields || []).length ? '<ul class="rv-ans">' + it.fields.map(function (f) { return '<li>' + f.label + ': <b>' + esc(f.sel ? (f.sel.filter(function (o) { return o[0] === f.a; })[0] || [f.a, f.a])[1] : f.a) + '</b>' + (f.unit ? ' ' + esc(f.unit) : '') + '</li>'; }).join('') + '</ul>' : '') +
          (it.mi && it.mi.accept ? '<p class="rv-fin">' + esc(it.mi.accept.join(' · ')) + '</p>' : '') +
          '</div></div><div class="rv-act"><button type="button" class="primary rv-show">' + esc(t('rv_solution')) + '</button></div>';
      }
      root.innerHTML = head + body + '<div class="hec-srs rv-rate" hidden><p class="q">' + esc(t('srs_rate')) + '</p><div class="rw">' + rateButtons(q.row, day) + '</div><p class="st" role="status" aria-live="polite"></p></div>' + (link ? '<p class="rv-more">' + link + '</p>' : '');
      var rate = root.querySelector('.rv-rate'), card = root.querySelector('.rv-card');
      card.focus({ preventScroll: true });
      var reveal = function () { var bk = root.querySelector('.rv-back, .rv-sol'); if (bk) bk.hidden = false; var sh = root.querySelector('.rv-show'); if (sh) sh.parentNode.hidden = true; rate.hidden = false; var f1 = rate.querySelector('.hec-rate[data-r="3"]'); if (f1) f1.focus({ preventScroll: true }); };
      var sh = root.querySelector('.rv-show'); if (sh) { sh.addEventListener('click', reveal); setTimeout(function () { sh.focus({ preventScroll: true }); }, 0); }
      if (q.kind === 'quiz') {
        root.querySelector('.rv-opts').addEventListener('click', function (e) {
          var o = e.target.closest('.rv-opt'); if (!o || root.querySelector('.rv-opt.right')) return;
          var i = +o.getAttribute('data-i'), ok = i === it.a;
          [].forEach.call(root.querySelectorAll('.rv-opt'), function (x, j) { x.disabled = true; if (j === it.a) x.classList.add('right'); else if (x === o) x.classList.add('wrong'); });
          var w = root.querySelector('.rv-why'); w.hidden = false; w.className = 'rv-why ' + (ok ? 'right' : 'wrong'); w.innerHTML = '<b>' + esc(ok ? t('rv_right') : t('rv_wrong')) + '</b> ' + it.why;
          rate.hidden = false;
          if (!ok) { [].forEach.call(rate.querySelectorAll('.hec-rate'), function (x) { if (x.getAttribute('data-r') !== '1') x.disabled = true; }); rate.querySelector('.hec-rate[data-r="1"]').focus({ preventScroll: true }); }
          else rate.querySelector('.hec-rate[data-r="3"]').focus({ preventScroll: true });
        });
      }
      rate.addEventListener('click', async function (e) {
        var bt = e.target.closest('.hec-rate'); if (!bt || bt.disabled) return;
        var r = +bt.getAttribute('data-r');
        [].forEach.call(rate.querySelectorAll('.hec-rate'), function (x) { x.disabled = true; });
        try {
          var row = await review(q.course, q.row.card_id, r);
          q.row = row; doneN++;
          if (r === 1 && q.tries < 2) { q.tries++; queue.splice(Math.min(queue.length, 3 + Math.floor(Math.random() * 3)), 0, q); total++; } // seen again later in this session
          next();
        } catch (err) {
          var st = rate.querySelector('.st'); st.className = 'st err'; st.textContent = t('srs_offline');
          [].forEach.call(rate.querySelectorAll('.hec-rate'), function (x) { x.disabled = false; });
        }
      });
      root.onkeydown = function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if ((e.key === ' ' || e.key === 'Enter') && sh && !sh.parentNode.hidden && D.activeElement !== sh) { e.preventDefault(); reveal(); return; }
        if (/^[1-4]$/.test(e.key) && !rate.hidden) { var bb = rate.querySelector('.hec-rate[data-r="' + e.key + '"]'); if (bb && !bb.disabled) { e.preventDefault(); bb.click(); } }
      };
    }
    next();
  }
  function done(root, n, rows, opts, missing) {
    var day = today(), upcoming = (rows || []).filter(function (r) { return r.due > day; }).map(function (r) { return r.due; }).sort()[0];
    root.onkeydown = null;
    root.innerHTML = '<div class="rv-done"><h2>' + esc(n ? t('rv_done_h') : t('rv_empty_h')) + '</h2><p>' + esc(n ? tn('rv_done_p', n) : (opts.deck === 'mistakes' ? t('mk_empty') : t('rv_empty_p'))) + '</p>' +
      (upcoming ? '<p>' + esc(t('rv_next_due', fmtDay(upcoming))) + '</p>' : '') +
      (missing ? '<p class="rv-note">' + esc(t('rv_missing', missing)) + '</p>' : '') +
      '<p><a class="primary rv-home" href="index.html">' + esc(t('rv_back')) + '</a></p></div>';
    var a = root.querySelector('.rv-home'); if (a) a.focus({ preventScroll: true });
  }

  window.HEC_SRS = {
    tn: tn, schedule: schedule, preview: preview, today: today, addDays: addDays, daysBetween: daysBetween, fmtDay: fmtDay,
    loadReviews: loadReviews, review: review, dueCounts: dueCounts, addMistake: addMistake, resolveMistake: resolveMistake,
    loadMistakes: loadMistakes, logStudy: logStudy, bank: bank, outlines: outlines, findItem: findItem, sectionLink: sectionLink,
    secTitle: secTitle, chapterOf: chapterOf, session: session, interleave: interleave, shuffle: shuffle, esc: esc, norm: norm, client: client, uid: uid
  };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', courseHook); else courseHook();
})();
