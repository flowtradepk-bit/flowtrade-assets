/* FlowTrade Product Management pre-core implementation.
 * Loads before core-app.js so its capture guard is registered first. */
(function () {
  'use strict';
  if (location.pathname !== '/p/flowtrade-admin.html') return;

  var config = window.LUXORA_CONFIG || {};
  var state = { editingId: '', images: [], mainImage: '', selectedCategories: [], saving: false };
  var activeScreen = null, restoreTimer = 0;
  function byId(id) { return document.getElementById(id); }
  function esc(value) { var node = document.createElement('div'); node.textContent = String(value == null ? '' : value); return node.innerHTML; }
  function api(action, payload) {
    var user = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!user) return Promise.reject(new Error('Please log in again.'));
    return user.getIdToken().then(function (token) {
      return fetch(String(config.ORDER_API_URL || ''), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action, firebaseIdToken: token }, payload || {})) });
    }).then(function (response) {
      return response.text().then(function (text) {
        var data; try { data = JSON.parse(text); } catch (_) { throw new Error('Admin server returned an invalid response.'); }
        if (!response.ok || !data.success) throw new Error(data.message || 'Unable to save product.');
        return data;
      });
    });
  }
  function categories() { return ((window.__flowTradeWebsiteState || {}).categories || []).filter(function (item) { return item && item.visible !== false && item.name; }); }
  function words(value) { return String(value || '').toLowerCase().replace(/bags?/g, ' bag ').split(/[^a-z0-9]+/).filter(function (word) { return word.length > 2; }); }
  function suggestions(value) { var keys = words(value); return keys.length ? categories().filter(function (category) { var text = String(category.name + ' ' + (category.navLabel || '')).toLowerCase(); return keys.some(function (key) { return text.indexOf(key) >= 0; }); }) : []; }
  function productFor(id) { return (window.__ftaProducts || []).filter(function (product) { return String(product.productId || product.id || '') === String(id || ''); })[0] || null; }
  function stored(product) { try { return JSON.parse(String(product && product.productStorage || '{}')) || {}; } catch (_) { return {}; } }
  function imagesFor(product) { var data = stored(product), images = product && product.detailImageUrls; return Array.isArray(images) ? images.slice() : (Array.isArray(data.detailImageUrls) ? data.detailImageUrls.slice() : []); }
  function highlightsFor(product) { var data = stored(product); return String(product && product.highlights != null ? product.highlights : (data.highlights || '')); }
  function refreshCategories() {
    var title = byId('ftpmTitle').value, matches = suggestions(title), selected = byId('ftpmSelected'), choices = byId('ftpmSuggestions');
    selected.innerHTML = state.selectedCategories.map(function (name) { return '<button type="button" class="ftpm-chip selected" data-remove-category="' + esc(name) + '">' + esc(name) + ' ×</button>'; }).join('');
    choices.innerHTML = title ? (matches.length ? matches.filter(function (category) { return state.selectedCategories.indexOf(category.name) < 0; }).map(function (category) { return '<button type="button" class="ftpm-chip" data-add-category="' + esc(category.name) + '">' + esc(category.name) + '</button>'; }).join('') || '<span class="ftpm-note">All matching categories selected.</span>' : '<span class="ftpm-note">No matching categories found.</span>') : '';
    byId('ftpmCategory').value = state.selectedCategories.join(', ');
  }
  function renderImages() {
    byId('ftpmMainPreview').innerHTML = state.mainImage ? '<img src="' + esc(state.mainImage) + '" alt="Main image"/><button type="button" data-remove-main="1">Remove</button>' : '<span>Main image preview</span>';
    byId('ftpmGallery').innerHTML = state.images.map(function (url, index) { return '<figure><img src="' + esc(url) + '" alt="Gallery image ' + (index + 1) + '"/><button type="button" data-remove-image="' + index + '">×</button></figure>'; }).join('');
  }
  function fileToDataUrl(file) { return new Promise(function (resolve, reject) { var reader = new FileReader(); reader.onload = function () { resolve(reader.result); }; reader.onerror = reject; reader.readAsDataURL(file); }); }
  function upload(file) { if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type) || file.size > 4 * 1024 * 1024) return Promise.reject(new Error('Use JPG, PNG, WEBP or GIF images under 4 MB.')); return fileToDataUrl(file).then(function (imageData) { return api('admin_upload_product_image', { imageData: imageData, fileName: file.name }); }); }
  function setStatus(message, error) { var box = byId('ftpmStatus'); if (!box) return; box.textContent = message || ''; box.className = error ? 'ftpm-status error' : 'ftpm-status'; }
  function editor(command, value) { var edit = byId('ftpmDescription'); edit.focus(); document.execCommand(command, false, value || null); }
  function form(editing) {
    var title = editing ? 'Edit Product' : 'Add New Product', text = editing ? 'Update this catalog record, then save it as a draft or publish the changes.' : 'Create a complete catalog record, save privately as a draft, or publish it when ready.';
    return '<section class="ftpm-page"><header class="ftpm-head"><div><div class="fta-sub">Products / ' + (editing ? 'Edit product' : 'Add new product') + '</div><h1>' + title + '</h1><p>' + text + '</p></div><button type="button" id="ftpmBack" class="fta-module-btn">← Back to Products</button></header><div class="ftpm-grid"><div class="ftpm-card ftpm-details"><h2>Product information</h2><label>Product title *<input id="ftpmTitle"/></label><div class="ftpm-two"><label>SKU<input id="ftpmSku" placeholder="Generated automatically" readonly/></label><label>Categories<input id="ftpmCategory" readonly placeholder="Choose suggestions below"/></label></div><div id="ftpmSelected" class="ftpm-chips"></div><div id="ftpmSuggestions" class="ftpm-chips"></div><div class="ftpm-two"><label>Sale price *<input id="ftpmPrice" type="number" min="0" step="0.01"/></label><label>Old price<input id="ftpmOldPrice" type="number" min="0" step="0.01"/></label><label>Stock *<input id="ftpmStock" type="number" min="0" step="1" value="0"/></label><label>Sizes<input id="ftpmSizes" placeholder="S, M, L, XL"/></label></div><label>Colors<input id="ftpmColors" placeholder="Black, White"/></label><h2>Description</h2><div class="ftpm-toolbar"><button type="button" data-format="bold"><b>B</b></button><button type="button" data-format="underline"><u>U</u></button><button type="button" data-format="formatBlock" data-value="h3">Heading</button><button type="button" data-format="insertUnorderedList">• List</button><button type="button" data-format="formatBlock" data-value="p">Paragraph</button></div><div id="ftpmDescription" class="ftpm-editor" contenteditable="true" data-placeholder="Write product description..."></div><label>Product highlights<textarea id="ftpmHighlights" rows="4" placeholder="One highlight per line"></textarea></label></div><div class="ftpm-card ftpm-media"><h2>Product images</h2><div id="ftpmMainPreview" class="ftpm-main-preview"><span>Main image preview</span></div><label class="ftpm-drop" id="ftpmMainDrop">Drop main image here or choose a file<input id="ftpmMainFile" type="file" accept="image/jpeg,image/png,image/webp,image/gif"/></label><div class="ftpm-gallery-title">Additional images <span>Up to 8</span></div><label class="ftpm-drop" id="ftpmGalleryDrop">Drop gallery images here or choose files<input id="ftpmGalleryFiles" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif"/></label><div id="ftpmGallery" class="ftpm-gallery"></div></div></div><div id="ftpmActions" class="ftpm-actions" role="group" aria-label="Product actions"><div id="ftpmStatus" class="ftpm-status"></div><button type="button" id="ftpmDraft" class="fta-module-btn">Save as Draft</button><button type="button" id="ftpmSubmit" class="fta-module-btn primary">Submit</button></div></section>';
  }
  function rememberOpenForm() {
    if (!activeScreen || !byId('ftpmTitle')) return;
    state.formValues = {
      title: byId('ftpmTitle').value,
      sku: byId('ftpmSku').value,
      price: byId('ftpmPrice').value,
      oldPrice: byId('ftpmOldPrice').value,
      stock: byId('ftpmStock').value,
      sizes: byId('ftpmSizes').value,
      colors: byId('ftpmColors').value,
      description: byId('ftpmDescription').innerHTML,
      highlights: byId('ftpmHighlights').value
    };
  }
  function open(id) {
    var modules = byId('ftaModules'), productsNav = byId('ftaProductsNav'), product = id ? productFor(id) : null;
    if (!modules) return;
    if (id && !product) return;
    activeScreen = { productId: String(id || '') };
    modules.style.display = 'block'; modules.innerHTML = form(product);
    var saved = state.formValues || null;
    state = { editingId: product ? String(product.productId || product.id || '') : '', images: saved ? state.images : imagesFor(product), mainImage: saved ? state.mainImage : String(product && product.imageUrl || ''), selectedCategories: saved ? state.selectedCategories : String(product && product.category || '').split(',').map(function (name) { return name.trim(); }).filter(Boolean), saving: false, formValues: saved };
    byId('ftpmTitle').value = saved ? saved.title : (product && product.title || '');
    byId('ftpmSku').value = saved ? saved.sku : (product && product.sku || '');
    byId('ftpmPrice').value = saved ? saved.price : (product && product.price != null ? product.price : '');
    byId('ftpmOldPrice').value = saved ? saved.oldPrice : (product && product.oldPrice != null ? product.oldPrice : '');
    byId('ftpmStock').value = saved ? saved.stock : (product && product.stock != null ? product.stock : 0);
    byId('ftpmSizes').value = saved ? saved.sizes : (product && product.sizes || '');
    byId('ftpmColors').value = saved ? saved.colors : (product && product.colors || '');
    byId('ftpmDescription').innerHTML = saved ? saved.description : (product && product.description || '');
    byId('ftpmHighlights').value = saved ? saved.highlights : highlightsFor(product);
    refreshCategories(); renderImages();
    byId('ftpmTitle').addEventListener('input', refreshCategories);
    modules.addEventListener('click', function (event) {
      var add = event.target.closest('[data-add-category]'), remove = event.target.closest('[data-remove-category]'), tool = event.target.closest('[data-format]'), image = event.target.closest('[data-remove-image]');
      if (add) { state.selectedCategories.push(add.getAttribute('data-add-category')); refreshCategories(); }
      if (remove) { state.selectedCategories = state.selectedCategories.filter(function (name) { return name !== remove.getAttribute('data-remove-category'); }); refreshCategories(); }
      if (tool) editor(tool.getAttribute('data-format'), tool.getAttribute('data-value'));
      if (event.target.closest('[data-remove-main]')) { state.mainImage = ''; renderImages(); }
      if (image) { state.images.splice(Number(image.getAttribute('data-remove-image')), 1); renderImages(); }
    });
    function queue(files, main) { Array.prototype.slice.call(files || []).reduce(function (chain, file) { return chain.then(function () { if (!main && state.images.length >= 8) return; setStatus('Uploading image...'); return upload(file).then(function (result) { if (main) state.mainImage = result.imageUrl; else state.images.push(result.imageUrl); renderImages(); }); }); }, Promise.resolve()).then(function () { setStatus(''); }).catch(function (error) { setStatus(error.message, true); }); }
    window.__ftpmQueueFiles = queue;
    function bindFileInput(id, main) { byId(id).addEventListener('change', function (event) { event.stopPropagation(); queue(this.files, main); }, true); }
    bindFileInput('ftpmMainFile', true);
    bindFileInput('ftpmGalleryFiles', false);
    ['ftpmMainDrop', 'ftpmGalleryDrop'].forEach(function (zoneId) { var zone = byId(zoneId); zone.ondragover = function (event) { event.preventDefault(); zone.classList.add('drag'); }; zone.ondragleave = function () { zone.classList.remove('drag'); }; zone.ondrop = function (event) { event.preventDefault(); zone.classList.remove('drag'); queue(event.dataTransfer.files, zoneId === 'ftpmMainDrop'); }; });
    function save(status) {
      if (state.saving) return;
      var title = byId('ftpmTitle').value.trim(), price = Number(byId('ftpmPrice').value || 0);
      if (!title || !state.selectedCategories.length || price < 0 || !state.mainImage) return setStatus('Add title, at least one category, a valid price and a main image.', true);
      state.saving = true;
      var button = status === 'Draft' ? byId('ftpmDraft') : byId('ftpmSubmit'), isEdit = !!state.editingId;
      button.disabled = true; button.textContent = status === 'Draft' ? 'Saving draft...' : (isEdit ? 'Updating...' : 'Publishing...');
      var payload = { title: title, sku: byId('ftpmSku').value.trim(), category: state.selectedCategories.join(', '), price: price, oldPrice: Number(byId('ftpmOldPrice').value || 0), stock: Math.max(0, Number(byId('ftpmStock').value || 0)), status: status, sizes: byId('ftpmSizes').value.trim(), colors: byId('ftpmColors').value.trim(), imageUrl: state.mainImage, description: byId('ftpmDescription').innerHTML.trim(), highlights: byId('ftpmHighlights').value.trim(), detailImagesTouched: true, productStorage: JSON.stringify({ detailImageUrls: state.images, highlights: byId('ftpmHighlights').value.trim() }) };
      if (isEdit) payload.productId = state.editingId;
      api(isEdit ? 'admin_update_product' : 'admin_create_product', payload).then(function (result) {
        if (result.product) { var savedId = String(result.product.productId || result.product.id || state.editingId), list = (window.__ftaProducts || []).filter(function (item) { return String(item.productId || item.id || '') !== savedId; }); list.push(result.product); window.__ftaProducts = list; }
        setStatus(status === 'Draft' ? (isEdit ? 'Draft updated.' : 'Draft saved privately.') : (isEdit ? 'Product updated successfully.' : 'Product published successfully.'));
        if (status !== 'Draft') setTimeout(function () { activeScreen = null; if (productsNav) productsNav.click(); }, 900);
      }).catch(function (error) { setStatus(error.message, true); }).then(function () { state.saving = false; button.disabled = false; button.textContent = status === 'Draft' ? 'Save as Draft' : 'Submit'; });
    }
    byId('ftpmDraft').onclick = function () { save('Draft'); };
    byId('ftpmSubmit').onclick = function () { save('Active'); };
    byId('ftpmBack').onclick = function () { activeScreen = null; if (productsNav) productsNav.click(); };
  }
  function replaceLegacyTriggers() {
    var add = byId('ftaAddProduct');
    if (add && add.dataset.ftpmReplaced !== '1') {
      var newAdd = add.cloneNode(true); newAdd.id = 'ftpmAddProduct'; newAdd.dataset.ftpmReplaced = '1'; add.parentNode.replaceChild(newAdd, add);
      newAdd.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); open(''); });
    }
    Array.prototype.slice.call(document.querySelectorAll('[data-product-edit]')).forEach(function (edit) {
      if (edit.dataset.ftpmReplaced === '1') return;
      var id = edit.getAttribute('data-product-edit'), newEdit = edit.cloneNode(true);
      newEdit.removeAttribute('data-product-edit'); newEdit.setAttribute('data-ftpm-product-edit', id); newEdit.dataset.ftpmReplaced = '1'; edit.parentNode.replaceChild(newEdit, edit);
      newEdit.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); open(id); });
    });
  }
  function install() {
    /* The core application schedules its legacy modal refresh from a document-capture
       listener. This guard runs on the same event, cancels later handlers, and clears
       that scheduled callback before it can redraw the Products page. */
    document.addEventListener('click', function (event) {
      var add = event.target.closest && event.target.closest('#ftaAddProduct,#ftpmAddProduct'), edit = event.target.closest && event.target.closest('[data-product-edit],[data-ftpm-product-edit]');
      if (!add && !edit) return;
      event.preventDefault(); event.stopImmediatePropagation();
      window.__ftaRefreshEditorProductV16 = null;
      open(edit ? (edit.getAttribute('data-product-edit') || edit.getAttribute('data-ftpm-product-edit')) : '');
    }, true);
    /* This handler is deliberately registered before core-app.js. It prevents the
       legacy document-level change handler from treating an image selection as a
       product-list refresh. */
    document.addEventListener('change', function (event) {
      var input = event.target;
      if (!input || (input.id !== 'ftpmMainFile' && input.id !== 'ftpmGalleryFiles')) return;
      event.stopImmediatePropagation();
      if (window.__ftpmQueueFiles) window.__ftpmQueueFiles(input.files, input.id === 'ftpmMainFile');
    }, true);
    replaceLegacyTriggers();
    new MutationObserver(function () {
      replaceLegacyTriggers();
      /* A late legacy product refresh can replace the form with its listing. Restore
         the active form after that stale render has completed. */
      /* Restore only when the legacy Products listing has appeared. */
      if (!activeScreen || byId('ftpmTitle') || !byId('ftaAddProduct')) return;
      clearTimeout(restoreTimer);
      restoreTimer = setTimeout(function () {
        if (activeScreen && !byId('ftpmTitle')) open(activeScreen.productId);
      }, 0);
    }).observe(document.documentElement, { childList: true, subtree: true });
    /* Do not poll/rebuild the editor: repeated 180ms re-renders can reset the form
       and interfere with the action footer. The observer above handles real redraws. */
  }
  var css = '#ftaModules{width:100%;max-width:none!important;min-height:100vh;overflow:visible!important}#ftaModules .ftpm-page{display:block!important;visibility:visible!important;opacity:1!important;position:relative!important;width:100%;max-width:none;margin:0;padding:8px 0 42px;box-sizing:border-box;overflow:visible!important}#ftaModules .ftpm-actions{display:flex!important;visibility:visible!important;opacity:1!important;position:relative!important;inset:auto!important;z-index:20!important;clear:both;width:100%;min-height:76px;box-sizing:border-box;align-items:center;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin:24px 0 12px;padding:14px 20px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 10px 28px rgba(15,23,42,.12);overflow:visible!important}#ftaModules #ftpmDraft,#ftaModules #ftpmSubmit{display:inline-flex!important;visibility:visible!important;opacity:1!important;align-items:center;justify-content:center;flex:0 0 auto!important;min-width:148px!important;min-height:46px!important;height:46px!important;padding:0 22px!important;margin:0!important;border:1px solid #d5dce5!important;border-radius:9px!important;background:#fff!important;color:#17253d!important;font:700 14px/1.2 Arial,sans-serif!important;white-space:nowrap!important;cursor:pointer!important;box-shadow:none!important}#ftaModules #ftpmSubmit{background:#ff5b25!important;border-color:#ff5b25!important;color:#fff!important}#ftaModules #ftpmDraft:disabled,#ftaModules #ftpmSubmit:disabled{opacity:.65!important;cursor:wait!important}#ftaModules .ftpm-actions .ftpm-status{display:block!important;visibility:visible!important;flex:1 1 220px;margin-right:auto;color:#137333;font-weight:700}#ftaModules .ftpm-actions .ftpm-status.error{color:#b42318}#ftaModules .ftpm-head .fta-module-btn{display:inline-flex!important;visibility:visible!important;align-items:center;justify-content:center;min-height:40px;padding:0 16px;border:1px solid #dce3ea;border-radius:9px;background:#fff;color:#17253d;cursor:pointer}.ftpm-head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:18px}.ftpm-head h1{margin:5px 0;font-size:34px;letter-spacing:-.03em}.ftpm-head p{color:#718096;margin:0}.ftpm-status{margin-right:auto;color:#137333;font-weight:700}.ftpm-status.error{color:#b42318}.ftpm-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(340px,.8fr);gap:18px;width:100%;align-items:start}.ftpm-card{display:block!important;visibility:visible!important;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;min-width:0;box-sizing:border-box;box-shadow:0 10px 25px rgba(15,23,42,.035)}.ftpm-card h2{font-size:17px;margin:0 0 18px;color:#17253d}.ftpm-card label{display:block;font-size:11px;font-weight:800;letter-spacing:.055em;text-transform:uppercase;margin:15px 0;color:#5e718d}.ftpm-card input,.ftpm-card textarea{width:100%;box-sizing:border-box;margin-top:7px;border:1px solid #dce3ea;border-radius:10px;padding:12px;font:500 14px/1.35 inherit;text-transform:none;letter-spacing:normal;background:#fff;color:#17253d;transition:border-color .15s,box-shadow .15s}.ftpm-card input:focus,.ftpm-card textarea:focus,.ftpm-editor:focus{outline:0;border-color:#ff5b25;box-shadow:0 0 0 3px rgba(255,91,37,.12)}.ftpm-card input[readonly]{background:#f8fafc;color:#718096}.ftpm-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.ftpm-chips{display:flex;flex-wrap:wrap;gap:7px;margin:8px 0}.ftpm-chip{background:#fff;border:1px solid #dce3ea;border-radius:999px;padding:8px 11px;cursor:pointer;font-weight:700;color:#34445b}.ftpm-chip:hover{border-color:#ff5b25;color:#bd3e13}.ftpm-chip.selected{background:#fff2ed;border-color:#ff5b25;color:#bd3e13}.ftpm-note{font-size:12px;color:#718096}.ftpm-toolbar{display:flex;gap:7px;flex-wrap:wrap;margin:-3px 0 9px}.ftpm-toolbar button{border:1px solid #dce3ea;background:#fff;border-radius:8px;padding:8px 11px;cursor:pointer;color:#17253d}.ftpm-toolbar button:hover{border-color:#ff5b25;color:#bd3e13}.ftpm-editor{border:1px solid #dce3ea;border-radius:10px;min-height:165px;padding:13px;line-height:1.65;background:#fff}.ftpm-editor:empty:before{content:attr(data-placeholder);color:#94a3b8}.ftpm-editor ul{padding-left:22px}.ftpm-drop{border:2px dashed #cbd5e1!important;border-radius:11px;padding:18px!important;text-align:center;cursor:pointer;background:#f8fafc;transition:.15s}.ftpm-drop.drag,.ftpm-drop:hover{border-color:#ff5b25!important;background:#fff8f5}.ftpm-drop input{display:block;border:0;padding:7px 0 0;margin:auto;background:transparent}.ftpm-main-preview{min-height:210px;border:1px solid #e2e8f0;border-radius:11px;display:grid;place-items:center;overflow:hidden;color:#94a3b8;background:#fbfcfe;position:relative}.ftpm-main-preview img{width:100%;height:240px;object-fit:cover}.ftpm-main-preview button{position:absolute;right:10px;top:10px}.ftpm-gallery-title{margin-top:20px;font-weight:800;color:#17253d}.ftpm-gallery-title span{font-size:12px;color:#718096;font-weight:500}.ftpm-gallery{display:flex;gap:8px;overflow:auto;padding:10px 0}.ftpm-gallery figure{margin:0;position:relative;flex:0 0 84px}.ftpm-gallery img{width:84px;height:84px;object-fit:cover;border-radius:8px}.ftpm-gallery button{position:absolute;right:-5px;top:-5px;border:0;border-radius:50%;width:22px;height:22px;background:#b42318;color:#fff}@media(max-width:800px){.ftpm-grid{grid-template-columns:1fr}.ftpm-head{display:block}.ftpm-head button{margin-top:12px}.ftpm-two{grid-template-columns:1fr}.ftpm-actions{flex-wrap:wrap}.ftpm-status{width:100%}}';
  var style = document.createElement('style'); style.id = 'ftpm-product-management-styles'; style.textContent = css; document.head.appendChild(style); window.FlowTradeProductManagementOpen = open; install(); if (window.__ftpmPendingProductOpen != null) { var pending = window.__ftpmPendingProductOpen; window.__ftpmPendingProductOpen = null; open(pending === '__new__' ? '' : pending); }
}());
