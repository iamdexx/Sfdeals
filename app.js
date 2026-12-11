// SF Deals progressive enhancements (phase 1). Loaded after the app script.
// Adds accessibility hooks and the update prompt without changing app logic.
(function () {
  var main = document.getElementById('main'), nav = document.querySelector('nav');
  if (nav) nav.setAttribute('aria-label', 'Sections');
  if (main) { main.setAttribute('tabindex', '-1'); main.setAttribute('aria-live', 'polite'); main.setAttribute('aria-busy', 'false'); }
  var mkt = document.getElementById('mkt');
  if (mkt && !mkt.getAttribute('aria-label')) mkt.setAttribute('aria-label', 'Market');

  function enhance(root) {
    // Lead cards are div[onclick]: make them reachable and operable by keyboard / screen reader.
    root.querySelectorAll('.card[onclick]:not([role])').forEach(function (c) {
      c.setAttribute('role', 'link'); c.setAttribute('tabindex', '0');
    });
    // Inputs that only have a placeholder get it as their accessible name.
    root.querySelectorAll('input:not([aria-label]),select:not([aria-label]),textarea:not([aria-label])').forEach(function (el) {
      if (el.labels && el.labels.length) return;
      var name = el.getAttribute('placeholder');
      if (!name) { var td = el.closest('td'); var prev = td && td.previousElementSibling; name = prev && prev.textContent.trim(); }
      if (!name && el.tagName === 'SELECT') name = 'Filter';
      if (!name && el.type === 'date') name = 'Next follow-up date';
      if (name) el.setAttribute('aria-label', name);
    });
    root.querySelectorAll('a[target=_blank]:not([rel])').forEach(function (a) { a.setAttribute('rel', 'noopener'); });
  }
  function syncNav() {
    document.querySelectorAll('nav button').forEach(function (b) {
      if (b.classList.contains('on')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }
  if (main) {
    enhance(document);
    new MutationObserver(function () { enhance(main); syncNav(); }).observe(main, { childList: true });
  }
  syncNav();
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('.card[role=link]')) { e.preventDefault(); t.click(); }
  });

  // Update prompt: when a new service worker takes over, offer a reload instead of forcing one
  // (a forced reload could drop a note the user is typing).
  if ('serviceWorker' in navigator) {
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadController) { hadController = true; return; }
      if (document.getElementById('sw-update')) return;
      var bar = document.createElement('div');
      bar.id = 'sw-update'; bar.setAttribute('role', 'status');
      bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(var(--navh,60px) + 12px + env(safe-area-inset-bottom));z-index:20;display:flex;gap:12px;align-items:center;justify-content:space-between;background:#262b36;border:1px solid #3a4150;border-radius:12px;padding:8px 8px 8px 14px;box-shadow:0 6px 24px rgba(0,0,0,.4)';
      bar.innerHTML = '<span>A new version is ready.</span><button class="b" type="button" style="margin:0">Reload</button>';
      bar.querySelector('button').onclick = function () { location.reload(); };
      document.body.appendChild(bar);
    });
    // Check for a new build when the app comes back to the foreground.
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {});
    });
  }
})();
