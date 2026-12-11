<?php
// Core: SQLite database (one file, no MySQL needed), settings and helpers.
declare(strict_types=1);

date_default_timezone_set('UTC');
error_reporting(E_ALL);
ini_set('display_errors', '0');

define('APP_ROOT', dirname(__DIR__));
define('DATA_DIR', rtrim(getenv('DATA_DIR') ?: APP_ROOT . '/data', '/'));
define('UPLOAD_DIR', DATA_DIR . '/uploads');
define('LOCK_DIR', DATA_DIR . '/locks');

foreach ([DATA_DIR, UPLOAD_DIR, LOCK_DIR] as $d) {
    if (!is_dir($d)) @mkdir($d, 0775, true);
}
// Block direct web access to the data folder on Apache / cPanel
if (!file_exists(DATA_DIR . '/.htaccess')) {
    @file_put_contents(DATA_DIR . '/.htaccess', "Require all denied\nDeny from all\n");
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $pdo = new PDO('sqlite:' . DATA_DIR . '/crm.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
    $pdo->exec(<<<SQL
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'agent', created_at TEXT);
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wa_id TEXT UNIQUE NOT NULL, name TEXT, profile_name TEXT,
  stage TEXT DEFAULT 'new', tags TEXT DEFAULT '', notes TEXT DEFAULT '',
  opted_out INTEGER DEFAULT 0, bot_paused INTEGER DEFAULT 0, unread INTEGER DEFAULT 0,
  last_inbound_at TEXT, last_message_at TEXT, last_message_preview TEXT, last_fallback_at TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, wa_message_id TEXT UNIQUE,
  contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL, source TEXT, type TEXT NOT NULL, body TEXT, media_file TEXT,
  payload TEXT, status TEXT, error TEXT, created_at TEXT);
CREATE INDEX IF NOT EXISTS idx_messages_contact ON messages(contact_id, id);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, sku TEXT, price TEXT, description TEXT,
  keywords TEXT DEFAULT '', link TEXT, image_file TEXT, audio_file TEXT, video_file TEXT, document_file TEXT,
  active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, trigger_type TEXT NOT NULL,
  trigger_value TEXT DEFAULT '', actions TEXT NOT NULL DEFAULT '[]', priority INTEGER DEFAULT 100,
  active INTEGER DEFAULT 1, created_at TEXT);
CREATE TABLE IF NOT EXISTS media_cache (file TEXT PRIMARY KEY, media_id TEXT NOT NULL, uploaded_at INTEGER NOT NULL);
SQL);
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}
function row(string $sql, array $params = []): ?array
{
    $r = q($sql, $params)->fetch();
    return $r === false ? null : $r;
}
function rows(string $sql, array $params = []): array
{
    return q($sql, $params)->fetchAll();
}
function now_iso(?int $ts = null): string
{
    return gmdate('Y-m-d\TH:i:s\Z', $ts ?? time());
}

// ---------------- settings ----------------
const ENV_MAP = [
    'phone_number_id' => 'WA_PHONE_NUMBER_ID',
    'waba_id' => 'WA_BUSINESS_ACCOUNT_ID',
    'access_token' => 'WA_ACCESS_TOKEN',
    'app_secret' => 'WA_APP_SECRET',
    'verify_token' => 'WA_VERIFY_TOKEN',
    'graph_version' => 'WA_GRAPH_VERSION',
];
const SECRET_KEYS = ['access_token', 'app_secret'];
const DEFAULTS = [
    'graph_version' => 'v21.0',
    'business_name' => 'My Business',
    'bot_enabled' => '1',
    'welcome_enabled' => '1',
    'welcome_text' => "Hi {{name}} 👋 Welcome to {{business}}!\nTap *View products* to see what we offer, or just type the product name.",
    'fallback_enabled' => '1',
    'fallback_text' => "Sorry, I didn't catch that. Tap *View products* or type *agent* to talk to a person.",
    'fallback_cooldown_min' => '10',
    'handoff_keywords' => 'agent, human, person, call me, support',
    'handoff_text' => 'Thanks! A team member will reply to you here shortly. 🙏',
    'menu_keywords' => 'menu, products, catalog, catalogue, list, price list, hi, hello',
    'menu_header' => 'Our products',
    'menu_body' => 'Choose a product to get full details, photos and a voice note.',
    'optout_keywords' => 'stop, unsubscribe',
    'optout_text' => "You're unsubscribed and won't get automatic messages. Reply START anytime to resume.",
    'optin_keywords' => 'start, subscribe',
    'optin_text' => "Welcome back! You'll get replies again. Type *menu* to see products.",
    'max_bot_msgs_per_min' => '8',
    'send_delay_ms' => '900',
    'mark_as_read' => '1',
];

