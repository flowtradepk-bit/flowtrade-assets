/*
 * FlowTradePK visitor overview — dashboard alignment patch
 * Load this AFTER visitor-analytics-admin.js.
 *
 * The visitor widget is created by the existing admin script.  The dashboard
 * cards, however, live inside #ftaModules > .fta-module, which owns the
 * dashboard's standard horizontal padding and maximum width.  Moving the
 * widget into that existing wrapper makes both edges exactly match without
 * changing the sidebar, dashboard shell, or visitor-widget dimensions.
 */
(function () {
  'use strict';

  var retryTimer = null;

  function onDashboard() {
    var crumb = document.querySelector('.fta-breadcrumb strong');
    return !crumb || /^Dashboard$/i.test((crumb.textContent || '').trim());
  }

  function alignVisitorOverview() {
    var host = document.querySelector('#ftaModules');
    var overview = document.querySelector('#ftVisitorAdmin');
    var dashboardModule = host && host.querySelector(':scope > .fta-module');

    if (!host || !overview || !dashboardModule || !onDashboard()) return false;
    if (overview.parentElement === dashboardModule) return true;

    dashboardModule.appendChild(overview);
    return true;
  }

  function scheduleAlignment() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(alignVisitorOverview, 0);
  }

  function start() {
    var host = document.querySelector('#ftaModules');
    if (!host) {
      setTimeout(start, 300);
      return;
    }

    new MutationObserver(scheduleAlignment).observe(host, {
      childList: true,
      subtree: true
    });

    scheduleAlignment();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
}());
