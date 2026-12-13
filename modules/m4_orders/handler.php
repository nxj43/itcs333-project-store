<?php
declare(strict_types=1);

/**
 * m4_orders — Checkout and order history.
 * See contracts/orders.md
 *
 * Endpoints:
 *   POST /api/orders        -> checkout (cart -> order)
 *   GET  /api/orders        -> my order history
 *   GET  /api/orders/{id}   -> one order with its items
 */

$rest = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();
$pdo = db();

// Every orders endpoint needs a logged-in user.
if (empty($_SESSION['user_id'])) {
    send_error(401, 'AUTH_REQUIRED');
}
$userId = (int) $_SESSION['user_id'];


// Get the items of one order as an array.
function get_order_items(PDO $pdo, int $orderId): array
{
    $stmt = $pdo->prepare('SELECT product_id, qty, unit_price FROM order_items WHERE order_id = ? ORDER BY id');
    $stmt->execute([$orderId]);
    $rows = $stmt->fetchAll();

    $items = [];
    foreach ($rows as $row) {
        $items[] = [
            'product_id' => (int) $row['product_id'],
            'qty'        => (int) $row['qty'],
            'unit_price' => (float) $row['unit_price'],
        ];
    }
    return $items;
}


// ---------- POST /api/orders  (checkout) ----------
if ($method === 'POST' && $rest === '') {

    // 1. Read the user's cart together with product price and stock.
    $stmt = $pdo->prepare(
        'SELECT cart_items.product_id, cart_items.qty, products.price, products.stock
         FROM cart_items
         JOIN products ON products.id = cart_items.product_id
         WHERE cart_items.user_id = ?
         ORDER BY cart_items.id'
    );
    $stmt->execute([$userId]);
    $cart = $stmt->fetchAll();

    // 2. Empty cart -> 400
    if (count($cart) === 0) {
        send_error(400, 'CART_EMPTY');
    }

    // Calculate total requested quantity per product.
    $requiredQty = [];

    foreach ($cart as $line) {
        $productId = (int) $line['product_id'];

        $requiredQty[$productId] =
            ($requiredQty[$productId] ?? 0) + (int) $line['qty'];
    }

    // Validate total requested quantity against stock.
    foreach ($cart as $line) {
        $productId = (int) $line['product_id'];

        if ($requiredQty[$productId] > (int) $line['stock']) {
            send_error(409, 'INSUFFICIENT_STOCK', ['product_id' => $productId]);
        }
    }

    // 4. Calculate the total.
    $total = 0;
    foreach ($cart as $line) {
        $total = $total + ((float) $line['price'] * (int) $line['qty']);
    }
    $total = round($total, 2);

    // 5. Create the order.
    $createdAt = gmdate('Y-m-d\TH:i:s\Z');
    $orderId = db_insert_and_get_id($pdo, 'orders', [
        'user_id'    => $userId,
        'total'      => $total,
        'created_at' => $createdAt,
    ]);

    // 6. Save each item and decrease product stock.
    $insertItem = $pdo->prepare('INSERT INTO order_items (order_id, product_id, qty, unit_price) VALUES (?, ?, ?, ?)');
    $updateStock = $pdo->prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
    foreach ($cart as $line) {
        $insertItem->execute([$orderId, (int) $line['product_id'], (int) $line['qty'], (float) $line['price']]);
        $updateStock->execute([(int) $line['qty'], (int) $line['product_id']]);
    }

    // 7. Clear the cart.
    $stmt = $pdo->prepare('DELETE FROM cart_items WHERE user_id = ?');
    $stmt->execute([$userId]);

    send_json(201, [
        'id'         => $orderId,
        'user_id'    => $userId,
        'total'      => (float) $total,
        'created_at' => $createdAt,
        'items'      => get_order_items($pdo, $orderId),
    ]);
}


// ---------- GET /api/orders  (history) ----------
if ($method === 'GET' && $rest === '') {
    $stmt = $pdo->prepare('SELECT id, total, created_at FROM orders WHERE user_id = ? ORDER BY id');
    $stmt->execute([$userId]);
    $rows = $stmt->fetchAll();

    $orders = [];
    foreach ($rows as $row) {
        $orders[] = [
            'id'         => (int) $row['id'],
            'total'      => (float) $row['total'],
            'created_at' => $row['created_at'],
        ];
    }
    send_json(200, ['data' => $orders]);
}


// ---------- GET /api/orders/{id}  (detail) ----------
if ($method === 'GET' && preg_match('#^/(\d+)$#', $rest, $match)) {
    $orderId = (int) $match[1];

    $stmt = $pdo->prepare('SELECT * FROM orders WHERE id = ?');
    $stmt->execute([$orderId]);
    $order = $stmt->fetch();

    if (!$order) {
        send_error(404, 'NOT_FOUND');
    }

    // Is the current user an admin?
    $stmt = $pdo->prepare('SELECT is_admin FROM users WHERE id = ?');
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    $isAdmin = $user && (int) $user['is_admin'] === 1;

    // Only the owner or an admin can see the order.
    if ((int) $order['user_id'] !== $userId && !$isAdmin) {
        send_error(403, 'FORBIDDEN');
    }

    send_json(200, [
        'id'         => (int) $order['id'],
        'user_id'    => (int) $order['user_id'],
        'total'      => (float) $order['total'],
        'created_at' => $order['created_at'],
        'items'      => get_order_items($pdo, $orderId),
    ]);
}


// Anything else
send_error(404, 'NOT_FOUND');
