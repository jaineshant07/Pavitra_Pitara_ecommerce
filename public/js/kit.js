(function () {
  const { el, formatInr, addToCart, apiJson } = window.PPApp;

  function getIdentifierFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('sku')) return params.get('sku');
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts[0] === 'kits' && parts[1]) return decodeURIComponent(parts[1]);
    return 'daily-puja-30-days';
  }

  async function init() {
    const container = document.getElementById('kit-detail-root');
    if (!container) return;

    const identifier = getIdentifierFromUrl();
    try {
      const { product } = await apiJson(`/api/products/${encodeURIComponent(identifier)}`);
      document.title = `${product.name_en} | Pavitra Pitara`;

      container.innerHTML = '';

      const isActive = product.status === 'active' && product.price_inr !== null;
      const inStock = isActive && Number(product.stock) > 0;

      const contentsRows = (product.contents || []).map((item, idx) =>
        el('tr', {}, [
          el('td', { text: String(idx + 1) }),
          el('td', { text: item.en }),
          el('td', { text: item.hi }),
          el('td', { text: item.qty || '1 pack' })
        ])
      );

      const leftCol = el('div', { className: 'panel' }, [
        el('div', { className: 'kit-category text-left', text: product.category }),
        el('h1', { text: product.name_en }),
        el('p', { className: 'kit-hi-sub', text: product.name_hi }),
        el('p', { text: product.short_desc }),
        el('div', { className: 'tradition-note', text: product.tradition_note }),
        el('h2', { className: 'contents-heading', text: 'What is inside (Bilingual Samagri List)' }),
        el('div', { className: 'table-scroll' }, [
          el('table', { className: 'items-table' }, [
            el('thead', {}, [
              el('tr', {}, [
                el('th', { text: '#' }),
                el('th', { text: 'Item (English)' }),
                el('th', { text: 'सामग्री (हिन्दी)' }),
                el('th', { text: 'Pack Size' })
              ])
            ]),
            el('tbody', {}, contentsRows)
          ])
        ]),
        el('div', { className: 'buy-fresh-box' }, [
          el('h3', { text: 'Please buy fresh near puja day (ताजी सामग्री)' }),
          el(
            'ul',
            { className: 'pl-list' },
            (product.buy_fresh || []).map((f) => el('li', { text: `${f.en} — ${f.hi}` }))
          )
        ])
      ]);

      let rightCol;
      if (isActive) {
        const qtySelect = el(
          'select',
          { id: 'kit-qty' },
          Array.from({ length: Math.min(10, Math.max(1, Number(product.stock))) }, (_, i) =>
            el('option', { value: String(i + 1), text: String(i + 1) })
          )
        );

        rightCol = el('aside', { className: 'panel' }, [
          el('div', { className: 'kit-price', text: formatInr(product.price_inr) }),
          el('p', { className: 'kit-mrp', text: `SKU: ${product.sku} • MRP inclusive of all taxes` }),
          el('p', {
            className: inStock ? 'badge badge-stock' : 'badge badge-out',
            text: inStock ? 'In stock & ready to pack' : 'Currently out of stock'
          }),
          el('div', { className: 'field my-2' }, [
            el('label', { for: 'kit-qty', text: 'Quantity' }),
            qtySelect
          ]),
          el('button', {
            type: 'button',
            className: 'btn btn-primary w-full',
            disabled: inStock ? null : 'disabled',
            text: inStock ? 'Add to Pitara' : 'Out of Stock',
            onClick: () => addToCart(product, Number.parseInt(qtySelect.value, 10) || 1)
          }),
          el('hr', { className: 'divider' }),
          el('ul', { className: 'pl-list text-sm' }, [
            el('li', { text: 'Delivery ₹60 on orders under ₹699 (Free above ₹699).' }),
            el('li', { text: 'Prepaid orders only at launch (UPI after confirmation).' }),
            el('li', { text: 'Matchboxes are excluded for courier safety.' }),
            el('li', { text: 'Free replacement within 48 hours for damaged or missing items.' })
          ])
        ]);
      } else {
        const statusBox = el('div', { id: 'detail-enquiry-status' });
        const form = el('form', { className: 'form-grid mt-2' }, [
          el('div', { className: 'field' }, [
            el('label', { for: 'enq-name', text: 'Your Name' }),
            el('input', { id: 'enq-name', type: 'text', required: 'required', maxlength: '120' })
          ]),
          el('div', { className: 'field' }, [
            el('label', { for: 'enq-contact', text: 'Mobile Number or Email' }),
            el('input', { id: 'enq-contact', type: 'text', required: 'required', maxlength: '160' })
          ]),
          el('div', { className: 'field' }, [
            el('label', { for: 'enq-city', text: 'City (Optional)' }),
            el('input', { id: 'enq-city', type: 'text', maxlength: '80' })
          ]),
          el('button', { type: 'submit', className: 'btn btn-teal', text: 'Tell me when it is ready' })
        ]);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          statusBox.innerHTML = '';
          const btn = form.querySelector('button[type="submit"]');
          btn.disabled = true;
          try {
            await apiJson('/api/enquiries', {
              method: 'POST',
              body: JSON.stringify({
                productSku: product.sku,
                name: document.getElementById('enq-name').value.trim(),
                contact: document.getElementById('enq-contact').value.trim(),
                city: document.getElementById('enq-city').value.trim(),
                enquiryType: 'notify_ready'
              })
            });
            statusBox.appendChild(
              el('div', {
                className: 'alert alert-success',
                text: 'Dhanyavaad! We will let you know as soon as this kit launches.'
              })
            );
            form.reset();
          } catch (err) {
            statusBox.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
          } finally {
            btn.disabled = false;
          }
        });

        rightCol = el('aside', { className: 'panel' }, [
          el('span', { className: 'badge badge-soon', text: 'Coming soon' }),
          el('h2', { className: 'mt-2', text: 'Tell me when it is ready' }),
          el('p', {
            className: 'text-sm',
            text: 'We are finalising sourcing and pandit review for this kit. Leave your contact and we will notify you at launch.'
          }),
          statusBox,
          form
        ]);
      }

      container.appendChild(el('div', { className: 'detail-grid' }, [leftCol, rightCol]));
    } catch (err) {
      container.innerHTML = '';
      container.appendChild(
        el('div', { className: 'alert alert-error', text: err.message || 'Kit not found.' })
      );
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
