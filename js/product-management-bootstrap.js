/* FlowTrade Product Management pre-core event guard.
 * This file must load before core-app.js on the Admin route. */
(function () {
  'use strict';
  if (location.pathname !== '/p/flowtrade-admin.html') return;
  document.addEventListener('click', function (event) {
    var target = event.target;
    var add = target && target.closest && target.closest('#ftaAddProduct');
    var edit = target && target.closest && target.closest('[data-product-edit]');
    if (!add && !edit) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var productId = edit ? edit.getAttribute('data-product-edit') : '';
    if (typeof window.FlowTradeProductManagementOpen === 'function') {
      window.FlowTradeProductManagementOpen(productId);
    } else {
      window.__ftpmPendingProductOpen = productId || '__new__';
    }
  }, true);
}());
