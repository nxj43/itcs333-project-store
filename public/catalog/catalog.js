'use strict';

const filters = document.getElementById('catalog-filters');
const categories = document.getElementById('categories');
const catalogList = document.getElementById('catalog-products');
const catalogStatus = document.getElementById('catalog-status');
const details = document.getElementById('product-details');
const productInfo = document.getElementById('product-info');
const productAdd = document.getElementById('product-add');
const productStatus = document.getElementById('product-status');

let listRequest = 0;
let detailRequest = 0;

async function catalogData(path, errorMessage) {
  const response = await apiFetch('/api/catalog/' + path);
  if (!response) return null;
  if (!response.ok) {
    showBanner(response.status === 404 ? 'Product not found.' : errorMessage);
    return null;
  }
  return readJson(response);
}

async function loadCategories() {
  const body = await catalogData('categories', 'Could not load categories.');
  if (!body) return;
  for (const category of body.data) {
    categories.add(new Option(category.name, category.id));
  }
}

async function showProduct(id, scroll) {
  const request = ++detailRequest;
  details.hidden = false;
  productAdd.hidden = true;
  productStatus.textContent = '';
  productInfo.textContent = 'Loading product details…';

  const product = await catalogData('products/' + id, 'Could not load product details.');
  if (request !== detailRequest) return;
  details.hidden = !product;
  if (!product) return;

  const heading = document.createElement('h2');
  heading.textContent = product.name;
  heading.tabIndex = -1;

  const category = Array.from(categories.options).find(option => option.value === String(product.category_id));
  const info = document.createElement('p');
  info.textContent = `${category?.textContent || 'Category #' + product.category_id} · ${money(product.price)} · ${product.stock} in stock`;

  productInfo.replaceChildren(heading, info);
  productAdd.dataset.productId = product.id;
  productAdd.reset();
  productAdd.hidden = product.stock === 0;
  if (product.stock === 0) productStatus.textContent = 'This product is out of stock.';
  if (scroll) heading.focus();
}

async function searchProducts() {
  const request = ++listRequest;
  detailRequest++;
  hideBanner();
  details.hidden = true;
  catalogList.replaceChildren();
  catalogStatus.textContent = 'Loading products…';

  const params = new URLSearchParams(new FormData(filters));
  const body = await catalogData('products?' + params, 'Could not load products.');
  if (request !== listRequest) return;

  catalogStatus.textContent = body && body.data.length === 0 ? 'No products found.' : '';
  if (!body) return;

  for (const product of body.data) {
    const card = document.createElement('li');
    card.className = 'card';
    const image = document.createElement('img');
    image.src = productImage(product.name);
    image.alt = '';
    const heading = document.createElement('h3');
    const price = document.createElement('p');
    const button = document.createElement('button');
    heading.textContent = product.name;
    price.textContent = money(product.price);
    button.type = 'button';
    button.textContent = 'View details';
    button.setAttribute('aria-label', 'View details for ' + product.name);
    button.dataset.productId = product.id;
    card.append(image, heading, price, button);
    catalogList.append(card);
  }
}

async function addProduct(event) {
  event.preventDefault();
  hideBanner();
  productStatus.textContent = '';
  const id = productAdd.dataset.productId;
  const request = detailRequest;
  const button = productAdd.querySelector('button');
  button.disabled = true;
  try {
    const response = await apiFetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: Number(id), qty: productAdd.elements.qty.valueAsNumber })
    });
    if (!response || request !== detailRequest) return;

    const link = document.createElement('a');
    if (response.status === 401) {
      link.href = '/auth/?next=catalog&product=' + id;
      link.textContent = 'Log in to add this product to your cart';
      productStatus.replaceChildren(link);
    } else if (response.status === 201) {
      link.href = '/cart/';
      link.textContent = 'View cart';
      productStatus.replaceChildren('Added to your cart. ', link);
    } else if (response.status === 404) {
      showBanner('This product is no longer available.');
    } else {
      showBanner('Could not add this product to your cart.');
    }
  } finally {
    button.disabled = false;
  }
}

async function initCatalog() {
  const initialProduct = new URLSearchParams(location.search).get('product');
  const initialSearch = searchProducts();
  await loadCategories();
  await initialSearch;
  if (listRequest === 1 && detailRequest === 1 && /^[1-9]\d*$/.test(initialProduct || '')) {
    showProduct(initialProduct, true);
  }
}

filters.addEventListener('submit', event => {
  event.preventDefault();
  if (location.search) history.replaceState(null, '', location.pathname);
  searchProducts();
});

catalogList.addEventListener('click', event => {
  const button = event.target.closest('button[data-product-id]');
  if (!button) return;
  hideBanner();
  history.replaceState(null, '', '?product=' + button.dataset.productId);
  showProduct(button.dataset.productId, true);
});

productAdd.addEventListener('submit', addProduct);
initCatalog();