function setting_from_env(string $key): bool
{
    return isset(ENV_MAP[$key]) && (getenv(ENV_MAP[$key]) ?: '') !== '';
}
function setting(string $key): string
{
    if (setting_from_env($key)) return (string)getenv(ENV_MAP[$key]);
    $r = row('SELECT value FROM settings WHERE key = ?', [$key]);
    if ($r && $r['value'] !== null && $r['value'] !== '') return (string)$r['value'];
    return DEFAULTS[$key] ?? '';
}
function set_setting(string $key, $value): void
{
    q('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [$key, (string)$value]);
}
function setting_list(string $key): array
{
    return array_values(array_filter(array_map(fn($s) => mb_strtolower(trim($s)), explode(',', setting($key)))));
}
function ensure_verify_token(): void
{
    if (setting('verify_token') === '') set_setting('verify_token', bin2hex(random_bytes(12)));
}

// ---------------- text helpers ----------------
function norm(string $s): string
{
    $s = mb_strtolower($s);
    $s = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $s);
    return trim(preg_replace('/\s+/u', ' ', $s));
}
function has_phrase(string $normText, string $phrase): bool
{
    $p = norm($phrase);
    return $p !== '' && str_contains(" $normText ", " $p ");
}

function mime_of(string $file): string
{
    $map = [
        'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
        'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'aac' => 'audio/aac', 'ogg' => 'audio/ogg', 'opus' => 'audio/ogg', 'amr' => 'audio/amr',
        'mp4' => 'video/mp4', '3gp' => 'video/3gpp',
        'pdf' => 'application/pdf', 'doc' => 'application/msword',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'xls' => 'application/vnd.ms-excel', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'txt' => 'text/plain',
    ];
    return $map[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? 'application/octet-stream';
}
function ext_for_mime(string $mime): string
{
    $mime = trim(explode(';', $mime)[0]);
    $map = [
        'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
        'audio/mpeg' => 'mp3', 'audio/mp4' => 'm4a', 'audio/aac' => 'aac', 'audio/ogg' => 'ogg', 'audio/amr' => 'amr',
        'video/mp4' => 'mp4', 'video/3gpp' => '3gp', 'application/pdf' => 'pdf', 'text/plain' => 'txt',
    ];
    return $map[$mime] ?? 'bin';
}

// Allowed upload types (what WhatsApp accepts)
const ALLOWED_UPLOADS = [
    'image' => ['jpg', 'jpeg', 'png'],
    'audio' => ['mp3', 'm4a', 'aac', 'ogg', 'opus', 'amr'],
    'video' => ['mp4', '3gp'],
    'document' => ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt'],
];

/** Save an uploaded file ($_FILES entry) into uploads/ and return the stored file name. */
function save_upload(array $f, string $kind): string
{
    if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) throw new RuntimeException('Upload failed (code ' . ($f['error'] ?? '?') . ')');
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ALLOWED_UPLOADS[$kind] ?? [], true)) {
        throw new RuntimeException("For $kind, WhatsApp accepts: " . implode(', ', ALLOWED_UPLOADS[$kind]));
    }
    $limits = ['image' => 5, 'audio' => 16, 'video' => 16, 'document' => 100];
    if ($f['size'] > $limits[$kind] * 1024 * 1024) throw new RuntimeException("$kind files must be under {$limits[$kind]} MB");
    $name = $kind . '_' . bin2hex(random_bytes(10)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], UPLOAD_DIR . '/' . $name)) throw new RuntimeException('Could not save file');
    return $name;
}
