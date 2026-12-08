// m3_cart — cart page. Talks only to the JSON contracts:
//   /api/cart (M3, this module) and /api/catalog/products (M2, for product names).
// Uses apiFetch()/showBanner()/escapeHtml() from the shared /app.js.

'use strict';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// product_id -> product name (filled from the catalog; empty if M2 is down)
const productNames = {};

function money(n) {
  return '$' + Number(n).toFixed(2);
}

function $(id) {
  return document.getElementById(id);
}

function productLabel(productId) {
  return productNames[productId] || ('Product #' + productId);
}

// ---------- Catalog (M2) — optional, the cart still works without it ----------

async function loadCatalog() {
  const select = $('add-product');
  const res = await apiFetch('/api/catalog/products');
  if (!res || !res.ok) {
    if (res) showBanner('The product catalog is unavailable. Product names may not show.');
    select.innerHTML = '<option value="">Catalog unavailable</option>';
    select.disabled = true;
    return;
  }
  const body = await res.json();
  const products = body.data || [];
  products.forEach((p) => { productNames[p.id] = p.name; });
  select.innerHTML = '<option value="">Choose a product…</option>' + products.map((p) =>
    `<option value="${p.id}">${escapeHtml(p.name)} — ${money(p.price)}</option>`
  ).join('');
}

// ---------- Cart (M3) ----------

async function loadCart() {
  const res = await apiFetch('/api/cart');
  if (!res) return; // banner already shown by apiFetch

  if (res.status === 401) {
    $('login-notice').classList.remove('hidden');
    $('cart-area').classList.add('hidden');
    return;
  }
  if (!res.ok) {
    showBanner('Could not load your cart (error ' + res.status + ').');
    return;
  }

  const body = await res.json();
  $('login-notice').classList.add('hidden');
  $('cart-area').classList.remove('hidden');
  renderCart(body.data || [], body.total || 0);
}

function renderCart(lines, total) {
  const tbody = $('cart-body');
  tbody.innerHTML = lines.map((line) => `
    <tr data-id="${line.id}">
      <td>${escapeHtml(productLabel(line.product_id))}</td>
      <td class="num">${money(line.unit_price)}</td>
      <td class="num">
        <input type="number" min="1" value="${line.qty}"
               class="qty-input" aria-label="Quantity for ${escapeHtml(productLabel(line.product_id))}">
      </td>
      <td class="num">${money(line.subtotal)}</td>
      <td class="num"><button type="button" class="secondary remove-btn">Remove</button></td>
    </tr>`).join('');

  $('cart-total').textContent = money(total);
  $('cart-table').classList.toggle('hidden', lines.length === 0);
  $('cart-empty').classList.toggle('hidden', lines.length !== 0);
}

async function addToCart(event) {
  event.preventDefault();
  const errorBox = $('add-error');
  errorBox.textContent = '';

  const productId = Number($('add-product').value);
  const qty = Number($('add-qty').value);
  if (!productId) { errorBox.textContent = 'Please choose a product.'; return; }
  if (!Number.isInteger(qty) || qty < 1) { errorBox.textContent = 'Quantity must be 1 or more.'; return; }

  const res = await apiFetch('/api/cart', {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ product_id: productId, qty: qty }),
  });
  if (!res) return;

  if (res.status === 201) {
    $('add-qty').value = 1;
    await loadCart();
    return;
  }
  const err = await res.json().catch(() => ({}));
  if (res.status === 401) { await loadCart(); return; }
  if (res.status === 404) { errorBox.textContent = 'That product no longer exists.'; return; }
  if (res.status === 422 && err.fields) {
    errorBox.textContent = Object.entries(err.fields).map(([f, m]) => `${f} ${m}`).join(', ');
    return;
  }
  errorBox.textContent = 'Could not add to cart (error ' + res.status + ').';
}

async function updateQty(lineId, qty) {
  if (!Number.isInteger(qty) || qty < 1) {
    showBanner('Quantity must be 1 or more. Use Remove to delete an item.');
    await loadCart(); // restore the previous value
    return;
  }
  const res = await apiFetch('/api/cart/' + lineId, {
    method: 'PATCH',
    headers: JSON_HEADERS,
    body: JSON.stringify({ qty: qty }),
  });
  if (res && !res.ok && res.status !== 404) {
    showBanner('Could not update quantity (error ' + res.status + ').');
  }
  await loadCart(); // refresh subtotals and total from the server
}

async function removeLine(lineId) {
  const res = await apiFetch('/api/cart/' + lineId, { method: 'DELETE' });
  if (res && !res.ok && res.status !== 404) {
    showBanner('Could not remove item (error ' + res.status + ').');
  }
  await loadCart();
}

// ---------- Wiring ----------

function wireEvents() {
  $('add-form').addEventListener('submit', addToCart);

  // Event delegation: rows are re-rendered after every change.
  $('cart-body').addEventListener('change', (e) => {
    if (!e.target.classList.contains('qty-input')) return;
    const lineId = e.target.closest('tr').dataset.id;
    updateQty(lineId, Number(e.target.value));
  });
  $('cart-body').addEventListener('click', (e) => {
    if (!e.target.classList.contains('remove-btn')) return;
    const lineId = e.target.closest('tr').dataset.id;
    e.target.disabled = true;
    removeLine(lineId);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  wireEvents();
  await loadCatalog(); // names first, so the table shows them
  await loadCart();
});
