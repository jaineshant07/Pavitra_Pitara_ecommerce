(function () {
  const { el, formatInr, apiJson } = window.PPApp;

  function init() {
    const form = document.getElementById('track-form');
    const resultBox = document.getElementById('track-result');
    if (!form || !resultBox) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      resultBox.innerHTML = '';

      const orderNumber = document.getElementById('track-order-number').value.trim();
      const mobile = document.getElementById('track-mobile').value.trim();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;

      try {
        const { order } = await apiJson('/api/track', {
          method: 'POST',
          body: JSON.stringify({ orderNumber, mobile })
        });

        const card = el('div', { className: 'panel mt-3' }, [
          el('h2', { text: `Order ${order.orderNumber}` }),
          el('p', {}, [
            'Order status: ',
            el('span', { className: 'status-pill', text: order.orderStatus }),
            '  •  Payment: ',
            el('span', { className: 'status-pill', text: order.paymentStatus })
          ]),
          el('p', { text: `Destination: ${order.city}, ${order.state}` }),
          el(
            'ul',
            { className: 'pl-list' },
            (order.items || []).map((i) =>
              el('li', { text: `${i.name_en} × ${i.quantity} — ${formatInr(i.line_total_inr)}` })
            )
          ),
          el('strong', { text: `Total: ${formatInr(order.totalInr)} (Delivery: ${order.deliveryFeeInr === 0 ? 'Free' : formatInr(order.deliveryFeeInr)})` })
        ]);
        resultBox.appendChild(card);
      } catch (err) {
        resultBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
      } finally {
        btn.disabled = false;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
