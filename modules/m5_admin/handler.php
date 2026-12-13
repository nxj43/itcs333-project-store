<?php
declare(strict_types=1);

/**
 * m5_admin — Product management and sales report (admins only).
 * See contracts/admin.md
 *
 * Endpoints:
 *   POST   /api/admin/products        -> create product
 *   PUT    /api/admin/products/{id}   -> update product
 *   DELETE /api/admin/products/{id}   -> delete product
 *   GET    /api/admin/reports/sales   -> sales report
 */

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();

// 1. Must be logged in.
if (empty($_SESSION['user_id'])) {
    send_error(401, 'AUTH_REQUIRED');
}
$adminId = (int) $_SESSION['user_id'];

// 2. Must be an admin.
$stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
$stmt->execute([$adminId]);
$user = $stmt->fetch();
if (!$user || (int) $user['is_admin'] !== 1) {
    send_error(403, 'FORBIDDEN');
}


// Check the product fields. Returns a list of errors (empty = OK).
function validate_product(array $data): array
{
    $errors = [];

    if (!isset($data['name']) || trim((string) $data['name']) === '') {
        $errors['name'] = 'required';
    }
    if (!isset($data['price']) || !is_numeric($data['price']) || (float) $data['price'] < 0) {
        $errors['price'] = 'must be >= 0';
    }
    if (isset($data['stock']) && (!is_numeric($data['stock']) || (int) $data['stock'] < 0)) {
        $errors['stock'] = 'must be >= 0';
    }
    if (empty($data['category_id']) || !is_numeric($data['category_id'])) {
        $errors['category_id'] = 'required';
    }

    return $errors;
}

// Save a line in admin_log.
function log_action(PDO $pdo, int $adminId, string $action): void
{
    $stmt = $pdo->prepare('INSERT INTO admin_log (admin_id, action, created_at) VALUES (?, ?, ?)');
    $stmt->execute([$adminId, $action, gmdate('Y-m-d\TH:i:s\Z')]);
}


// ---------- POST /api/admin/products  (create) ----------
if ($method === 'POST' && $rest === '/products') {
    $data = json_body();

    $errors = validate_product($data);
    if (count($errors) > 0) {
        send_error(422, 'VALIDATION', ['fields' => $errors]);
    }

    $categoryId = (int) $data['category_id'];
    $name = trim((string) $data['name']);
    $price = (float) $data['price'];
    $stock = isset($data['stock']) ? (int) $data['stock'] : 0;

    $id = db_insert_and_get_id($pdo, 'products', [
        'category_id' => $categoryId,
        'name'        => $name,
        'price'       => $price,
        'stock'       => $stock,
    ]);

    log_action($pdo, $adminId, 'create product ' . $id);

    send_json(201, [
        'id'          => $id,
        'category_id' => $categoryId,
        'name'        => $name,
        'price'       => $price,
        'stock'       => $stock,
    ]);
}


// ---------- PUT /api/admin/products/{id}  (update) ----------
if ($method === 'PUT' && preg_match('#^/products/(\d+)$#', $rest, $match)) {
    $id = (int) $match[1];

    // Does the product exist?
    $stmt = $pdo->prepare('SELECT id FROM products WHERE id = ?');
    $stmt->execute([$id]);
    if (!$stmt->fetch()) {
        send_error(404, 'NOT_FOUND');
    }

    $data = json_body();
    $errors = validate_product($data);
    if (count($errors) > 0) {
        send_error(422, 'VALIDATION', ['fields' => $errors]);
    }

    $categoryId = (int) $data['category_id'];
    $name = trim((string) $data['name']);
    $price = (float) $data['price'];
    $stock = isset($data['stock']) ? (int) $data['stock'] : 0;

    $stmt = $pdo->prepare('UPDATE products SET category_id = ?, name = ?, price = ?, stock = ? WHERE id = ?');
    $stmt->execute([$categoryId, $name, $price, $stock, $id]);

    log_action($pdo, $adminId, 'update product ' . $id);

    send_json(200, [
        'id'          => $id,
        'category_id' => $categoryId,
        'name'        => $name,
        'price'       => $price,
        'stock'       => $stock,
    ]);
}


// ---------- DELETE /api/admin/products/{id} ----------
if ($method === 'DELETE' && preg_match('#^/products/(\d+)$#', $rest, $match)) {
    $id = (int) $match[1];

    $stmt = $pdo->prepare('SELECT id FROM products WHERE id = ?');
    $stmt->execute([$id]);
    if (!$stmt->fetch()) {
        send_error(404, 'NOT_FOUND');
    }

    $stmt = $pdo->prepare('DELETE FROM products WHERE id = ?');
    $stmt->execute([$id]);

    log_action($pdo, $adminId, 'delete product ' . $id);

    send_json(200, ['deleted' => true]);
}


// ---------- GET /api/admin/reports/sales ----------
if ($method === 'GET' && $rest === '/reports/sales') {
    $stmt = $pdo->query('SELECT order_id, user_id, total, created_at FROM v_sales ORDER BY order_id');
    $rows = $stmt->fetchAll();

    $data = [];
    $revenue = 0;
    foreach ($rows as $row) {
        $data[] = [
            'order_id'   => (int) $row['order_id'],
            'user_id'    => (int) $row['user_id'],
            'total'      => (float) $row['total'],
            'created_at' => $row['created_at'],
        ];
        $revenue = $revenue + (float) $row['total'];
    }

    send_json(200, ['data' => $data, 'revenue' => round($revenue, 2)]);
}


// Anything else
send_error(404, 'NOT_FOUND');
