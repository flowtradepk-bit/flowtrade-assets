/* FlowTrade checkout compatibility additions: manual locations + Buy Now fallback. */
(function () {
  'use strict';
  if (window.__flowTradeCheckoutEnhancements20261217_4) return;
  window.__flowTradeCheckoutEnhancements20261217_4 = true;

  function read(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key));
      return value == null ? fallback : value;
    } catch (_) { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  function checkoutUrl() {
    return (window.LUXORA_CONFIG && window.LUXORA_CONFIG.CHECKOUT_URL) || '/p/checkout.html';
  }

  function buyNow(button) {
    var host = button.closest('[data-id],[data-product-id],.product-card,.product-pro,#productPageBody') || document;
    var titleEl = host.querySelector('.pro-title,.product-title,[data-product-title],h1,h2');
    var imageEl = host.querySelector('#proMainImage,#managedMainImage,.product-media img,img');
    var priceEl = host.querySelector('.pro-price,.price,[data-product-price]');
    var query = new URLSearchParams(location.search);
    var id = String(
      (host.dataset && (host.dataset.id || host.dataset.productId)) ||
      button.getAttribute('data-product-id') || button.dataset.productId ||
      query.get('product') || query.get('productId') || query.get('id') ||
      ('page:' + location.pathname + location.search)
    ).trim();
    var priceText = String((priceEl && (priceEl.textContent || priceEl.getAttribute('data-product-price'))) || '');
    var priceMatch = priceText.match(/(?:PKR|Rs\.?)[^0-9]*([0-9][0-9,]*(?:\.[0-9]+)?)/i);
    var price = Number(priceMatch && priceMatch[1].replace(/,/g, '')) || Number(button.getAttribute('data-product-price')) || 0;
    var quantity = Math.max(1, Number((document.querySelector('#proQty,#managedQty') || {}).textContent || 1));

    write('luxora_buy_now', [{
      id: id,
      productId: id,
      title: String((titleEl && titleEl.textContent) || document.title || 'Product').trim(),
      price: price,
      image: String((imageEl && imageEl.src) || ''),
      url: location.href,
      qty: quantity,
      quantity: quantity,
      selected: true
    }]);
    location.assign(checkoutUrl() + '?buyNow=1');
  }

  function interceptBuyNow(event) {
    var target = event.target;
    var button = target && target.closest && target.closest(
      '#proBuy,#managedBuyNow,[data-ft-buy-now],button.buy-now,.buy-now-button,button,a,[role="button"]'
    );
    if (!button) return;
    var text = String(button.textContent || button.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().toLowerCase();
    var known = button.matches('#proBuy,#managedBuyNow,[data-ft-buy-now],button.buy-now,.buy-now-button');
    if (!known && !/^(buy now|buy it now|buy now\s*→|buy now\s*›)$/.test(text)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    buyNow(button);
  }

  window.addEventListener('pointerdown', interceptBuyNow, true);
  window.addEventListener('click', interceptBuyNow, true);

  function addManualOption(select, label) {
    if (!select || select.dataset.ftManualReady === 'true') return;
    select.dataset.ftManualReady = 'true';
    function ensureOther() {
      if ([].some.call(select.options, function (option) { return option.value === '__other__'; })) return;
      var other = document.createElement('option');
      other.value = '__other__';
      other.textContent = 'Other / Not listed';
      select.appendChild(other);
    }
    ensureOther();

    var wrapper = document.createElement('div');
    wrapper.className = 'ft-checkout-field';
    wrapper.hidden = true;
    wrapper.innerHTML = '<label>' + label + ' *</label><input type="text" autocomplete="address-level2" placeholder="Type your ' + label.toLowerCase() + '">';
    select.closest('.ft-checkout-field').insertAdjacentElement('afterend', wrapper);
    var input = wrapper.querySelector('input');

    function refresh() {
      var manual = select.value === '__other__';
      wrapper.hidden = !manual;
      input.required = manual;
      select.name = manual ? select.id.replace('ft_', '') + 'Select' : select.id.replace('ft_', '');
      input.name = manual ? select.id.replace('ft_', '') : '';
      if (manual) input.focus();
    }

    function restoreOtherAfterLegacyRefresh() {
      setTimeout(function () {
        if (select.dataset.ftKeepOther !== 'true') return;
        ensureOther();
        select.value = '__other__';
        refresh();
      }, 0);
    }

    select.addEventListener('change', function (event) {
      if (select.value === '__other__') {
        select.dataset.ftKeepOther = 'true';
        /* Some legacy handlers rebuild the list after this event; restore after them. */
        restoreOtherAfterLegacyRefresh();
      } else {
        delete select.dataset.ftKeepOther;
      }
    }, true);
    select.addEventListener('change', refresh);
    input.addEventListener('input', function () {
      select.dataset.ftManualValue = input.value.trim();
    });
    new MutationObserver(function () {
      if (select.dataset.ftKeepOther === 'true') restoreOtherAfterLegacyRefresh();
      else ensureOther();
    }).observe(select, { childList: true });
    refresh();
  }

  function enableManualLocations() {
    var form = document.querySelector('#ftCheckoutForm');
    var city = document.querySelector('#ft_city');
    var area = document.querySelector('#ft_area');
    if (!form || !city || !area) return false;
    addManualOption(city, 'City');
    addManualOption(area, 'Area / Town');
    return true;
  }

  function initialise() {
    var attempts = 0;
    var waitForCheckout = setInterval(function () {
      attempts += 1;
      if (enableManualLocations() || attempts >= 30) clearInterval(waitForCheckout);
    }, 500);
    enableManualLocations();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise);
  else initialise();
}());
