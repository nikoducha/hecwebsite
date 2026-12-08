/* Start-up shared by the signed-in tool pages (review.html, exam.html, share.html):
   theme button, language switch, the Supabase client (window.HEC_SB) and the sign-in check.
   window.HEC_BOOT: Promise of { sb, session, user } (sends the visitor to the sign-in page when signed out). */
(function () {
  'use strict';
  var I = window.HEC_I18N, CFG = window.HEC_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  if (I) {
    var slot = $('langslot'); if (slot) slot.appendChild(I.switcher());
    I.apply();
  }
  var tb = $('themebtn');
  if (tb) tb.addEventListener('click', function () {
    var r = document.documentElement, cur = r.getAttribute('data-theme');
    var dark = cur ? cur === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    var v = dark ? 'light' : 'dark'; r.setAttribute('data-theme', v);
    try { localStorage.setItem('hec_theme', v); } catch (e) {}
  });
  window.HEC_BOOT = (async function () {
    if (!window.supabase || !CFG.SUPABASE_URL) throw new Error('no backend');
    var sb = window.HEC_SB || (window.HEC_SB = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY));
    var s = (await sb.auth.getSession()).data.session;
    if (!s) { location.replace('index.html'); return new Promise(function () {}); }
    var u = s.user;
    return { sb: sb, session: s, user: { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.full_name) || String(u.email || '').split('@')[0] } };
  })();
})();
