/* HECprep display settings (display.js): text size (3 steps) and a reading font (Atkinson Hyperlegible).
   Remembered per device (localStorage hec_textsize = 1|2|3, hec_readfont = 1). Loaded at the top of every
   page, and injected into the course pages by course.html, so the courses follow the same settings.
   window.HEC_DISPLAY = { get(), set({size, read}) } */
(function () {
  'use strict';
  // course.html writes the course over its own page (same window): then only mount on the new document
  if (window.HEC_DISPLAY) { window.HEC_DISPLAY.mount(); return; }
  var ZOOM = { 1: 1, 2: 1.125, 3: 1.25 };
  function read() {
    var s = 1, f = false;
    try { s = +localStorage.getItem('hec_textsize') || 1; f = localStorage.getItem('hec_readfont') === '1'; } catch (e) {}
    if (!ZOOM[s]) s = 1;
    return { size: s, read: f };
  }
  function apply(o) {
    var R = document.documentElement;
    R.classList.remove('hec-ts2', 'hec-ts3');
    if (o.size > 1) R.classList.add('hec-ts' + o.size);
    R.classList.toggle('hec-read', !!o.read);
  }
  function mount() {
  var R = document.documentElement;
  if (document.getElementById('hec-display-css')) { apply(read()); return; }
  var css = document.createElement('style');
  css.id = 'hec-display-css';
  // Text size: the whole page is scaled (pages size their text in px), so layouts stay in proportion.
  // Reading font: the body and heading fonts become Atkinson Hyperlegible (self-hosted in vendor/fonts, declared in
  // vendor/fonts.css); formulas (--math) and code (--mono) keep theirs.
  css.textContent =
    ':root.hec-ts2 body{zoom:1.125}:root.hec-ts3 body{zoom:1.25}' +
    ':root.hec-read{--sans:"Atkinson Hyperlegible",Verdana,"Segoe UI",sans-serif;--serif:"Atkinson Hyperlegible",Verdana,"Segoe UI",sans-serif;--read:"Atkinson Hyperlegible",Verdana,"Segoe UI",sans-serif}' +
    ':root.hec-read body{font-family:"Atkinson Hyperlegible",Verdana,"Segoe UI",sans-serif;letter-spacing:.005em}';
  (document.head || R).appendChild(css);
  // the course pages and the hub already link vendor/fonts.css; any other page gets it here
  if (!document.querySelector('link[href*="fonts.css"],link[href*="fonts.googleapis.com/css2"]')) {
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'vendor/fonts.css'; (document.head || R).appendChild(l);
  }
  apply(read());
  }
  mount();
  window.HEC_DISPLAY = {
    mount: mount,
    get: read,
    set: function (o) {
      var cur = read();
      if (o.size != null && ZOOM[o.size]) cur.size = +o.size;
      if (o.read != null) cur.read = !!o.read;
      try { localStorage.setItem('hec_textsize', String(cur.size)); localStorage.setItem('hec_readfont', cur.read ? '1' : '0'); } catch (e) {}
      apply(cur);
      return cur;
    }
  };
  // another tab changed it
  addEventListener('storage', function (e) { if (e.key === 'hec_textsize' || e.key === 'hec_readfont') apply(read()); });
})();
