<?php
declare(strict_types=1);

/**
 * ITCS333 Project starter — m1_auth handler (module under construction).
 * Implement the endpoints in contracts/ for your module.
 * The routing context is in $GLOBALS['__route'] ('area', 'rest', 'uri').
 * Use db() from src/db.php and the helpers in src/http.php.
 */

$rest = $GLOBALS['__route']['rest'] ?? '';

// TODO: implement your module's endpoints here (see contracts/).

$method = http_method();
$input = json_body();
$username = is_string($input['username'] ?? null) ? trim($input['username']) : '';
$password = is_string($input['password'] ?? null) ? $input['password'] : '';
$fitsBcrypt = strlen($password) <= 72 && !str_contains($password, "\0");

if ($method === 'POST' && $rest === '/register') {
    $isAdmin = $input['is_admin'] ?? 0;
    $fields = [];
    if ($username === '') {
        $fields['username'] = 'required';
    } elseif (mb_strlen($username, 'UTF-8') > 50) {
        $fields['username'] = 'too_long';
    }
    if ($password === '') {
        $fields['password'] = 'required';
    } elseif (!$fitsBcrypt) {
        $fields['password'] = 'invalid';
    }
    if ($isAdmin !== 0 && $isAdmin !== 1) {
        $fields['is_admin'] = 'invalid';
    }
    if ($fields) {
        send_error(422, 'VALIDATION', ['fields' => $fields]);
    }

    $pdo = db();
    $check = $pdo->prepare('SELECT id FROM users WHERE username = ?');
    $check->execute([$username]);
    if ($check->fetch()) {
        send_error(409, 'USERNAME_TAKEN');
    }

    try {
        $id = db_insert_and_get_id($pdo, 'users', [
            'username' => $username,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'is_admin' => $isAdmin,
        ]);
    } catch (PDOException $e) {
        $check->execute([$username]);
        if ($check->fetch()) {
            send_error(409, 'USERNAME_TAKEN');
        }
        throw $e;
    }
    send_json(201, ['id' => $id, 'username' => $username, 'is_admin' => $isAdmin]);
}

if ($method === 'POST' && $rest === '/login') {
    $stmt = db()->prepare('SELECT id, username, is_admin, password_hash FROM users WHERE username = ?');
    $stmt->execute([$username]);
    $user = $stmt->fetch();
    if (!$user || !$fitsBcrypt || !password_verify($password, $user['password_hash'])) {
        send_error(401, 'INVALID_CREDENTIALS');
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['username'] = $user['username'];
    $_SESSION['token'] = bin2hex(random_bytes(16));
    send_json(200, [
        'id' => $_SESSION['user_id'],
        'username' => $_SESSION['username'],
        'is_admin' => (int) $user['is_admin'],
        'token' => $_SESSION['token'],
    ]);
}

if ($method === 'GET' && $rest === '/me') {
    if (!isset($_SESSION['user_id'])) {
        send_error(401, 'AUTH_REQUIRED');
    }
    $stmt = db()->prepare('SELECT id, username, is_admin FROM users WHERE id = ?');
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch();
    if (!$user) {
        send_error(401, 'AUTH_REQUIRED');
    }
    send_json(200, [
        'id' => (int) $user['id'],
        'username' => $user['username'],
        'is_admin' => (int) $user['is_admin'],
    ]);
}

if ($method === 'POST' && $rest === '/logout') {
    $_SESSION = [];
    session_destroy();
    setcookie(session_name(), '', time() - 3600, session_get_cookie_params()['path']);
    send_json(200, ['ok' => true]);
}

send_error(404, 'NOT_FOUND');
