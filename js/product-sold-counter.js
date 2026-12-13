/* FlowTrade public sold-unit counter. Reads only aggregate totals from Apps Script. */
(function () {
  'use strict';
  var BUILD = '20261213-1';
  var state = window.__ftProductSoldCounter = window.__ftProductSoldCounter || { build: BUILD };
  state.build = BUILD;

  function q(selector, root) { return (root || document).querySelector(selector); }
  function qa(selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); }
  function productId() { return String(new URLSearchParams(location.search).get('product') || new URLSearchParams(location.search).get('productId') || '').trim(); }
  function safeNumber(value) { return Math.max(0, Math.floor(Number(value) || 0)); }
  function label(count) { return '🔥 ' + count.toLocaleString() + ' sold'; }
  function salesPromise() {
    if (state.promise) return state.promise;
    state.promise = new Promise(function (resolve) {
      var endpoint = String((window.LUXORA_CONFIG || {}).ORDER_API_URL || '').trim();
      if (!/^https?:\/\//i.test(endpoint)) return resolve({});
      var callback = '__ftProductSoldCounts' + Date.now() + Math.floor(Math.random() * 10000);
      var script = document.createElement('script');
      var done = false, timer;
      function finish(response) {
        if (done) return;
        done = true; clearTimeout(timer);
        try { delete window[callback]; } catch (ignore) { window[callback] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        resolve(response && response.success && response.counts ? response.counts : {});
      }
      window[callback] = finish;
      script.onerror = function () { finish(null); };
      script.src = endpoint + '?sales=1&callback=' + encodeURIComponent(callback);
      document.head.appendChild(script);
      timer = setTimeout(function () { finish(null); }, 12000);
    });
    return state.promise;
  }
  function putCardTag(card, counts) {
    var id = String(card.getAttribute('data-id') || '').trim();
    if (!id) return;
    var rating = q('.product-rating', card);
    if (!rating) return;
    var tag = q('.ft-sold-counter-card', card);
    if (!tag) {
      tag = document.createElement('div');
      tag.className = 'ft-sold-counter ft-sold-counter-card';
      rating.insertAdjacentElement('afterend', tag);
    }
    tag.textContent = label(safeNumber(counts[id]));
    tag.setAttribute('data-ft-sold-for', id);
  }
  function putDetailTag(counts) {
    var id = productId();
    var rating = q('.product-pro .pro-rating') || q('#managedProductBody .pro-rating');
    if (!id || !rating) return;
    var product = rating.closest('.product-pro') || rating.parentNode;
    var tag = q('.ft-sold-counter-detail', product);
    if (!tag) {
      tag = document.createElement('div');
      tag.className = 'ft-sold-counter ft-sold-counter-detail';
      rating.insertAdjacentElement('afterend', tag);
    }
    tag.textContent = label(safeNumber(counts[id]));
    tag.setAttribute('data-ft-sold-for', id);
  }
  function apply() {
    salesPromise().then(function (counts) {
      qa('.product-card[data-id]').forEach(function (card) { putCardTag(card, counts); });
      putDetailTag(counts);
    });
  }
  function installStyles() {
    if (q('#ftSoldCounterStyles')) return;
    var style = document.createElement('style');
    style.id = 'ftSoldCounterStyles';
    style.textContent = '.ft-sold-counter{color:#d84c20;font-size:12px;font-weight:700;line-height:1.35}.ft-sold-counter-card{margin:7px 0 0}.ft-sold-counter-detail{margin:8px 0 2px;font-size:14px}.product-card .ft-sold-counter+.btn{margin-top:10px!important}';
    document.head.appendChild(style);
  }
  function boot() {
    installStyles(); apply();
    if (state.watching) return;
    state.watching = true;
    var scheduled = 0;
    new MutationObserver(function () {
      clearTimeout(scheduled);
      scheduled = setTimeout(apply, 60);
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
}());
