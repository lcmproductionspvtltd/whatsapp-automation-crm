<?php
// JSON API used by the dashboard (index.html + assets/app.js).  api.php?action=...
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/wa.php';
require __DIR__ . '/lib/messenger.php';
require __DIR__ . '/lib/bot.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

session_name('wacrm');
session_set_cookie_params(['lifetime' => 30 * 86400, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
    'secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')]);
ini_set('session.gc_maxlifetime', (string)(30 * 86400));
session_save_path(DATA_DIR);
session_start();

function out($data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }
function input(): array
{
    static $in = null;
    if ($in !== null) return $in;
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    $in = str_contains($ct, 'application/json') ? (json_decode(file_get_contents('php://input') ?: '{}', true) ?: []) : $_POST;
    return $in;
}
function me(): ?array
{
    if (empty($_SESSION['uid'])) return null;
    return row('SELECT id, email, name, role FROM users WHERE id = ?', [$_SESSION['uid']]);
}
function need_login(): array { $u = me(); if (!$u) fail('Please log in', 401); return $u; }
function need_admin(): array { $u = need_login(); if ($u['role'] !== 'admin') fail('Only admins can do this', 403); return $u; }

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
// Basic CSRF protection: state-changing calls must come from our own JS
if ($method === 'POST' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'wacrm') fail('Bad request', 400);

