// m4_orders page — checkout, order history and order details.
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
async function callApi(method, url) {
  try {
    const res = await fetch(url, { method: method });
    if (res.status === 503) {
      showError('The orders service is temporarily unavailable. Please try again later.');
      return null;
    }
    const body = await res.json();
    return { status: res.status, body: body };
  } catch (e) {
    showError('Could not reach the server.');
    return null;
  }
}

// ---------- order history ----------

async function loadOrders() {
  const result = await callApi('GET', '/api/orders');
  if (result === null) return;

  if (result.status === 401) {
    showError('Please log in to see your orders.');
    return;
  }

  const tbody = document.getElementById('orders-body');
  tbody.innerHTML = '';

  if (result.body.data.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4">You have no orders yet.</td></tr>';
    return;
  }

  for (const order of result.body.data) {
    const row = document.createElement('tr');
    row.innerHTML =
      '<td>' + order.id + '</td>' +
      '<td>$' + Number(order.total).toFixed(2) + '</td>' +
      '<td>' + escapeHtml(order.created_at) + '</td>' +
      '<td><button>View</button></td>';
    row.querySelector('button').addEventListener('click', function () {
      loadOrderDetail(order.id);
    });
    tbody.appendChild(row);
  }
}

// ---------- order details ----------

async function loadOrderDetail(id) {
  hideBoxes();
  const result = await callApi('GET', '/api/orders/' + id);
  if (result === null) return;

  if (result.status === 403) {
    showError('You are not allowed to see this order.');
    return;
  }
  if (result.status === 404) {
    showError('Order not found.');
    return;
  }

  const order = result.body;
  document.getElementById('detail-id').textContent = '#' + order.id;
  document.getElementById('detail-total').textContent = Number(order.total).toFixed(2);

  const tbody = document.getElementById('detail-body');
  tbody.innerHTML = '';
  for (const item of order.items) {
    const lineTotal = item.qty * item.unit_price;
    const row = document.createElement('tr');
    row.innerHTML =
      '<td>' + item.product_id + '</td>' +
      '<td>' + item.qty + '</td>' +
      '<td>$' + Number(item.unit_price).toFixed(2) + '</td>' +
      '<td>$' + lineTotal.toFixed(2) + '</td>';
    tbody.appendChild(row);
  }

  document.getElementById('detail-section').style.display = 'block';
}

// ---------- checkout ----------

async function checkout() {
  hideBoxes();
  const result = await callApi('POST', '/api/orders');
  if (result === null) return;

  if (result.status === 201) {
    await loadOrders();
    await loadOrderDetail(result.body.id);
    // Show the message last, so loading the details does not hide it.
    showMessage('Order #' + result.body.id + ' placed! Total: $' + Number(result.body.total).toFixed(2));
  } else if (result.status === 400) {
    showError('Your cart is empty.');
  } else if (result.status === 401) {
    showError('Please log in first.');
  } else if (result.status === 409) {
    showError('Not enough stock for product #' + result.body.product_id + '.');
  } else {
    showError('Something went wrong (' + result.status + ').');
  }
}

// ---------- start ----------

document.addEventListener('DOMContentLoaded', function () {
  document.getElementById('checkout-btn').addEventListener('click', checkout);
  loadOrders();
});
