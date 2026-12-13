(function () {
  const { el, formatInr } = window.PPApp;

  function init() {
    const root = document.getElementById('confirmation-root');
    if (!root) return;

    const params = new URLSearchParams(window.location.search);
    const orderParam = params.get('order');

    let data = null;
    try {
      const raw = sessionStorage.getItem('pp_last_order');
      if (raw) data = JSON.parse(raw);
    } catch {
      data = null;
    }

    const burstCanvas = document.getElementById('burst-canvas');
    if (window.PPMotion && burstCanvas) {
      window.PPMotion.triggerPetalBurst(burstCanvas);
    }

    if (!data || !data.order) {
      root.appendChild(
        el('div', { className: 'panel' }, [
          el('h1', { text: 'Order Received' }),
          el('p', {
            text: orderParam
              ? `Your order number is ${orderParam}. Use your order number and mobile number on the Track Order page to view status.`
              : 'Use your order number and mobile number on the Track Order page to check your order.'
          }),
          el('a', { href: '/track.html', className: 'btn btn-primary', text: 'Track Order' })
        ])
      );
      return;
    }

    const { order, upi } = data;
    const itemList = el(
      'ul',
      { className: 'pl-list' },
      (order.items || []).map((i) =>
        el('li', { text: `${i.name_en} × ${i.quantity} — ${formatInr(i.line_total_inr)}` })
      )
    );

    const upiBlock = el('div', { className: 'tradition-note mt-2' }, [
      el('strong', { text: 'Prepaid UPI Payment (after confirmation): ' }),
      el('div', {
        text: upi && upi.upiId
          ? `Please pay ${formatInr(order.totalInr)} to UPI ID ${upi.upiId} (${upi.payeeName}) and mention Order ${order.orderNumber} in the UPI note.`
          : `Our team will confirm stock and share our UPI payment details for ${formatInr(order.totalInr)} before dispatch. Please quote Order ${order.orderNumber}.`
      })
    ]);

    root.appendChild(
      el('div', { className: 'panel' }, [
        el('span', { className: 'badge badge-stock', text: 'Order Request Recorded' }),
        el('h1', { className: 'mt-1', text: `Dhanyavaad! Order ${order.orderNumber}` }),
        el('p', {
          text: 'Please save your order number. You can track your order anytime using your order number and mobile number.'
        }),
        itemList,
        el('div', { className: 'mt-2' }, [
          el('div', { text: `Subtotal: ${formatInr(order.subtotalInr)}` }),
          el('div', { text: `Delivery fee: ${order.deliveryFeeInr === 0 ? 'Free' : formatInr(order.deliveryFeeInr)}` }),
          el('strong', { className: 'confirm-total', text: `Total Payable: ${formatInr(order.totalInr)}` })
        ]),
        upiBlock,
        el('div', { className: 'confirm-actions' }, [
          el('a', { href: '/track.html', className: 'btn btn-primary', text: 'Track This Order' }),
          el('a', { href: '/', className: 'btn btn-secondary', text: 'Return Home' })
        ])
      ])
    );
  }

  document.addEventListener('DOMContentLoaded', init);
})();
