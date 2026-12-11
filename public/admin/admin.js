// m5_admin page — add / edit / delete products and view the sales report.
'use strict';

// ---------- small helpers ----------

function showError(text) {
  const box = document.getElementById('error-banner');
  box.textContent = text;
  box.style.display = 'block';
}

function showMessage(text) {
  const box = document.getElementById('message');
  box.textContent = text;
  box.style.display = 'block';
}

function hideBoxes() {
  document.getElementById('error-banner').style.display = 'none';
  document.getElementById('message').style.display = 'none';
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Send a request and return { status, body }. Returns null if the server is down.
async function callApi(method, url, data) {
  const options = { method: method, headers: { 'Content-Type': 'application/json' } };
  if (data) {
    options.body = JSON.stringify(data);
  }
  try {
    const res = await fetch(url, options);
    if (res.status === 503) {
      showError('A service is temporarily unavailable. Some features may not work.');
      return null;
    }
    const body = await res.json();
    return { status: res.status, body: body };
  } catch (e) {
    showError('Could not reach the server.');
    return null;
  }
}

// Show the common errors. Returns true if there was an error.
function handleCommonErrors(result) {
  if (result.status === 401) {
    showError('Please log in as an admin.');
    return true;
  }
  if (result.status === 403) {
    showError('Only admins can use this page.');
    return true;
  }
  return false;
}

// ---------- products list (read from the catalog module) ----------

async function loadProducts() {
  const result = await callApi('GET', '/api/catalog/products');
  if (result === null || result.status !== 200) return;

  const tbody = document.getElementById('products-body');
  tbody.innerHTML = '';

  for (const p of result.body.data) {
    const row = document.createElement('tr');
    row.innerHTML =
      '<td>' + p.id + '</td>' +
      '<td>' + p.category_id + '</td>' +
      '<td>' + escapeHtml(p.name) + '</td>' +
      '<td>$' + Number(p.price).toFixed(2) + '</td>' +
      '<td>' + p.stock + '</td>' +
      '<td><button class="edit">Edit</button> <button class="delete">Delete</button></td>';

    row.querySelector('.edit').addEventListener('click', function () {
      startEdit(p);
    });
    row.querySelector('.delete').addEventListener('click', function () {
      deleteProduct(p.id);
    });
    tbody.appendChild(row);
  }
}

// ---------- add / edit form ----------

function startEdit(p) {
  document.getElementById('product-id').value = p.id;
  document.getElementById('category_id').value = p.category_id;
  document.getElementById('name').value = p.name;
  document.getElementById('price').value = p.price;
  document.getElementById('stock').value = p.stock;
  document.getElementById('form-title').textContent = 'Edit Product #' + p.id;
  document.getElementById('save-btn').textContent = 'Save Changes';
  document.getElementById('cancel-btn').style.display = 'inline';
}

function resetForm() {
  document.getElementById('product-form').reset();
  document.getElementById('product-id').value = '';
  document.getElementById('form-title').textContent = 'Add Product';
  document.getElementById('save-btn').textContent = 'Add Product';
  document.getElementById('cancel-btn').style.display = 'none';
}

async function saveProduct(event) {
  event.preventDefault();
  hideBoxes();

  const id = document.getElementById('product-id').value;
  const data = {
    category_id: Number(document.getElementById('category_id').value),
    name: document.getElementById('name').value,
    price: Number(document.getElementById('price').value),
    stock: Number(document.getElementById('stock').value)
  };

  let result;
  if (id === '') {
    result = await callApi('POST', '/api/admin/products', data);
  } else {
    result = await callApi('PUT', '/api/admin/products/' + id, data);
  }
  if (result === null) return;
  if (handleCommonErrors(result)) return;

  if (result.status === 201) {
    showMessage('Product "' + result.body.name + '" added (ID ' + result.body.id + ').');
  } else if (result.status === 200) {
    showMessage('Product #' + result.body.id + ' updated.');
  } else if (result.status === 404) {
    showError('Product not found.');
    return;
  } else if (result.status === 422) {
    let text = 'Please fix: ';
    for (const field in result.body.fields) {
      text += field + ' (' + result.body.fields[field] + ') ';
    }
    showError(text);
    return;
  } else {
    showError('Something went wrong (' + result.status + ').');
    return;
  }

  resetForm();
  loadProducts();
}

// ---------- delete ----------

async function deleteProduct(id) {
  if (!confirm('Delete product #' + id + '?')) return;
  hideBoxes();

  const result = await callApi('DELETE', '/api/admin/products/' + id);
  if (result === null) return;
  if (handleCommonErrors(result)) return;

  if (result.status === 200) {
    showMessage('Product #' + id + ' deleted.');
    loadProducts();
  } else if (result.status === 404) {
    showError('Product not found.');
  } else {
    showError('Could not delete product #' + id + '.');
  }
}

// ---------- sales report ----------

async function loadSales() {
  const result = await callApi('GET', '/api/admin/reports/sales');
  if (result === null) return;
  if (handleCommonErrors(result)) return;

  document.getElementById('revenue').textContent = Number(result.body.revenue).toFixed(2);

  const tbody = document.getElementById('sales-body');
  tbody.innerHTML = '';

  if (result.body.data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No sales yet.</td></tr>';
    return;
  }

  for (const sale of result.body.data) {
    const row = document.createElement('tr');
    row.innerHTML =
      '<td>' + sale.order_id + '</td>' +
      '<td>' + sale.user_id + '</td>' +
      '<td>$' + Number(sale.total).toFixed(2) + '</td>' +
      '<td>' + escapeHtml(sale.created_at) + '</td>';
    tbody.appendChild(row);
  }
}

// ---------- start ----------

document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('product-form').addEventListener('submit', saveProduct);
  document.getElementById('cancel-btn').addEventListener('click', resetForm);
  loadProducts();
  loadSales();
});
