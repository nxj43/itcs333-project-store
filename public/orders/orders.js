'use strict';

const checkoutButton = document.getElementById('checkout-btn');
const orderArea = document.getElementById('orders-area');
const orderLogin = document.getElementById('login-notice');
const orderMessage = document.getElementById('message');
const orderDetails = document.getElementById('detail-section');
const checkoutStatus = document.getElementById('checkout-status');

let detailRequest = 0;

function showOrderLogin() {
  orderLogin.hidden = false;
  orderArea.hidden = true;
  orderMessage.hidden = true;
}

async function loadOrders() {
  const response = await apiFetch('/api/orders');
  if (!response) return false;
  if (response.status === 401) {
    showOrderLogin();
    return false;
  }
  if (!response.ok) {
    showBanner('Could not load your orders.');
    return false;
  }
  const body = await readJson(response);
  if (!body) return false;

  const list = document.getElementById('orders-body');
  list.innerHTML = body.data.map(order => `
    <tr>
      <td>${order.id}</td>
      <td>${money(order.total)}</td>
      <td>${escapeHtml(order.created_at)}</td>
      <td><button type="button" data-order-id="${order.id}">View</button></td>
    </tr>`).join('') || '<tr><td colspan="4">You have no orders yet.</td></tr>';
  orderLogin.hidden = true;
  orderArea.hidden = false;
  return true;
}

function showOrder(order) {
  document.getElementById('detail-id').textContent = '#' + order.id;
  document.getElementById('detail-total').textContent = money(order.total);
  document.getElementById('detail-body').innerHTML = order.items.map(item => `
    <tr>
      <td>${item.product_id}</td>
      <td>${item.qty}</td>
      <td>${money(item.unit_price)}</td>
      <td>${money(item.qty * item.unit_price)}</td>
    </tr>`).join('');
  orderDetails.hidden = false;
  document.getElementById('detail-title').focus();
}

async function loadOrderDetail(id) {
  const request = ++detailRequest;
  hideBanner();
  orderDetails.hidden = true;
  const response = await apiFetch('/api/orders/' + id);
  if (!response || request !== detailRequest) return;
  if (response.status === 401) {
    showOrderLogin();
  } else if (response.status === 403) {
    showBanner('You are not allowed to see this order.');
  } else if (response.status === 404) {
    showBanner('Order not found.');
  } else if (response.ok) {
    const order = await readJson(response);
    if (order && request === detailRequest) showOrder(order);
  } else {
    showBanner('Could not load the order details.');
  }
}

async function refreshCheckout() {
  checkoutButton.disabled = true;
  const response = await apiFetch('/api/cart');
  checkoutStatus.textContent = '';
  if (!response) return;
  if (response.status === 401) {
    showOrderLogin();
    return;
  }
  if (!response.ok) {
    showBanner('Could not load your cart for checkout.');
    return;
  }
  const cart = await readJson(response);
  if (!cart) return;
  checkoutButton.disabled = cart.data.length === 0;
  checkoutStatus.textContent = cart.data.length
    ? 'Cart total: ' + money(cart.total)
    : 'Your cart is empty.';
}

async function checkout() {
  hideBanner();
  orderMessage.hidden = true;
  checkoutButton.disabled = true;
  const response = await apiFetch('/api/orders', { method: 'POST' });
  if (!response) {
    checkoutButton.disabled = false;
    return;
  }
  if (response.status === 401) {
    showOrderLogin();
    return;
  }
  if (response.status === 201) {
    detailRequest++;
    const order = await readJson(response);
    if (order) {
      showOrder(order);
      orderMessage.textContent = 'Order #' + order.id + ' placed. Total: ' + money(order.total);
      orderMessage.hidden = false;
    }
    await loadOrders();
  } else if (response.status === 409) {
    const error = await readJson(response);
    if (error) showBanner('Not enough stock for product #' + error.product_id + '. Update your cart and try again.');
  } else if (response.status === 400) {
    showBanner('Your cart is empty.');
  } else {
    showBanner('Could not place your order. Please try again.');
  }
  if (!orderArea.hidden) await refreshCheckout();
}

async function initOrders() {
  if (await loadOrders()) {
    await refreshCheckout();
    if (location.hash === '#checkout') document.getElementById('checkout').scrollIntoView();
  }
}

document.getElementById('orders-body').addEventListener('click', event => {
  const button = event.target.closest('button[data-order-id]');
  if (button) loadOrderDetail(button.dataset.orderId);
});

checkoutButton.addEventListener('click', checkout);
initOrders();