try {
    switch ($action) {
        // ---------------- auth ----------------
        case 'me':
            $count = (int)row('SELECT COUNT(*) n FROM users')['n'];
            out(['user' => me(), 'needs_setup' => $count === 0, 'business_name' => setting('business_name')]);

        case 'setup': // create the first admin
            if ((int)row('SELECT COUNT(*) n FROM users')['n'] > 0) fail('Already set up');
            $in = input();
            $email = strtolower(trim($in['email'] ?? ''));
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email');
            if (strlen($in['password'] ?? '') < 8) fail('Password must be at least 8 characters');
            q("INSERT INTO users(email, name, password_hash, role, created_at) VALUES(?, ?, ?, 'admin', ?)",
                [$email, trim($in['name'] ?? 'Admin'), password_hash($in['password'], PASSWORD_DEFAULT), now_iso()]);
            $uid = (int)db()->lastInsertId();
            if (!empty($in['business_name'])) set_setting('business_name', trim($in['business_name']));
            ensure_verify_token();
            session_regenerate_id(true);
            $_SESSION['uid'] = $uid;
            out(['ok' => true]);

        case 'login':
            $in = input();
            $u = row('SELECT * FROM users WHERE email = ?', [strtolower(trim($in['email'] ?? ''))]);
            if (!$u || !password_verify($in['password'] ?? '', $u['password_hash'])) { usleep(400000); fail('Wrong email or password', 401); }
            session_regenerate_id(true);
            $_SESSION['uid'] = (int)$u['id'];
            out(['ok' => true]);

        case 'logout':
            $_SESSION = [];
            session_destroy();
            out(['ok' => true]);

        // ---------------- inbox ----------------
        case 'conversations':
            need_login();
            $s = trim($_GET['q'] ?? '');
            $f = $_GET['filter'] ?? 'all';
            $where = ['1=1'];
            $p = [];
            if ($s !== '') { $where[] = '(name LIKE ? OR profile_name LIKE ? OR wa_id LIKE ? OR tags LIKE ?)'; array_push($p, "%$s%", "%$s%", "%$s%", "%$s%"); }
            if ($f === 'unread') $where[] = 'unread > 0';
            if ($f === 'human') $where[] = 'bot_paused = 1';
            if ($f === 'hot') $where[] = "stage = 'hot lead'";
            $list = rows('SELECT * FROM contacts WHERE ' . implode(' AND ', $where) . ' ORDER BY COALESCE(last_message_at, created_at) DESC LIMIT 300', $p);
            foreach ($list as &$c) $c['window_open'] = window_open($c);
            $alerts = (int)row('SELECT COUNT(*) n FROM contacts WHERE bot_paused = 1 AND unread > 0')['n'];
            out(['contacts' => $list, 'human_waiting' => $alerts]);

        case 'messages':
            need_login();
            $cid = (int)($_GET['contact_id'] ?? 0);
            $after = (int)($_GET['after'] ?? 0);
            $c = row('SELECT * FROM contacts WHERE id = ?', [$cid]);
            if (!$c) fail('Contact not found', 404);
            if ($after === 0) {
                $msgs = array_reverse(rows('SELECT id, direction, source, type, body, media_file, status, error, created_at FROM messages WHERE contact_id = ? ORDER BY id DESC LIMIT 300', [$cid]));
            } else {
                $msgs = rows('SELECT id, direction, source, type, body, media_file, status, error, created_at FROM messages WHERE contact_id = ? AND id > ? ORDER BY id', [$cid, $after]);
            }
            // statuses change on old messages too — send the latest status of recent outgoing ones
            $statuses = rows("SELECT id, status, error FROM messages WHERE contact_id = ? AND direction = 'out' ORDER BY id DESC LIMIT 50", [$cid]);
            if ($c['unread']) q('UPDATE contacts SET unread = 0 WHERE id = ?', [$cid]);
            $c['window_open'] = window_open($c);
            out(['contact' => $c, 'messages' => $msgs, 'statuses' => $statuses]);

        case 'send': // agent reply: text or a file
            need_login();
            $in = input();
            $cid = (int)($in['contact_id'] ?? 0);
            if (!empty($_FILES['file']['name'])) {
                $ext = strtolower(pathinfo($_FILES['file']['name'], PATHINFO_EXTENSION));
                $kind = 'document';
                foreach (ALLOWED_UPLOADS as $k => $exts) if (in_array($ext, $exts, true)) { $kind = $k; break; }
                $file = save_upload($_FILES['file'], $kind);
                $spec = ['type' => $kind, 'file' => $file, 'caption' => trim($in['text'] ?? '') ?: null, 'filename' => $_FILES['file']['name']];
            } else {
                $text = trim($in['text'] ?? '');
                if ($text === '') fail('Type a message');
                $spec = ['type' => 'text', 'text' => $text];
            }
            $id = crm_send($cid, $spec, 'agent');
            out(['ok' => true, 'id' => $id]);

        case 'send_product': // agent pushes a product card (photo + details + voice note) into the chat
            need_login();
            $in = input();
            $c = row('SELECT * FROM contacts WHERE id = ?', [(int)$in['contact_id']]);
            if (!$c) fail('Contact not found');
            if (!window_open($c)) fail('The 24-hour window is closed. Send a template first.');
            bot_send_product($c, (int)$in['product_id']);
            out(['ok' => true]);

        case 'send_template':
            need_login();
            $in = input();
            $cid = (int)($in['contact_id'] ?? 0);
            if (!$cid) { // start a brand new chat with a phone number
                $phone = preg_replace('/\D+/', '', (string)($in['phone'] ?? ''));
                if (strlen($phone) < 8) fail('Enter the phone number with country code, e.g. 919876543210');
                $c = row('SELECT * FROM contacts WHERE wa_id = ?', [$phone]);
                if (!$c) {
                    q('INSERT INTO contacts(wa_id, name, created_at) VALUES(?, ?, ?)', [$phone, trim($in['contact_name'] ?? '') ?: null, now_iso()]);
                    $cid = (int)db()->lastInsertId();
                } else $cid = (int)$c['id'];
            }
            $params = array_values(array_filter(array_map('trim', (array)($in['params'] ?? [])), fn($x) => $x !== ''));
            $id = crm_send($cid, ['type' => 'template', 'name' => $in['name'], 'language' => $in['language'] ?? 'en_US', 'params' => $params], 'agent');
            out(['ok' => true, 'id' => $id, 'contact_id' => $cid]);

        case 'contact_update':
            need_login();
            $in = input();
            $cid = (int)($in['id'] ?? 0);
            foreach (['name', 'stage', 'tags', 'notes'] as $f) if (array_key_exists($f, $in)) q("UPDATE contacts SET $f = ? WHERE id = ?", [trim((string)$in[$f]), $cid]);
            foreach (['bot_paused', 'opted_out'] as $f) if (array_key_exists($f, $in)) q("UPDATE contacts SET $f = ? WHERE id = ?", [$in[$f] ? 1 : 0, $cid]);
            out(['ok' => true, 'contact' => row('SELECT * FROM contacts WHERE id = ?', [$cid])]);

        case 'contact_delete':
            need_admin();
            q('DELETE FROM contacts WHERE id = ?', [(int)input()['id']]);
            out(['ok' => true]);

        case 'export_contacts':
            need_admin();
            header('Content-Type: text/csv; charset=utf-8');
            header('Content-Disposition: attachment; filename="contacts.csv"');
            $fh = fopen('php://output', 'w');
            fputcsv($fh, ['phone', 'name', 'whatsapp_name', 'stage', 'tags', 'notes', 'opted_out', 'created_at', 'last_message_at']);
            foreach (rows('SELECT * FROM contacts ORDER BY id') as $c) {
                fputcsv($fh, [$c['wa_id'], $c['name'], $c['profile_name'], $c['stage'], $c['tags'], $c['notes'], $c['opted_out'], $c['created_at'], $c['last_message_at']]);
            }
            exit;

        // ---------------- products ----------------
        case 'products':
            need_login();
            out(['products' => rows('SELECT * FROM products ORDER BY sort, id')]);

        case 'product_save':
            need_admin();
            $in = input();
            $id = (int)($in['id'] ?? 0);
            $fields = ['name', 'sku', 'price', 'description', 'keywords', 'link'];
            if (trim($in['name'] ?? '') === '') fail('Product name is required');
            $vals = array_map(fn($f) => trim((string)($in[$f] ?? '')), $fields);
            $active = !empty($in['active']) && $in['active'] !== '0' ? 1 : 0;
            $sort = (int)($in['sort'] ?? 0);
            if ($id) {
                q('UPDATE products SET name=?, sku=?, price=?, description=?, keywords=?, link=?, active=?, sort=? WHERE id=?', [...$vals, $active, $sort, $id]);
            } else {
                q('INSERT INTO products(name, sku, price, description, keywords, link, active, sort, created_at) VALUES(?,?,?,?,?,?,?,?,?)', [...$vals, $active, $sort, now_iso()]);
                $id = (int)db()->lastInsertId();
            }
            foreach (['image', 'audio', 'video', 'document'] as $kind) {
                $col = $kind . '_file';
                if (!empty($in['remove_' . $kind])) q("UPDATE products SET $col = NULL WHERE id = ?", [$id]);
                if (!empty($_FILES[$kind]['name'])) q("UPDATE products SET $col = ? WHERE id = ?", [save_upload($_FILES[$kind], $kind), $id]);
            }
            out(['ok' => true, 'product' => row('SELECT * FROM products WHERE id = ?', [$id])]);

        case 'product_delete':
            need_admin();
            q('DELETE FROM products WHERE id = ?', [(int)input()['id']]);
            out(['ok' => true]);

        // ---------------- automation rules ----------------
        case 'rules':
            need_login();
            $r = rows('SELECT * FROM rules ORDER BY priority, id');
            foreach ($r as &$x) $x['actions'] = json_decode($x['actions'], true) ?: [];
            out(['rules' => $r]);

        case 'rule_save':
            need_admin();
            $in = input();
            if (trim($in['name'] ?? '') === '') fail('Give the rule a name');
            $types = ['contains', 'exact', 'starts_with', 'regex', 'first_message', 'button'];
            if (!in_array($in['trigger_type'] ?? '', $types, true)) fail('Pick a trigger');
            $actions = json_encode(array_values($in['actions'] ?? []), JSON_UNESCAPED_UNICODE);
            $vals = [trim($in['name']), $in['trigger_type'], trim((string)($in['trigger_value'] ?? '')), $actions, (int)($in['priority'] ?? 100), !empty($in['active']) ? 1 : 0];
            if (!empty($in['id'])) q('UPDATE rules SET name=?, trigger_type=?, trigger_value=?, actions=?, priority=?, active=? WHERE id=?', [...$vals, (int)$in['id']]);
            else q('INSERT INTO rules(name, trigger_type, trigger_value, actions, priority, active, created_at) VALUES(?,?,?,?,?,?,?)', [...$vals, now_iso()]);
            out(['ok' => true]);

        case 'rule_delete':
            need_admin();
            q('DELETE FROM rules WHERE id = ?', [(int)input()['id']]);
            out(['ok' => true]);

        case 'upload': // media for rules (image / audio / video / document)
            need_admin();
            $kind = $_POST['kind'] ?? '';
            if (!isset(ALLOWED_UPLOADS[$kind])) fail('Unknown file type');
            out(['ok' => true, 'file' => save_upload($_FILES['file'] ?? [], $kind)]);

        // ---------------- templates ----------------
        case 'templates':
            need_login();
            out(['templates' => wa_templates()]);

        // ---------------- settings ----------------
        case 'settings':
            need_admin();
            ensure_verify_token();
            $keys = array_unique(array_merge(array_keys(DEFAULTS), array_keys(ENV_MAP)));
            $s = [];
            foreach ($keys as $k) {
                $v = setting($k);
                if (in_array($k, SECRET_KEYS, true) && $v !== '') $v = '••••••••' . (strlen($v) > 12 ? substr($v, -4) : '');
                $s[$k] = ['value' => $v, 'env' => setting_from_env($k)];
            }
            $scheme = ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')) ? 'https' : 'http';
            $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
            out(['settings' => $s, 'webhook_url' => "$scheme://{$_SERVER['HTTP_HOST']}$dir/webhook.php"]);

        case 'settings_save':
            need_admin();
            foreach (input() as $k => $v) {
                if (!array_key_exists($k, DEFAULTS) && !array_key_exists($k, ENV_MAP)) continue;
                if (setting_from_env($k)) continue;
                if (in_array($k, SECRET_KEYS, true) && str_starts_with((string)$v, '••••')) continue; // unchanged
                set_setting($k, is_bool($v) ? ($v ? '1' : '0') : trim((string)$v));
            }
            out(['ok' => true]);

        case 'test_connection':
            need_admin();
            out(['ok' => true, 'info' => wa_phone_info()]);

        // ---------------- team ----------------
        case 'users':
            need_admin();
            out(['users' => rows('SELECT id, email, name, role, created_at FROM users ORDER BY id')]);

        case 'user_save':
            $admin = need_admin();
            $in = input();
            $email = strtolower(trim($in['email'] ?? ''));
            $role = ($in['role'] ?? 'agent') === 'admin' ? 'admin' : 'agent';
            if (!empty($in['id'])) {
                q('UPDATE users SET name = ?, role = ? WHERE id = ?', [trim($in['name'] ?? ''), (int)$in['id'] === (int)$admin['id'] ? 'admin' : $role, (int)$in['id']]);
                if (!empty($in['password'])) {
                    if (strlen($in['password']) < 8) fail('Password must be at least 8 characters');
                    q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($in['password'], PASSWORD_DEFAULT), (int)$in['id']]);
                }
            } else {
                if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Enter a valid email');
                if (strlen($in['password'] ?? '') < 8) fail('Password must be at least 8 characters');
                q('INSERT INTO users(email, name, password_hash, role, created_at) VALUES(?,?,?,?,?)',
                    [$email, trim($in['name'] ?? ''), password_hash($in['password'], PASSWORD_DEFAULT), $role, now_iso()]);
            }
            out(['ok' => true]);

        case 'user_delete':
            $admin = need_admin();
            $id = (int)input()['id'];
            if ($id === (int)$admin['id']) fail("You can't delete yourself");
            q('DELETE FROM users WHERE id = ?', [$id]);
            out(['ok' => true]);

        case 'stats':
            need_login();
            $day = now_iso(time() - 86400);
            out([
                'contacts' => (int)row('SELECT COUNT(*) n FROM contacts')['n'],
                'hot' => (int)row("SELECT COUNT(*) n FROM contacts WHERE stage = 'hot lead'")['n'],
                'in_24h' => (int)row("SELECT COUNT(*) n FROM messages WHERE direction = 'in' AND created_at > ?", [$day])['n'],
                'bot_24h' => (int)row("SELECT COUNT(*) n FROM messages WHERE source = 'bot' AND created_at > ?", [$day])['n'],
                'failed_24h' => (int)row("SELECT COUNT(*) n FROM messages WHERE status = 'failed' AND created_at > ?", [$day])['n'],
            ]);

        default:
            fail('Unknown action', 404);
    }
} catch (Throwable $e) {
    fail($e->getMessage(), 400);
}
