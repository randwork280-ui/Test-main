'use strict';

/* ─────────────────────────────────────────
   TAMSTORE — products.js
   DummyJSON API: https://dummyjson.com
───────────────────────────────────────── */

const API   = 'https://dummyjson.com';
const LIMIT = 10;

/* ── state ── */
const state = {
  products: [],
  total: 0,
  page: 1,
  category: '',
  searchQ: '',
  sortBy: '',
  minRating: 0,
  minPrice: 0,
  maxPrice: Infinity,
  categories: [],
  brands: [],
  allBrandsVisible: false,
  wishlist: (() => { try { return JSON.parse(localStorage.getItem('ts_wish') || '[]'); } catch { return []; } })(),
  cart: (() => { try { return JSON.parse(localStorage.getItem('ts_cart') || '[]'); } catch { return []; } })(),
  viewMode: 'list',
};

/* ── helpers ── */
const byId  = id => document.getElementById(id);
const qs    = (sel, ctx = document) => ctx.querySelector(sel);

function fmt(n) { return '$' + (+n).toFixed(2); }

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function renderStars(rating, container) {
  const full = Math.round(rating);
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<span class="plp-card-star${i <= full ? '' : ' empty'}">★</span>`;
  }
  container.innerHTML = html;
}

/* ── toast ── */
function toast(msg, type = 'info') {
  const wrap = byId('toastWrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'toastOut 250ms forwards';
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }, 2800);
}

/* ────────────────────────────────────────
   FETCH PRODUCTS
───────────────────────────────────────── */

function buildUrl() {
  const skip = (state.page - 1) * LIMIT;
  if (state.searchQ) {
    return `${API}/products/search?q=${encodeURIComponent(state.searchQ)}&limit=${LIMIT}&skip=${skip}`;
  }
  if (state.category) {
    return `${API}/products/category/${encodeURIComponent(state.category)}?limit=${LIMIT}&skip=${skip}`;
  }
  return `${API}/products?limit=${LIMIT}&skip=${skip}`;
}

function applyClientFilters(products) {
  let list = products;
  if (state.minRating > 0) {
    list = list.filter(p => p.rating >= state.minRating);
  }
  if (state.minPrice > 0) {
    list = list.filter(p => p.price >= state.minPrice);
  }
  if (state.maxPrice < Infinity) {
    list = list.filter(p => p.price <= state.maxPrice);
  }
  if (state.sortBy === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
  else if (state.sortBy === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
  else if (state.sortBy === 'rating-desc') list = [...list].sort((a, b) => b.rating - a.rating);
  else if (state.sortBy === 'discount-desc') list = [...list].sort((a, b) => b.discountPercentage - a.discountPercentage);
  return list;
}

function showSkeleton() {
  const list = byId('plpList');
  if (!list) return;
  list.innerHTML = Array(LIMIT).fill(null).map(() => '<div class="plp-skeleton"></div>').join('');
  byId('resultsCount').textContent = 'Loading...';
  byId('pagination').innerHTML = '';
}

async function fetchProducts() {
  showSkeleton();
  try {
    const res = await fetch(buildUrl());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();

    if (!data || !Array.isArray(data.products)) throw new Error('Bad response shape');

    state.products = data.products;
    state.total = data.total ?? data.products.length;

    const filtered = applyClientFilters(state.products);
    renderProducts(filtered);
    renderPagination(state.total);
    updateResultsCount(state.total);
  } catch (e) {
    console.error('[TamStore products] fetch error:', e);
    const list = byId('plpList');
    if (list) list.innerHTML = '<div style="padding:32px;text-align:center;color:#8B96A5;font-size:14px">Failed to load products. Please try again.</div>';
    byId('resultsCount').textContent = '';
  }
}

/* ────────────────────────────────────────
   RENDER PRODUCTS
───────────────────────────────────────── */

function buildListCard(p) {
  const discPrice = p.discountPercentage > 0.5
    ? p.price * (1 - p.discountPercentage / 100)
    : p.price;

  const wished = state.wishlist.includes(p.id);
  const freeShip = p.shippingInformation && p.shippingInformation.toLowerCase().includes('free');

  const card = document.createElement('div');
  card.className = 'plp-card';
  card.setAttribute('role', 'listitem');

  card.innerHTML = `
    <button class="plp-card-wish${wished ? ' wished' : ''}" data-id="${p.id}" aria-label="Add to wishlist">♡</button>

    <div class="plp-card-img-wrap">
      <img
        src="${p.thumbnail || ''}"
        alt="${p.title || ''}"
        class="plp-card-img"
        loading="lazy"
        onerror="this.src='https://images.pexels.com/photos/205421/pexels-photo-205421.jpeg?auto=compress&cs=tinysrgb&w=300'"
      />
    </div>

    <div class="plp-card-info">
      <p class="plp-card-title">${p.title || ''}</p>
      <div class="plp-card-rating-row">
        <div class="plp-card-stars"></div>
        <span class="plp-card-rcount">${p.reviews ? p.reviews.length : 0} reviews</span>
        ${freeShip ? '<span class="plp-card-free-ship"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>Free Shipping</span>' : ''}
      </div>
      <p class="plp-card-desc">${p.description || ''}</p>
      <a href="#" class="plp-card-more" onclick="return false">More details</a>
    </div>

    <div class="plp-card-price-col">
      <p class="plp-card-price">${fmt(discPrice)}</p>
      ${p.discountPercentage > 0.5 ? `<p class="plp-card-old-price">${fmt(p.price)}</p><span class="plp-card-discount">-${Math.round(p.discountPercentage)}%</span>` : ''}
      <button class="btn-add-cart" data-id="${p.id}">Add to cart</button>
    </div>
  `;

  /* Stars */
  const starsEl = card.querySelector('.plp-card-stars');
  renderStars(p.rating, starsEl);

  /* Add to cart */
  card.querySelector('.btn-add-cart').addEventListener('click', e => {
    e.stopPropagation();
    addToCart(p);
  });

  /* Wishlist */
  card.querySelector('.plp-card-wish').addEventListener('click', e => {
    e.stopPropagation();
    toggleWish(p.id, e.currentTarget);
  });

  return card;
}

function renderProducts(products) {
  const list = byId('plpList');
  if (!list) return;

  if (!products || products.length === 0) {
    list.innerHTML = '<div style="padding:32px;text-align:center;color:#8B96A5;font-size:14px">No products found.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  products.forEach(p => {
    try { frag.appendChild(buildListCard(p)); } catch (e) { console.warn('card error', p?.id, e); }
  });
  list.innerHTML = '';
  list.appendChild(frag);
}

function updateResultsCount(total) {
  const skip = (state.page - 1) * LIMIT;
  const to = Math.min(skip + LIMIT, total);
  const label = state.searchQ
    ? `"${state.searchQ}"`
    : state.category
    ? state.category.replace(/-/g, ' ')
    : 'All Products';
  byId('resultsCount').textContent = `${total.toLocaleString()} items in ${label}`;
}

/* ────────────────────────────────────────
   PAGINATION
───────────────────────────────────────── */

function renderPagination(total) {
  const container = byId('pagination');
  if (!container) return;

  const totalPages = Math.ceil(total / LIMIT);
  if (totalPages <= 1) { container.innerHTML = ''; return; }

  const p = state.page;
  let html = '';

  html += `<button class="page-btn" id="pgPrev" ${p === 1 ? 'disabled' : ''}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"/></svg>
  </button>`;

  const pages = getPageNumbers(p, totalPages);
  pages.forEach(pg => {
    if (pg === '...') {
      html += `<span class="page-ellipsis">…</span>`;
    } else {
      html += `<button class="page-btn${pg === p ? ' active' : ''}" data-page="${pg}">${pg}</button>`;
    }
  });

  html += `<button class="page-btn" id="pgNext" ${p === totalPages ? 'disabled' : ''}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"/></svg>
  </button>`;

  container.innerHTML = html;

  container.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => goToPage(+btn.dataset.page));
  });
  container.querySelector('#pgPrev')?.addEventListener('click', () => goToPage(p - 1));
  container.querySelector('#pgNext')?.addEventListener('click', () => goToPage(p + 1));
}

function getPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [];
  pages.push(1);
  if (current > 3) pages.push('...');
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) {
    pages.push(i);
  }
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}

function goToPage(page) {
  state.page = page;
  fetchProducts();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ────────────────────────────────────────
   CATEGORIES SIDEBAR
───────────────────────────────────────── */

async function fetchCategories() {
  try {
    const res = await fetch(`${API}/products/categories`);
    if (!res.ok) throw new Error();
    const cats = await res.json();
    state.categories = Array.isArray(cats) ? cats : [];
    renderCategorySidebar();
    populateCatSelect();
  } catch (e) {
    console.warn('[TamStore] Could not load categories');
  }
}

function renderCategorySidebar() {
  const list = byId('filterCatList');
  if (!list) return;

  const urlCat = new URLSearchParams(location.search).get('category') || '';
  state.category = urlCat;

  list.innerHTML = '';

  const allLi = document.createElement('li');
  allLi.className = `filter-cat-item${!urlCat ? ' active' : ''}`;
  allLi.dataset.cat = '';
  allLi.innerHTML = '<span>All Products</span>';
  list.appendChild(allLi);

  state.categories.forEach(cat => {
    const name = typeof cat === 'object' ? cat.name : cat;
    const slug = typeof cat === 'object' ? cat.slug : cat;
    const li = document.createElement('li');
    li.className = `filter-cat-item${slug === urlCat ? ' active' : ''}`;
    li.dataset.cat = slug;
    li.innerHTML = `<span>${capitalize(name)}</span>`;
    list.appendChild(li);
  });

  list.querySelectorAll('.filter-cat-item').forEach(item => {
    item.addEventListener('click', () => {
      state.category = item.dataset.cat;
      state.searchQ = '';
      state.page = 1;
      if (byId('searchInput')) byId('searchInput').value = '';
      list.querySelectorAll('.filter-cat-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      updateBreadcrumb();
      fetchProducts();
    });
  });

  updateBreadcrumb();
}

function populateCatSelect() {
  const sel = byId('searchCatSelect');
  if (!sel) return;
  state.categories.forEach(cat => {
    const name = typeof cat === 'object' ? cat.name : cat;
    const slug = typeof cat === 'object' ? cat.slug : cat;
    const opt = document.createElement('option');
    opt.value = slug;
    opt.textContent = capitalize(name);
    sel.appendChild(opt);
  });
}

function updateBreadcrumb() {
  const bcCat = byId('bcCategory');
  const bcSep = byId('bcSubSep');
  const bcCur = byId('bcCurrent');
  if (!bcCat) return;
  if (state.searchQ) {
    bcCat.textContent = 'Search';
    bcSep.hidden = false;
    bcCur.hidden = false;
    bcCur.textContent = `"${state.searchQ}"`;
  } else if (state.category) {
    bcCat.textContent = capitalize(state.category.replace(/-/g, ' '));
    bcSep.hidden = true;
    bcCur.hidden = true;
  } else {
    bcCat.textContent = 'All Products';
    bcSep.hidden = true;
    bcCur.hidden = true;
  }
}

/* ────────────────────────────────────────
   BRANDS SIDEBAR (derived from loaded products)
───────────────────────────────────────── */

function renderBrands() {
  const allBrands = [...new Set(state.products.map(p => p.brand).filter(Boolean))].sort();
  state.brands = allBrands;
  const list = byId('filterBrandList');
  if (!list) return;

  const visible = state.allBrandsVisible ? allBrands : allBrands.slice(0, 5);
  list.innerHTML = visible.map(b => `
    <li><label class="filter-check-label">
      <input type="checkbox" class="filter-check" data-brand="${b}" />
      ${b}
    </label></li>
  `).join('');

  const seeAll = byId('brandSeeAll');
  if (seeAll) {
    seeAll.textContent = state.allBrandsVisible ? 'See less' : 'See all';
    seeAll.hidden = allBrands.length <= 5;
  }
}

/* ────────────────────────────────────────
   CART
───────────────────────────────────────── */

function addToCart(product) {
  const discPrice = +(product.price * (1 - (product.discountPercentage || 0) / 100)).toFixed(2);
  const existing = state.cart.find(i => i.id === product.id);
  if (existing) { existing.qty++; }
  else {
    state.cart.push({
      id: product.id,
      title: product.title || 'Product',
      price: discPrice,
      thumbnail: product.thumbnail || '',
      qty: 1,
    });
  }
  saveCart();
  updateCartUI();
  toast((product.title || 'Item') + ' added to cart', 'success');
}

function removeFromCart(id) {
  state.cart = state.cart.filter(i => i.id !== id);
  saveCart();
  updateCartUI();
}

function changeQty(id, delta) {
  const item = state.cart.find(i => i.id === id);
  if (!item) return;
  item.qty = Math.max(1, item.qty + delta);
  saveCart();
  updateCartUI();
}

function saveCart() {
  try { localStorage.setItem('ts_cart', JSON.stringify(state.cart)); } catch {}
}

function totalCount() { return state.cart.reduce((s, i) => s + i.qty, 0); }
function totalPrice() { return state.cart.reduce((s, i) => s + i.price * i.qty, 0); }

function updateCartUI() {
  const count = totalCount();
  const badge = byId('cartBadge');
  if (badge) { badge.textContent = count; badge.classList.toggle('show', count > 0); }

  const countEl = byId('cartItemCount');
  if (countEl) countEl.textContent = count;

  const itemsEl = byId('cartItems');
  if (itemsEl) {
    if (!state.cart.length) {
      itemsEl.innerHTML = '<div class="cart-empty"><p>Your cart is empty</p></div>';
    } else {
      const frag = document.createDocumentFragment();
      state.cart.forEach(item => {
        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
          <img src="${item.thumbnail}" alt="${item.title}" class="cart-item-img" loading="lazy" />
          <div class="cart-item-info">
            <p class="cart-item-name">${item.title}</p>
            <p class="cart-item-price">${fmt(item.price)}</p>
            <div class="qty-row">
              <button class="qty-btn" data-id="${item.id}" data-d="-1">&#8722;</button>
              <span class="qty-val">${item.qty}</span>
              <button class="qty-btn" data-id="${item.id}" data-d="1">+</button>
            </div>
          </div>
          <button class="cart-item-remove" data-id="${item.id}" aria-label="Remove">&#x2715;</button>
        `;
        el.querySelector('.cart-item-remove').addEventListener('click', () => removeFromCart(item.id));
        el.querySelectorAll('.qty-btn').forEach(b =>
          b.addEventListener('click', () => changeQty(+b.dataset.id, +b.dataset.d))
        );
        frag.appendChild(el);
      });
      itemsEl.innerHTML = '';
      itemsEl.appendChild(frag);
    }
  }

  const totalEl = byId('cartTotal');
  if (totalEl) totalEl.textContent = fmt(totalPrice());
  const footer = byId('cartFooter');
  if (footer) footer.hidden = state.cart.length === 0;
}

