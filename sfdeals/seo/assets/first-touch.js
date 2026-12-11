// First-party attribution: remember the first page a visitor landed on (no personal data) and pass it to the app host.
(function () {
  try {
    var k = "sf_first_touch", p = new URLSearchParams(location.search), ft = localStorage.getItem(k);
    if (!ft) {
      ft = JSON.stringify({ path: location.pathname, referrer: document.referrer || "", utm_source: p.get("utm_source") || "", utm_campaign: p.get("utm_campaign") || "", ts: Date.now() });
      localStorage.setItem(k, ft);
    }
    var path = JSON.parse(ft).path;
    document.querySelectorAll('a[href*="utm_source=seo"]').forEach(function (a) { a.href += "&ft=" + encodeURIComponent(path); });
  } catch (e) {}
})();
