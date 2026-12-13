// m5_admin page — add / edit / delete products and view the sales report.
'use strict';

const adminArea = document.getElementById('admin-area');
const adminMessage = document.getElementById('message');
const categorySelect = document.getElementById('category_id');
const saveButton = document.getElementById('save-btn');
let savingProduct = false;

function showMessage(text) {
  adminMessage.textContent = text;
  adminMessage.hidden = false;
}

function hideBoxes() {
  hideBanner();
  adminMessage.hidden = true;
}

async function callApi(method, url, data) {
  const options = { method };
  if (data) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }
  const response = await apiFetch(url, options);
  if (!response) return null;
  const body = await readJson(response);
  return body ? { status: response.status, body } : null;
}

function handleCommonErrors(result) {
  if (result.status === 401) {
    adminArea.hidden = true;
    document.getElementById('login-notice').hidden = false;
    return true;
  }
  if (result.status === 403) {
    adminArea.hidden = true;
    showBanner('Only administrators can use this page.');
    return true;
  }
  return false;
}

async function loadAdminCategories() {
  const result = await callApi('GET', '/api/catalog/categories');
  if (!result) return;
  if (result.status !== 200) {
    showBanner('Could not load product categories.');
    return;
  }
  for (const category of result.body.data) {
    categorySelect.add(new Option(category.name, category.id));
  }
  saveButton.disabled = categorySelect.options.length < 2;
}

// ---------- products list (read from the catalog module) ----------

async function loadProducts() {
  const result = await callApi('GET', '/api/catalog/products');
  if (!result) return;
  if (result.status !== 200) {
    showBanner('Could not load products.');
    return;
  }

  const tbody = document.getElementById('products-body');
  tbody.innerHTML = result.body.data.length
    ? '' : '<tr><td colspan="6">No products found.</td></tr>';

  for (const p of result.body.data) {
    const row = document.createElement('tr');
    const category = Array.from(categorySelect.options).find(option => option.value === String(p.category_id));
    row.innerHTML =
      '<td>' + p.id + '</td>' +
      '<td>' + escapeHtml(category?.textContent || p.category_id) + '</td>' +
      '<td>' + escapeHtml(p.name) + '</td>' +
      '<td>' + money(p.price) + '</td>' +
      '<td>' + p.stock + '</td>' +
      '<td><button class="edit">Edit</button> <button class="delete secondary">Delete</button></td>';

    row.querySelector('.edit').addEventListener('click', function () {
      startEdit(p);
    });
    row.querySelector('.delete').addEventListener('click', function () {
      if (!savingProduct && confirm('Delete product #' + p.id + '?')) {
        changeProduct(() => deleteProduct(p.id));
      }
    });
    tbody.appendChild(row);
  }
}

// ---------- add / edit form ----------

function startEdit(p) {
  if (savingProduct) return;
  document.getElementById('product-id').value = p.id;
  document.getElementById('category_id').value = p.category_id;
  document.getElementById('name').value = p.name;
  document.getElementById('price').value = p.price;
  document.getElementById('stock').value = p.stock;
  document.getElementById('form-title').textContent = 'Edit Product #' + p.id;
  document.getElementById('save-btn').textContent = 'Save Changes';
  document.getElementById('cancel-btn').hidden = false;
  document.getElementById('name').focus();
}

function resetForm() {
  document.getElementById('product-form').reset();
  document.getElementById('product-id').value = '';
  document.getElementById('form-title').textContent = 'Add Product';
  document.getElementById('save-btn').textContent = 'Add Product';
  document.getElementById('cancel-btn').hidden = true;
}

async function saveProduct() {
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
    showBanner('Product not found.');
    return;
  } else if (result.status === 422) {
    let text = 'Please fix: ';
    for (const field in result.body.fields) {
      text += field + ' (' + result.body.fields[field] + ') ';
    }
    showBanner(text);
    return;
  } else {
    showBanner('Something went wrong (' + result.status + ').');
    return;
  }

  resetForm();
  await loadProducts();
}

// ---------- delete ----------

async function deleteProduct(id) {
  const result = await callApi('DELETE', '/api/admin/products/' + id);
  if (result === null) return;
  if (handleCommonErrors(result)) return;

  if (result.status === 200) {
    showMessage('Product #' + id + ' deleted.');
    if (document.getElementById('product-id').value === String(id)) resetForm();
    await loadProducts();
  } else if (result.status === 404) {
    showBanner('Product not found.');
  } else {
    showBanner('Could not delete product #' + id + '.');
  }
}

// ---------- sales report ----------

async function loadSales() {
  const result = await callApi('GET', '/api/admin/reports/sales');
  if (!result || handleCommonErrors(result)) return false;
  if (result.status !== 200) {
    showBanner('Could not load the sales report.');
    return false;
  }
  document.getElementById('revenue').textContent = Number(result.body.revenue).toFixed(2);

  const tbody = document.getElementById('sales-body');
  tbody.innerHTML = '';

  if (result.body.data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">No sales yet.</td></tr>';
  }

  for (const sale of result.body.data) {
    const row = document.createElement('tr');
    row.innerHTML =
      '<td>' + sale.order_id + '</td>' +
      '<td>' + sale.user_id + '</td>' +
      '<td>' + money(sale.total) + '</td>' +
      '<td>' + escapeHtml(sale.created_at) + '</td>';
    tbody.appendChild(row);
  }
  return true;
}

async function changeProduct(change) {
  if (savingProduct) return;
  savingProduct = true;
  hideBoxes();
  document.getElementById('product-controls').disabled = true;
  try {
    await change();
  } finally {
    document.getElementById('product-controls').disabled = false;
    savingProduct = false;
  }
}

async function initAdmin() {
  if (!await loadSales()) return;
  adminArea.hidden = false;
  await loadAdminCategories();
  await loadProducts();
}

document.getElementById('product-form').addEventListener('submit', event => {
  event.preventDefault();
  changeProduct(saveProduct);
});
document.getElementById('cancel-btn').addEventListener('click', resetForm);
initAdmin();
