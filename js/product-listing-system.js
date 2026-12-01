/*
 * FlowTrade Product Listing System
 * Loads AFTER core-app.js. It replaces only the product Add/Edit controls.
 * No storefront, checkout, order, campaign, or authentication behaviour is changed.
 */
(function () {
  'use strict';
  if (!/\/p\/flowtrade-admin(?:\.html)?\/?$/i.test(location.pathname)) return;
  window.__ftplUseProductListing = true;

  var cfg = window.LUXORA_CONFIG || {};
  var state = null;
  var observer = null;
  var saveTimer = null;
  var svg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  function el(id) { return document.getElementById(id); }
  function escapeHtml(value) { var n = document.createElement('div'); n.textContent = String(value == null ? '' : value); return n.innerHTML; }
  function safeArray(value) { return Array.isArray(value) ? value : []; }
  function productId(product) { return String(product && (product.productId || product.id) || ''); }
  function productFor(id) { return safeArray(window.__ftaProducts).filter(function (item) { return productId(item) === String(id); })[0] || null; }
  function readMetadata(product) {
    var raw = product && product.listingMetadata, data = raw;
    try { if (typeof raw === 'string') data = JSON.parse(raw || '{}'); } catch (_) { data = {}; }
    return data && typeof data === 'object' ? data : {};
  }
  function categories() {
    var seen = {}, output = [];
    function add(value) {
      var item = typeof value === 'string' ? { name: value, navLabel: value, visible: true } : value;
      var name = String(item && (item.name || item.navLabel) || '').trim(), key = name.toLowerCase();
      if (!name || item.visible === false || seen[key]) return;
      seen[key] = true; output.push({ name: name, navLabel: String(item.navLabel || name) });
    }
    safeArray((window.__flowTradeWebsiteState || {}).categories).forEach(add);
    safeArray(window.__ftaProducts).forEach(function (product) { String(product && product.category || '').split(',').forEach(function (name) { add(name.trim()); }); });
    ['Men', "Women's Bags Collection", 'Baby', 'Laptop Bag', 'Sports / Outdoors', 'Sale', 'Women', 'Travelling Bag', 'Fashion', 'School Bag', 'Diaper Bag', 'Collage Bag', 'Backpacks', 'Laptop & Office Bags', 'Crossbody & Messenger Bags', 'Waist Bags & Pouches', 'Travel & Duffel Bags', 'Wallets & Cardholders', 'Handbags & Shoulder Bags', 'Tote Bags', 'Crossbody & Sling Bags', 'Unisex Backpack', 'Clutches & Wallets', 'Bridal Bags'].forEach(add);
    return output;
  }
  function api(action, payload) {
    var user = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!user) return Promise.reject(new Error('Please sign in to Admin again.'));
    return user.getIdToken().then(function (token) {
      return fetch(String(cfg.ORDER_API_URL || ''), {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(Object.assign({ action: action, firebaseIdToken: token }, payload || {}))
      });
    }).then(function (response) {
      return response.text().then(function (text) {
        var data; try { data = JSON.parse(text); } catch (_) { throw new Error('Admin server returned an invalid response.'); }
        if (!response.ok || !data || !data.success) throw new Error(data && data.message || 'Product could not be saved.');
        return data;
      });
    });
  }
  function toDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader(); reader.onload = function () { resolve(reader.result); }; reader.onerror = reject; reader.readAsDataURL(file);
    });
  }
  function upload(file) {
    if (!file || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type || '') || file.size > 4 * 1024 * 1024) {
      return Promise.reject(new Error('Use a JPG, PNG, WEBP, or GIF image under 4 MB.'));
    }
    return toDataUrl(file).then(function (imageData) { return api('admin_upload_product_image', { imageData: imageData, fileName: file.name }); });
  }
  function setStatus(message, isError) {
    var box = el('ftplStatus'); if (!box) return;
    box.textContent = message || ''; box.className = 'ftpl-status' + (isError ? ' error' : '');
  }
  function normalizeUrls(value) {
    var seen = {};
    return safeArray(value).map(function (url) { return String(url || '').trim(); }).filter(function (url) {
      if (!/^https?:\/\//i.test(url) || seen[url]) return false; seen[url] = true; return true;
    }).slice(0, 8);
  }
  function field(name) { return el('ftpl' + name); }
  function route() {
    var params = new URLSearchParams(location.search), mode = params.get('ftpl');
    if (mode === 'new') return { id: '' };
    if (mode === 'edit' && params.get('productId')) return { id: params.get('productId') };
    return null;
  }
  function setRoute(id) {
    var url = new URL(location.href); url.searchParams.set('ftpl', id ? 'edit' : 'new');
    if (id) url.searchParams.set('productId', id); else url.searchParams.delete('productId');
    history.replaceState({ ftpl: true }, '', url.pathname + url.search + url.hash);
  }
  function clearRoute() {
    var url = new URL(location.href); url.searchParams.delete('ftpl'); url.searchParams.delete('productId');
    history.replaceState({}, '', url.pathname + url.search + url.hash);
  }
  function recoveryKey(id) { return 'flowtrade-product-editor-' + (id || 'new'); }
  function collectRecovery() {
    if (!state || !field('Title')) return null;
    return { title: field('Title').value, sku: field('Sku').value, url: field('Url').value, price: field('Price').value, oldPrice: field('OldPrice').value, stock: field('Stock').value, status: field('StatusField').value, sizes: field('Sizes').value, colors: field('Colors').value, description: field('Description').innerHTML, highlights: editorPlainText(field('Highlights')), categories: state.categories, mainImage: state.mainImage, images: state.images, variants: state.variants };
  }
  function queueRemember() {
    clearTimeout(saveTimer); saveTimer = setTimeout(function () { try { sessionStorage.setItem(recoveryKey(state && state.id), JSON.stringify(collectRecovery())); } catch (_) {} }, 120);
  }
  function readRecovery(id) { try { return JSON.parse(sessionStorage.getItem(recoveryKey(id)) || 'null'); } catch (_) { return null; } }
  function forgetRecovery(id) { try { sessionStorage.removeItem(recoveryKey(id)); } catch (_) {} }
  function selectedCategories() { return state.categories.slice(); }
  function textWords(text) { return String(text || '').toLowerCase().replace(/bags?/g, ' bag ').split(/[^a-z0-9]+/).filter(function (word) { return word.length > 2; }); }
  function wordRoot(word) { return String(word || '').replace(/(ies)$/,'y').replace(/s$/,''); }
  function suggestedCategories() {
    var search = field('CategorySearch'), query = String(search && search.value || '').trim().toLowerCase(), words = textWords(query || field('Title').value), list = categories();
    if (query) return list.filter(function (category) { return String(category.name + ' ' + category.navLabel).toLowerCase().indexOf(query) >= 0; });
    return words.length ? list.filter(function (category) {
      var candidateWords = textWords(String(category.name + ' ' + (category.navLabel || ''))).map(wordRoot);
      return words.map(wordRoot).some(function (word) { return candidateWords.indexOf(word) >= 0; });
    }) : list;
  }
  function renderCategories() {
    var selected = el('ftplSelectedCategories'), suggestions = el('ftplCategorySuggestions'), menu = el('ftplCategoryMenu'), search = field('CategorySearch'), matches = suggestedCategories().filter(function (item) { return state.categories.indexOf(item.name) < 0; });
    selected.innerHTML = selectedCategories().map(function (name) {
      return '<button type="button" class="ftpl-chip chosen" data-ftpl-remove-category="' + escapeHtml(name) + '">' + escapeHtml(name) + ' <b>×</b></button>';
    }).join('') || '<span class="ftpl-muted">Choose one or more categories below.</span>';
    suggestions.innerHTML = matches.map(function (item) {
      return '<button type="button" class="ftpl-chip" data-ftpl-add-category="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</button>';
    }).join('') || '<span class="ftpl-muted">No matching Website category. Try searching by a different word.</span>';
    menu.innerHTML = search && search.value.trim() ? matches.map(function (item) { return '<button type="button" data-ftpl-add-category="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + '</button>'; }).join('') || '<span>No matching category</span>' : '';
    menu.hidden = !(search && search.value.trim());
  }
  function renderImages() {
    var main = el('ftplMainPreview'), gallery = el('ftplGallery');
    main.innerHTML = state.mainImage ? '<img src="' + escapeHtml(state.mainImage) + '" alt="Main product image"/><button class="ftpl-image-remove" type="button" data-ftpl-remove-main="1">Remove</button>' : '<span>Upload a main image</span>';
    gallery.innerHTML = state.images.map(function (url, index) {
      return '<figure draggable="true" data-ftpl-image-index="' + index + '"><img src="' + escapeHtml(url) + '" alt="Additional product image ' + (index + 1) + '"/><button type="button" data-ftpl-remove-image="' + index + '" aria-label="Remove image">×</button></figure>';
    }).join('') || '<span class="ftpl-muted">Additional images will appear here.</span>';
    updateProgress();
  }
  function renderVariants() {
    el('ftplVariants').innerHTML = state.variants.map(function (variant, index) {
      return '<div class="ftpl-variant-row"><input data-ftpl-var-name="' + index + '" value="' + escapeHtml(variant.name) + '" placeholder="Variant, e.g. Black / Large"/><input data-ftpl-var-sku="' + index + '" value="' + escapeHtml(variant.sku) + '" placeholder="Variant SKU (optional)"/><input data-ftpl-var-stock="' + index + '" type="number" min="0" value="' + escapeHtml(variant.stock) + '" placeholder="Stock"/><button type="button" data-ftpl-remove-variant="' + index + '" aria-label="Remove variant">×</button></div>';
    }).join('') || '<p class="ftpl-muted">Use Sizes and Colors for your standard options, or add variants here.</p>';
  }
  function editorPlainText(node) {
    var text = String(node && (node.innerText || node.textContent) || '').replace(/\u00a0/g, ' ').replace(/\r/g, '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
    return text.join('\n');
  }
  function plainTextHtml(value) { return escapeHtml(String(value || '')).replace(/\n/g, '<br/>'); }
  function updateProgress() {
    if (!state || !el('ftplProgress')) return;
    var checks = [
      !!field('Title').value.trim() && state.categories.length > 0,
      !!state.mainImage,
      field('Price').value !== '' && field('Stock').value !== '' && validNumber(field('Price').value) && validNumber(field('Stock').value),
      !!editorPlainText(field('Description')),
      !!editorPlainText(field('Highlights'))
    ];
    Array.prototype.forEach.call(document.querySelectorAll('[data-ftpl-section-link]'), function (button, index) {
      button.classList.toggle('done', !!checks[index]);
    });
    el('ftplProgress').textContent = checks.filter(Boolean).length + ' / ' + checks.length + ' sections ready';
  }
  function html() {
    return '<section class="ftpl-page" aria-label="Product listing editor">' +
      '<header class="ftpl-heading"><div><div class="ftpl-crumb">Products / ' + (state.id ? 'Edit product' : 'Add new product') + '</div><h1>' + (state.id ? 'Edit Product' : 'Create a New Product') + '</h1><p>' + (state.id ? 'Update this listing without changing its product ID.' : 'Build a complete, professional product listing.') + '</p></div><button type="button" id="ftplBack" class="ftpl-secondary">← Back to Products</button></header>' +
      '<div class="ftpl-layout"><aside class="ftpl-progress"><b>Listing progress</b><span id="ftplProgress">0 / 5 sections ready</span><nav>' +
      ['Basic information','Product images','Price, stock & variants','Product description','Product highlights'].map(function (label, index) { return '<button type="button" data-ftpl-section-link="' + index + '" data-ftpl-jump="ftplSection' + index + '"><i>' + (index + 1) + '</i>' + label + '</button>'; }).join('') +
      '</nav></aside><div class="ftpl-form" role="form">' +
      '<section id="ftplSection0" class="ftpl-card"><div class="ftpl-card-head"><span>01</span><div><h2>Basic information</h2><p>Core product information used throughout FlowTrade.</p></div></div><div class="ftpl-fields"><label class="wide">Product title *<input id="ftplTitle" autocomplete="off"/></label><label>SKU <input id="ftplSku" placeholder="Generated automatically" readonly/></label><label>Product URL <input id="ftplUrl" type="url" placeholder="Automatic if left blank"/></label><div class="wide ftpl-category-search"><label>Search existing website categories<input id="ftplCategorySearch" autocomplete="off" placeholder="Type to find a category, or use title suggestions"/></label><div id="ftplCategoryMenu" class="ftpl-category-menu" hidden="hidden"></div></div><div class="wide"><label>Selected categories *</label><div id="ftplSelectedCategories" class="ftpl-chips"></div><div id="ftplCategorySuggestions" class="ftpl-chips suggestions"></div></div></div></section>' +
      '<section id="ftplSection1" class="ftpl-card"><div class="ftpl-card-head"><span>02</span><div><h2>Product images</h2><p>One main image and up to eight additional images.</p></div></div><div class="ftpl-media-grid"><div><div id="ftplMainPreview" class="ftpl-main-preview"></div><label class="ftpl-drop" id="ftplMainDrop">Drop a main image here <em>or browse files</em><input id="ftplMainFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif"/></label></div><div><div class="ftpl-gallery-caption">Additional images <span>Drag thumbnails to reorder</span></div><label class="ftpl-drop" id="ftplGalleryDrop">Drop additional images here <em>or browse files</em><input id="ftplGalleryFiles" type="file" multiple="multiple" accept="image/jpeg,image/png,image/webp,image/gif"/></label><div id="ftplGallery" class="ftpl-gallery"></div></div></div></section>' +
      '<section id="ftplSection2" class="ftpl-card"><div class="ftpl-card-head"><span>03</span><div><h2>Price, stock & variants</h2><p>Use direct values for standard catalog and inventory compatibility.</p></div></div><div class="ftpl-fields"><label>Sale price *<input id="ftplPrice" type="number" min="0" step="0.01"/></label><label>Old price <input id="ftplOldPrice" type="number" min="0" step="0.01"/></label><label>Stock quantity *<input id="ftplStock" type="number" min="0" step="1"/></label><label>Product status <select id="ftplStatusField"><option>Active</option><option>Draft</option><option>Inactive</option></select></label><label>Sizes <input id="ftplSizes" placeholder="S, M, L, XL"/></label><label>Colors <input id="ftplColors" placeholder="Black, White"/></label></div><div class="ftpl-subhead">Optional variants</div><div id="ftplVariants" class="ftpl-repeat"></div><button type="button" id="ftplAddVariant" class="ftpl-add">' + svg + ' Add variant</button></section>' +
      '<section id="ftplSection3" class="ftpl-card"><div class="ftpl-card-head"><span>04</span><div><h2>Product description</h2><p>Formatted product content shown on the public product page.</p></div></div><div class="ftpl-editor-tools"><button type="button" data-ftpl-editor="Description" data-ftpl-format="bold"><b>B</b></button><button type="button" data-ftpl-editor="Description" data-ftpl-format="italic"><i>I</i></button><button type="button" data-ftpl-editor="Description" data-ftpl-format="underline"><u>U</u></button><button type="button" data-ftpl-editor="Description" data-ftpl-format="formatBlock" data-ftpl-value="h3">Heading</button><button type="button" data-ftpl-editor="Description" data-ftpl-format="formatBlock" data-ftpl-value="p">Paragraph</button><button type="button" data-ftpl-editor="Description" data-ftpl-format="insertUnorderedList">• List</button><button type="button" data-ftpl-editor="Description" data-ftpl-format="insertOrderedList">1. List</button></div><div id="ftplDescription" class="ftpl-editor" contenteditable="true" data-placeholder="Write the product description…"></div></section>' +
      '<section id="ftplSection4" class="ftpl-card"><div class="ftpl-card-head"><span>05</span><div><h2>Product highlights</h2><p>Write short customer-facing benefits. One line becomes one public highlight.</p></div></div><div class="ftpl-editor-tools"><button type="button" data-ftpl-editor="Highlights" data-ftpl-format="bold"><b>B</b></button><button type="button" data-ftpl-editor="Highlights" data-ftpl-format="italic"><i>I</i></button><button type="button" data-ftpl-editor="Highlights" data-ftpl-format="underline"><u>U</u></button><button type="button" data-ftpl-editor="Highlights" data-ftpl-format="insertUnorderedList">• List</button></div><div id="ftplHighlights" class="ftpl-editor ftpl-highlights-editor" contenteditable="true" data-placeholder="Write each product highlight on a new line…"></div></section>' +
      '<div class="ftpl-actions"><div id="ftplStatus" class="ftpl-status" role="status"></div><button type="button" id="ftplDraft" class="ftpl-secondary">Save as Draft</button><button type="button" id="ftplSubmit" class="ftpl-primary">Submit</button></div>' +
      '</div></div></section>';
  }
  function initialState(id) {
    var product = id ? productFor(id) : null, meta = readMetadata(product);
    state = {
      id: productId(product), images: normalizeUrls(product && product.detailImageUrls), mainImage: String(product && product.imageUrl || ''),
      categories: String(product && product.category || '').split(',').map(function (value) { return value.trim(); }).filter(Boolean),
      variants: safeArray(meta.variants).map(function (x) { return { name: String(x.name || ''), sku: String(x.sku || ''), stock: String(x.stock == null ? '' : x.stock) }; }),
      product: product || {}, metadata: meta, recovery: readRecovery(productId(product)), saving: false
    };
  }
  function fillFields() {
    var p = state.product;
    field('Title').value = p.title || ''; field('Sku').value = p.sku || ''; field('Url').value = p.url || '';
    field('Price').value = p.price != null ? p.price : ''; field('OldPrice').value = p.oldPrice != null ? p.oldPrice : '';
    field('Stock').value = p.stock != null ? p.stock : 0; field('StatusField').value = p.status || 'Active'; field('Sizes').value = p.sizes || ''; field('Colors').value = p.colors || '';
    field('Description').innerHTML = p.description || ''; field('Highlights').innerHTML = plainTextHtml(p.highlights || '');
    var recovered = state.recovery;
    if (recovered) {
      field('Title').value = recovered.title || ''; field('Sku').value = recovered.sku || ''; field('Url').value = recovered.url || '';
      field('Price').value = recovered.price || ''; field('OldPrice').value = recovered.oldPrice || ''; field('Stock').value = recovered.stock == null ? '' : recovered.stock;
      field('StatusField').value = recovered.status || 'Active'; field('Sizes').value = recovered.sizes || ''; field('Colors').value = recovered.colors || '';
      field('Description').innerHTML = recovered.description || ''; field('Highlights').innerHTML = plainTextHtml(recovered.highlights || '');
      state.categories = safeArray(recovered.categories); state.mainImage = recovered.mainImage || ''; state.images = normalizeUrls(recovered.images); state.variants = safeArray(recovered.variants);
      setStatus('Recovered unsaved form changes from this browser.');
    }
    renderCategories(); renderImages(); renderVariants(); updateProgress();
  }
  function makeSku() {
    if (state.id || field('Sku').value) return;
    var words = field('Title').value.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 26);
    field('Sku').value = words ? 'FT-' + words + '-' + Date.now().toString().slice(-6) : '';
  }
  function uploadFiles(files, main) {
    var list = Array.prototype.slice.call(files || []); if (!list.length) return;
    var completed = 0;
    setStatus('Uploading image 0 of ' + list.length + '…');
    list.reduce(function (chain, file) {
      return chain.then(function () {
        if (!main && state.images.length >= 8) return;
        return upload(file).then(function (result) {
          if (main) state.mainImage = result.imageUrl; else state.images = normalizeUrls(state.images.concat([result.imageUrl]));
          completed++; renderImages(); setStatus('Uploading image ' + completed + ' of ' + list.length + '…');
        });
      });
    }, Promise.resolve()).then(function () { setStatus('Images uploaded.'); queueRemember(); }).catch(function (error) { setStatus(error.message, true); });
  }
  function loadFromForm() {
    var variants = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-ftpl-var-name]'), function (input) { var i = Number(input.dataset.ftplVarName), sku = document.querySelector('[data-ftpl-var-sku="' + i + '"]').value.trim(), stock = document.querySelector('[data-ftpl-var-stock="' + i + '"]').value; if (input.value.trim() || sku || stock) variants.push({ name: input.value.trim(), sku: sku, stock: Math.max(0, Number(stock || 0)) }); });
    return { variants: variants, highlights: editorPlainText(field('Highlights')) };
  }
  function validNumber(value) { return value === '' || (isFinite(Number(value)) && Number(value) >= 0); }
  function save(asDraft) {
    if (state.saving) return;
    var title = field('Title').value.trim(), price = field('Price').value, stock = field('Stock').value;
    if (!title || !state.categories.length || !state.mainImage || price === '' || stock === '' || !validNumber(price) || !validNumber(stock)) {
      setStatus('Add a title, category, main image, valid sale price, and valid stock quantity.', true); return;
    }
    var data = loadFromForm(), existed = !!state.id; state.saving = true;
    var button = asDraft ? el('ftplDraft') : el('ftplSubmit'); button.disabled = true; button.textContent = asDraft ? 'Saving draft…' : (state.id ? 'Saving changes…' : 'Publishing…');
    var metadata = Object.assign({}, state.metadata || {}, { version: 1, variants: data.variants });
    var payload = { title: title, sku: field('Sku').value.trim(), url: field('Url').value.trim(), category: state.categories.join(', '), price: Number(price), oldPrice: Number(field('OldPrice').value || 0), stock: Math.max(0, Math.floor(Number(stock))), status: asDraft ? 'Draft' : (state.id ? field('StatusField').value : 'Active'), sizes: field('Sizes').value.trim(), colors: field('Colors').value.trim(), imageUrl: state.mainImage, description: field('Description').innerHTML.trim(), detailImagesTouched: true, highlightsTouched: true, productStorage: JSON.stringify({ detailImageUrls: state.images, highlights: data.highlights }), listingMetadata: metadata };
    if (state.id) payload.productId = state.id;
    api(state.id ? 'admin_update_product' : 'admin_create_product', payload).then(function (result) {
      var saved = result.product || {}, id = productId(saved) || state.id, list = safeArray(window.__ftaProducts).filter(function (item) { return productId(item) !== id; });
      list.push(saved); window.__ftaProducts = list;
      var oldId = state.id; state.id = id; state.product = saved; forgetRecovery(oldId); forgetRecovery(id); setRoute(id);
      setStatus(asDraft ? 'Draft saved. It remains unpublished.' : (existed ? 'Product updated successfully.' : 'Product published successfully.'));
      if (!asDraft) setTimeout(backToProducts, 650);
    }).catch(function (error) { setStatus(error.message || 'Product could not be saved.', true); }).then(function () { state.saving = false; button.disabled = false; button.textContent = asDraft ? 'Save as Draft' : 'Submit'; });
  }
  function bind() {
    field('Title').addEventListener('input', function () { makeSku(); renderCategories(); updateProgress(); queueRemember(); });
    field('CategorySearch').addEventListener('input', renderCategories);
    ['Price','Stock','Description','Highlights'].forEach(function (name) { field(name).addEventListener('input', function () { updateProgress(); queueRemember(); }); });
    document.querySelector('.ftpl-page').addEventListener('change', function () { updateProgress(); queueRemember(); });
    el('ftplBack').onclick = backToProducts; el('ftplDraft').onclick = function () { save(true); }; el('ftplSubmit').onclick = function () { save(false); };
    el('ftplAddVariant').onclick = function () { state.variants.push({ name: '', sku: '', stock: '' }); renderVariants(); queueRemember(); };
    el('ftplMainFile').onchange = function (event) { uploadFiles(event.target.files, true); event.target.value = ''; };
    el('ftplGalleryFiles').onchange = function (event) { uploadFiles(event.target.files, false); event.target.value = ''; };
    ['ftplMainDrop','ftplGalleryDrop'].forEach(function (id) { var zone = el(id); zone.ondragover = function (event) { event.preventDefault(); zone.classList.add('drag'); }; zone.ondragleave = function () { zone.classList.remove('drag'); }; zone.ondrop = function (event) { event.preventDefault(); zone.classList.remove('drag'); uploadFiles(event.dataTransfer.files, id === 'ftplMainDrop'); }; });
    document.querySelector('.ftpl-page').addEventListener('click', function (event) {
      var target = event.target.closest('button'); if (!target) return;
      var add = target.getAttribute('data-ftpl-add-category'), remove = target.getAttribute('data-ftpl-remove-category');
      if (add) { if (state.categories.indexOf(add) < 0) state.categories.push(add); renderCategories(); updateProgress(); queueRemember(); }
      if (remove) { state.categories = state.categories.filter(function (name) { return name !== remove; }); renderCategories(); updateProgress(); queueRemember(); }
      if (target.hasAttribute('data-ftpl-remove-main')) { state.mainImage = ''; renderImages(); queueRemember(); }
      if (target.hasAttribute('data-ftpl-remove-image')) { state.images.splice(Number(target.dataset.ftplRemoveImage), 1); renderImages(); queueRemember(); }
      if (target.hasAttribute('data-ftpl-remove-variant')) { state.variants.splice(Number(target.dataset.ftplRemoveVariant), 1); renderVariants(); queueRemember(); }
      if (target.hasAttribute('data-ftpl-format')) { field(target.dataset.ftplEditor || 'Description').focus(); document.execCommand(target.dataset.ftplFormat, false, target.dataset.ftplValue || null); updateProgress(); queueRemember(); }
      if (target.hasAttribute('data-ftpl-jump')) { var section = el(target.dataset.ftplJump); if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    var dragged = null; el('ftplGallery').addEventListener('dragstart', function (event) { var fig = event.target.closest('figure[data-ftpl-image-index]'); dragged = fig && Number(fig.dataset.ftplImageIndex); }); el('ftplGallery').addEventListener('dragover', function (event) { event.preventDefault(); }); el('ftplGallery').addEventListener('drop', function (event) { event.preventDefault(); var target = event.target.closest('figure[data-ftpl-image-index]'), to = target && Number(target.dataset.ftplImageIndex); if (dragged != null && to != null && dragged !== to) { var moved = state.images.splice(dragged, 1)[0]; state.images.splice(to, 0, moved); renderImages(); } dragged = null; });
  }
  function guardLegacyProductRefresh(active) {
    var legacyModal = el('ftaProductModal');
    window.__ftplEditorOpen = !!active;
    if (active && !legacyModal) {
      legacyModal = document.createElement('div');
      legacyModal.id = 'ftaProductModal';
      legacyModal.className = 'fta-modal ftpl-guard ftpl-refresh-sentinel';
      document.body.appendChild(legacyModal);
    }
    if (!legacyModal) return;
    legacyModal.classList.toggle('ftpl-guard', !!active);
    legacyModal.classList.toggle('open', !!active);
    if (active) {
      legacyModal.setAttribute('aria-hidden', 'true');
    } else {
      legacyModal.removeAttribute('aria-hidden');
      if (legacyModal.classList.contains('ftpl-refresh-sentinel')) legacyModal.remove();
    }
  }
  function open(id, restoring) {
    var mount = el('ftaModules'); if (!mount) return;
    initialState(id); mount.style.display = 'block'; mount.innerHTML = html(); fillFields(); bind();
    guardLegacyProductRefresh(true); if (!restoring) setRoute(state.id);
    var view = el('ftaOrdersView'); if (view) view.style.display = 'none';
    document.body.classList.add('ftpl-open'); window.scrollTo(0, 0);
  }
  function backToProducts() {
    clearRoute(); guardLegacyProductRefresh(false); state = null; document.body.classList.remove('ftpl-open'); var nav = el('ftaProductsNav'); if (nav) nav.click();
  }
  function replaceTriggers() {
    var add = el('ftaAddProduct');
    if (add && !add.dataset.ftplBound) { var copy = add.cloneNode(true); copy.id = 'ftplAddProduct'; copy.dataset.ftplBound = '1'; add.parentNode.replaceChild(copy, add); copy.onclick = function (event) { event.preventDefault(); open(''); }; }
    Array.prototype.forEach.call(document.querySelectorAll('[data-product-edit]'), function (button) {
      if (button.dataset.ftplBound) return;
      var id = button.getAttribute('data-product-edit'), copy = button.cloneNode(true); copy.removeAttribute('data-product-edit'); copy.setAttribute('data-ftpl-edit', id); copy.dataset.ftplBound = '1'; button.parentNode.replaceChild(copy, button); copy.onclick = function (event) { event.preventDefault(); open(id); };
    });
  }
  function restoreRoute() {
    var current = route();
    if (!current || document.querySelector('.ftpl-page')) return;
    var add = el('ftaAddProduct');
    if (!add) { var nav = el('ftaProductsNav'); if (nav) nav.click(); return; }
    if (current.id && !productFor(current.id)) return;
    open(current.id, true);
  }
  function installStyle() {
    if (el('ftplStyles')) return; var style = document.createElement('style'); style.id = 'ftplStyles'; style.textContent = '#ftaProductModal.ftpl-guard{display:none!important}.ftpl-page{max-width:1420px;margin:0 auto;padding:28px 28px 50px;color:#1c2b43;box-sizing:border-box}.ftpl-heading{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;margin-bottom:25px}.ftpl-crumb{font-size:12px;color:#748399;font-weight:700}.ftpl-heading h1{font-size:32px;margin:5px 0 6px;letter-spacing:-.04em}.ftpl-heading p{margin:0;color:#738197}.ftpl-layout{display:grid;grid-template-columns:228px minmax(0,1fr);gap:22px;align-items:start}.ftpl-progress{position:sticky;top:20px;border:1px solid #e1e8f0;border-radius:15px;background:#fff;padding:18px;box-shadow:0 12px 28px rgba(24,39,75,.05)}.ftpl-progress>b{display:block}.ftpl-progress>span{display:block;font-size:12px;color:#738197;margin:4px 0 14px}.ftpl-progress nav{display:grid;gap:4px}.ftpl-progress button{display:flex;align-items:center;gap:9px;text-align:left;background:transparent;border:0;border-radius:8px;padding:9px;cursor:pointer;font-size:12px;color:#64748b}.ftpl-progress button i{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;font-style:normal;background:#eef2f6;font-size:10px}.ftpl-progress button.done{color:#0c804e;font-weight:700}.ftpl-progress button.done i{background:#dff7eb;color:#078044}.ftpl-form{display:block!important;visibility:visible!important;min-width:0;width:100%;height:auto!important}.ftpl-card{scroll-margin-top:20px;background:#fff;border:1px solid #e1e8f0;border-radius:15px;padding:24px;margin-bottom:18px;box-shadow:0 12px 28px rgba(24,39,75,.04)}.ftpl-card-head{display:flex;gap:12px;align-items:flex-start;margin-bottom:20px}.ftpl-card-head>span{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;background:#fff0ea;color:#ef5724;font-weight:800;font-size:11px}.ftpl-card h2{font-size:18px;margin:1px 0 4px}.ftpl-card p{margin:0;color:#728198;font-size:13px}.ftpl-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.ftpl-fields label{display:grid;gap:7px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#5b6d86;font-weight:800}.ftpl-fields .wide{grid-column:1/-1}.ftpl-fields input,.ftpl-fields textarea,.ftpl-fields select,.ftpl-repeat input{width:100%;box-sizing:border-box;border:1px solid #dbe4ed;border-radius:9px;padding:12px;color:#17253d;background:#fff;font:500 14px/1.35 inherit;text-transform:none;letter-spacing:0}.ftpl-fields input:focus,.ftpl-fields textarea:focus,.ftpl-fields select:focus,.ftpl-repeat input:focus,.ftpl-editor:focus{outline:0;border-color:#ff5b25;box-shadow:0 0 0 3px rgba(255,91,37,.12)}.ftpl-fields input[readonly]{background:#f8fafc;color:#718096}.ftpl-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:1px}.ftpl-chip{border:1px solid #dbe4ed;background:#fff;color:#33465e;border-radius:999px;padding:8px 12px;font:700 12px inherit;cursor:pointer}.ftpl-chip.chosen{background:#fff1eb;border-color:#ff6b38;color:#c44014}.ftpl-chip b{margin-left:3px;font-size:15px}.ftpl-muted{font-size:12px;color:#8a98aa}.ftpl-media-grid{display:grid;grid-template-columns:minmax(260px,.9fr) minmax(280px,1.1fr);gap:20px}.ftpl-main-preview{position:relative;min-height:254px;display:grid;place-items:center;border:1px solid #dbe4ed;border-radius:12px;overflow:hidden;background:#f8fafc;color:#8a98aa}.ftpl-main-preview img{width:100%;height:254px;object-fit:cover}.ftpl-image-remove{position:absolute;right:10px;top:10px;border:0;border-radius:7px;background:#fff;color:#b42318;padding:7px 9px;cursor:pointer}.ftpl-drop{display:block;margin-top:10px;border:2px dashed #cbd8e6;border-radius:11px;padding:18px;text-align:center;text-transform:uppercase;letter-spacing:.025em;font-size:11px;font-weight:800;color:#55708f;cursor:pointer;background:#fbfdff}.ftpl-drop em{display:block;font-style:normal;color:#ee5b2a;margin-top:4px}.ftpl-drop input{display:block;margin:7px auto 0;max-width:200px;font:12px inherit;text-transform:none}.ftpl-drop.drag{border-color:#ff5b25;background:#fff6f2}.ftpl-gallery-caption{font-size:14px;font-weight:800;margin:2px 0 10px}.ftpl-gallery-caption span{font-size:11px;font-weight:500;color:#75859b;margin-left:4px}.ftpl-gallery{min-height:104px;display:flex;gap:9px;align-items:center;overflow:auto;margin-top:12px;padding:5px 1px}.ftpl-gallery figure{position:relative;flex:0 0 88px;margin:0;cursor:grab}.ftpl-gallery img{width:88px;height:88px;object-fit:cover;border:1px solid #dde5ee}.ftpl-gallery button,.ftpl-repeat button{border:0;border-radius:50%;background:#fbe7e5;color:#b42318;width:26px;height:26px;font-size:18px;cursor:pointer}.ftpl-gallery button{position:absolute;right:-6px;top:-6px}.ftpl-repeat{display:grid;gap:9px}.ftpl-spec-row,.ftpl-variant-row{display:grid;grid-template-columns:minmax(130px,1fr) minmax(150px,1.35fr) 28px;gap:9px;align-items:center}.ftpl-variant-row{grid-template-columns:minmax(170px,1.35fr) minmax(130px,1fr) 100px 28px}.ftpl-subhead{font-weight:800;font-size:13px;margin:23px 0 10px}.ftpl-add{margin-top:12px;display:inline-flex;align-items:center;gap:6px;border:1px solid #f18a69;background:#fff;color:#d74b1e;border-radius:8px;padding:9px 11px;font-weight:800;cursor:pointer}.ftpl-add svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2}.ftpl-editor-tools{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:9px}.ftpl-editor-tools button{background:#fff;border:1px solid #dbe4ed;border-radius:8px;padding:8px 10px;cursor:pointer}.ftpl-editor{min-height:220px;border:1px solid #dbe4ed;border-radius:10px;padding:14px;line-height:1.65;color:#253852}.ftpl-editor:empty:before{content:attr(data-placeholder);color:#94a3b8}.ftpl-editor ul,.ftpl-editor ol{padding-left:25px}.ftpl-highlight-row{display:grid;grid-template-columns:22px minmax(0,1fr) 28px;gap:9px;align-items:center}.ftpl-highlight-row>span{color:#0d9b61;font-weight:900}.ftpl-actions{position:sticky;bottom:12px;z-index:10;display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #e1e8f0;border-radius:13px;padding:14px 16px;box-shadow:0 12px 30px rgba(15,23,42,.14)}.ftpl-status{margin-right:auto;color:#078044;font-weight:700;font-size:13px}.ftpl-status.error{color:#b42318}.ftpl-primary,.ftpl-secondary{border:1px solid #dbe4ed;border-radius:9px;padding:11px 16px;font-weight:800;cursor:pointer;background:#fff;color:#23364f}.ftpl-primary{background:#ff5b25;color:#fff;border-color:#ff5b25}.ftpl-primary:disabled,.ftpl-secondary:disabled{opacity:.6;cursor:not-allowed}@media(max-width:980px){.ftpl-layout{grid-template-columns:1fr}.ftpl-progress{position:static}.ftpl-progress nav{grid-template-columns:repeat(2,minmax(0,1fr))}.ftpl-media-grid{grid-template-columns:1fr}}@media(max-width:640px){.ftpl-page{padding:18px 14px 32px}.ftpl-heading{display:block}.ftpl-heading>button{margin-top:13px}.ftpl-fields,.ftpl-media-grid{grid-template-columns:1fr}.ftpl-fields .wide{grid-column:auto}.ftpl-progress nav{grid-template-columns:1fr}.ftpl-card{padding:17px}.ftpl-spec-row,.ftpl-variant-row{grid-template-columns:1fr 1fr 28px}.ftpl-variant-row input:nth-child(3){grid-column:1/3}.ftpl-actions{flex-wrap:wrap}.ftpl-status{width:100%;order:-1}}'; document.head.appendChild(style);
  }
  function installCategoryMenuStyle() {
    if (el('ftplCategoryMenuStyles')) return;
    var style = document.createElement('style'); style.id = 'ftplCategoryMenuStyles';
    style.textContent = '.ftpl-category-search{position:relative}.ftpl-category-menu{position:absolute;z-index:20;top:100%;left:0;right:0;max-height:220px;overflow:auto;background:#fff;border:1px solid #dbe4ed;border-radius:0 0 10px 10px;box-shadow:0 12px 24px rgba(15,23,42,.12);padding:6px}.ftpl-category-menu button{display:block;width:100%;text-align:left;border:0;background:#fff;border-radius:6px;padding:10px 11px;color:#33465e;font:700 13px inherit;cursor:pointer}.ftpl-category-menu button:hover{background:#fff1eb;color:#c44014}.ftpl-category-menu span{display:block;padding:10px 11px;color:#8a98aa;font-size:12px}';
    document.head.appendChild(style);
  }
  function start() {
    installStyle(); installCategoryMenuStyle(); replaceTriggers(); setTimeout(restoreRoute, 0);
    if (!observer) { observer = new MutationObserver(function () { replaceTriggers(); restoreRoute(); }); observer.observe(document.body, { childList: true, subtree: true }); }
    window.addEventListener('popstate', function () { setTimeout(restoreRoute, 0); });
  }
  start(); window.FlowTradeProductListing = { open: open, back: backToProducts };
}());
