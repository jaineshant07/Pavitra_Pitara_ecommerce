(function () {
  const { el, formatInr, apiJson } = window.PPApp;

  const ORDER_STATUSES = ['received', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];
  const PAYMENT_STATUSES = ['pending', 'paid', 'refunded'];

  function showLogin(show) {
    document.getElementById('admin-login-panel').classList.toggle('is-hidden', !show);
    document.getElementById('admin-dashboard').classList.toggle('is-hidden', show);
  }

  async function loadOrders() {
    const box = document.getElementById('tab-orders');
    box.innerHTML = '';
    const { orders } = await apiJson('/api/admin/orders');

    const exportBar = el('div', { className: 'admin-orders-bar' }, [
      el('h2', { className: 'm-0', text: `Orders (${orders.length})` }),
      el('a', {
        href: '/api/admin/orders/export.csv',
        className: 'btn btn-secondary btn-sm',
        text: 'Export CSV'
      })
    ]);
    box.appendChild(exportBar);

    if (orders.length === 0) {
      box.appendChild(el('p', { text: 'No orders yet.' }));
      return;
    }

    const tbody = el('tbody');
    for (const o of orders) {
      const orderSelect = el(
        'select',
        { 'aria-label': `Order status for ${o.order_number}` },
        ORDER_STATUSES.map((s) =>
          el('option', { value: s, selected: s === o.order_status ? 'selected' : null, text: s })
        )
      );

      const paySelect = el(
        'select',
        { 'aria-label': `Payment status for ${o.order_number}` },
        PAYMENT_STATUSES.map((s) =>
          el('option', { value: s, selected: s === o.payment_status ? 'selected' : null, text: s })
        )
      );

      const saveBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: 'Save',
        onClick: async () => {
          saveBtn.disabled = true;
          try {
            await apiJson(`/api/admin/orders/${o.id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                orderStatus: orderSelect.value,
                paymentStatus: paySelect.value
              })
            });
            saveBtn.textContent = 'Saved';
            setTimeout(() => {
              saveBtn.textContent = 'Save';
              saveBtn.disabled = false;
            }, 1000);
          } catch (err) {
            alert(err.message);
            saveBtn.disabled = false;
          }
        }
      });

      const itemsSummary = (o.items || []).map((i) => `${i.sku} ×${i.quantity}`).join(', ');
      tbody.appendChild(
        el('tr', {}, [
          el('td', {}, [
            el('strong', { text: o.order_number }),
            el('div', { className: 'kit-mrp', text: new Date(o.created_at).toLocaleString('en-IN') })
          ]),
          el('td', {}, [
            el('div', { text: o.customer_name }),
            el('div', { className: 'kit-mrp', text: `${o.mobile} • ${o.city}, ${o.state} ${o.pin}` })
          ]),
          el('td', { text: itemsSummary }),
          el('td', { text: formatInr(o.total_inr) }),
          el('td', {}, [orderSelect]),
          el('td', {}, [paySelect]),
          el('td', {}, [saveBtn])
        ])
      );
    }

    box.appendChild(
      el('div', { className: 'table-scroll' }, [
        el('table', { className: 'items-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Order' }),
              el('th', { text: 'Customer' }),
              el('th', { text: 'Items' }),
              el('th', { text: 'Total' }),
              el('th', { text: 'Order Status' }),
              el('th', { text: 'Payment' }),
              el('th', { text: 'Action' })
            ])
          ]),
          tbody
        ])
      ])
    );
  }

  async function loadEnquiries() {
    const box = document.getElementById('tab-enquiries');
    box.innerHTML = '';
    const { enquiries } = await apiJson('/api/admin/enquiries');

    box.appendChild(el('h2', { text: `Enquiries (${enquiries.length})` }));
    if (enquiries.length === 0) {
      box.appendChild(el('p', { text: 'No enquiries yet.' }));
      return;
    }

    const tbody = el(
      'tbody',
      {},
      enquiries.map((e) =>
        el('tr', {}, [
          el('td', { text: new Date(e.created_at).toLocaleString('en-IN') }),
          el('td', { text: e.product_sku || e.enquiry_type }),
          el('td', { text: e.name }),
          el('td', { text: e.contact }),
          el('td', { text: e.city || '-' }),
          el('td', { text: e.message || '-' })
        ])
      )
    );

    box.appendChild(
      el('div', { className: 'table-scroll' }, [
        el('table', { className: 'items-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'Date' }),
              el('th', { text: 'Kit / Type' }),
              el('th', { text: 'Name' }),
              el('th', { text: 'Contact' }),
              el('th', { text: 'City' }),
              el('th', { text: 'Message' })
            ])
          ]),
          tbody
        ])
      ])
    );
  }

  async function loadProducts() {
    const box = document.getElementById('tab-products');
    box.innerHTML = '';
    const { products } = await apiJson('/api/admin/products');

    box.appendChild(el('h2', { text: `Catalogue (${products.length} kits)` }));

    const tbody = el('tbody');
    for (const p of products) {
      const priceInput = el('input', {
        type: 'number',
        min: '1',
        value: p.price_inr !== null ? String(p.price_inr) : '',
        placeholder: 'Coming soon',
        className: 'admin-input-price'
      });
      const stockInput = el('input', {
        type: 'number',
        min: '0',
        value: String(p.stock),
        className: 'admin-input-stock'
      });
      const visibleCheck = el('input', {
        type: 'checkbox',
        checked: p.is_visible ? 'checked' : null
      });
      const saveBtn = el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: 'Save',
        onClick: async () => {
          saveBtn.disabled = true;
          try {
            const rawPrice = priceInput.value.trim();
            await apiJson(`/api/admin/products/${encodeURIComponent(p.sku)}`, {
              method: 'PATCH',
              body: JSON.stringify({
                priceInr: rawPrice === '' ? null : Number.parseInt(rawPrice, 10),
                stock: Number.parseInt(stockInput.value, 10) || 0,
                isVisible: visibleCheck.checked
              })
            });
            saveBtn.textContent = 'Saved';
            setTimeout(() => {
              saveBtn.textContent = 'Save';
              saveBtn.disabled = false;
            }, 1000);
          } catch (err) {
            alert(err.message);
            saveBtn.disabled = false;
          }
        }
      });

      tbody.appendChild(
        el('tr', {}, [
          el('td', { text: p.sku }),
          el('td', { text: p.name_en }),
          el('td', { text: p.status }),
          el('td', {}, [priceInput]),
          el('td', {}, [stockInput]),
          el('td', {}, [visibleCheck]),
          el('td', {}, [saveBtn])
        ])
      );
    }

    box.appendChild(
      el('div', { className: 'table-scroll' }, [
        el('table', { className: 'items-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: 'SKU' }),
              el('th', { text: 'Kit' }),
              el('th', { text: 'Status' }),
              el('th', { text: 'Price (₹)' }),
              el('th', { text: 'Stock' }),
              el('th', { text: 'Visible' }),
              el('th', { text: 'Action' })
            ])
          ]),
          tbody
        ])
      ])
    );
  }

  async function initDashboard() {
    showLogin(false);
    await Promise.all([loadOrders(), loadEnquiries(), loadProducts()]);
  }

  function setupTabs() {
    const buttons = document.querySelectorAll('.tab-btn');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const target = btn.getAttribute('data-tab');
        document.querySelectorAll('.tab-panel').forEach((panel) => {
          panel.classList.toggle('is-hidden', panel.id !== target);
        });
      });
    });
  }

  async function init() {
    setupTabs();

    const loginForm = document.getElementById('admin-login-form');
    const loginErr = document.getElementById('admin-login-error');
    const logoutBtn = document.getElementById('admin-logout-btn');

    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginErr.innerHTML = '';
        try {
          await apiJson('/api/admin/login', {
            method: 'POST',
            body: JSON.stringify({
              username: document.getElementById('admin-user').value.trim(),
              password: document.getElementById('admin-pass').value
            })
          });
          await initDashboard();
        } catch (err) {
          loginErr.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await apiJson('/api/admin/logout', { method: 'POST' });
        showLogin(true);
      });
    }

    try {
      await apiJson('/api/admin/me');
      await initDashboard();
    } catch {
      showLogin(true);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
