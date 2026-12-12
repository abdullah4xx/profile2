/* ============================================================
   Chalk study — the eraser switch
   One button, one wipe: an eraser drags down the board, the
   English goes with it, and the Arabic is what is left behind.
   ============================================================ */

(function () {
  'use strict';

  var root = document.documentElement;
  var stage = document.querySelector('.stage');
  var btn = document.getElementById('langToggle');
  if (!btn || !stage) return;

  var swaps = Array.prototype.slice.call(document.querySelectorAll('[data-en][data-ar]'));
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var current = 'en';
  var busy = false;

  function paint(lang) {
    current = lang;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('lang-ar', lang === 'ar');
    btn.setAttribute('aria-pressed', lang === 'ar' ? 'true' : 'false');
    swaps.forEach(function (el) {
      el.textContent = lang === 'ar' ? el.getAttribute('data-ar') : el.getAttribute('data-en');
    });
    var nav = btn.closest('nav');
    if (nav) nav.setAttribute('aria-label', lang === 'ar' ? 'روابط' : 'Links');
  }

  function flip() {
    paint(current === 'en' ? 'ar' : 'en');
  }

  btn.addEventListener('click', function () {
    if (busy) return;
    if (reduced.matches) { flip(); return; }

    busy = true;
    document.body.classList.add('is-erasing');

    // the eraser passes the headline, the new language takes its place
    window.setTimeout(flip, 300);
    window.setTimeout(function () {
      document.body.classList.remove('is-erasing');
      busy = false;
    }, 880);
  });
})();
