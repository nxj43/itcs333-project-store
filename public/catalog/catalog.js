
function initCatalog() {
  const form = document.getElementById('catalog-filters');
  const categories = document.getElementById('categories');
  const list = document.getElementById('catalog-products');
  const status = document.getElementById('catalog-status');
  const details = document.getElementById('product-details');

  let currentListRequest = 0;
  let currentDetailRequest = 0;

  async function catalogData(path, errorMessage) {
    const response = await apiFetch('/api/catalog/' + path);

    if (!response) return null;

    if (!response.ok) {
      if (response.status === 404) {
        showBanner('Product not found.');
      } else {
        showBanner(errorMessage);
      }

      return null;
    }

    try {
      return await response.json();
    } catch {
      showBanner(errorMessage);
      return null;
    }
  }

  async function loadCategories() {
    const body = await catalogData('categories', 'Could not load categories.');
    if (!body) return;

    for (const category of body.data) {
      categories.add(new Option(category.name, category.id));
    }
  }

  async function showProduct(id) {
    const request = ++currentDetailRequest;
    hideBanner();
    details.hidden = false;
    details.textContent = 'Loading product details…';

    const product = await catalogData(
      'products/' + id,
      'Could not load product details.'
    );

    if (request !== currentDetailRequest) return;

    details.replaceChildren();
    details.hidden = !product;
    if (!product) return;

    const heading = document.createElement('h2');
    heading.textContent = product.name;

    const categoryId = String(product.category_id);
    let categoryName = categoryId;

    for (const option of categories.options) {
      if (option.value === categoryId) {
        categoryName = option.textContent;
        break;
      }
    }

    const info = document.createElement('p');
    const price = Number(product.price).toFixed(2);
    info.textContent = `Category: ${categoryName} | Price: $${price} | Stock: ${product.stock}`;

    details.append(heading, info);
  }

  async function searchProducts() {
    const request = ++currentListRequest;
    currentDetailRequest++;
    hideBanner();
    details.hidden = true;
    list.replaceChildren();
    status.textContent = 'Loading products…';

    const params = new URLSearchParams(new FormData(form));
    const body = await catalogData('products?' + params, 'Could not load products.');

    if (request !== currentListRequest) return;

    status.textContent = '';
    if (!body) return;

    if (body.data.length === 0) {
      status.textContent = 'No products found.';
    }

    for (const product of body.data) {
      const item = document.createElement('li');
      const button = document.createElement('button');

      button.type = 'button';
      button.textContent = product.name;
      button.dataset.productId = product.id;

      const price = Number(product.price).toFixed(2);
      item.append(button, ` $${price}`);
      list.append(item);
    }
  }

  function handleFilterSubmit(e) {
    e.preventDefault();
    searchProducts();
  }

  function handleProductClick(e) {
    const button = e.target.closest('button[data-product-id]');
    if (!button || !list.contains(button)) return;

    showProduct(button.dataset.productId);
  }

  searchProducts();
  loadCategories();

  form.addEventListener('submit', handleFilterSubmit);
  list.addEventListener('click', handleProductClick);
}

initCatalog();