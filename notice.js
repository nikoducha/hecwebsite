/* One-time note at the bottom of the page about what the site keeps in the browser (details on cookies.html).
   Shown once per browser: "OK" saves hec_notice in localStorage. Needs i18n.js loaded first.
   Uses the page's own colour variables, so it follows light and dark mode. */
(function () {
  var KEY = 'hec_notice';
  try { if (localStorage.getItem(KEY)) return; } catch (e) { return; }
  if (/\/cookies\.html$/.test(location.pathname)) return; // already the details page
  var I = window.HEC_I18N;
  if (!I) return;

  function start() {
    var st = document.createElement('style');
    st.textContent =
      '.hec-notice{position:fixed;z-index:60;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom,0px));max-width:640px;margin:0 auto;' +
      'display:flex;align-items:center;gap:12px 16px;padding:12px 12px 12px 16px;border:1px solid var(--line,#d8d2bb);border-radius:14px;' +
      'background:var(--card,#fbf9f1);color:var(--fg2,#41503f);box-shadow:0 10px 30px -12px rgba(0,0,0,.35);font:14.5px/1.45 var(--sans,system-ui,sans-serif)}' +
      '.hec-notice p{margin:0;flex:1;min-width:0}' +
      '.hec-notice a{color:var(--acc,#2d6a43);font-weight:700;text-underline-offset:2px;white-space:nowrap}' +
      '.hec-notice button{flex:none;border:0;border-radius:10px;padding:9px 18px;background:var(--acc,#2d6a43);color:var(--onacc,#f3efe2);font:700 15px var(--sans,system-ui,sans-serif);cursor:pointer}' +
      '.hec-notice button:focus-visible,.hec-notice a:focus-visible{outline:2px solid var(--acc,#2d6a43);outline-offset:2px}' +
      '@media print{.hec-notice{display:none}}';
    document.head.appendChild(st);

    var box = document.createElement('div');
    box.className = 'hec-notice';
    box.setAttribute('role', 'region');
    box.setAttribute('data-i18n-label', 'n_label');
    box.innerHTML = '<p><span data-i18n="n_text"></span> <a href="cookies.html" data-i18n="n_more"></a></p><button type="button" data-i18n="n_ok"></button>';
    box.setAttribute('aria-label', I.t('n_label'));
    box.querySelector('[data-i18n="n_text"]').textContent = I.t('n_text');
    box.querySelector('a').textContent = I.t('n_more');
    var ok = box.querySelector('button');
    ok.textContent = I.t('n_ok');
    document.body.appendChild(box);

    /* keep the end of the page readable above the notice */
    var pad = document.body.style.paddingBottom;
    function room() { document.body.style.paddingBottom = (box.offsetHeight + 24) + 'px'; }
    room();
    addEventListener('resize', room);

    ok.addEventListener('click', function () {
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      removeEventListener('resize', room);
      document.body.style.paddingBottom = pad;
      box.remove();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
