(function () {
  const CART_KEY = 'pp_cart_v1';
  const DELIVERY_THRESHOLD = 699;
  const DELIVERY_FEE = 60;

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined) continue;
      if (k === 'className') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child === null || child === undefined) continue;
      if (typeof child === 'string' || typeof child === 'number') {
        node.appendChild(document.createTextNode(String(child)));
      } else {
        node.appendChild(child);
      }
    }
    return node;
  }

  function formatInr(amount) {
    return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
  }

  function getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    renderCartUI();
  }

  function addToCart(product, quantity = 1) {
    if (!product || product.status !== 'active' || product.price_inr === null) return;
    const cart = getCart();
    const existing = cart.find((i) => i.sku === product.sku);
    const maxQty = Math.min(20, Number(product.stock || 0));
    if (maxQty <= 0) return;

    if (existing) {
      existing.quantity = Math.min(maxQty, existing.quantity + quantity);
      existing.priceInr = product.price_inr;
      existing.nameEn = product.name_en;
      existing.nameHi = product.name_hi;
    } else {
      cart.push({
        sku: product.sku,
        nameEn: product.name_en,
        nameHi: product.name_hi,
        priceInr: product.price_inr,
        quantity: Math.min(maxQty, quantity)
      });
    }
    saveCart(cart);
    openCartDrawer();
  }

  function updateCartQty(sku, delta) {
    const cart = getCart();
    const idx = cart.findIndex((i) => i.sku === sku);
    if (idx === -1) return;
    cart[idx].quantity += delta;
    if (cart[idx].quantity <= 0) {
      cart.splice(idx, 1);
    } else if (cart[idx].quantity > 20) {
      cart[idx].quantity = 20;
    }
    saveCart(cart);
  }

  function clearCart() {
    saveCart([]);
  }

  function computeTotals(cart) {
    const subtotalInr = cart.reduce((sum, i) => sum + i.priceInr * i.quantity, 0);
    const deliveryFeeInr = subtotalInr > 0 && subtotalInr < DELIVERY_THRESHOLD ? DELIVERY_FEE : 0;
    const totalInr = subtotalInr + deliveryFeeInr;
    const totalCount = cart.reduce((sum, i) => sum + i.quantity, 0);
    return { subtotalInr, deliveryFeeInr, totalInr, totalCount };
  }

  function openCartDrawer() {
    const drawer = document.getElementById('cart-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    if (!drawer || !backdrop) return;
    drawer.classList.add('open');
    backdrop.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    const closeBtn = drawer.querySelector('.drawer-close');
    if (closeBtn) closeBtn.focus();
  }

  function closeCartDrawer() {
    const drawer = document.getElementById('cart-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    if (!drawer || !backdrop) return;
    drawer.classList.remove('open');
    backdrop.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }

  function renderCartUI() {
    const cart = getCart();
    const { subtotalInr, deliveryFeeInr, totalInr, totalCount } = computeTotals(cart);

    const badge = document.getElementById('cart-count');
    if (badge) badge.textContent = String(totalCount);

    const body = document.getElementById('cart-drawer-items');
    const summary = document.getElementById('cart-drawer-summary');
    const checkoutBtn = document.getElementById('cart-checkout-link');
    if (!body || !summary) return;

    body.innerHTML = '';
    if (cart.length === 0) {
      body.appendChild(
        el('p', { text: 'Your pitara is empty. Add a puja kit to begin.' })
      );
      summary.innerHTML = '';
      if (checkoutBtn) checkoutBtn.classList.add('is-hidden');
      return;
    }

    for (const item of cart) {
      const row = el('div', { className: 'cart-item' }, [
        el('div', {}, [
          el('strong', { text: item.nameEn }),
          el('div', { className: 'kit-mrp', text: `${formatInr(item.priceInr)} each` })
        ]),
        el('div', { className: 'qty-controls' }, [
          el('button', {
            type: 'button',
            className: 'qty-btn',
            'aria-label': `Decrease quantity of ${item.nameEn}`,
            text: '−',
            onClick: () => updateCartQty(item.sku, -1)
          }),
          el('span', { text: String(item.quantity) }),
          el('button', {
            type: 'button',
            className: 'qty-btn',
            'aria-label': `Increase quantity of ${item.nameEn}`,
            text: '+',
            onClick: () => updateCartQty(item.sku, 1)
          })
        ])
      ]);
      body.appendChild(row);
    }

    summary.innerHTML = '';
    summary.appendChild(
      el('div', { className: 'mb-1' }, [
        el('div', { text: `Subtotal: ${formatInr(subtotalInr)}` }),
        el('div', {
          text:
            deliveryFeeInr === 0
              ? 'Delivery: Free (order ₹699 or above)'
              : `Delivery: ${formatInr(deliveryFeeInr)} (add ${formatInr(DELIVERY_THRESHOLD - subtotalInr)} more for free delivery)`
        }),
        el('strong', { text: `Total: ${formatInr(totalInr)}` })
      ])
    );

    if (checkoutBtn) checkoutBtn.classList.remove('is-hidden');
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const openBtn = document.getElementById('open-cart-btn');
    const closeBtn = document.getElementById('close-cart-btn');
    const backdrop = document.getElementById('drawer-backdrop');

    if (openBtn) openBtn.addEventListener('click', openCartDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeCartDrawer);
    if (backdrop) backdrop.addEventListener('click', closeCartDrawer);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeCartDrawer();
      }
    });

    renderCartUI();
    if (window.PPMotion) {
      window.PPMotion.initScrollReveal();
    }
  });

  window.PPApp = {
    el,
    formatInr,
    getCart,
    saveCart,
    addToCart,
    updateCartQty,
    clearCart,
    computeTotals,
    openCartDrawer,
    closeCartDrawer,
    apiJson
  };
})();
