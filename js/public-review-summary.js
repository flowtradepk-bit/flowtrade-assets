/*
 * FlowTrade public product ratings summary.
 * Uses the existing public JSONP review endpoint and never writes review data.
 */
(function () {
  'use strict';

  var BUILD = '20261213-3';
  var state = window.__ftPublicReviewSummary = window.__ftPublicReviewSummary || {};
  state.build = BUILD;

  function q(selector, root) { return (root || document).querySelector(selector); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>'"]/g, function (char) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char];
    });
  }
  function productId() {
    var params = new URLSearchParams(window.location.search);
    return String(params.get('product') || params.get('productId') || '').trim();
  }
  function stars(rating) {
    rating = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★★★★★'.slice(0, rating) + '☆☆☆☆☆'.slice(0, 5 - rating);
  }
  function readableDate(value) {
    var date = value ? new Date(value) : null;
    return date && !isNaN(date.getTime()) ? date.toLocaleDateString() : '';
  }
  function published(review) {
    var status = String(review && (review.status || review.reviewStatus || '')).toLowerCase();
    return !/^(draft|pending|rejected|deleted|unpublished)$/.test(status);
  }
  function requestReviews(id) {
    if (state.promise && state.productId === id) return state.promise;
    state.productId = id;
    state.promise = new Promise(function (resolve) {
      var callback = '__ftPublicReviewsSummary' + Date.now() + Math.floor(Math.random() * 10000);
      var script = document.createElement('script');
      var done = false;
      var timer;
      function finish(payload) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[callback]; } catch (ignore) { window[callback] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        resolve(payload && payload.success && Array.isArray(payload.reviews) ? payload.reviews : []);
      }
      window[callback] = finish;
      script.onerror = function () { finish(null); };
      script.src = String((window.LUXORA_CONFIG || {}).ORDER_API_URL || '') +
        '?reviews=1&productId=' + encodeURIComponent(id) + '&callback=' + encodeURIComponent(callback);
      if (!script.src || script.src.indexOf('undefined') !== -1) return finish(null);
      document.head.appendChild(script);
      timer = setTimeout(function () { finish(null); }, 10000);
    });
    return state.promise;
  }
  function reviewCard(review) {
    var name = review.customerName || review.reviewerName || review.displayName || 'Customer';
    var text = review.reviewText || review.description || review.comment || '';
    var title = review.reviewTitle || review.title || '';
    var images = Array.isArray(review.reviewImages) ? review.reviewImages : (Array.isArray(review.imageUrls) ? review.imageUrls : []);
    var meta = esc(name) + (readableDate(review.createdAt || review.reviewDate) ? ' · ' + esc(readableDate(review.createdAt || review.reviewDate)) : '');
    return '<article class="ft-rating-review-card">' +
      '<div class="ft-rating-review-stars" aria-label="' + esc(review.rating || 0) + ' out of 5 stars">' + stars(review.rating) + '</div>' +
      (title ? '<h4>' + esc(title) + '</h4>' : '') +
      (text ? '<p>' + esc(text) + '</p>' : '') +
      (review.verifiedPurchase ? '<div class="ft-rating-verified">✓ Verified Purchase</div>' : '') +
      '<div class="ft-rating-review-meta">' + meta + '</div>' +
      (images.length ? '<div class="ft-rating-review-images">' + images.slice(0, 5).map(function (url) {
        return '<img src="' + esc(url) + '" alt="Customer review photo" loading="lazy" />';
      }).join('') + '</div>' : '') +
      '</article>';
  }
  function render(host, reviews) {
    reviews = reviews.filter(published);
    var totals = [0, 0, 0, 0, 0, 0];
    var sum = 0;
    reviews.forEach(function (review) {
      var rating = Math.round(Number(review.rating) || 0);
      if (rating >= 1 && rating <= 5) { totals[rating]++; sum += rating; }
    });
    var count = reviews.length;
    var average = count ? (sum / count) : 0;
    var title = (q('.pro-title') || q('#productPageBody h1') || q('h1') || {}).textContent || 'This product';
    var rows = [5, 4, 3, 2, 1].map(function (rating) {
      var width = count ? (totals[rating] / count) * 100 : 0;
      return '<div class="ft-rating-row">' +
        '<span class="ft-rating-row-stars">' + stars(rating) + '</span>' +
        '<span class="ft-rating-track"><span class="ft-rating-fill" style="width:' + width.toFixed(2) + '%"></span></span>' +
        '<span class="ft-rating-count">' + totals[rating] + '</span></div>';
    }).join('');
    host.innerHTML = '<section class="ft-ratings-summary" aria-label="Product ratings and reviews">' +
      '<h3>Ratings &amp; Reviews of <span>' + esc(title.trim()) + '</span></h3>' +
      '<div class="ft-ratings-summary-grid"><div class="ft-rating-overall">' +
      '<div class="ft-rating-average">' + average.toFixed(1) + '<small>/5</small></div>' +
      '<div class="ft-rating-stars" aria-label="Average rating ' + average.toFixed(1) + ' out of 5">' + stars(average) + '</div>' +
      '<div class="ft-rating-total">' + count + ' Rating' + (count === 1 ? '' : 's') + '</div></div>' +
      '<div class="ft-rating-distribution">' + rows + '</div></div></section>' +
      '<section class="ft-rating-review-list"><h3>Customer Reviews</h3>' +
      (count ? reviews.map(reviewCard).join('') : '<p class="ft-rating-empty">No customer reviews yet. Be the first to review this product.</p>') +
      '</section>';
  }
  function installStyles() {
    if (q('#ftPublicRatingsSummaryStyles')) return;
    var style = document.createElement('style');
    style.id = 'ftPublicRatingsSummaryStyles';
    style.textContent = '.ft-ratings-summary{margin:26px 0 18px;padding:25px 0;border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb}.ft-ratings-summary h3,.ft-rating-review-list>h3{margin:0 0 22px;color:#102a43;font-size:21px;line-height:1.35}.ft-ratings-summary-grid{display:grid;grid-template-columns:260px minmax(280px,1fr);gap:40px;align-items:center}.ft-rating-overall{text-align:center;border-right:1px solid #e5e7eb;padding:8px 40px 8px 0}.ft-rating-average{font-size:52px;line-height:1;font-weight:700;color:#102a43}.ft-rating-average small{font-size:23px;color:#718096;font-weight:500}.ft-rating-stars,.ft-rating-review-stars,.ft-rating-row-stars{color:#e6a21a;letter-spacing:2px}.ft-rating-stars{font-size:31px;margin:11px 0}.ft-rating-total,.ft-rating-review-meta{color:#66788f;font-size:14px}.ft-rating-distribution{display:grid;gap:11px}.ft-rating-row{display:grid;grid-template-columns:88px minmax(100px,1fr) 32px;align-items:center;gap:12px}.ft-rating-row-stars{font-size:16px;letter-spacing:0}.ft-rating-track{height:12px;display:block;overflow:hidden;border-radius:99px;background:#edf1f5}.ft-rating-fill{display:block;height:100%;border-radius:inherit;background:#f5b63c}.ft-rating-count{font-weight:600;color:#102a43}.ft-rating-review-list{padding-top:10px}.ft-rating-review-card{padding:22px 0;border-bottom:1px solid #e5e7eb}.ft-rating-review-card h4{margin:10px 0 6px;color:#102a43;font-size:16px}.ft-rating-review-card p{margin:10px 0;color:#27364a;line-height:1.65;white-space:pre-wrap}.ft-rating-verified{margin:11px 0 5px;color:#078652;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.35px}.ft-rating-review-images{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.ft-rating-review-images img{width:80px;height:80px;object-fit:cover;border:1px solid #dde5ec;border-radius:7px}.ft-rating-empty{color:#66788f}@media(max-width:700px){.ft-ratings-summary{padding:20px 0}.ft-ratings-summary h3,.ft-rating-review-list>h3{font-size:18px}.ft-ratings-summary-grid{grid-template-columns:1fr;gap:24px}.ft-rating-overall{border-right:0;border-bottom:1px solid #e5e7eb;padding:0 0 22px}.ft-rating-average{font-size:44px}.ft-rating-row{grid-template-columns:82px minmax(60px,1fr) 24px;gap:8px}.ft-rating-row-stars{font-size:14px}.ft-rating-review-card{padding:18px 0}}';
    document.head.appendChild(style);
  }
  function boot() {
    var id = productId();
    var host = q('#proReviews');
    if (!id || !host) return;
    installStyles();
    requestReviews(id).then(function (reviews) { render(host, reviews); });
    if (!host.dataset.ftRatingsSummaryWatching) {
      host.dataset.ftRatingsSummaryWatching = '1';
      var timer = 0;
      var observer = new MutationObserver(function () {
        /* core-app replaces #proReviews after its own JSONP response. Reapply only
           when that renderer has removed this summary; do not react to our render. */
        if (q('.ft-ratings-summary', host)) return;
        clearTimeout(timer);
        timer = setTimeout(function () {
          requestReviews(id).then(function (reviews) { render(host, reviews); });
        }, 30);
      });
      observer.observe(host, { childList: true });
    }
  }
  function waitForProductReviewsHost() {
    var id = productId();
    if (!id) return;
    if (q('#proReviews')) { boot(); return; }
    var observer = new MutationObserver(function () {
      if (q('#proReviews')) {
        observer.disconnect();
        boot();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { observer.disconnect(); }, 20000);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForProductReviewsHost);
  } else {
    waitForProductReviewsHost();
  }
}());
