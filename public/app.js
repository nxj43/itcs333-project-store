// Shared navigation and API feedback for all five modules.
'use strict';

function showBanner(message) {
  const banner = document.getElementById('error-banner');
  banner.textContent = message;
  banner.hidden = false;
}

function hideBanner() {
  document.getElementById('error-banner').hidden = true;
}

async function apiFetch(path, options) {
  try {
    const response = await fetch(path, options);
    if (response.status === 503) {
      showBanner('A service is temporarily unavailable (503). Some features may not work.');
      return null;
    }
    return response;
  } catch {
    showBanner('A service is unreachable. Some features may not work.');
    return null;
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    showBanner('Could not read the server response. Please try again.');
    return null;
  }
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[character]));
}

function money(value) {
  return '$' + Number(value).toFixed(2);
}

function renderNavigation(user) {
  const links = [
    ['/', 'Home'],
    ['/catalog/', 'Catalog'],
    ['/cart/', 'My Cart'],
    ['/orders/', 'My Orders'],
    ['/auth/', user ? 'My Account' : 'Log In']
  ];
  if (user?.is_admin === 1) links.push(['/admin/', 'Admin']);

  const current = location.pathname.replace(/index\.html$/, '');
  const nav = document.getElementById('site-nav');
  nav.replaceChildren();
  for (const [path, label] of links) {
    const link = document.createElement('a');
    link.href = path;
    link.textContent = label;
    if (path === current) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
}

async function currentUser() {
  try {
    const response = await fetch('/api/auth/me');
    if (response.ok) return await response.json();
  } catch {
    // Public pages and navigation still work if authentication is unavailable.
  }
  return null;
}

function productImage(name) {
  const images = {
    'Notebook': 'notebook',
    'Pen': 'pen',
    'USB Drive 32GB': 'usb',
    'Web Development Book': 'book',
    'Headphones': 'headphones'
  };
  const file = Object.hasOwn(images, name) ? images[name] : 'campus';
  return '/images/' + file + '.jpg';
}

async function loadHomeProducts() {
  const list = document.getElementById('product-list');
  if (!list) return;
  const status = document.getElementById('home-status');
  const response = await apiFetch('/api/catalog/products');
  status.textContent = '';
  if (!response) return;
  if (!response.ok) {
    showBanner('Could not load products.');
    return;
  }
  const body = await readJson(response);
  if (!body) return;
  if (!body.data.length) status.textContent = 'No products found.';
  list.innerHTML = body.data.map((product) => `
    <article class="card">
      <a href="/catalog/?product=${product.id}">
        <img src="${productImage(product.name)}" alt="">
        <h3>${escapeHtml(product.name)}</h3>
      </a>
      <p>${money(product.price)}</p>
    </article>`).join('');
}

renderNavigation(null);
if (!document.querySelector('.auth-page')) {
  currentUser().then(renderNavigation);
}

loadHomeProducts();
