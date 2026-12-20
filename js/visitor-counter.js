/* Public visitor counter. Does not block storefront rendering. */
(function () {
  'use strict';
  var isHomepage = location.pathname === '/' || location.pathname === '/index.html';
  if (!isHomepage || window.__flowTradeVisitorCounterLoaded || /\/p\/flowtrade-admin/i.test(location.pathname)) return;
  window.__flowTradeVisitorCounterLoaded = true;
  var config = window.LUXORA_CONFIG || {};
  var endpoint = String(config.ORDER_API_URL || '');
  if (!endpoint) return;

  function visitorId() {
    var key = 'ft_visitor_id_v1', id = localStorage.getItem(key);
    if (id && /^[a-z0-9_-]{24,80}$/i.test(id)) return id;
    var raw = window.crypto && crypto.getRandomValues ? Array.prototype.map.call(crypto.getRandomValues(new Uint32Array(4)), function (n) { return n.toString(36); }).join('') : String(Date.now()) + Math.random().toString(36).slice(2);
    id = 'ftv_' + raw.replace(/[^a-z0-9]/gi, '').slice(0, 60);
    try { localStorage.setItem(key, id); } catch (_) {}
    return id;
  }
  function escapeHtml(value) { var el = document.createElement('div'); el.textContent = String(value == null ? '' : value); return el.innerHTML; }
  function format(value) { return Number(value || 0).toLocaleString('en-PK'); }
  function render() {
    if (document.querySelector('.ft-visitor-counter') || !document.querySelector('footer')) return;
    var node = document.createElement('section');
    node.className = 'ft-visitor-counter'; node.id = 'ftVisitorCounter'; node.setAttribute('aria-label', 'FlowTrade visitor overview');
    node.innerHTML = '<div class="ft-visitor-counter__top"><div class="ft-visitor-counter__brand"><span class="ft-visitor-counter__bag">🛍</span><span><b>FLOWTRADE<span style="color:#ffd33d">PK</span></b><small>Shopping made simple</small></span></div><div class="ft-visitor-counter__heading"><h2>Our Growing Community</h2><p>Thank you for being part of FlowTradePK!</p></div><span class="ft-visitor-counter__live"><i class="ft-visitor-counter__dot"></i> LIVE ACTIVITY</span></div><div class="ft-visitor-counter__stats"><article class="ft-visitor-card ft-visitor-card--online"><i class="ft-visitor-card__icon">⌁</i><div><strong class="ft-visitor-card__number" data-ftv="online">—</strong><span class="ft-visitor-card__label">Online Now</span><span class="ft-visitor-card__badge"><i class="ft-visitor-counter__dot"></i> Live</span></div></article><article class="ft-visitor-card ft-visitor-card--today"><i class="ft-visitor-card__icon">♟</i><div><strong class="ft-visitor-card__number" data-ftv="today">—</strong><span class="ft-visitor-card__label">Today’s Visitors</span></div></article><article class="ft-visitor-card ft-visitor-card--total"><i class="ft-visitor-card__icon">◎</i><div><strong class="ft-visitor-card__number" data-ftv="total">—</strong><span class="ft-visitor-card__label">Total Visits</span></div></article></div><div class="ft-visitor-counter__footer"><i class="ft-visitor-counter__line"></i><span>♥ &nbsp; Shop Smart &nbsp;•&nbsp; Shop Better</span><i class="ft-visitor-counter__line"></i></div><p class="ft-visitor-counter__error" data-ftv="error" aria-live="polite"></p>';
    document.querySelector('footer').insertAdjacentElement('beforebegin', node);
  }
  function setStats(data) { var box = document.querySelector('#ftVisitorCounter'); if (!box) return; box.hidden = data.visible === false; ['online', 'today', 'total'].forEach(function (name) { var el = box.querySelector('[data-ftv="' + name + '"]'); if (el) el.textContent = format(data[name]); }); var error = box.querySelector('[data-ftv="error"]'); if (error) error.textContent = ''; }
  function jsonp() { return new Promise(function (resolve, reject) { var callback = '__ftVisitorStats' + Date.now(), script = document.createElement('script'), timeout = setTimeout(fail, 9000); function clean() { clearTimeout(timeout); try { delete window[callback]; } catch (_) { window[callback] = undefined; } script.remove(); } function fail() { clean(); reject(new Error('Visitor activity is temporarily unavailable.')); } window[callback] = function (data) { clean(); data && data.success ? resolve(data) : reject(new Error('Stats unavailable')); }; script.onerror = fail; script.src = endpoint + (endpoint.indexOf('?') > -1 ? '&' : '?') + 'visitorStats=1&callback=' + encodeURIComponent(callback) + '&_=' + Date.now(); document.head.appendChild(script); }); }
  function ping() { var key = 'ft_visitor_ping_at_v1', now = Date.now(), previous = Number(sessionStorage.getItem(key) || 0); if (now - previous < 55000) return; try { sessionStorage.setItem(key, String(now)); } catch (_) {} fetch(endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'visitor_ping', visitorId: visitorId(), path: location.pathname.slice(0, 180), userAgent: navigator.userAgent.slice(0, 220) }), keepalive: true }).catch(function () {}); }
  function refresh() { ping(); jsonp().then(setStats).catch(function () { var error = document.querySelector('[data-ftv="error"]'); if (error) error.textContent = 'Live visitor data is temporarily unavailable.'; }); }
  function start() { render(); refresh(); setInterval(refresh, 60000); document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
}());