/* ────────────────────────────────────────
   WISHLIST
───────────────────────────────────────── */

function toggleWish(id, btn) {
  const idx = state.wishlist.indexOf(id);
  if (idx === -1) {
    state.wishlist.push(id);
    btn.classList.add('wished');
    btn.innerHTML = '♥';
    toast('Added to wishlist', 'success');
  } else {
    state.wishlist.splice(idx, 1);
    btn.classList.remove('wished');
    btn.innerHTML = '♡';
  }
  try { localStorage.setItem('ts_wish', JSON.stringify(state.wishlist)); } catch {}
}

/* ────────────────────────────────────────
   SEARCH
───────────────────────────────────────── */

async function fetchSuggestions(q) {
  const dd = byId('searchDropdown');
  if (!dd || !q || q.length < 2) { if (dd) dd.hidden = true; return; }
  try {
    const res = await fetch(`${API}/products/search?q=${encodeURIComponent(q)}&limit=5`);
    if (!res.ok) throw new Error();
    const data = await res.json();
    const items = Array.isArray(data.products) ? data.products : [];
    if (!items.length) { dd.hidden = true; return; }
    dd.innerHTML = items.map(p => `
      <div class="search-result-item" data-id="${p.id}">
        <img src="${p.thumbnail || ''}" class="search-result-img" alt="${p.title || ''}" loading="lazy" />
        <div>
          <p class="search-result-name">${p.title || ''}</p>
          <p class="search-result-price">${fmt(p.price * (1 - (p.discountPercentage || 0) / 100))}</p>
        </div>
      </div>
    `).join('');
    dd.hidden = false;
    dd.querySelectorAll('.search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        const product = items.find(p => p.id === +item.dataset.id);
        if (product) addToCart(product);
        dd.hidden = true;
      });
    });
  } catch { if (dd) dd.hidden = true; }
}

