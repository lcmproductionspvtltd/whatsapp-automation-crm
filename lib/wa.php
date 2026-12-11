<?php
// Client for the official WhatsApp Business Cloud API (Meta Graph API).
declare(strict_types=1);

class WaError extends RuntimeException {}

function wa_url(string $path): string
{
    $base = rtrim(getenv('WA_GRAPH_BASE') ?: 'https://graph.facebook.com', '/');
    return $base . '/' . setting('graph_version') . '/' . ltrim($path, '/');
}

function wa_configured(): bool
{
    return setting('access_token') !== '' && setting('phone_number_id') !== '';
}

function wa_request(string $method, string $path, $body = null, bool $multipart = false): array
{
    if (!wa_configured()) throw new WaError('WhatsApp is not connected yet. Add Phone Number ID and Access Token in Settings.');
    $ch = curl_init(wa_url($path));
    $headers = ['Authorization: Bearer ' . setting('access_token')];
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_CONNECTTIMEOUT => 15,
    ]);
    if ($body !== null) {
        if ($multipart) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        } else {
            $headers[] = 'Content-Type: application/json';
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        }
    }
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    $resp = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($resp === false) throw new WaError('Network error: ' . $err);
    $data = json_decode((string)$resp, true) ?? ['raw' => $resp];
    if ($code >= 400) {
        $e = $data['error'] ?? [];
        $msg = $e['error_user_msg'] ?? $e['message'] ?? "Graph API error $code";
        if (!empty($e['code'])) $msg = "[{$e['code']}] $msg";
        throw new WaError($msg);
    }
    return $data;
}

function wa_send(string $to, array $payload): array
{
    return wa_request('POST', setting('phone_number_id') . '/messages', array_merge([
        'messaging_product' => 'whatsapp',
        'recipient_type' => 'individual',
        'to' => $to,
    ], $payload));
}

/** Upload a stored file once and reuse its WhatsApp media id (ids last 30 days; we refresh after 25). */
function wa_media_id(string $file): string
{
    $file = basename($file);
    $c = row('SELECT * FROM media_cache WHERE file = ?', [$file]);
    if ($c && time() - (int)$c['uploaded_at'] < 25 * 86400) return $c['media_id'];
    $full = UPLOAD_DIR . '/' . $file;
    if (!is_file($full)) throw new WaError("Media file missing: $file");
    $data = wa_request('POST', setting('phone_number_id') . '/media', [
        'messaging_product' => 'whatsapp',
        'type' => mime_of($file),
        'file' => new CURLFile($full, mime_of($file), $file),
    ], true);
    q('INSERT INTO media_cache(file, media_id, uploaded_at) VALUES(?,?,?) ON CONFLICT(file) DO UPDATE SET media_id = excluded.media_id, uploaded_at = excluded.uploaded_at',
        [$file, $data['id'], time()]);
    return $data['id'];
}

/** Download media a customer sent, so the inbox shows the exact photo / voice note / file. */
function wa_download_media(string $mediaId, string $mime = ''): string
{
    $meta = wa_request('GET', $mediaId);
    $ch = curl_init($meta['url']);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 120,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . setting('access_token')],
        CURLOPT_USERAGENT => 'WhatsAppCRM/1.0',
    ]);
    $bin = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($bin === false || $code >= 400) throw new WaError("Media download failed ($code)");
    $name = 'in_' . bin2hex(random_bytes(10)) . '.' . ext_for_mime($meta['mime_type'] ?? $mime);
    file_put_contents(UPLOAD_DIR . '/' . $name, $bin);
    return $name;
}

function wa_mark_read(string $messageId): void
{
    try {
        wa_request('POST', setting('phone_number_id') . '/messages', [
            'messaging_product' => 'whatsapp', 'status' => 'read', 'message_id' => $messageId,
        ]);
    } catch (Throwable $e) { /* not critical */ }
}

function wa_templates(): array
{
    $waba = setting('waba_id');
    if ($waba === '') throw new WaError('Add your WhatsApp Business Account ID in Settings to load templates.');
    $d = wa_request('GET', $waba . '/message_templates?fields=name,language,status,category,components&limit=200');
    return $d['data'] ?? [];
}

function wa_phone_info(): array
{
    return wa_request('GET', setting('phone_number_id') . '?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,status');
}
