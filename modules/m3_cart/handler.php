<?php
declare(strict_types=1);

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$db = db();

if (!isset($_SESSION['user_id'])) {
    send_error(401, 'AUTH_REQUIRED');
}

$user_id = (int) $_SESSION['user_id'];

if ($rest === '' && $method === 'GET') {

    $stmt = $db->prepare("
        SELECT c.id, c.product_id, c.qty, p.price
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.user_id = ?
    ");

    $stmt->execute([$user_id]);

    $rows = $stmt->fetchAll();

    $data = [];
    $total = 0;

    foreach ($rows as $row) {

        $subtotal = (float)$row['price'] * (int)$row['qty'];

        $data[] = [
            'id' => (int)$row['id'],
            'product_id' => (int)$row['product_id'],
            'qty' => (int)$row['qty'],
            'unit_price' => (float)$row['price'],
            'subtotal' => $subtotal
        ];

        $total += $subtotal;
    }

    send_json(200, [
        'data' => $data,
        'total' => $total
    ]);
}

if ($rest === '' && $method === 'POST') {

    $body = json_body();

    $product_id = (int)($body['product_id'] ?? 0);
    $qty = (int)($body['qty'] ?? 0);

    if ($qty < 1) {
        send_json(422, [
            'error' => 'VALIDATION',
            'fields' => [
                'qty' => 'must be >= 1'
            ]
        ]);
    }

    $stmt = $db->prepare("
        SELECT id, price
        FROM products
        WHERE id = ?
    ");

    $stmt->execute([$product_id]);

    $product = $stmt->fetch();

    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }

    $id = db_insert_and_get_id($db, 'cart_items', [
        'user_id' => $user_id,
        'product_id' => $product_id,
        'qty' => $qty
    ]);

    send_json(201, [
        'id' => $id,
        'product_id' => $product_id,
        'qty' => $qty,
        'unit_price' => (float)$product['price'],
        'subtotal' => (float)$product['price'] * $qty
    ]);
}

if ($method === 'PATCH' && preg_match('#^/(\d+)$#', $rest, $m)) {

    $id = (int)$m[1];

    $body = json_body();
    $qty = (int)($body['qty'] ?? 0);

    $stmt = $db->prepare("
        SELECT c.id, c.product_id, p.price
        FROM cart_items c
        JOIN products p ON p.id = c.product_id
        WHERE c.id = ? AND c.user_id = ?
    ");

    $stmt->execute([$id, $user_id]);

    $item = $stmt->fetch();

    if (!$item) {
        send_error(404, 'NOT_FOUND');
    }

    $stmt = $db->prepare("
        UPDATE cart_items
        SET qty = ?
        WHERE id = ?
    ");

    $stmt->execute([$qty, $id]);

    send_json(200, [
        'id' => $id,
        'product_id' => (int)$item['product_id'],
        'qty' => $qty,
        'unit_price' => (float)$item['price'],
        'subtotal' => (float)$item['price'] * $qty
    ]);
}

if ($method === 'DELETE' && preg_match('#^/(\d+)$#', $rest, $m)) {

    $id = (int)$m[1];

    $stmt = $db->prepare("
        SELECT id
        FROM cart_items
        WHERE id = ? AND user_id = ?
    ");

    $stmt->execute([$id, $user_id]);

    if (!$stmt->fetch()) {
        send_error(404, 'NOT_FOUND');
    }

    $stmt = $db->prepare("
        DELETE FROM cart_items
        WHERE id = ?
    ");

    $stmt->execute([$id]);

    send_json(200, [
        'deleted' => true
    ]);
}

send_error(404, 'NOT_FOUND');