function closeDropdown() {
  const dd = byId('searchDropdown');
  if (dd) dd.hidden = true;
}

/* ────────────────────────────────────────
   UTILS
───────────────────────────────────────── */

function capitalize(str) {
  if (!str) return '';
  return str.replace(/\b\w/g, c => c.toUpperCase());
}

/* ────────────────────────────────────────
   EVENT WIRING
───────────────────────────────────────── */

function setup() {
  /* Search */
  const searchInput = byId('searchInput');
  const searchBtn   = byId('searchBtn');
  const debouncedSuggest = debounce(q => fetchSuggestions(q), 280);

  const urlQ = new URLSearchParams(location.search).get('q') || '';
  if (urlQ && searchInput) searchInput.value = urlQ;
  if (urlQ) { state.searchQ = urlQ; }

  searchInput?.addEventListener('input', () => debouncedSuggest(searchInput.value.trim()));
  searchInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      state.searchQ = searchInput.value.trim();
      state.page = 1;
      updateBreadcrumb();
      fetchProducts();
      closeDropdown();
    }
    if (e.key === 'Escape') closeDropdown();
  });
  searchBtn?.addEventListener('click', e => {
    e.preventDefault();
    state.searchQ = searchInput ? searchInput.value.trim() : '';
    state.page = 1;
    updateBreadcrumb();
    fetchProducts();
    closeDropdown();
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.search-bar-wrap')) closeDropdown();
  });

  /* Sort */
  byId('sortSelect')?.addEventListener('change', e => {
    state.sortBy = e.target.value;
    state.page = 1;
    fetchProducts();
  });

  /* View toggle */
  byId('listViewBtn')?.addEventListener('click', () => {
    state.viewMode = 'list';
    byId('plpList').classList.remove('grid-view');
    byId('listViewBtn').classList.add('active');
    byId('gridViewBtn').classList.remove('active');
  });
  byId('gridViewBtn')?.addEventListener('click', () => {
    state.viewMode = 'grid';
    byId('plpList').classList.add('grid-view');
    byId('gridViewBtn').classList.add('active');
    byId('listViewBtn').classList.remove('active');
  });

  /* Price filter */
  byId('applyPriceBtn')?.addEventListener('click', () => {
    const min = parseFloat(byId('priceMin')?.value) || 0;
    const max = parseFloat(byId('priceMax')?.value) || Infinity;
    state.minPrice = min;
    state.maxPrice = max;
    state.page = 1;
    fetchProducts();
  });

  /* Rating filter */
  document.querySelectorAll('.filter-rating-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.filter-rating-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      state.minRating = parseFloat(item.dataset.min) || 0;
      state.page = 1;
      fetchProducts();
    });
  });

  /* Brand see all */
  byId('brandSeeAll')?.addEventListener('click', () => {
    state.allBrandsVisible = !state.allBrandsVisible;
    renderBrands();
  });

  /* Cart */
  function openCart() {
    byId('cartSidebar')?.classList.add('open');
    byId('cartOverlay')?.classList.add('open');
  }
  function closeCart() {
    byId('cartSidebar')?.classList.remove('open');
    byId('cartOverlay')?.classList.remove('open');
  }
  byId('cartBtn')?.addEventListener('click', openCart);
  byId('cartClose')?.addEventListener('click', closeCart);
  byId('cartOverlay')?.addEventListener('click', closeCart);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });

  /* Newsletter */
  byId('newsletterForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const input = e.target.querySelector('input[type="email"]');
    const val = input?.value.trim() || '';
    if (!val || !val.includes('@')) { toast('Please enter a valid email address', 'error'); return; }
    toast('Subscribed successfully!', 'success');
    e.target.reset();
  });
}

/* ────────────────────────────────────────
   INIT
───────────────────────────────────────── */

async function init() {
  setup();
  updateCartUI();
  await fetchCategories();

  /* Read URL params */
  const params = new URLSearchParams(location.search);
  const urlCat = params.get('category') || '';
  const urlQ   = params.get('q') || '';
  if (urlCat) state.category = urlCat;
  if (urlQ)   state.searchQ = urlQ;

  await fetchProducts();
  renderBrands();
}

document.addEventListener('DOMContentLoaded', init);
