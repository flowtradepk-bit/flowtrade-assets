/*
 * FlowTradePK homepage fast-start helper.
 * Load this BEFORE homepage-redesign.js.
 * Homepage-only: it creates a visual search placeholder immediately and warms
 * the catalog request so the existing homepage renderer has product data at
 * its first polling pass. It does not replace core-app.js or change products.
 */
(function () {
  'use strict';

  var CACHE_KEY = 'ft_home_catalog_fast_v1';
  var CACHE_MAX_AGE = 2 * 60 * 1000;
  var isHome = location.pathname === '/' || location.pathname === '/index.html';

  if (!isHome) return;

  function safeParse(value) {
    try { return JSON.parse(value); } catch (ignore) { return null; }
  }

  function normalize(products) {
    return (Array.isArray(products) ? products : []).map(function (item) {
      var oldPrice = Number(item.oldPrice || item.oldprice || 0);
      var price = Number(item.price || 0);
      var labels = Array.isArray(item.labels) ? item.labels : String(item.category || '').split(',');
      return {
        id: String(item.productId || item.id || ''),
        productId: String(item.productId || item.id || ''),
        title: String(item.title || ''),
        url: String(item.url || '/search?product=' + encodeURIComponent(item.productId || item.id || '')),
        image: String(item.imageUrl || item.image || ''),
        imageUrl: String(item.imageUrl || item.image || ''),
        price: price,
        oldPrice: oldPrice,
        oldprice: oldPrice,
        category: String(item.category || labels[0] || 'Product'),
        labels: labels,
        createdAt: String(item.createdAt || '')
      };
    }).filter(function (item) { return item.id && item.title; });
  }

  function useCatalog(products, save) {
    var normalized = normalize(products);
    if (!normalized.length) return;
    if (!Array.isArray(window.LUXORA_PRODUCTS) || !window.LUXORA_PRODUCTS.length) {
      window.LUXORA_PRODUCTS = normalized;
      try { window.dispatchEvent(new Event('ft:catalog-ready')); } catch (ignore) {}
    }
    if (save) {
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), products: normalized })); } catch (ignore) {}
    }
  }

  function insertEarlySearch() {
    if (document.getElementById('ftHomepageSearch') || document.getElementById('ftHomepageEarlySearch')) return;
    var header = document.querySelector('header');
    if (!header) return;
    var shell = document.createElement('div');
    shell.id = 'ftHomepageEarlySearch';
    shell.className = 'ft-home-fast-search';
    shell.innerHTML = '<form action="/search" method="get"><span aria-hidden="true">⌕</span><input name="q" type="search" autocomplete="off" aria-label="Search products" placeholder="Search products"/><button type="submit">Search</button></form>';
    header.insertAdjacentElement('afterend', shell);
    document.documentElement.classList.remove('ft-home-fast-pending');
  }

  function installStyle() {
    if (document.getElementById('ftHomepageFastStartStyle')) return;
    var style = document.createElement('style');
    style.id = 'ftHomepageFastStartStyle';
    style.textContent = '.ft-home-fast-search{background:#f7f8fb;padding:18px 16px}.ft-home-fast-search form{width:min(1180px,100%);box-sizing:border-box;margin:auto;display:flex;align-items:center;gap:10px;padding:7px 8px 7px 16px;border:1px solid #e0e7ef;border-radius:12px;background:#fff;box-shadow:0 8px 25px rgba(16,42,67,.05)}.ft-home-fast-search span{font-size:22px;color:#486581}.ft-home-fast-search input{min-width:0;flex:1;border:0;outline:0;padding:10px;font:inherit}.ft-home-fast-search button{border:0;border-radius:8px;background:#ff5b2e;color:#fff;padding:12px 18px;font-weight:800;cursor:pointer}@media(max-width:560px){.ft-home-fast-search{padding:12px}.ft-home-fast-search form{padding-left:11px;gap:5px}.ft-home-fast-search button{padding:11px 14px}}';
    document.head.appendChild(style);
  }

  function hideNativeHomepageSections() {
    Array.prototype.forEach.call(document.querySelectorAll('main > section, main > .content-widgets'), function (node) {
      if (!node.classList.contains('hero')) node.style.display = 'none';
    });
  }

  function warmCatalog() {
    var config = window.LUXORA_CONFIG || {};
    var endpoint = String(config.ORDER_API_URL || '');
    if (!/^https?:\/\//i.test(endpoint)) return;
    var callback = '__ftHomeFastCatalog' + Date.now();
    var script = document.createElement('script');
    var complete = false;
    var timer;

    function finish(response) {
      if (complete) return;
      complete = true;
      clearTimeout(timer);
      script.remove();
      try { delete window[callback]; } catch (ignore) { window[callback] = undefined; }
      if (response && response.success) useCatalog(response.products, true);
    }

    window[callback] = finish;
    script.async = true;
    script.onerror = function () { finish(null); };
    script.src = endpoint + '?catalog=1&callback=' + encodeURIComponent(callback) + '&_=' + Date.now();
    document.head.appendChild(script);
    timer = setTimeout(function () { finish(null); }, 9000);
  }

  function observeReplacement() {
    var observer = new MutationObserver(function () {
      if (document.getElementById('ftHomepageSearch')) {
        var early = document.getElementById('ftHomepageEarlySearch');
        if (early) early.remove();
        observer.disconnect();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function start() {
    installStyle();
    insertEarlySearch();
    hideNativeHomepageSections();
    observeReplacement();

    var cached = safeParse((function () {
      try { return sessionStorage.getItem(CACHE_KEY); } catch (ignore) { return null; }
    }()));
    if (cached && Date.now() - Number(cached.time || 0) < CACHE_MAX_AGE) useCatalog(cached.products, false);
    warmCatalog();
    setTimeout(function () { document.documentElement.classList.remove('ft-home-fast-pending'); }, 2600);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}());
