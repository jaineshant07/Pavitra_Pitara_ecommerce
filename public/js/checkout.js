(function () {
  const { el, formatInr, getCart, updateCartQty, computeTotals, clearCart, apiJson } = window.PPApp;

  function generateIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `pp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  let currentIdempotencyKey = generateIdempotencyKey();

  function renderCheckoutSummary() {
    const cart = getCart();
    const listEl = document.getElementById('checkout-items');
    const totalsEl = document.getElementById('checkout-totals');
    const submitBtn = document.getElementById('place-order-btn');
    if (!listEl || !totalsEl) return;

    listEl.innerHTML = '';
    totalsEl.innerHTML = '';

    if (cart.length === 0) {
      listEl.appendChild(
        el('p', {}, [
          'Your pitara is empty. ',
          el('a', { href: '/#launch-kits', text: 'Browse launch kits' })
        ])
      );
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    if (submitBtn) submitBtn.disabled = false;

    for (const item of cart) {
      listEl.appendChild(
        el('div', { className: 'cart-item' }, [
          el('div', {}, [
            el('strong', { text: item.nameEn }),
            el('div', { className: 'kit-mrp', text: `${formatInr(item.priceInr)} × ${item.quantity}` })
          ]),
          el('div', { className: 'qty-controls' }, [
            el('button', {
              type: 'button',
              className: 'qty-btn',
              'aria-label': `Decrease ${item.nameEn}`,
              text: '−',
              onClick: () => {
                updateCartQty(item.sku, -1);
                renderCheckoutSummary();
              }
            }),
            el('span', { text: String(item.quantity) }),
            el('button', {
              type: 'button',
              className: 'qty-btn',
              'aria-label': `Increase ${item.nameEn}`,
              text: '+',
              onClick: () => {
                updateCartQty(item.sku, 1);
                renderCheckoutSummary();
              }
            })
          ])
        ])
      );
    }

    const { subtotalInr, deliveryFeeInr, totalInr } = computeTotals(cart);
    totalsEl.appendChild(
      el('div', { className: 'checkout-totals-wrap' }, [
        el('div', { text: `Subtotal: ${formatInr(subtotalInr)}` }),
        el('div', {
          text:
            deliveryFeeInr === 0
              ? 'Delivery fee: Free (order ₹699 or above)'
              : `Delivery fee: ${formatInr(deliveryFeeInr)} (₹60 on orders under ₹699)`
        }),
        el('div', {
          className: 'checkout-total-row',
          text: `Total Payable (Prepaid UPI): ${formatInr(totalInr)}`
        })
      ])
    );
  }

  function init() {
    renderCheckoutSummary();

    const form = document.getElementById('checkout-form');
    const errorBox = document.getElementById('checkout-error');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorBox.innerHTML = '';

      const cart = getCart();
      if (cart.length === 0) {
        errorBox.appendChild(el('div', { className: 'alert alert-error', text: 'Your cart is empty.' }));
        return;
      }

      const btn = document.getElementById('place-order-btn');
      btn.disabled = true;
      btn.textContent = 'Placing order...';

      try {
        const payload = {
          idempotencyKey: currentIdempotencyKey,
          customerName: document.getElementById('co-name').value.trim(),
          mobile: document.getElementById('co-mobile').value.trim(),
          email: document.getElementById('co-email').value.trim(),
          address: document.getElementById('co-address').value.trim(),
          city: document.getElementById('co-city').value.trim(),
          state: document.getElementById('co-state').value.trim(),
          pin: document.getElementById('co-pin').value.trim(),
          note: document.getElementById('co-note').value.trim(),
          items: cart.map((i) => ({ sku: i.sku, quantity: i.quantity }))
        };

        const result = await apiJson('/api/orders', {
          method: 'POST',
          body: JSON.stringify(payload)
        });

        sessionStorage.setItem('pp_last_order', JSON.stringify(result));
        clearCart();
        currentIdempotencyKey = generateIdempotencyKey();
        window.location.href = `/order-confirmation.html?order=${encodeURIComponent(result.order.orderNumber)}`;
      } catch (err) {
        errorBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
        btn.disabled = false;
        btn.textContent = 'Confirm Order Request';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
