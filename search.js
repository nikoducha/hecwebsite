/* HECprep search on the hub (search.js): one box for the chapters and sections of all courses.
   It looks in the titles, in English and in French at once, and ignores accents and capitals.
   "/" puts the cursor in the box; the arrow keys move through the results; Escape clears.
   window.HEC_SEARCH = { init() } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, esc = S.esc, D = document, idx = null, lang = null, busy = null, all = false, MAX = 10;
  function norm(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/œ/g, 'oe').replace(/\s+/g, ' ').trim(); }
  async function build() {
    if (idx && lang === I.lang) return idx; var L = I.lang, other = L === 'fr' ? 'en' : 'fr';
    var r = await Promise.all([S.outlines(L), S.outlines(other).catch(function () { return { courses: {} }; })]), out = [];
    Object.keys(r[0].courses).forEach(function (c) {
      var o2 = {}; (r[1].courses[c] || []).forEach(function (ch) { o2[ch.id] = ch.title; ch.secs.forEach(function (s) { o2[ch.id + '|' + s[0]] = s[1]; }); });
      var cn = t('n:' + c);
      r[0].courses[c].forEach(function (ch) {
        out.push({ c: c, cn: cn, ch: ch.id, title: ch.title, a: norm(ch.title), b: norm(ch.title + ' ' + (o2[ch.id] || '') + ' ' + cn), chapter: 1 });
        ch.secs.forEach(function (s) { var x = o2[ch.id + '|' + s[0]] || ''; out.push({ c: c, cn: cn, ch: ch.id, sec: s[0], title: s[1], cht: ch.title, a: norm(s[1] + ' ' + x), b: norm(s[1] + ' ' + x + ' ' + ch.title + ' ' + (o2[ch.id] || '') + ' ' + cn) }); });
      });
    });
    idx = out; lang = L; return out;
  }
  function find(q) {
    var w = norm(q).split(' ').filter(Boolean), nq = w.join(' '), r = [];
    idx.forEach(function (x, i) {
      if (!w.every(function (y) { return x.b.indexOf(y) >= 0; })) return;
      var s = 0; w.forEach(function (y) { var p = x.a.indexOf(y); if (p >= 0) s += p === 0 || x.a.charAt(p - 1) === ' ' ? 3 : 1; }); // words in the title itself, best at the start of a word
      if (x.a.indexOf(nq) === 0) s += 3; else if (x.a.indexOf(nq) > 0) s += 1; if (x.chapter && s) s += .5;
      r.push({ x: x, s: s, i: i });
    });
    return r.sort(function (a, b) { return b.s - a.s || a.i - b.i; }).map(function (y) { return y.x; });
  }
  function init() {
    var inp = D.getElementById('hs-q'), box = D.getElementById('hs-res'), st = D.getElementById('hs-st'); if (!inp || inp.__on) return; inp.__on = 1;
    function draw() {
      var q = inp.value.trim(); if (q.length < 2) { box.innerHTML = ''; box.hidden = true; st.textContent = ''; return; }
      if (!idx || lang !== I.lang) { st.textContent = t('rv_loading'); if (!busy) busy = build().then(function () { busy = null; draw(); }, function () { busy = null; st.textContent = t('hs_fail'); }); return; }
      var r = find(q), n = r.length, show = all ? r.slice(0, 100) : r.slice(0, MAX);
      st.textContent = n ? S.tn('hs_n', n) : t('hs_0', q); box.hidden = !n;
      box.innerHTML = show.map(function (x) { return '<li><a href="' + esc(S.sectionLink(x.c, x.ch, x.sec)) + '"><b>' + esc(x.title) + '</b><small>' + esc(x.cn) + ' · ' + esc(x.chapter ? t('hs_chapter') : x.cht) + '</small></a></li>'; }).join('') + (n > show.length && !all ? '<li><button type="button" class="ghost sm" id="hs-more">' + esc(t('hs_more', n - show.length)) + '</button></li>' : '');
      var m = D.getElementById('hs-more'); if (m) m.addEventListener('click', function () { all = true; draw(); var a = box.querySelectorAll('a')[MAX]; if (a) a.focus(); });
    }
    inp.addEventListener('focus', function () { build().catch(function () {}); });
    inp.addEventListener('input', function () { all = false; draw(); });
    inp.form.addEventListener('submit', function (e) { e.preventDefault(); var a = box.querySelector('a'); if (a && inp.value.trim().length > 1) a.click(); });
    inp.form.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { inp.value = ''; draw(); inp.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      var l = [].slice.call(box.querySelectorAll('a,button')), i = l.indexOf(D.activeElement); if (!l.length) return; e.preventDefault();
      if (e.key === 'ArrowDown') (l[i + 1] || l[l.length - 1]).focus(); else if (i <= 0) inp.focus(); else l[i - 1].focus();
    });
    D.addEventListener('keydown', function (e) { if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return; var a = D.activeElement; if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable) || inp.offsetParent === null || D.querySelector('dialog[open]')) return; e.preventDefault(); inp.focus(); });
    window.addEventListener('hec-lang', draw);
  }
  window.HEC_SEARCH = { init: init, find: find, build: build };
})();
