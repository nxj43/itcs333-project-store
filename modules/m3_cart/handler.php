<?php
declare(strict_types=1);

$rest   = $GLOBALS['__route']['rest'] ?? '';
$method = http_method();

/* ---------- دوال مساعدة ---------- */

function cart_user_id(): int
{
    if (empty($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    return (int) $_SESSION['user_id'];
}

/** شكل سطر السلة كما في العقد */
function cart_line(int $id, int $productId, int $qty, $price): array
{
    $unit = (float) $price;
    return [
        'id'         => $id,
        'product_id' => $productId,
        'qty'        => $qty,
        'unit_price' => $unit,
        'subtotal'   => round($unit * $qty, 2),
    ];
}

/** يقرأ qty من الطلب ويرجع 422 إن كانت غير صالحة */
function cart_read_qty(array $body): int
{
    $qty = $body['qty'] ?? null;
    if (!is_numeric($qty) || (int) $qty < 1) {
        send_error(422, 'VALIDATION', ['fields' => ['qty' => 'must be >= 1']]);
    }
    return (int) $qty;
}

/* ---------- الـ endpoints ---------- */

function cart_list(int $uid): void
{
    $stmt = db()->prepare(
        'SELECT c.id, c.product_id, c.qty, p.price
         FROM cart_items c
         JOIN products p ON p.id = c.product_id
         WHERE c.user_id = ?
         ORDER BY c.id'
    );
    $stmt->execute([$uid]);

    $lines = [];
    foreach ($stmt->fetchAll() as $r) {
        $lines[] = cart_line((int) $r['id'], (int) $r['product_id'], (int) $r['qty'], $r['price']);
    }
    $total = round(array_sum(array_column($lines, 'subtotal')), 2);

    send_json(200, ['data' => $lines, 'total' => $total]);
}

function cart_add(int $uid): void
{
    $body = json_body();

    $pid = param_id(isset($body['product_id']) ? (string) $body['product_id'] : null);
    if ($pid === null) {
        send_error(422, 'VALIDATION', ['fields' => ['product_id' => 'required']]);
    }
    $qty = cart_read_qty($body);

    $pdo  = db();
    $stmt = $pdo->prepare('SELECT id, price FROM products WHERE id = ?');
    $stmt->execute([$pid]);
    $product = $stmt->fetch();
    if (!$product) {
        send_error(404, 'PRODUCT_NOT_FOUND');
    }

    $id = db_insert_and_get_id($pdo, 'cart_items', [
        'user_id'    => $uid,
        'product_id' => $pid,
        'qty'        => $qty,
    ]);

    send_json(201, cart_line($id, $pid, $qty, $product['price']));
}

function cart_update(int $uid, int $id): void
{
    $qty = cart_read_qty(json_body());

    $pdo  = db();
    $stmt = $pdo->prepare(
        'SELECT c.product_id, p.price
         FROM cart_items c
         JOIN products p ON p.id = c.product_id
         WHERE c.id = ? AND c.user_id = ?'
    );
    $stmt->execute([$id, $uid]);
    $row = $stmt->fetch();
    if (!$row) {
        send_error(404, 'NOT_FOUND');
    }

    $pdo->prepare('UPDATE cart_items SET qty = ? WHERE id = ?')->execute([$qty, $id]);

    send_json(200, cart_line($id, (int) $row['product_id'], $qty, $row['price']));
}

function cart_delete(int $uid, int $id): void
{
    $stmt = db()->prepare('DELETE FROM cart_items WHERE id = ? AND user_id = ?');
    $stmt->execute([$id, $uid]);
    if ($stmt->rowCount() === 0) {
        send_error(404, 'NOT_FOUND');
    }
    send_json(200, ['deleted' => true]);
}

/* ---------- المصادقة ثم التوزيع ---------- */

$uid = cart_user_id();

$id = null;
if ($rest !== '' && $rest !== '/') {
    if (!preg_match('#^/(\d+)$#', $rest, $m) || ($id = param_id($m[1])) === null) {
        send_error(404, 'NOT_FOUND');
    }
}

if ($id === null && $method === 'GET')        { cart_list($uid); }
elseif ($id === null && $method === 'POST')   { cart_add($uid); }
elseif ($id !== null && $method === 'PATCH')  { cart_update($uid, $id); }
elseif ($id !== null && $method === 'DELETE') { cart_delete($uid, $id); }
else { send_error(405, 'METHOD_NOT_ALLOWED'); }