/* HECprep friends page (friends.js), used by friends.html: XP and level, friends board, weekly top 5.
   Opt-in: before joining, nobody sees anything. Everything comes from the database function social_state()
   (migration 0015), which returns nicknames, colours, XP and streaks only.
   An invitation link (friends.html?add=CODE) only fills in the code: the student presses "Add" themselves.
   window.HEC_FRIENDS = { init(sb, user) } */
(function () {
  'use strict';
  var I = window.HEC_I18N, t = I.t, S = window.HEC_SRS, esc = S.esc, tn = S.tn, D = document, COL = ['green', 'blue', 'gold', 'violet', 'teal', 'red'], INV = 'hec_friend';
  var sb = null, st = null, wk = 'this', edit = false, joining = false, busy = false, msg = '', invite = '';
  function $(id) { return D.getElementById(id); }
  function num(n) { return Number(n || 0).toLocaleString(I.lang === 'fr' ? 'fr-CH' : 'en-GB'); }
  function xp(n) { return t('fd_xp', num(n)); }
  function kls(c) { return 'k-' + (COL.indexOf(c) < 0 ? 'green' : c); }
  function two(n) { n = String(n || '').trim(); return n ? n.charAt(0).toUpperCase() + n.charAt(1).toLowerCase() : '?'; }
  function av(n, c) { return '<span class="av ' + kls(c) + '" aria-hidden="true">' + esc(two(n)) + '</span>'; }
  // level n starts at 50·n·(n-1) XP: 0, 100, 300, 600, 1000… The same rule is in planner.js (card on the hub).
  function level(x) { return Math.floor((1 + Math.sqrt(1 + x / 12.5)) / 2); }
  function start(n) { return 50 * n * (n - 1); }
  function code(c) { return c.slice(0, 4) + '-' + c.slice(4); }
  function nth(n) { return t(n === 1 ? 'fd_ord1' : I.lang === 'fr' ? 'fd_ordn' : 'fd_ord' + (n % 100 > 10 && n % 100 < 14 ? 'n' : { 1: '1x', 2: '2x', 3: '3x' }[n % 10] || 'n'), n); }
  async function rpc(f, a) { var r = await sb.rpc(f, a); if (r.error) throw r.error; return r.data; }
  async function load() { st = await rpc('social_state'); render(); }

  /* ---------- drawing ---------- */
  function render() {
    var f = D.activeElement && D.activeElement.getAttribute('data-f'), typed = $('fd-code') ? $('fd-code').value : null;
    if (!st.joined || joining) { drawJoin(); return; }
    $('fd').innerHTML = '<div class="fd-stack">' + me() + '<div class="fd-cols">' + board() + '<div class="fd-stack">' + top5() + add() + '</div></div>' + rules() + settings() + '</div>';
    if (typed) $('fd-code').value = typed; else if (invite) $('fd-code').value = code(invite);
    if (f) { var e = D.querySelector('[data-f="' + f + '"]'); if (e) e.focus({ preventScroll: true }); }
  }
  function me() {
    var x = st.xp, l = level(x.total), a = start(l), b = start(l + 1);
    return '<section class="fd-me" aria-label="' + esc(t('fd_level', l)) + '"><div class="fd-lv">' + av(st.me.nickname, st.me.colour) + '<div><h1 id="fd-name" tabindex="-1">' + esc(st.me.nickname) + '</h1><strong>' + esc(t('fd_level', l)) + '</strong>' +
      '<span class="fdbar" aria-hidden="true"><b style="width:' + 100 * (x.total - a) / (b - a) + '%"></b></span><span>' + esc(t('fd_next', num(x.total), num(b - x.total), l + 1)) + '</span></div></div>' +
      '<dl class="fd-num"><div><dt>' + esc(t('fd_week')) + '</dt><dd>' + num(x.week) + '</dd></div><div><dt>' + esc(t('fd_today')) + '</dt><dd>' + num(x.today) + '</dd></div><div><dt>' + esc(t('fd_streak')) + '</dt><dd>' + esc(tn('fd_days', x.streak)) + '</dd></div></dl></section>';
  }
  function board() {
    var k = wk === 'this' ? 'week' : 'last', l = st.friends.map(function (f) { return Object.assign({}, f); }).concat([{ me: true, nickname: st.me.nickname, colour: st.me.colour, total: st.xp.total, week: st.xp.week, last: st.xp.last, streak: st.xp.streak }])
      .sort(function (a, b) { return b[k] - a[k] || (a.me ? -1 : b.me ? 1 : 0); }), max = Math.max(1, l[0][k]), i = l.findIndex(function (x) { return x.me; }), left = st.days_left - 1, h, note;
    // equal XP, equal place
    l.forEach(function (x, j) { x.place = j && l[j - 1][k] === x[k] ? l[j - 1].place : j + 1; });
    h = '<section class="fd-box" aria-labelledby="fd-bh"><div class="fd-h"><h2 id="fd-bh">' + esc(t('fd_friends')) + '</h2><div class="fd-seg" role="group" aria-label="' + esc(t('fd_weeks')) + '"><button type="button" data-f="w1" data-wk="this" aria-pressed="' + (wk === 'this') + '">' + esc(t('fd_this')) + '</button><button type="button" data-f="w2" data-wk="last" aria-pressed="' + (wk === 'last') + '">' + esc(t('fd_last')) + '</button></div></div>';
    if (l.length < 2) return h + '<div class="fd-empty"><p>' + esc(t('fd_none')) + '</p><button type="button" class="primary" data-copy data-f="copy1">' + esc(t('fd_copy')) + '</button></div></section>';
    if (wk === 'last') note = !l[0][k] ? t('fd_nolast') : t('fd_was', nth(l[i].place), l.length);
    else note = (!l[0][k] ? t('fd_fresh') : l[i].place === 1 ? t('fd_first') : t('fd_pass', num(l[i - 1][k] - l[i][k] + 1), l[i - 1].nickname)) + ' ' + (left ? tn('fd_left', left) : t('fd_lastday'));
    h += '<p class="fd-dim" style="margin:0">' + esc(note) + '</p><ol class="fd-rank">';
    l.forEach(function (x) {
      h += '<li class="' + kls(x.colour) + (x.me ? ' me' : '') + '"><span class="n">' + x.place + '</span>' + av(x.nickname, x.colour) + '<span class="w"><span class="l"><b>' + esc(x.me ? t('fd_you', x.nickname) : x.nickname) + '</b><span>' + esc(xp(x[k])) + '</span></span><span class="fdbar" aria-hidden="true"><b style="width:' + 100 * x[k] / max + '%"></b></span>' +
        '<small>' + esc([t('fd_level', level(x.total)), t('fd_total', num(x.total)), x.streak ? tn('fd_str', x.streak) : t('fd_nostr')].join(' · ')) + '</small></span>' + (edit && !x.me ? '<button type="button" class="fd-btn" data-rm="' + x.id + '" aria-label="' + esc(t('fd_rm_n', x.nickname)) + '">' + esc(t('fd_rm')) + '</button>' : '') + '</li>';
    });
    return h + '</ol></section>';
  }
  function top5() {
    var l = st.top[wk], p = st.place[wk], h = '<section class="fd-box" aria-labelledby="fd-th"><div class="fd-h" style="align-items:baseline"><h2 id="fd-th">' + esc(t('fd_top')) + '</h2><span class="fd-dim">' + esc(t(wk === 'this' ? 'fd_topthis' : 'fd_toplast')) + '</span></div>';
    if (l.length) h += '<ol class="fd-top">' + l.map(function (x, i) { return '<li' + (x.me ? ' class="me"' : '') + '><span class="medal m' + (i + 1) + '">' + (i + 1) + '</span><b>' + esc(x.me ? t('fd_you', x.nickname) : x.nickname) + '</b><span>' + esc(xp(x.xp)) + '</span></li>'; }).join('') + '</ol>';
    else h += '<p style="margin:6px 0 0">' + esc(t(wk === 'this' ? 'fd_top0' : 'fd_nolast')) + '</p>';
    if (p && l.length) h += '<p style="margin:12px 0 0">' + esc(t(wk === 'this' ? 'fd_place' : 'fd_wasplace', nth(p[0]), p[1])) + ' <span class="fd-dim">' + esc(t('fd_onlyyou')) + '</span></p>';
    return h + '</section>';
  }
  function add() {
    var h = '<section class="fd-box" aria-labelledby="fd-ah"><h2 id="fd-ah" tabindex="-1">' + esc(t('fd_add')) + '</h2>';
    st.requests.forEach(function (r) { h += '<div class="fd-req">' + av(r.nickname, r.colour) + '<span><b>' + esc(r.nickname) + '</b><br><span class="fd-dim">' + esc(t('fd_wants')) + '</span></span><div><button type="button" class="fd-btn" data-no="' + r.id + '" aria-label="' + esc(t('fd_no_n', r.nickname)) + '">' + esc(t('fd_no')) + '</button><button type="button" class="primary" data-yes="' + r.id + '" aria-label="' + esc(t('fd_yes_n', r.nickname)) + '">' + esc(t('fd_yes')) + '</button></div></div>'; });
    h += '<div class="fd-code"><span><small>' + esc(t('fd_mycode')) + '</small><b>' + esc(code(st.me.code)) + '</b></span><button type="button" class="fd-btn" data-copy data-f="copy2">' + esc(t('fd_copy')) + '</button></div>' +
      '<form class="fd-addf" id="fd-addf"><label>' + esc(t('fd_theircode')) + '<input type="text" id="fd-code" data-f="code" maxlength="12" placeholder="XXXX-XXX" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="fd-msg"></label><button type="submit" class="primary" data-f="addb">' + esc(t('cl_add')) + '</button></form><p id="fd-msg" class="fd-dim" role="status">' + esc(msg || (invite ? t('fd_invited') : '')) + '</p>';
    if (st.sent.length) h += '<p class="fd-dim" style="margin:6px 0 0">' + esc(t('fd_waiting', st.sent.join(', '))) + '</p>';
    return h + '</section>';
  }
  function rules() { return '<section class="fd-box" aria-labelledby="fd-rh"><h2 id="fd-rh">' + esc(t('fd_how')) + '</h2><dl class="fd-rules">' + [[1, 'fd_r_min'], [10, 'fd_r_got'], [1, 'fd_r_card'], [20, 'fd_r_exam']].map(function (r) { return '<div><dt>' + esc(xp(r[0])) + '</dt><dd>' + esc(t(r[1])) + '</dd></div>'; }).join('') + '</dl><p class="fd-dim" style="margin:14px 0 0">' + esc(t('fd_cap')) + '</p></section>'; }
  function settings() {
    return '<section class="fd-set" aria-label="' + esc(t('fd_set')) + '"><label class="fd-check"><input type="checkbox" id="fd-pub" data-f="pub"' + (st.me.show_top ? ' checked' : '') + '><span>' + esc(t('fd_pub')) + '</span></label><span>' +
      (st.friends.length ? '<button type="button" class="fd-btn" data-edit data-f="edit" aria-pressed="' + edit + '">' + esc(t(edit ? 'fd_done' : 'fd_rmf')) + '</button>' : '') + '<button type="button" class="fd-btn" data-change data-f="change">' + esc(t('fd_change')) + '</button><button type="button" class="fd-btn" data-leave data-f="leave">' + esc(t('fd_leave')) + '</button></span></section>';
  }
  function drawJoin() {
    var m = st.me || { nickname: '', colour: COL[Math.floor(Math.random() * COL.length)], show_top: false }, c = !!st.joined;
    $('fd').innerHTML = '<div class="fd-join"><h1 id="fd-name" tabindex="-1">' + esc(t(c ? 'fd_change' : 'fd_join_h')) + '</h1>' + (c ? '' : '<p>' + esc(t('fd_join_p')) + '</p>') + (invite && !c ? '<p class="fd-inv">' + esc(t('fd_join_inv')) + '</p>' : '') +
      '<form class="fd-box" id="fd-jf" novalidate><div class="fd-nick"><span id="fd-av">' + av(m.nickname, m.colour) + '</span><label>' + esc(t('fd_nick')) + '<input type="text" id="fd-nick" maxlength="20" autocomplete="off" spellcheck="false" placeholder="' + esc(t('fd_nick_ph')) + '" aria-describedby="fd-jm" value="' + esc(m.nickname) + '"></label></div>' +
      '<fieldset class="fd-cols6"><legend class="hec-sr">' + esc(t('fd_colour')) + '</legend>' + COL.map(function (x) { return '<label class="' + kls(x) + '"><input type="radio" name="fd-col" value="' + x + '" aria-label="' + esc(t('fd_c_' + x)) + '"' + (x === m.colour ? ' checked' : '') + '></label>'; }).join('') + '</fieldset>' +
      '<div class="fd-see"><div><h2>' + esc(t('fd_see')) + '</h2><p>' + esc(t('fd_see_p')) + '</p></div><div><h2>' + esc(t('fd_hide')) + '</h2><p>' + esc(t('fd_hide_p')) + '</p></div></div>' +
      '<label class="fd-check"><input type="checkbox" id="fd-jpub"' + (m.show_top ? ' checked' : '') + '><span><b>' + esc(t('fd_pub')) + '</b><small>' + esc(t('fd_pub_p')) + '</small></span></label>' +
      '<div class="msg" id="fd-jm" role="alert" hidden></div><div class="row">' + (c ? '<button type="button" class="fd-btn" data-back>' + esc(t('ps_cancel')) + '</button>' : '') + '<button type="submit" class="primary">' + esc(t(c ? 'fd_save' : 'fd_join')) + '</button></div></form></div>';
  }

  /* ---------- actions ---------- */
  function say(m) { msg = m; if ($('fd-msg')) $('fd-msg').textContent = m; }
  function fail(e) { console.warn('friends:', e && e.message || e); var m = $('fd-err'); m.textContent = t('save_fail'); m.hidden = false; clearTimeout(fail.t); fail.t = setTimeout(function () { m.hidden = true; }, 6000); }
  async function act(fn, focus) { if (busy) return; busy = true; try { await fn(); await load(); if (focus && $(focus)) $(focus).focus({ preventScroll: true }); } catch (e) { fail(e); if (st) render(); } busy = false; }
  function ask(text, yes) { // yes / no question before leaving or removing
    var d = $('fd-dlg'); $('fd-dt').textContent = text; $('fd-dy').textContent = yes; d.returnValue = ''; d.showModal();
    return new Promise(function (ok) { d.addEventListener('close', function () { ok(d.returnValue === 'yes'); }, { once: true }); });
  }
  function drop() { invite = ''; try { localStorage.removeItem(INV); } catch (e) {} }
  async function copy(b) {
    var u = location.origin + location.pathname.replace(/[^/]*$/, '') + 'friends.html?add=' + st.me.code, ok = true;
    try { await navigator.clipboard.writeText(u); } catch (e) { ok = false; }
    if (!ok) { say(u); return; } // no access to the clipboard: show the link so it can be copied by hand
    b.textContent = t('fd_copied'); say(t('fd_copied')); setTimeout(function () { b.textContent = t('fd_copy'); if (msg === t('fd_copied')) say(''); }, 2500);
  }
  async function onClick(e) {
    var b = e.target.closest('button'); if (!b) return; var a = function (k) { return b.getAttribute('data-' + k); }, has = function (k) { return b.hasAttribute('data-' + k); };
    if (has('wk')) { wk = a('wk'); render(); }
    else if (has('copy')) copy(b);
    else if (has('edit')) { edit = !edit; render(); }
    else if (has('change')) { joining = true; render(); $('fd-name').focus(); }
    else if (has('back')) { joining = false; render(); $('fd-name').focus(); }
    else if (has('yes') || has('no')) act(async function () { var y = has('yes'); await rpc('social_answer', { p_id: a('yes') || a('no'), p_accept: y }); msg = t(y ? 'fd_now' : 'fd_declined'); }, 'fd-ah');
    else if (has('rm')) { var f = st.friends.filter(function (x) { return x.id === a('rm'); })[0]; if (await ask(t('fd_rm_q', f.nickname), t('fd_rm'))) act(async function () { await rpc('social_remove', { p_id: f.id }); if (st.friends.length < 2) edit = false; }, 'fd-name'); }
    else if (has('leave')) { if (await ask(t('fd_leave_q'), t('fd_leave'))) act(async function () { await rpc('social_leave'); edit = false; msg = ''; }, 'fd-name'); }
  }
  async function onSubmit(e) {
    e.preventDefault();
    if (e.target.id === 'fd-addf') {
      var c = $('fd-code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 7) { say(t('fd_a_format')); $('fd-code').focus(); return; }
      act(async function () { var r = await rpc('social_add', { p_code: c }); msg = t('fd_a_' + r); if (r !== 'unknown') { $('fd-code').value = ''; drop(); } });
    } else if (e.target.id === 'fd-jf' && !busy) {
      var n = $('fd-nick').value.trim(), m = $('fd-jm'), was = st.joined; m.hidden = true; busy = true;
      try {
        var r = n.length < 2 ? 'format' : await rpc('social_join', { p_nickname: n, p_colour: D.querySelector('[name=fd-col]:checked').value, p_show_top: $('fd-jpub').checked });
        if (r === 'ok') { joining = false; msg = ''; await load(); if (!was) scrollTo(0, 0); $(invite ? 'fd-code' : 'fd-name').focus(); } else { m.textContent = t('fd_n_' + r); m.hidden = false; $('fd-nick').focus(); }
      } catch (er) { console.warn('friends:', er && er.message || er); m.textContent = t('save_fail'); m.hidden = false; }
      busy = false;
    }
  }
  function onChange(e) {
    if (e.target.id === 'fd-pub') { var v = e.target.checked; act(function () { return rpc('social_join', { p_nickname: st.me.nickname, p_colour: st.me.colour, p_show_top: v }); }); }
    if (e.target.name === 'fd-col') face();
  }
  function face() { $('fd-av').innerHTML = av($('fd-nick').value, D.querySelector('[name=fd-col]:checked').value); }
  async function init(client, user) {
    sb = client; var C = window.HEC_CONFIG || {};
    // other students can see something here, so the current terms and privacy text come first (accepted on the hub)
    if (C.TERMS_VERSION) { var a = await sb.from('agreements').select('version').eq('user_id', user.id).eq('doc', 'terms').order('version', { ascending: false }).limit(1); if (!a.error && !(a.data && a.data[0] && String(a.data[0].version) >= C.TERMS_VERSION)) { location.replace('index.html'); return; } }
    try { invite = (localStorage.getItem(INV) || '').replace(/[^A-Z0-9]/g, '').slice(0, 7); } catch (e) {}
    var box = $('fd'); box.addEventListener('click', onClick); box.addEventListener('submit', onSubmit); box.addEventListener('change', onChange); box.addEventListener('input', function (e) { if (e.target.id === 'fd-nick') face(); });
    await load(); if (st.joined && invite === st.me.code) { drop(); render(); }
    if (location.search) history.replaceState(null, '', location.pathname);
    var last = Date.now(); window.addEventListener('focus', function () { if (Date.now() - last < 15000 || busy || joining || !st.joined || $('fd-dlg').open) return; last = Date.now(); load().catch(function () {}); });
  }
  window.HEC_FRIENDS = { init: init };
})();
