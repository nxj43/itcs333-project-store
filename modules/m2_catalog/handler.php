<?php
declare(strict_types=1);

/**
 * ITCS333 Project starter — m2_catalog handler (module under construction).
 * Implement the endpoints in contracts/ for your module.
 * The routing context is in $GLOBALS['__route'] ('area', 'rest', 'uri').
 * Use db() from src/db.php and the helpers in src/http.php.
 */
function catalog_product(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'category_id' => (int) $row['category_id'],
        'name' => $row['name'],
        'price' => (float) $row['price'],
        'stock' => (int) $row['stock'],
    ];
}

$rest = $GLOBALS['__route']['rest'] ?? '';

// TODO: implement your module's endpoints here (see contracts/).


if (http_method() !== 'GET') {
    send_error(404, 'NOT_FOUND');
}

if ($rest === '/categories') {
    $rows = db()->query('SELECT id, name FROM categories ORDER BY id')->fetchAll();
    $categories = [];
    foreach ($rows as $row) {
        $categories[] = [
            'id' => (int) $row['id'],
            'name' => $row['name'],
        ];
    }

    $response = ['data' => $categories];
    send_json(200, $response);
}


if ($rest === '/products') {
    $sql = 'SELECT id, category_id, name, price, stock FROM products WHERE 1 = 1';
    $params = [];

    $categoryId = $_GET['category_id'] ?? '';
    $search = $_GET['q'] ?? '';

    if (is_string($categoryId) && ctype_digit($categoryId)) {
        $sql .= ' AND category_id = ?';
        $params[] = (int) $categoryId;
    }

    if (is_string($search) && trim($search) !== '') {
        $sql .= ' AND LOWER(name) LIKE LOWER(?)';
        $params[] = '%' . trim($search) . '%';
    }

    $stmt = db()->prepare($sql . ' ORDER BY id');
    $stmt->execute($params);

    $rows = $stmt->fetchAll();
    $products = [];
    foreach ($rows as $row) {
        $products[] = catalog_product($row);
    }

    send_json(200, ['data' => $products]);
}

if (preg_match('#^/products/(\d+)$#D', $rest, $matches)) {
    $stmt = db()->prepare( 'SELECT id, category_id, name, price, stock FROM products WHERE id = ?');
    $stmt->execute([(int) $matches[1]]);
    $product = $stmt->fetch();

    if ($product !== false) {
        send_json(200, catalog_product($product));
    }
}

send_error(404, 'NOT_FOUND');
send_error(501, 'NOT_IMPLEMENTED', ['module' => 'm2_catalog', 'rest' => $rest]);
