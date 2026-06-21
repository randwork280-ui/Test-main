'use strict';

/* ─────────────────────────────────────────
   TAMSTORE — main.js
   DummyJSON API: https://dummyjson.com
───────────────────────────────────────── */

const PRODUCTS_URL = 'https://dummyjson.com/products?limit=8';
const SEARCH_URL   = q => `https://dummyjson.com/products/search?q=${encodeURIComponent(q)}&limit=8`;
const DEALS_URL    = 'https://dummyjson.com/products?limit=5&skip=0';

/* ── state ── */
const state = {
  products: [],
  cart: (() => { try { return JSON.parse(localStorage.getItem('ts_cart') || '[]'); } catch { return []; } })(),
};

/* ── tiny helpers ── */
const byId  = id => document.getElementById(id);
const qs    = (sel, ctx = document) => ctx.querySelector(sel);

function fmt(n) {
  return '$' + (+n).toFixed(2);
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/* ── toast notifications ── */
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
   PRODUCTS — loading / error / render
───────────────────────────────────────── */

/** Show skeleton placeholders in the recommended grid */
function showLoading() {
  const grid = byId('productsGrid');
  const err  = byId('errorState');
  if (grid) {
    grid.innerHTML = Array(8).fill(null).map(() =>
      '<div class="product-skeleton"></div>'
    ).join('');
  }
  if (err) err.hidden = true;
}

/** Show the error banner and clear the grid */
function showError() {
  const grid = byId('productsGrid');
  const err  = byId('errorState');
  if (grid) grid.innerHTML = '';
  if (err)  err.hidden = false;
}

/** Build one product card DOM node — no throwing, always returns an element */
function buildProductCard(p) {
  const discounted = p.price && p.discountPercentage
    ? p.price * (1 - p.discountPercentage / 100)
    : p.price || 0;

  const card = document.createElement('div');
  card.className = 'product-card';
  card.setAttribute('role', 'listitem');

  /* Image */
  const imgWrap = document.createElement('div');
  imgWrap.className = 'product-card-img-wrap';
  const img = document.createElement('img');
  img.src = p.thumbnail || '';
  img.alt = p.title || 'Product';
  img.className = 'product-card-img';
  img.loading = 'lazy';
  img.width = 150;
  img.height = 150;
  imgWrap.appendChild(img);

  /* Price */
  const priceEl = document.createElement('p');
  priceEl.className = 'product-card-price';
  priceEl.textContent = fmt(discounted);

  /* Original price (only when discount exists) */
  const hasDiscount = p.discountPercentage > 3;
  const oldPriceEl = document.createElement('p');
  oldPriceEl.className = 'product-card-old-price';
  if (hasDiscount) oldPriceEl.textContent = fmt(p.price);

  /* Title */
  const nameEl = document.createElement('p');
  nameEl.className = 'product-card-name';
  nameEl.textContent = p.title || '';

  /* Description / category */
  const descEl = document.createElement('p');
  descEl.className = 'product-card-desc';
  descEl.textContent = p.description || p.category || '';

  /* Add-to-cart button */
  const addBtn = document.createElement('button');
  addBtn.className = 'product-card-add';
  addBtn.setAttribute('aria-label', 'Add to cart');
  addBtn.textContent = '+';
  addBtn.addEventListener('click', e => {
    e.stopPropagation();
    addToCart(p);
  });

  card.appendChild(imgWrap);
  card.appendChild(priceEl);
  if (hasDiscount) card.appendChild(oldPriceEl);
  card.appendChild(nameEl);
  card.appendChild(descEl);
  card.appendChild(addBtn);

  return card;
}

/** Render an array of products into the recommended grid */
function renderProducts(products) {
  const grid = byId('productsGrid');
  if (!grid) return;

  /* Always hide error when we have results (even 0 results) */
  const err = byId('errorState');
  if (err) err.hidden = true;

  if (!Array.isArray(products) || products.length === 0) {
    grid.innerHTML = '<div style="grid-column:1/-1;padding:40px;text-align:center;color:#8B96A5;font-size:14px">No products found.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  products.forEach(p => {
    try {
      frag.appendChild(buildProductCard(p));
    } catch (cardErr) {
      console.warn('buildProductCard error for product', p?.id, cardErr);
    }
  });

  grid.innerHTML = '';
  grid.appendChild(frag);
}

