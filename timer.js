/* HECprep focus timer (timer.js): 25 minutes of work, then a 5-minute break (15 minutes after every fourth session).
   Started from the hub or from a course section, it keeps counting while you move between pages: the end time is
   kept in this browser only (localStorage "hec_timer"). Study minutes and the streak are counted as before.
   window.HEC_TIMER = { start(label), state() } */
(function () {
  'use strict';
  if (window.HEC_TIMER) return;
  var I = window.HEC_I18N || { t: function (k) { return k; } }, D = document, KEY = 'hec_timer', FOCUS = 25, BREAK = 5, LONG = 15;
  function t() { return I.t.apply(null, arguments); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function day() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  // { mode: focus | break, end: ms, left: ms when paused, label, n: sessions finished today, day, over: finished, waiting for a choice }
  function get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return mem; } }
  var mem = null, box = null, iv = 0, ac = null, drawn = '';
  function put(s) { mem = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) {} draw(); }
  function count(s) { return s && s.day === day() ? s.n || 0 : 0; }
  function audio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
  function beep() { try { if (!ac || ac.state !== 'running') return; [0, .28].forEach(function (at) { var o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(.0001, ac.currentTime + at); g.gain.exponentialRampToValueAtTime(.15, ac.currentTime + at + .02); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + at + .24); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + at); o.stop(ac.currentTime + at + .26); }); } catch (e) {} }
  function start(label) { audio(); var s = get(); put({ mode: 'focus', end: Date.now() + FOCUS * 60000, label: String(label || '').slice(0, 120), n: count(s), day: day() }); say(t('ft_started', FOCUS)); }
  function pause(s) { var m = s.n && s.n % 4 === 0 ? LONG : BREAK; audio(); put({ mode: 'break', end: Date.now() + m * 60000, label: s.label, n: count(s), day: day() }); say(t('ft_break_started', m)); }
  function css() {
    if (D.getElementById('hec-timer-css')) return; var x = D.createElement('style'); x.id = 'hec-timer-css';
    x.textContent = '#hec-timer{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:60;max-width:min(340px,calc(100vw - 24px));display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;box-sizing:border-box;padding:8px 10px 8px 14px;border:1px solid var(--line);border-radius:16px;background:var(--card);color:var(--fg);font:600 14.5px/1.35 var(--sans);box-shadow:0 8px 24px rgba(0,0,0,.22)}' +
      '#hec-timer .c{font:700 20px/1.1 var(--sans);font-variant-numeric:tabular-nums;color:var(--acc)}#hec-timer .l{flex:1 1 90px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg2);font-size:13.5px}#hec-timer.over .l{flex-basis:100%;white-space:normal;color:var(--fg);font-size:14.5px}' +
      '#hec-timer button{border:1px solid var(--line);background:var(--bg);color:var(--fg);border-radius:9px;min-height:34px;padding:4px 10px;font:600 13.5px var(--sans);cursor:pointer}#hec-timer button:hover{border-color:var(--acc)}#hec-timer button.p{background:var(--acc);border-color:var(--acc);color:var(--onacc,var(--bg))}#hec-timer button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}' +
      '#hec-timer .v{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap}@media print{#hec-timer{display:none}}';
    (D.head || D.documentElement).appendChild(x);
  }
  function say(m) { var v = box && box.querySelector('.v'); if (v) v.textContent = m; }
  function clock(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function draw() {
    var s = get();
    if (!s || !s.mode) { if (box) box.remove(); box = null; clearInterval(iv); iv = 0; drawn = ''; return; }
    if (!s.over && s.left == null && s.end <= Date.now()) { // finished, on this page or while no page was open
      if (Date.now() - s.end > 3 * 3600000) { put(null); return; } // long ago: forget it
      if (s.mode === 'focus') { s.n = count(s) + 1; s.day = day(); }
      s.over = 1; mem = s; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} beep();
      setTimeout(function () { say(t(s.mode === 'focus' ? 'ft_done' : 'ft_break_done')); }, 60);
    }
    css();
    if (!box) { box = D.createElement('div'); box.id = 'hec-timer'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', t('ft_title')); box.innerHTML = '<div class="i" style="display:contents"></div><span class="v" role="status" aria-live="polite"></span>'; D.body.appendChild(box); box.addEventListener('click', press); drawn = ''; }
    if (!iv) iv = setInterval(draw, 1000);
    var k = [s.mode, s.over, s.left != null, s.label, s.n].join('|');
    if (k !== drawn) { // the buttons are rebuilt only when the state changes, so keyboard focus stays
      var had = box.contains(D.activeElement); drawn = k; box.className = s.over ? 'over' : '';
      box.querySelector('.i').innerHTML = s.over
        ? '<span class="l">' + esc(t(s.mode === 'focus' ? 'ft_done' : 'ft_break_done')) + (s.mode === 'focus' ? ' ' + esc(t(s.n === 1 ? 'ft_count_1' : 'ft_count', s.n)) : '') + '</span>' + (s.mode === 'focus' ? '<button type="button" class="p" data-a="break">' + esc(t('ft_break', s.n % 4 === 0 ? LONG : BREAK)) + '</button>' : '') + '<button type="button"' + (s.mode === 'break' ? ' class="p"' : '') + ' data-a="again">' + esc(t('ft_again', FOCUS)) + '</button><button type="button" data-a="stop">' + esc(t('ft_close')) + '</button>'
        : '<span class="c" role="timer"></span><span class="l" title="' + esc(s.label || '') + '">' + esc(s.mode === 'break' ? t('ft_onbreak') : s.label || t('ft_focus')) + '</span><button type="button" data-a="pause">' + esc(t(s.left != null ? 'ft_resume' : 'ft_pause')) + '</button><button type="button" data-a="stop">' + esc(t('ft_stop')) + '</button>';
      if (had) { var b = box.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
    }
    var c = box.querySelector('.c'); if (c) c.textContent = clock(s.left != null ? s.left : s.end - Date.now());
  }
  function press(e) {
    var b = e.target.closest('button'), s = get(); if (!b || !s) return; var a = b.getAttribute('data-a');
    if (a === 'stop') put(null);
    if (a === 'again') start(s.label);
    if (a === 'break') pause(s);
    if (a === 'pause') { audio(); if (s.left != null) { s.end = Date.now() + s.left; delete s.left; } else s.left = Math.max(1000, s.end - Date.now()); put(s); }
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) draw(); });
  window.HEC_TIMER = { start: start, state: get };
  if (D.body) draw(); else D.addEventListener('DOMContentLoaded', draw);
})();
