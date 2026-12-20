/* FlowTradePK product-page mobile header behavior. */
(function () {
  'use strict';

  if (window.__flowTradeMobileProductLayoutFix20261220) return;
  window.__flowTradeMobileProductLayoutFix20261220 = true;

  var mobile = window.matchMedia && window.matchMedia('(max-width: 720px)');
  var header = document.querySelector('#siteHeader');
  var active = false;

  function isMobile() {
    return !mobile || mobile.matches;
  }

  function isProductPage() {
    return !!document.querySelector('.product-pro');
  }

  function syncHeader() {
    if (!header || !active) return;
    var shouldCollapse = isMobile() && window.scrollY > 24;
    header.classList.toggle('ft-product-mobile-scrolled', shouldCollapse);
  }

  function enableForProduct() {
    if (active || !isProductPage()) return;
    active = true;
    if (!header) header = document.querySelector('#siteHeader');
    if (!header) return;
    header.classList.add('ft-product-mobile-header');
    syncHeader();
  }

  function watchForProduct() {
    enableForProduct();
    if (active) return;
    new MutationObserver(function () {
      enableForProduct();
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  window.addEventListener('scroll', syncHeader, { passive: true });
  if (mobile && mobile.addEventListener) mobile.addEventListener('change', syncHeader);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchForProduct, { once: true });
  } else {
    watchForProduct();
  }
}());
