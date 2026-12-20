/* FlowTrade homepage layout. Homepage-only; catalog data remains authoritative. */
(function () {
  'use strict';
  var BUILD = '20261220-9';
  var cfg = window.LUXORA_CONFIG || {};
  var home = window.__ftHomepageRedesign = window.__ftHomepageRedesign || {};
  home.build = BUILD;
  var allProducts = [], sales = {}, ratings = {}, categories = [], rowSerial = 0;

  function q(s, r) { return (r || document).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>'"]/g, function (c) { return ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[c]; }); }
  function clean(v) { return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function image(v) { return String(v || '').trim() || 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=80'; }
  function money(v) { return String(cfg.CURRENCY_SYMBOL || 'PKR ') + Number(v || 0).toLocaleString(); }
  function categoryHref(name) { return '/search/label/' + encodeURIComponent(name); }
  function collectionHref(key) { return '/search?ftCollection=' + encodeURIComponent(key); }
  function currentProductId() { return String(new URLSearchParams(location.search).get('product') || '').trim(); }
  function readJSON(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (ignore) { return fallback; } }
  function saveJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (ignore) {} }
  function rememberViewedProduct() {
    var id = currentProductId();
    if (!id) return;
    var history = readJSON('ft_recent_products', []).filter(function (entry) { return entry && entry !== id; });
    history.unshift(id); saveJSON('ft_recent_products', history.slice(0, 24));
  }
  function jsonp(params, key) {
    return new Promise(function (resolve) {
      var endpoint = String(cfg.ORDER_API_URL || '').trim();
      if (!/^https?:\/\//i.test(endpoint)) return resolve({});
      var callback = '__ftHome' + key + Date.now() + Math.floor(Math.random() * 10000), script = document.createElement('script'), done = false, timer;
      function finish(payload) {
        if (done) return; done = true; clearTimeout(timer);
        try { delete window[callback]; } catch (ignore) { window[callback] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script); resolve(payload || {});
      }
      window[callback] = finish; script.onerror = function () { finish({}); };
      script.src = endpoint + '?' + params + '&callback=' + encodeURIComponent(callback) + '&_=' + Date.now();
      document.head.appendChild(script); timer = setTimeout(function () { finish({}); }, 12000);
    });
  }
  function loadCatalog() {
    return jsonp('catalog=1', 'Catalog').then(function (response) {
      return response && response.success && Array.isArray(response.products) ? response.products.map(function (p) {
        var oldPrice = Number(p.oldPrice || p.oldprice || 0), price = Number(p.price || 0), labels = Array.isArray(p.labels) ? p.labels : String(p.category || '').split(',');
        return { id:String(p.productId || p.id || ''), title:String(p.title || ''), url:String(p.url || '/search?product=' + encodeURIComponent(p.productId || p.id || '')), image:image(p.imageUrl || p.image), price:price, oldPrice:oldPrice, off:oldPrice > price && price > 0 ? Math.round((oldPrice - price) / oldPrice * 100) : 0, category:String(p.category || labels[0] || 'Product'), labels:labels, createdAt:String(p.createdAt || '') };
      }).filter(function (p) { return p.id && p.title; }) : [];
    });
  }
  function liveCardProducts() {
    return qa('.product-card[data-id]').map(function (card) {
      var id = String(card.getAttribute('data-id') || '').trim();
      if (!id || /^demo-/i.test(id)) return null;
      var title = String(card.getAttribute('data-title') || (q('.product-title', card) || {}).textContent || '').trim();
      var link = q('a[href]', card), photo = q('img[src]', card), priceText = (q('.price', card) || {}).textContent || '';
      var price = Number(String(priceText).replace(/[^0-9.]/g, '')) || Number(card.getAttribute('data-price') || 0);
      return title ? { id:id, title:title, url:String(card.getAttribute('data-url') || (link && link.href) || ''), image:image(card.getAttribute('data-image') || (photo && photo.src)), price:price, oldPrice:0, off:0, category:String(card.getAttribute('data-category') || 'Product').split(' ')[0], labels:String(card.getAttribute('data-category') || '').split(' '), createdAt:'' } : null;
    }).filter(Boolean);
  }
  function loadSales() { return jsonp('sales=1', 'Sales').then(function (response) { return response && response.success && response.counts ? response.counts : {}; }); }
  function loadReviews() { return jsonp('reviews=1', 'Reviews').then(function (response) { return response && response.success && Array.isArray(response.reviews) ? response.reviews : []; }); }
  function ratingIndex(reviews) {
    var index = {};
    reviews.forEach(function (review) {
      var id = String(review.productId || review.productID || review.idProduct || '').trim();
      var value = Number(review.rating || review.stars || 0);
      if (!id || value < 1 || value > 5) return;
      if (!index[id]) index[id] = { count:0, total:0, five:0, average:0 };
      index[id].count++; index[id].total += value; if (value === 5) index[id].five++;
    });
    Object.keys(index).forEach(function (id) { index[id].average = index[id].total / index[id].count; });
    return index;
  }
  function productCard(p) {
    var rating = ratings[p.id], sold = Number(sales[p.id] || 0);
    var reviewMeta = rating ? '<span class="ft-home-rating" aria-label="' + rating.average.toFixed(1) + ' out of 5 from ' + rating.count + ' reviews">★ ' + rating.average.toFixed(1) + ' <em>(' + rating.count + ')</em></span>' : '';
    var soldMeta = sold > 0 ? '<span class="ft-home-sold">🔥 ' + sold.toLocaleString() + ' sold</span>' : '';
    return '<article class="ft-home-card" data-ft-product-id="' + esc(p.id) + '"><a class="ft-home-image" href="' + esc(p.url) + '"><img loading="lazy" src="' + esc(p.image) + '" alt="' + esc(p.title) + '" />' + (p.off ? '<span>-' + p.off + '%</span>' : '') + '</a><div class="ft-home-card-copy"><div class="ft-home-category">' + esc(p.category) + '</div><a class="ft-home-title" href="' + esc(p.url) + '">' + esc(p.title) + '</a><div class="ft-home-price">' + (p.price ? money(p.price) : 'Price on request') + (p.off ? '<del>' + money(p.oldPrice) + '</del>' : '') + '</div><div class="ft-home-card-meta">' + reviewMeta + soldMeta + '</div></div></article>';
  }
  function section(title, eyebrow, content, extra) {
    return '<section class="ft-home-section ' + (extra || '') + '"><div class="ft-home-section-head"><div><span>' + esc(eyebrow || '') + '</span><h2>' + esc(title) + '</h2></div></div>' + content + '</section>';
  }
  function productSection(title, eyebrow, products, extra, options) {
    if (!products.length) return '';
    var id = 'ftHomeRow' + (++rowSerial), key = options && options.key || 'all', timer = options && options.timer ? '<div class="ft-home-flash-timer" aria-live="polite"><span>Deals refresh in</span><b data-ft-flash-timer>--:--:--</b></div>' : '';
    var controls = '<div class="ft-home-row-controls"><a class="ft-home-view-all" href="' + esc(collectionHref(key)) + '">View All</a><button type="button" class="ft-home-row-previous" aria-label="Show previous products" data-ft-row-previous="' + id + '">‹</button><button type="button" class="ft-home-row-next" aria-label="Show more products" data-ft-row-next="' + id + '">›</button></div>';
    return '<section class="ft-home-section ft-home-row-section ' + (extra || '') + '"><div class="ft-home-section-head"><div><span>' + esc(eyebrow || '') + '</span><h2>' + esc(title) + '</h2>' + timer + '</div>' + controls + '</div><div class="ft-home-product-row" id="' + id + '">' + products.map(productCard).join('') + '</div></section>';
  }
  function hasCategory(p, terms) { var value = clean([p.category].concat(p.labels || []).join(' ')); return terms.some(function (term) { return value.indexOf(clean(term)) !== -1; }); }
  function unique(list, limit) { var seen = {}; return list.filter(function (p) { return p && !seen[p.id] && (seen[p.id] = true); }).slice(0, limit || list.length); }
  function categoryNames(product) {
    var values = [];
    (Array.isArray(product.labels) ? product.labels : [product.labels]).concat([product.category]).forEach(function (value) {
      String(value || '').split(',').forEach(function (name) {
        name = String(name || '').trim();
        if (name && !/^(product|new|sale|featured)$/i.test(name)) values.push(name);
      });
    });
    var seen = {};
    return values.filter(function (name) {
      var key = clean(name);
      return key && !seen[key] && (seen[key] = true);
    });
  }
  function shuffled(values) {
    var copy = values.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), item = copy[i];
      copy[i] = copy[j]; copy[j] = item;
    }
    return copy;
  }
  function categoryCards(products) {
    var map = {};
    products.forEach(function (product) {
      categoryNames(product).forEach(function (name) {
        var key = clean(name);
        if (!map[key]) map[key] = { name:name, product:product };
      });
    });
    /* Keep every unique live category available to the row controls. */
    return shuffled(Object.keys(map)).map(function (key) {
      var item = map[key];
      return '<a class="ft-home-category-card" href="' + esc(categoryHref(item.name)) + '"><img loading="lazy" src="' + esc(item.product.image) + '" alt="' + esc(item.name) + '" /><span>' + esc(item.name) + '</span></a>';
    }).join('');
  }
  function categorySection(products) {
    var id = 'ftHomeCategories' + (++rowSerial);
    return '<section class="ft-home-section ft-home-category-section"><div class="ft-home-section-head"><div><span>SHOP BY CATEGORY</span><h2>Popular Categories</h2></div><div class="ft-home-row-controls"><button type="button" class="ft-home-row-previous" aria-label="Show previous categories" data-ft-row-previous="' + id + '">‹</button><button type="button" class="ft-home-row-next" aria-label="Show more categories" data-ft-row-next="' + id + '">›</button></div></div><div class="ft-home-categories ft-home-category-row" id="' + id + '">' + categoryCards(products) + '</div></section>';
  }
  function banner(kind, heading, body, href, action) {
    return '<a class="ft-home-banner ft-home-banner-' + kind + '" href="' + esc(href) + '"><div><small>FLOWTRADE COLLECTION</small><h2>' + esc(heading) + '</h2><p>' + esc(body) + '</p><b>' + esc(action) + ' →</b></div><i aria-hidden="true"></i></a>';
  }
  function render() {
    var hero = q('.hero[data-hero-slider]');
    if (!hero || q('#ftHomepageRedesign')) return;
    /* The hero can be inside main in some Blogger renders. Never hide it. */
    qa('main > section, main > .content-widgets').forEach(function (node) { if (node !== hero && !node.classList.contains('hero')) node.style.display = 'none'; });
    var search = document.createElement('div'); search.id = 'ftHomepageSearch'; search.className = 'ft-home-shell';
    search.innerHTML = '<div class="ft-home-wrap"><section class="ft-home-search"><form id="ftHomeSearchForm" action="/search" method="get"><span>⌕</span><input id="ftHomeSearchInput" name="q" type="search" autocomplete="off" aria-label="Search products" /><button type="submit">Search</button></form></section></div>';
    /* Header is stable; placing search after it guarantees it sits above hero. */
    (q('header') || hero.parentNode).insertAdjacentElement('afterend', search);
    var root = document.createElement('div'); root.id = 'ftHomepageRedesign'; root.className = 'ft-home-shell'; hero.insertAdjacentElement('afterend', root);
    var recentIds = readJSON('ft_recent_products', []), recent = unique(recentIds.map(function (id) { return allProducts.filter(function (p) { return p.id === id; })[0]; }));
    /* Only products with at least one genuine five-star review enter this row. */
    var popular = unique(allProducts.filter(function (p) { return ratings[p.id] && ratings[p.id].five > 0; }).sort(function (a,b) { var ar = ratings[a.id], br = ratings[b.id]; return (br.count - ar.count) || (br.average - ar.average) || (Number(sales[b.id] || 0) - Number(sales[a.id] || 0)); }));
    var sale = unique(allProducts.filter(function (p) { return p.off > 0; }));
    var newest = unique(allProducts.slice().sort(function (a,b) { return Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0); }));
    var men = unique(allProducts.filter(function (p) { return hasCategory(p, ['Men', "Men's Fashion"]); }));
    var women = unique(allProducts.filter(function (p) { return hasCategory(p, ['Women', "Women's Fashion"]); }));
    var undergarments = unique(allProducts.filter(function (p) { return hasCategory(p, ['Undergarments', 'Underwear', 'Lingerie']); }));
    var inspired = unique((recent.length ? recent.reduce(function (set, item) { return set.concat(allProducts.filter(function (p) { return p.id !== item.id && (clean(p.category) === clean(item.category) || hasCategory(p, item.labels || [])); })); }, []) : popular.concat(newest)));
    /* Explore More must always remain available, even if all products appear above. */
    var explore = allProducts.slice();
    root.innerHTML = '<div class="ft-home-wrap">' +
      categorySection(allProducts) +
      '<section class="ft-home-services"><a href="/search?info=shipping"><b>◈ Cash on Delivery</b><span>Available where supported</span></a><a href="/search?info=track-order"><b>⌁ Track Your Order</b><span>Check your delivery status</span></a><a href="/search?info=contact"><b>◌ Customer Support</b><span>We are here to help</span></a><a href="/search?info=returns"><b>↻ Easy Returns</b><span>See return information</span></a></section>' +
      banner('first', 'Everyday finds. Better value.', 'Discover practical picks for your routine.', '/search', 'Shop all') +
      productSection('Flash Sale', 'GENUINE SAVINGS', sale, 'ft-home-flash', { timer:true, key:'flash' }) +
      productSection('Inspired by Your Browsing', 'PICKED FOR YOU', inspired, '', { key:'inspired' }) +
      productSection('Recently Viewed', 'YOUR HISTORY', recent, '', { key:'recent' }) +
      productSection('Top Selling Products', 'TOP RATED BY CUSTOMERS', popular, '', { key:'top-rated' }) +
      productSection('Latest Products', 'JUST ADDED', newest, '', { key:'latest' }) +
      productSection('Undergarments', 'SHOP THE CATEGORY', undergarments, '', { key:'undergarments' }) +
      productSection("Men's Fashion", 'STYLE EDIT', men, '', { key:'men' }) +
      banner('men', 'Modern essentials for him.', 'Refresh your everyday wardrobe with confidence.', categoryHref('Men'), "Shop men's fashion") +
      productSection("Women's Fashion", 'STYLE EDIT', women, '', { key:'women' }) +
      '<section class="ft-home-section"><div class="ft-home-section-head"><div><span>DISCOVER MORE</span><h2>Explore More</h2></div></div><div class="ft-home-product-grid" id="ftExploreGrid"></div><div class="ft-home-load-wrap"><button id="ftExploreMore" type="button">Load More Products</button><p id="ftExploreStatus" aria-live="polite"></p></div></section>' +
      '<section class="ft-home-newsletter"><div><span>FLOWTRADE UPDATES</span><h2>Find your next favourite.</h2><p>New arrivals and useful shopping updates, when newsletter subscriptions become available.</p></div><form id="ftHomeNewsletter" novalidate="novalidate"><input type="email" required="required" aria-label="Email address" placeholder="Your email address" /><button type="submit">Subscribe</button><small id="ftNewsletterStatus" aria-live="polite"></small></form></section>' +
      '</div>';
    document.documentElement.classList.remove('ft-home-redesign-pending');
    bindSearch(); bindRows(); bindExplore(explore); bindNewsletter(); startFlashTimer();
  }
  function bindSearch() {
    var input = q('#ftHomeSearchInput'); if (!input) return;
    var suggestions = ['Search Baby Diapers', 'Search Laptop Bags', "Search Women's Handbags", 'Search Travel Backpacks', 'Search Sports Accessories'];
    var index = 0, active = true;
    function placeholder() { if (active && !input.value) input.placeholder = suggestions[index++ % suggestions.length]; }
    placeholder(); var timer = setInterval(placeholder, 2800);
    ['focus','input'].forEach(function (event) { input.addEventListener(event, function () { active = false; clearInterval(timer); input.placeholder = ''; }); });
  }
  function bindRows() {
    qa('[data-ft-row-previous]').forEach(function (button) {
      button.addEventListener('click', function () {
        var row = document.getElementById(button.getAttribute('data-ft-row-previous'));
        if (row) row.scrollBy({ left:-Math.max(220, Math.floor(row.clientWidth * 0.86)), behavior:'smooth' });
      });
    });
    qa('[data-ft-row-next]').forEach(function (button) {
      button.addEventListener('click', function () {
        var row = document.getElementById(button.getAttribute('data-ft-row-next'));
        if (row) row.scrollBy({ left:Math.max(220, Math.floor(row.clientWidth * 0.86)), behavior:'smooth' });
      });
    });
    qa('[data-ft-row-all]').forEach(function (button) {
      button.addEventListener('click', function () {
        var row = document.getElementById(button.getAttribute('data-ft-row-all'));
        if (!row) return;
        var expanded = row.classList.toggle('ft-home-row-expanded');
        button.textContent = expanded ? 'Show Less' : 'View All';
        if (!expanded) row.scrollIntoView({ behavior:'smooth', block:'nearest' });
      });
    });
  }
  function startFlashTimer() {
    var nodes = qa('[data-ft-flash-timer]'); if (!nodes.length) return;
    function tick() {
      var now = new Date(), end = new Date(now);
      end.setHours(24, 0, 0, 0);
      var seconds = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000));
      var hours = Math.floor(seconds / 3600), minutes = Math.floor((seconds % 3600) / 60), secs = seconds % 60;
      var value = String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      nodes.forEach(function (node) { node.textContent = value; });
    }
    tick(); setInterval(tick, 1000);
  }
  function bindExplore(items) {
    var grid = q('#ftExploreGrid'), button = q('#ftExploreMore'), status = q('#ftExploreStatus'), cursor = 0;
    if (!grid || !button) return;
    function next() { button.disabled = true; button.textContent = 'Loading…'; var batch = items.slice(cursor, cursor + 30); cursor += batch.length; grid.insertAdjacentHTML('beforeend', batch.map(productCard).join('')); var done = cursor >= items.length; button.hidden = done; status.textContent = done ? (items.length ? 'All available products are shown.' : 'No additional products to show.') : ''; button.disabled = false; button.textContent = 'Load More Products'; }
    button.addEventListener('click', next); next();
  }
  function bindNewsletter() {
    var form = q('#ftHomeNewsletter'), input = form && q('input', form), status = q('#ftNewsletterStatus'); if (!form || !input) return;
    form.addEventListener('submit', function (event) { event.preventDefault(); status.textContent = input.checkValidity() ? 'Newsletter signup is not enabled yet. Your email was not saved.' : 'Enter a valid email address.'; });
  }
  function installStyles() {
    if (q('#ftHomepageRedesignStyles')) return;
    var style = document.createElement('style'); style.id = 'ftHomepageRedesignStyles';
    style.textContent = '.ft-home-shell{background:#f7f8fb;padding:0 0 54px}.ft-home-wrap{width:min(1180px,calc(100% - 32px));margin:auto}.ft-home-search{padding:18px 0}.ft-home-search form{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #e0e7ef;border-radius:12px;padding:7px 8px 7px 16px;box-shadow:0 8px 25px rgba(16,42,67,.05)}.ft-home-search span{font-size:22px;color:#486581}.ft-home-search input{border:0;outline:0;min-width:0;flex:1;padding:10px;font:inherit}.ft-home-search button,.ft-home-load-wrap button,.ft-home-newsletter button{border:0;border-radius:8px;background:#ff5b2e;color:#fff;padding:12px 18px;font-weight:800;cursor:pointer}.ft-home-section{padding:28px 0}.ft-home-section-head{display:flex;align-items:end;justify-content:space-between;margin-bottom:14px}.ft-home-section-head span,.ft-home-newsletter span{font-size:11px;font-weight:800;letter-spacing:.1em;color:#ff5b2e}.ft-home-section-head h2{color:#102a43;font-size:25px;margin:5px 0 0}.ft-home-categories{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;overflow:auto}.ft-home-category-card{background:#fff;border:1px solid #e4eaf0;border-radius:10px;color:#102a43;display:block;min-width:130px;overflow:hidden;text-decoration:none}.ft-home-category-card img{display:block;width:100%;aspect-ratio:1.35;object-fit:cover;transition:transform .25s}.ft-home-category-card span{display:block;font-size:13px;font-weight:700;padding:10px}.ft-home-category-card:hover img{transform:scale(1.05)}.ft-home-services{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:4px 0 28px}.ft-home-services a{background:#fff;border:1px solid #e4eaf0;border-radius:10px;color:#102a43;padding:14px;text-decoration:none}.ft-home-services b,.ft-home-services span{display:block}.ft-home-services b{font-size:14px}.ft-home-services span{font-size:12px;color:#718096;margin-top:5px}.ft-home-banner{min-height:205px;border-radius:14px;overflow:hidden;padding:30px 38px;display:flex;align-items:center;position:relative;color:#fff;text-decoration:none;background:linear-gradient(110deg,#ff542c,#f79d24);margin:10px 0 4px}.ft-home-banner-men{background:linear-gradient(110deg,#102a43,#255a89)}.ft-home-banner div{position:relative;z-index:1;max-width:470px}.ft-home-banner small{font-weight:800;letter-spacing:.1em}.ft-home-banner h2{font-size:31px;margin:9px 0}.ft-home-banner p{margin:0 0 17px}.ft-home-banner i{position:absolute;width:260px;height:260px;border-radius:50%;right:6%;background:rgba(255,255,255,.17);box-shadow:-70px 45px 0 rgba(255,255,255,.09);transition:transform .35s}.ft-home-banner:hover i{transform:scale(1.14) translateX(-12px)}.ft-home-product-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.ft-home-card{background:#fff;border:1px solid #e4eaf0;border-radius:10px;overflow:hidden;min-width:0;transition:transform .2s,box-shadow .2s}.ft-home-card:hover{transform:translateY(-3px);box-shadow:0 10px 22px rgba(16,42,67,.1)}.ft-home-image{display:block;position:relative;background:#f2f4f7}.ft-home-image img{display:block;width:100%;aspect-ratio:1;object-fit:cover}.ft-home-image span{position:absolute;top:8px;right:8px;background:#ff5b2e;color:#fff;border-radius:15px;padding:4px 7px;font-size:11px;font-weight:800}.ft-home-card-copy{padding:10px}.ft-home-category{font-size:10px;color:#718096;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ft-home-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:#102a43;font-size:13px;font-weight:700;line-height:1.38;margin:5px 0;text-decoration:none;min-height:36px}.ft-home-price{font-size:13px;font-weight:800;color:#102a43}.ft-home-price del{display:block;color:#9aa8b8;font-size:11px;font-weight:500}.ft-home-load-wrap{text-align:center;padding:22px}.ft-home-load-wrap button:disabled{opacity:.65}.ft-home-load-wrap p{color:#718096;font-size:13px}.ft-home-newsletter{margin-top:20px;background:linear-gradient(105deg,#fff0df,#ffd5a2);border-radius:14px;padding:32px 38px;display:flex;gap:28px;align-items:center;justify-content:space-between}.ft-home-newsletter h2{color:#102a43;margin:8px 0;font-size:28px}.ft-home-newsletter p{margin:0;color:#486581}.ft-home-newsletter form{display:flex;flex-wrap:wrap;gap:8px;max-width:470px}.ft-home-newsletter input{border:1px solid #d8b98e;border-radius:8px;padding:12px;min-width:230px;font:inherit}.ft-home-newsletter small{width:100%;color:#486581}@media(max-width:900px){.ft-home-product-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.ft-home-categories{grid-template-columns:repeat(4,1fr)}.ft-home-services{grid-template-columns:repeat(2,1fr)}}@media(max-width:580px){.ft-home-wrap{width:min(100% - 22px,1180px)}.ft-home-product-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.ft-home-categories{display:flex}.ft-home-category-card{min-width:132px}.ft-home-section{padding:20px 0}.ft-home-section-head h2{font-size:21px}.ft-home-banner{padding:24px;min-height:190px}.ft-home-banner h2{font-size:25px}.ft-home-services{gap:8px}.ft-home-newsletter{padding:25px;display:block}.ft-home-newsletter form{margin-top:18px}.ft-home-newsletter input{width:100%;min-width:0}}'; document.head.appendChild(style);
  }
  function installRefinementStyles() {
    if (q('#ftHomepageRefinementStyles')) return;
    var style = document.createElement('style'); style.id = 'ftHomepageRefinementStyles';
    style.textContent = '.ft-home-row-section .ft-home-section-head,.ft-home-category-section .ft-home-section-head{align-items:center}.ft-home-row-controls{display:flex;gap:8px;align-items:center}.ft-home-view-all,.ft-home-row-next,.ft-home-row-previous{border:1px solid #ff5b2e;background:#fff;color:#d94720;border-radius:8px;font:inherit;font-size:13px;font-weight:800;cursor:pointer}.ft-home-view-all{padding:9px 12px}.ft-home-row-next,.ft-home-row-previous{width:38px;height:38px;font-size:28px;line-height:1}.ft-home-product-row{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 60px)/6);gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding:2px 1px 10px}.ft-home-product-row::-webkit-scrollbar,.ft-home-category-row::-webkit-scrollbar{display:none}.ft-home-product-row .ft-home-card{scroll-snap-align:start}.ft-home-product-row-expanded{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));grid-auto-flow:row;overflow:visible}.ft-home-category-row{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 60px)/6);grid-template-columns:none;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.ft-home-category-row .ft-home-category-card{min-width:0;scroll-snap-align:start}.ft-home-card-meta{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;font-size:11px;line-height:1.25}.ft-home-rating{color:#c78300;font-weight:800}.ft-home-rating em{color:#718096;font-style:normal;font-weight:600}.ft-home-sold{color:#e25525;font-weight:800}.ft-home-flash-timer{display:flex;gap:7px;align-items:center;margin-top:8px;font-size:12px;color:#52667d}.ft-home-flash-timer span{color:#52667d!important;letter-spacing:0!important}.ft-home-flash-timer b{background:#102a43;border-radius:6px;color:#fff;padding:4px 7px;letter-spacing:.06em}@media(max-width:900px){.ft-home-product-row,.ft-home-category-row{grid-auto-columns:calc((100% - 36px)/4)}.ft-home-product-row-expanded{grid-template-columns:repeat(4,minmax(0,1fr))}}@media(max-width:580px){.ft-home-row-section .ft-home-section-head,.ft-home-category-section .ft-home-section-head{align-items:flex-end}.ft-home-row-controls{gap:5px}.ft-home-view-all{padding:8px 9px;font-size:12px}.ft-home-product-row,.ft-home-category-row{grid-auto-columns:calc((100% - 12px)/2);gap:9px}.ft-home-product-row-expanded{grid-template-columns:repeat(2,minmax(0,1fr))}.ft-home-row-next,.ft-home-row-previous{width:34px;height:34px}.ft-home-flash-timer{font-size:11px}}';
    document.head.appendChild(style);
  }
  function collectionDetails(key) {
    var recentIds = readJSON('ft_recent_products', []), recent = unique(recentIds.map(function (id) { return allProducts.filter(function (p) { return p.id === id; })[0]; }));
    var newest = unique(allProducts.slice().sort(function (a,b) { return Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0); }));
    var topRated = unique(allProducts.filter(function (p) { return ratings[p.id] && ratings[p.id].five > 0; }).sort(function (a,b) { var ar = ratings[a.id], br = ratings[b.id]; return (br.average - ar.average) || (br.count - ar.count) || (Number(sales[b.id] || 0) - Number(sales[a.id] || 0)); }));
    var map = {
      'flash': ['Flash Sale', allProducts.filter(function (p) { return p.off > 0; })],
      'recent': ['Recently Viewed', recent],
      'top-rated': ['Top Selling Products', topRated],
      'latest': ['Latest Products', newest],
      'undergarments': ['Undergarments', allProducts.filter(function (p) { return hasCategory(p, ['Undergarments', 'Underwear', 'Lingerie']); })],
      'men': ["Men's Fashion", allProducts.filter(function (p) { return hasCategory(p, ['Men', "Men's Fashion"]); })],
      'women': ["Women's Fashion", allProducts.filter(function (p) { return hasCategory(p, ['Women', "Women's Fashion"]); })],
      'inspired': ['Inspired by Your Browsing', recent.length ? recent.reduce(function (set, item) { return set.concat(allProducts.filter(function (p) { return p.id !== item.id && (clean(p.category) === clean(item.category) || hasCategory(p, item.labels || [])); })); }, []) : newest]
    };
    return map[key] || ['Products', allProducts];
  }
  function renderCollectionRoute(key) {
    var details = collectionDetails(key), title = details[0], products = unique(details[1]);
    var main = q('main'); if (main) main.style.display = 'none';
    var root = document.createElement('div'); root.id = 'ftCollectionResults'; root.className = 'ft-home-shell';
    root.innerHTML = '<div class="ft-home-wrap"><section class="ft-home-section"><div class="ft-home-section-head"><div><span>FLOWTRADE COLLECTION</span><h2>' + esc(title) + '</h2></div><a class="ft-home-view-all" href="/">Home</a></div>' + (products.length ? '<div class="ft-home-product-grid" id="ftCollectionGrid"></div><div class="ft-home-load-wrap"><button id="ftCollectionLoadMore" type="button">Load More Products</button><p id="ftCollectionStatus" aria-live="polite"></p></div>' : '<p class="ft-home-empty">No products are available in this collection yet.</p>') + '</section></div>';
    (q('header') || document.body).insertAdjacentElement('afterend', root);
    var grid = q('#ftCollectionGrid'), button = q('#ftCollectionLoadMore'), status = q('#ftCollectionStatus'), cursor = 0;
    if (!grid || !button) return;
    function loadBatch() {
      button.disabled = true; button.textContent = 'Loading…';
      var batch = products.slice(cursor, cursor + 60); cursor += batch.length;
      grid.insertAdjacentHTML('beforeend', batch.map(productCard).join(''));
      var complete = cursor >= products.length;
      button.hidden = complete;
      status.textContent = complete ? ('Showing all ' + products.length + ' products.') : ('Showing ' + cursor + ' of ' + products.length + ' products.');
      button.disabled = false; button.textContent = 'Load More Products';
    }
    button.addEventListener('click', loadBatch); loadBatch();
  }
  function homepageOnly() { return location.pathname === '/' || location.pathname === '/index.html'; }
  function rerenderHomepage() {
    var root = q('#ftHomepageRedesign'), search = q('#ftHomepageSearch');
    if (root) root.parentNode.removeChild(root);
    if (search) search.parentNode.removeChild(search);
    rowSerial = 0; render();
  }
  function waitForCoreCatalog() {
    var attempts = 0;
    var check = function () {
      var coreProducts = Array.isArray(window.LUXORA_PRODUCTS) ? window.LUXORA_PRODUCTS : [];
      var pageProducts = liveCardProducts();
      if (coreProducts.length || pageProducts.length) {
        allProducts = coreProducts.length ? coreProducts : pageProducts;
        render(); return;
      }
      attempts++;
      if (attempts < 8) return setTimeout(check, 350);
    };
    check();
  }
  function start() {
    rememberViewedProduct();
    var collection = location.pathname === '/search' ? String(new URLSearchParams(location.search).get('ftCollection') || '') : '';
    if (collection) {
      installStyles(); installRefinementStyles();
      Promise.all([loadCatalog(), loadSales(), loadReviews()]).then(function (results) {
        allProducts = results[0]; sales = results[1] || {}; ratings = ratingIndex(results[2]); renderCollectionRoute(collection);
      });
      return;
    }
    if (!homepageOnly()) return;
    installStyles(); installRefinementStyles();
    /* Render immediately from the core cache. Non-essential sales and review
       data waits until the first homepage paint has completed. */
    var cached = Array.isArray(window.LUXORA_PRODUCTS) ? window.LUXORA_PRODUCTS : liveCardProducts();
    if (cached.length) { allProducts = cached; render(); }
    else {
      waitForCoreCatalog();
      setTimeout(function () { if (!allProducts.length) loadCatalog().then(function (products) { if (products.length) { allProducts = products; render(); } }); }, 3000);
    }
    setTimeout(function () {
      Promise.all([loadSales(), loadReviews()]).then(function (results) {
        sales = results[0] || {}; ratings = ratingIndex(results[1]);
        if (q('#ftHomepageRedesign')) rerenderHomepage();
      });
    }, 650);
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
}());