/** Fetch recommended products from DummyJSON */
async function fetchProducts() {
  showLoading();

  let res;
  try {
    res = await fetch(PRODUCTS_URL);
  } catch (networkErr) {
    console.error('[TamStore] Network error fetching products:', networkErr);
    showError();
    return;
  }

  if (!res.ok) {
    console.error('[TamStore] Products HTTP error:', res.status, res.statusText);
    showError();
    return;
  }

  let data;
  try {
    data = await res.json();
  } catch (parseErr) {
    console.error('[TamStore] JSON parse error:', parseErr);
    showError();
    return;
  }

  if (!data || !Array.isArray(data.products)) {
    console.error('[TamStore] Unexpected response shape:', data);
    showError();
    return;
  }

  console.log('[TamStore] Products loaded:', data.products.length);
  state.products = data.products;

  /* Render is outside the try/catch for fetch so render errors
     don't trigger the "Failed to load" message */
  renderProducts(state.products);
}

/* ────────────────────────────────────────
   DEALS SECTION
───────────────────────────────────────── */

function showDealsSkeleton() {
  const grid = byId('dealsGrid');
  if (grid) {
    grid.innerHTML = Array(5).fill(null).map(() =>
      '<div class="deal-skeleton"></div>'
    ).join('');
  }
}

function renderDeals(products) {
  const grid = byId('dealsGrid');
  if (!grid || !Array.isArray(products)) return;

  const frag = document.createDocumentFragment();
  products.forEach(p => {
    const discount = Math.round(p.discountPercentage || 0);
    const price = Math.round(p.price * (1 - (p.discountPercentage || 0) / 100));

    const card = document.createElement('div');
    card.className = 'deal-card';
    card.setAttribute('role', 'listitem');

    const img = document.createElement('img');
    img.src = p.thumbnail || '';
    img.alt = p.title || '';
    img.className = 'deal-card-img';
    img.loading = 'lazy';

    const name = document.createElement('p');
    name.className = 'deal-card-name';
    name.textContent = p.title || '';

    const priceEl = document.createElement('p');
    priceEl.className = 'deal-card-price';
    priceEl.textContent = 'USD ' + price;

    card.appendChild(img);
    card.appendChild(name);
    card.appendChild(priceEl);

    if (discount > 0) {
      const badge = document.createElement('span');
      badge.className = 'deal-discount-badge';
      badge.textContent = '-' + discount + '%';
      card.appendChild(badge);
    }

    card.addEventListener('click', () => addToCart(p));
    frag.appendChild(card);
  });

  grid.innerHTML = '';
  grid.appendChild(frag);
}

async function fetchDeals() {
  showDealsSkeleton();
  try {
    const res = await fetch(DEALS_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && Array.isArray(data.products)) {
      renderDeals(data.products);
    }
  } catch (e) {
    console.warn('[TamStore] Could not load deals:', e.message);
    /* Non-critical — leave skeleton visible rather than showing error */
    const grid = byId('dealsGrid');
    if (grid) grid.innerHTML = '<div style="grid-column:1/-1;color:#8B96A5;padding:16px;font-size:13px">Deals unavailable right now.</div>';
  }
}

/* ────────────────────────────────────────
   SEARCH
───────────────────────────────────────── */

function renderCategories() {
  /* Categories are static in the HTML per design requirement */
}

