<?php
// Every outgoing message goes through crm_send(): policy check -> send -> log in the inbox.
declare(strict_types=1);

function window_open(array $contact): bool
{
    return !empty($contact['last_inbound_at']) && (time() - strtotime($contact['last_inbound_at'])) < 86400;
}

function crm_preview(array $s): string
{
    switch ($s['type']) {
        case 'text': return $s['text'];
        case 'image': return '📷 ' . ($s['caption'] ?? 'Photo');
        case 'audio': return '🎤 Voice note';
        case 'video': return '🎬 ' . ($s['caption'] ?? 'Video');
        case 'document': return '📄 ' . ($s['filename'] ?? 'Document');
        case 'buttons': return $s['text'] . "\n" . implode(' | ', array_map(fn($b) => '[' . $b['title'] . ']', $s['buttons']));
        case 'list': return $s['body'] . "\n[" . ($s['button'] ?? 'View') . ']';
        case 'template': return '📋 Template: ' . $s['name'] . (empty($s['params']) ? '' : ' (' . implode(', ', $s['params']) . ')');
        default: return $s['type'];
    }
}

function crm_payload(array $s): array
{
    $cut = fn($t, $n) => mb_substr((string)$t, 0, $n);
    switch ($s['type']) {
        case 'text':
            return ['type' => 'text', 'text' => ['body' => $s['text'], 'preview_url' => (bool)preg_match('#https?://#', $s['text'])]];
        case 'image': case 'audio': case 'video': case 'document':
            $o = ['id' => wa_media_id($s['file'])];
            if (!empty($s['caption']) && $s['type'] !== 'audio') $o['caption'] = $cut($s['caption'], 1024);
            if ($s['type'] === 'document') $o['filename'] = $s['filename'] ?? basename($s['file']);
            return ['type' => $s['type'], $s['type'] => $o];
        case 'buttons':
            return ['type' => 'interactive', 'interactive' => [
                'type' => 'button',
                'body' => ['text' => $cut($s['text'], 1024)],
                'action' => ['buttons' => array_map(fn($b) => ['type' => 'reply', 'reply' => ['id' => $cut($b['id'], 256), 'title' => $cut($b['title'], 20)]], array_slice($s['buttons'], 0, 3))],
            ]];
        case 'list':
            $i = ['type' => 'list', 'body' => ['text' => $cut($s['body'], 1024)], 'action' => ['button' => $cut($s['button'] ?? 'View', 20), 'sections' => $s['sections']]];
            if (!empty($s['header'])) $i['header'] = ['type' => 'text', 'text' => $cut($s['header'], 60)];
            return ['type' => 'interactive', 'interactive' => $i];
        case 'template':
            $t = ['name' => $s['name'], 'language' => ['code' => $s['language'] ?? 'en_US']];
            if (!empty($s['params'])) {
                $t['components'] = [['type' => 'body', 'parameters' => array_map(fn($p) => ['type' => 'text', 'text' => (string)$p], $s['params'])]];
            }
            return ['type' => 'template', 'template' => $t];
    }
    throw new InvalidArgumentException('Unknown message type ' . $s['type']);
}

/**
 * Send one message. $source = 'bot' | 'agent'.
 * Enforces WhatsApp rules that protect your number:
 *  - free-form messages only within 24h of the customer's last message; otherwise approved templates only
 *  - the bot never messages someone who opted out
 */
function crm_send(int $contactId, array $spec, string $source = 'agent'): int
{
    $c = row('SELECT * FROM contacts WHERE id = ?', [$contactId]);
    if (!$c) throw new RuntimeException('Contact not found');
    if ($source === 'bot' && $c['opted_out'] && empty($spec['allow_opted_out'])) throw new RuntimeException('Contact opted out');
    if ($spec['type'] !== 'template' && !window_open($c)) {
        throw new RuntimeException('The 24-hour window is closed. WhatsApp only allows an approved template message now.');
    }
    $ts = now_iso();
    $preview = crm_preview($spec);
    q("INSERT INTO messages(contact_id, direction, source, type, body, media_file, status, created_at) VALUES(?, 'out', ?, ?, ?, ?, 'pending', ?)",
        [$contactId, $source, $spec['type'], $preview, $spec['file'] ?? null, $ts]);
    $id = (int)db()->lastInsertId();
    q('UPDATE contacts SET last_message_at = ?, last_message_preview = ? WHERE id = ?', [$ts, mb_substr($preview, 0, 120), $contactId]);
    try {
        $payload = crm_payload($spec);
        $res = wa_send($c['wa_id'], $payload);
        q("UPDATE messages SET wa_message_id = ?, status = 'sent', payload = ? WHERE id = ?",
            [$res['messages'][0]['id'] ?? null, json_encode($payload, JSON_UNESCAPED_UNICODE), $id]);
    } catch (Throwable $e) {
        q("UPDATE messages SET status = 'failed', error = ? WHERE id = ?", [$e->getMessage(), $id]);
        throw $e;
    }
    return $id;
}
