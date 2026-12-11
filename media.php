<?php
// Serves uploaded / received media to logged-in dashboard users only.  media.php?f=FILE
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';

session_name('wacrm');
session_save_path(DATA_DIR);
session_start();
if (empty($_SESSION['uid'])) { http_response_code(401); exit('Login required'); }
session_write_close();

$f = basename((string)($_GET['f'] ?? ''));
$path = UPLOAD_DIR . '/' . $f;
if ($f === '' || !is_file($path)) { http_response_code(404); exit('Not found'); }

$size = filesize($path);
$mime = mime_of($f);
header('Content-Type: ' . $mime);
header('Accept-Ranges: bytes');
header('Cache-Control: private, max-age=86400');
header('X-Content-Type-Options: nosniff');
if (!str_starts_with($mime, 'image/') && !str_starts_with($mime, 'audio/') && !str_starts_with($mime, 'video/')) {
    header('Content-Disposition: attachment; filename="' . $f . '"');
}

// Range support so voice notes / videos can be scrubbed in the browser
$start = 0; $end = $size - 1;
if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m)) {
    if ($m[1] !== '') $start = (int)$m[1];
    if ($m[2] !== '') $end = min((int)$m[2], $size - 1);
    if ($m[1] === '' && $m[2] !== '') { $start = max(0, $size - (int)$m[2]); $end = $size - 1; }
    if ($start > $end) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
}
header('Content-Length: ' . ($end - $start + 1));
$fh = fopen($path, 'rb');
fseek($fh, $start);
$left = $end - $start + 1;
while ($left > 0 && !feof($fh)) { $chunk = fread($fh, min(65536, $left)); echo $chunk; $left -= strlen($chunk); }
fclose($fh);