async function searchProducts(q) {
  if (!q || !q.trim()) {
    renderProducts(state.products);
    closeDropdown();
    return;
  }
  showLoading();
  try {
    const res = await fetch(SEARCH_URL(q));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    renderProducts(Array.isArray(data.products) ? data.products : []);
  } catch (e) {
    console.warn('[TamStore] Search error:', e.message);
    showError();
  }
  closeDropdown();
  const sec = byId('products');
  if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function fetchSuggestions(q) {
  const dd = byId('searchDropdown');
  if (!dd || !q || q.length < 2) { if (dd) dd.hidden = true; return; }
  try {
    const res = await fetch(SEARCH_URL(q).replace('limit=8', 'limit=5'));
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
  } catch {
    if (dd) dd.hidden = true;
  }
}

function closeDropdown() {
  const dd = byId('searchDropdown');
  if (dd) dd.hidden = true;
}

/* ────────────────────────────────────────
   CART
───────────────────────────────────────── */

function addToCart(product) {
  const existing = state.cart.find(i => i.id === product.id);
  if (existing) {
    existing.qty++;
  } else {
    state.cart.push({
      id: product.id,
      title: product.title || 'Product',
      price: +(product.price * (1 - (product.discountPercentage || 0) / 100)).toFixed(2),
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
  if (badge) {
    badge.textContent = count;
    badge.classList.toggle('show', count > 0);
  }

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
   COUNTDOWN
───────────────────────────────────────── */

function startCountdown() {
  const deadline = new Date();
  deadline.setDate(deadline.getDate() + 4);
  deadline.setHours(13, 34, 56, 0);

  function tick() {
    const diff = deadline - Date.now();
    if (diff <= 0) return;
    const d  = Math.floor(diff / 86400000);
    const h  = Math.floor((diff % 86400000) / 3600000);
    const m  = Math.floor((diff % 3600000) / 60000);
    const s  = Math.floor((diff % 60000) / 1000);
    const pad = n => String(n).padStart(2, '0');
    const set = (id, v) => { const el = byId(id); if (el) el.textContent = pad(v); };
    set('cdDays',  d);
    set('cdHours', h);
    set('cdMins',  m);
    set('cdSecs',  s);
  }

  tick();
  setInterval(tick, 1000);
}

/* ────────────────────────────────────────
   EVENT WIRING
───────────────────────────────────────── */

function setup() {
  /* ── Search ── */
  const searchInput = byId('searchInput');
  const searchBtn   = byId('searchBtn');
  const debouncedSuggest = debounce(q => fetchSuggestions(q), 280);

  searchInput?.addEventListener('input', () => {
    debouncedSuggest(searchInput.value.trim());
  });
  searchInput?.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeDropdown(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (q) { location.href = '/products.html?q=' + encodeURIComponent(q); return; }
      searchProducts(q);
      closeDropdown();
    }
  });
  searchBtn?.addEventListener('click', e => {
    e.preventDefault();
    const q = searchInput ? searchInput.value.trim() : '';
    if (q) { location.href = '/products.html?q=' + encodeURIComponent(q); return; }
    searchProducts(q);
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('.search-bar-wrap')) closeDropdown();
  });

  /* ── Cart ── */
  function openCart() {
    const sidebar  = byId('cartSidebar');
    const overlay  = byId('cartOverlay');
    if (sidebar) sidebar.classList.add('open');
    if (overlay) overlay.classList.add('open');
  }
  function closeCart() {
    const sidebar  = byId('cartSidebar');
    const overlay  = byId('cartOverlay');
    if (sidebar) sidebar.classList.remove('open');
    if (overlay) overlay.classList.remove('open');
  }

  byId('cartBtn')?.addEventListener('click', openCart);
  byId('cartClose')?.addEventListener('click', closeCart);
  byId('cartOverlay')?.addEventListener('click', closeCart);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeCart(); });

  /* ── Retry ── */
  byId('retryBtn')?.addEventListener('click', fetchProducts);

  /* ── Newsletter ── */
  byId('newsletterForm')?.addEventListener('submit', e => {
    e.preventDefault();
    const input = e.target.querySelector('input[type="email"]');
    const val = input?.value.trim() || '';
    if (!val || !val.includes('@')) {
      toast('Please enter a valid email address', 'error');
      return;
    }
    toast('Subscribed successfully!', 'success');
    e.target.reset();
  });
}

/* ────────────────────────────────────────
   INIT
───────────────────────────────────────── */

async function init() {
  setup();
  startCountdown();
  updateCartUI();

  /* Fetch deals and products independently so one failing
     doesn't block or affect the other */
  fetchDeals();      /* intentionally not awaited — non-critical */
  await fetchProducts();
}

document.addEventListener('DOMContentLoaded', init);
