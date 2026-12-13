(function () {
  const { el, formatInr, addToCart, apiJson } = window.PPApp;

  function createArchCrestSvg() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '44');
    svg.setAttribute('height', '22');
    svg.setAttribute('viewBox', '0 0 44 22');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M22 2 C26 9, 34 12, 42 18 L2 18 C10 12, 18 9, 22 2 Z');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#B8862B');
    path.setAttribute('stroke-width', '1.8');

    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', '22');
    dot.setAttribute('cy', '13');
    dot.setAttribute('r', '2.5');
    dot.setAttribute('fill', '#E2790B');

    svg.appendChild(path);
    svg.appendChild(dot);
    return svg;
  }

  function subtractDays(isoDate, days) {
    const d = new Date(`${isoDate}T00:00:00`);
    d.setDate(d.getDate() - days);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function formatFestivalDate(isoDate) {
    const d = new Date(`${isoDate}T00:00:00`);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function renderNextFestival(festivals, cutoffs) {
    const container = document.getElementById('next-festival-banner');
    if (!container || !Array.isArray(festivals) || festivals.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const next = festivals.find((f) => f.date >= today) || festivals[0];
    const outstationBy = subtractDays(next.date, cutoffs?.outstationDays || 8);
    const localBy = subtractDays(next.date, cutoffs?.localDays || 2);

    container.innerHTML = '';
    const left = el('div', {}, [
      el('h2', { text: `Upcoming Festival: ${next.name} (${next.name_hi}) — ${formatFestivalDate(next.date)}` }),
      el('div', { className: 'festival-dates' }, [
        el('span', { className: 'cutoff-pill', text: `Outstation order by: ${outstationBy} (8 days prior)` }),
        el('span', { className: 'cutoff-pill', text: `Local order by: ${localBy} (2 days prior)` })
      ]),
      el('p', {
        className: 'festival-note',
        text: next.note || 'Confirm exact festival date with your local panchang.'
      })
    ]);

    const right = el('div', {}, [
      el('a', {
        href: `/kits/${encodeURIComponent(next.recommended_sku)}`,
        className: 'btn btn-secondary',
        text: 'View Recommended Kit'
      })
    ]);

    container.appendChild(left);
    container.appendChild(right);
  }

  function renderLaunchKits(products) {
    const grid = document.getElementById('launch-kits-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const active = products.filter((p) => p.status === 'active');
    if (active.length === 0) {
      grid.appendChild(el('p', { text: 'No kits currently available.' }));
      return;
    }

    for (const p of active) {
      const inStock = Number(p.stock) > 0;
      const card = el('article', { className: 'arch-card' }, [
        el('div', {}, [
          el('div', { className: 'arch-crest' }, [createArchCrestSvg()]),
          el('div', { className: 'kit-category', text: p.category }),
          el('h3', { className: 'kit-title', text: p.name_en }),
          el('p', { className: 'kit-title-hi', text: p.name_hi }),
          el('p', { className: 'kit-desc', text: p.short_desc })
        ]),
        el('div', {}, [
          el('div', { className: 'kit-price-row' }, [
            el('div', {}, [
              el('span', { className: 'kit-price', text: formatInr(p.price_inr) }),
              el('div', { className: 'kit-mrp', text: 'MRP incl. taxes' })
            ]),
            el('span', {
              className: inStock ? 'badge badge-stock' : 'badge badge-out',
              text: inStock ? 'In stock' : 'Out of stock'
            })
          ]),
          el('div', { className: 'card-actions mt-2' }, [
            el('button', {
              type: 'button',
              className: 'btn btn-primary btn-sm',
              disabled: inStock ? null : 'disabled',
              text: inStock ? 'Add to Pitara' : 'Out of Stock',
              onClick: () => addToCart(p, 1)
            }),
            el('a', {
              href: `/kits/${encodeURIComponent(p.slug)}`,
              className: 'btn btn-secondary btn-sm',
              text: 'View Contents & Fresh List'
            })
          ])
        ])
      ]);
      grid.appendChild(card);
    }
  }

  function openNotifyModal(product) {
    const modal = document.getElementById('notify-modal');
    const skuInput = document.getElementById('notify-sku');
    const title = document.getElementById('notify-modal-title');
    const status = document.getElementById('notify-status');
    if (!modal || !skuInput || !title) return;

    skuInput.value = product.sku;
    title.textContent = `Tell me when ${product.name_en} is ready`;
    if (status) {
      status.innerHTML = '';
    }
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    const nameField = document.getElementById('notify-name');
    if (nameField) nameField.focus();
  }

  function closeNotifyModal() {
    const modal = document.getElementById('notify-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function renderComingSoonKits(products) {
    const grid = document.getElementById('coming-soon-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const soon = products.filter((p) => p.status === 'coming_soon');
    for (const p of soon) {
      const previewItems = Array.isArray(p.contents) ? p.contents.slice(0, 4) : [];
      const list = el(
        'ul',
        { className: 'preview-list' },
        previewItems.map((item) =>
          el('li', { text: `${item.en} / ${item.hi}` })
        )
      );
      if (Array.isArray(p.contents) && p.contents.length > 4) {
        list.appendChild(
          el('li', {
            className: 'text-muted',
            text: `+ ${p.contents.length - 4} more items`
          })
        );
      }

      const card = el('article', { className: 'arch-card' }, [
        el('div', {}, [
          el('div', { className: 'text-center mb-1' }, [
            el('span', { className: 'badge badge-soon', text: 'Coming soon' })
          ]),
          el('h3', { className: 'kit-title', text: p.name_en }),
          el('p', { className: 'kit-title-hi', text: p.name_hi }),
          el('p', { className: 'kit-desc', text: p.short_desc }),
          list
        ]),
        el('div', { className: 'card-actions mt-2' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-teal btn-sm',
            text: 'Tell me when it is ready',
            onClick: () => openNotifyModal(p)
          }),
          el('a', {
            href: `/kits/${encodeURIComponent(p.slug)}`,
            className: 'btn btn-secondary btn-sm',
            text: 'View Bilingual Item List'
          })
        ])
      ]);
      grid.appendChild(card);
    }
  }

  async function init() {
    const canvas = document.getElementById('petals-canvas');
    if (window.PPMotion && canvas) {
      window.PPMotion.initHeroPetals(canvas);
    }

    const closeBtn = document.getElementById('notify-close-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeNotifyModal);

    const modal = document.getElementById('notify-modal');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeNotifyModal();
      });
    }

    const notifyForm = document.getElementById('notify-form');
    if (notifyForm) {
      notifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = document.getElementById('notify-status');
        const submitBtn = notifyForm.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.disabled = true;
        status.innerHTML = '';

        try {
          await apiJson('/api/enquiries', {
            method: 'POST',
            body: JSON.stringify({
              productSku: document.getElementById('notify-sku').value,
              name: document.getElementById('notify-name').value.trim(),
              contact: document.getElementById('notify-contact').value.trim(),
              city: document.getElementById('notify-city').value.trim(),
              enquiryType: 'notify_ready'
            })
          });
          status.appendChild(
            el('div', {
              className: 'alert alert-success',
              text: 'Dhanyavaad! We have noted your request and will inform you when this kit is ready.'
            })
          );
          notifyForm.reset();
        } catch (err) {
          status.appendChild(el('div', { className: 'alert alert-error', text: err.message }));
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    try {
      const [meta, prodData] = await Promise.all([
        apiJson('/api/catalogue-meta'),
        apiJson('/api/products')
      ]);
      renderNextFestival(meta.festivals, meta.cutoffs);
      renderLaunchKits(prodData.products);
      renderComingSoonKits(prodData.products);
    } catch (err) {
      const grid = document.getElementById('launch-kits-grid');
      if (grid) {
        grid.innerHTML = '';
        grid.appendChild(
          el('div', { className: 'alert alert-error', text: 'Unable to load kits right now. Please refresh.' })
        );
      }
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
