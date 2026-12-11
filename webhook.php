<?php
// Meta calls this URL for every WhatsApp event: new messages, delivery/read receipts, phone-app echoes.
// Callback URL to paste in Meta:  https://YOUR-DOMAIN/webhook.php
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/wa.php';
require __DIR__ . '/lib/messenger.php';
require __DIR__ . '/lib/bot.php';

// ---- 1. Verification handshake (GET) ----
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $mode = $_GET['hub_mode'] ?? '';
    $token = $_GET['hub_verify_token'] ?? '';
    if ($mode === 'subscribe' && $token !== '' && hash_equals(setting('verify_token'), $token)) {
        header('Content-Type: text/plain');
        echo $_GET['hub_challenge'] ?? '';
    } else {
        http_response_code(403);
        echo 'Verify token mismatch';
    }
    exit;
}

// ---- 2. Event delivery (POST) ----
$raw = file_get_contents('php://input') ?: '';
$secret = setting('app_secret');
if ($secret !== '') {
    $sig = $_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '';
    if (!hash_equals('sha256=' . hash_hmac('sha256', $raw, $secret), $sig)) {
        http_response_code(401);
        exit;
    }
}

// Reply 200 to Meta right away, then keep working (so Meta never retries / times out)
ignore_user_abort(true);
set_time_limit(300);
http_response_code(200);
header('Content-Type: text/plain');
header('Content-Length: 2');
header('Connection: close');
echo 'OK';
if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
} else {
    while (ob_get_level() > 0) ob_end_flush();
    flush();
}

$body = json_decode($raw, true);
if (!is_array($body)) exit;
if (getenv('WA_LOG_WEBHOOKS') === '1') file_put_contents(DATA_DIR . '/webhook.log', now_iso() . ' ' . $raw . "\n", FILE_APPEND);

function upsert_contact(string $waId, ?string $profile = null): array
{
    $c = row('SELECT * FROM contacts WHERE wa_id = ?', [$waId]);
    if (!$c) {
        q('INSERT INTO contacts(wa_id, profile_name, created_at) VALUES(?, ?, ?)', [$waId, $profile, now_iso()]);
        return [row('SELECT * FROM contacts WHERE wa_id = ?', [$waId]), true];
    }
    if ($profile && $profile !== $c['profile_name']) q('UPDATE contacts SET profile_name = ? WHERE id = ?', [$profile, $c['id']]);
    return [$c, false];
}

/** Turn a WhatsApp message into something readable for the inbox + text for the bot. */
function describe(array $m): array
{
    $t = $m['type'] ?? 'unknown';
    switch ($t) {
        case 'text': return ['type' => $t, 'body' => $m['text']['body'], 'text' => $m['text']['body']];
        case 'image': case 'video': case 'document': case 'sticker': case 'audio':
            $o = $m[$t];
            $label = ['image' => '📷 Photo', 'video' => '🎬 Video', 'document' => '📄 ' . ($o['filename'] ?? 'Document'), 'sticker' => 'Sticker',
                'audio' => !empty($o['voice']) ? '🎤 Voice note' : '🎵 Audio'][$t];
            return ['type' => $t, 'body' => !empty($o['caption']) ? "$label: {$o['caption']}" : $label, 'media_id' => $o['id'] ?? null,
                'mime' => $o['mime_type'] ?? '', 'text' => $o['caption'] ?? ''];
        case 'interactive':
            $r = $m['interactive']['button_reply'] ?? $m['interactive']['list_reply'] ?? [];
            return ['type' => $t, 'body' => $r['title'] ?? '[interactive]', 'button' => $r['id'] ?? null, 'text' => $r['title'] ?? ''];
        case 'button':
            return ['type' => $t, 'body' => $m['button']['text'] ?? '', 'button' => $m['button']['payload'] ?? null, 'text' => $m['button']['text'] ?? ''];
        case 'location':
            $l = $m['location'];
            return ['type' => $t, 'body' => '📍 ' . ($l['name'] ?? 'Location') . " https://maps.google.com/?q={$l['latitude']},{$l['longitude']}"];
        case 'contacts':
            return ['type' => $t, 'body' => '👤 Contact card: ' . implode(', ', array_map(fn($x) => $x['name']['formatted_name'] ?? '', $m['contacts'] ?? []))];
        case 'reaction': return ['type' => $t, 'body' => 'Reacted ' . ($m['reaction']['emoji'] ?? '')];
        case 'order': return ['type' => $t, 'body' => '🛒 Order: ' . count($m['order']['product_items'] ?? []) . ' item(s)'];
    }
    return ['type' => $t, 'body' => "[$t message]"];
}

