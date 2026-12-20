/*
 * FlowTradePK catalog route fast-start bootstrap.
 * Load BEFORE core-app.js on every public storefront page.
 *
 * It serves a short-lived first-party catalog cache to the existing core
 * renderer, then records fresh catalog responses for later navigation.
 * No product markup, checkout, visitor counter, or API response is changed.
 */
(function () {
  'use strict';

  var CACHE_KEY = 'ft_home_catalog_fast_v1';
  var CACHE_MAX_AGE = 5 * 60 * 1000;
  var originalAppend = document.head.appendChild.bind(document.head);

  function readCache() {
    var sources = [
      function () { return sessionStorage.getItem(CACHE_KEY); },
      function () { return localStorage.getItem(CACHE_KEY); }
    ];

    for (var i = 0; i < sources.length; i += 1) {
      try {
        var cached = JSON.parse(sources[i]() || 'null');
        if (cached && Array.isArray(cached.products) && cached.products.length &&
            Date.now() - Number(cached.time || 0) < CACHE_MAX_AGE) {
          return cached.products;
        }
      } catch (ignore) {}
    }
    return null;
  }

  function saveCache(products) {
    if (!Array.isArray(products) || !products.length) return;
    var value = JSON.stringify({ time: Date.now(), products: products });
    try { sessionStorage.setItem(CACHE_KEY, value); } catch (ignore) {}
    try { localStorage.setItem(CACHE_KEY, value); } catch (ignore) {}
  }

  function callbackName(url) {
    try { return new URL(url, location.href).searchParams.get('callback') || ''; }
    catch (ignore) { return ''; }
  }

  function isCatalogRequest(node) {
    return node && node.tagName === 'SCRIPT' && /[?&]catalog=1(?:&|$)/.test(String(node.src || ''));
  }

  /*
   * The current core renderer converts the category slug to title case before
   * comparing it to labels. Its fixed "Sports / Outdoors" label therefore
   * cannot equal "Sports Outdoors". Rewrite only this legacy route before the
   * renderer initializes; the final visible URL is also canonical and stable.
   */
  function normalizeLegacySportsRoute() {
    if (location.pathname !== '/search') return;
    var params = new URLSearchParams(location.search);
    if (String(params.get('category') || '').toLowerCase() !== 'sports-outdoors') return;
    history.replaceState(null, '', '/search/label/' + encodeURIComponent('Sports / Outdoors'));
  }

  normalizeLegacySportsRoute();

  document.head.appendChild = function (node) {
    if (!isCatalogRequest(node)) return originalAppend(node);

    var callback = callbackName(node.src);
    var originalCallback = callback && window[callback];
    var cachedProducts = readCache();

    if (cachedProducts && typeof originalCallback === 'function') {
      /* Match the existing JSONP response contract expected by core-app.js. */
      setTimeout(function () {
        if (typeof window[callback] === 'function') {
          window[callback]({ success: true, products: cachedProducts, cached: true });
        }
      }, 0);
      return node;
    }

    if (typeof originalCallback === 'function') {
      window[callback] = function (response) {
        if (response && response.success && Array.isArray(response.products)) {
          saveCache(response.products);
        }
        return originalCallback.apply(this, arguments);
      };
    }

    return originalAppend(node);
  };
}());