foreach ($body['entry'] ?? [] as $entry) {
    foreach ($entry['changes'] ?? [] as $change) {
        $v = $change['value'] ?? [];
        try {
            $names = [];
            foreach ($v['contacts'] ?? [] as $ct) $names[$ct['wa_id']] = $ct['profile']['name'] ?? null;

            // Incoming customer messages
            foreach ($v['messages'] ?? [] as $m) {
                if (row('SELECT 1 FROM messages WHERE wa_message_id = ?', [$m['id']])) continue; // Meta retry
                [$c, $created] = upsert_contact($m['from'], $names[$m['from']] ?? null);
                $d = describe($m);
                $ts = isset($m['timestamp']) ? now_iso((int)$m['timestamp']) : now_iso();
                $hadInbound = (bool)row("SELECT 1 FROM messages WHERE contact_id = ? AND direction = 'in' LIMIT 1", [$c['id']]);
                $st = q("INSERT OR IGNORE INTO messages(wa_message_id, contact_id, direction, source, type, body, payload, status, created_at)
                         VALUES(?, ?, 'in', 'customer', ?, ?, ?, 'received', ?)",
                    [$m['id'], $c['id'], $d['type'], $d['body'], json_encode($m, JSON_UNESCAPED_UNICODE), $ts]);
                if (!$st->rowCount()) continue;
                $msgId = (int)db()->lastInsertId();
                q('UPDATE contacts SET last_inbound_at = ?, last_message_at = ?, last_message_preview = ?, unread = unread + 1 WHERE id = ?',
                    [now_iso(), $ts, mb_substr($d['body'], 0, 120), $c['id']]);

                if (setting('mark_as_read') === '1') wa_mark_read($m['id']);
                if (!empty($d['media_id'])) {
                    try {
                        q('UPDATE messages SET media_file = ? WHERE id = ?', [wa_download_media($d['media_id'], $d['mime']), $msgId]);
                    } catch (Throwable $e) { error_log('[media] ' . $e->getMessage()); }
                }
                if ($d['type'] === 'reaction') continue; // never auto-reply to reactions
                bot_handle((int)$c['id'], (string)($d['text'] ?? ''), $d['button'] ?? null, $created || !$hadInbound);
            }

            // Sent / delivered / read / failed receipts
            $rank = ['pending' => 0, 'sent' => 1, 'delivered' => 2, 'read' => 3, 'failed' => 4];
            foreach ($v['statuses'] ?? [] as $s) {
                $r = row('SELECT id, status FROM messages WHERE wa_message_id = ?', [$s['id']]);
                if (!$r) continue;
                if (($rank[$s['status']] ?? 0) < ($rank[$r['status']] ?? 0)) continue;
                $err = null;
                if (!empty($s['errors'][0])) {
                    $e = $s['errors'][0];
                    $err = ($e['code'] ?? '') . ': ' . ($e['title'] ?? '') . (isset($e['error_data']['details']) ? ' – ' . $e['error_data']['details'] : '');
                }
                q('UPDATE messages SET status = ?, error = COALESCE(?, error) WHERE id = ?', [$s['status'], $err, $r['id']]);
            }

            // Coexistence: messages you send from the WhatsApp Business app on your phone
            foreach ($v['message_echoes'] ?? [] as $e) {
                if (row('SELECT 1 FROM messages WHERE wa_message_id = ?', [$e['id']])) continue;
                [$c] = upsert_contact($e['to']);
                $d = describe($e);
                $ts = isset($e['timestamp']) ? now_iso((int)$e['timestamp']) : now_iso();
                q("INSERT OR IGNORE INTO messages(wa_message_id, contact_id, direction, source, type, body, payload, status, created_at)
                   VALUES(?, ?, 'out', 'phone', ?, ?, ?, 'sent', ?)", [$e['id'], $c['id'], $d['type'], $d['body'], json_encode($e, JSON_UNESCAPED_UNICODE), $ts]);
                q('UPDATE contacts SET last_message_at = ?, last_message_preview = ? WHERE id = ?', [$ts, mb_substr($d['body'], 0, 120), $c['id']]);
            }
        } catch (Throwable $e) {
            error_log('[webhook] ' . $e->getMessage());
        }
    }
}
