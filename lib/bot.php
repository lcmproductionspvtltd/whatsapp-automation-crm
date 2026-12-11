<?php
// Automation engine: decides what the bot replies to each incoming WhatsApp message.
declare(strict_types=1);

function bot_fill(string $text, array $c): string
{
    return strtr($text, [
        '{{name}}' => $c['name'] ?: ($c['profile_name'] ?: 'there'),
        '{{business}}' => setting('business_name'),
        '{{phone}}' => $c['wa_id'],
    ]);
}

function bot_say(array $c, array $spec): void
{
    $since = now_iso(time() - 60);
    $n = (int)row("SELECT COUNT(*) n FROM messages WHERE contact_id = ? AND source = 'bot' AND created_at > ?", [$c['id'], $since])['n'];
    if ($n >= (int)setting('max_bot_msgs_per_min')) {
        error_log("[bot] rate limit reached for {$c['wa_id']}");
        return;
    }
    foreach (['text', 'caption', 'body'] as $k) if (isset($spec[$k])) $spec[$k] = bot_fill($spec[$k], $c);
    try {
        crm_send((int)$c['id'], $spec, 'bot');
    } catch (Throwable $e) {
        error_log('[bot] ' . $e->getMessage());
    }
    usleep(max(0, (int)setting('send_delay_ms')) * 1000);
}

function product_caption(array $p): string
{
    $l = ['*' . $p['name'] . '*'];
    if ($p['price']) $l[] = '💰 Price: ' . $p['price'];
    if ($p['sku']) $l[] = 'SKU: ' . $p['sku'];
    if ($p['description']) { $l[] = ''; $l[] = $p['description']; }
    if ($p['link']) { $l[] = ''; $l[] = '🔗 ' . $p['link']; }
    return implode("\n", $l);
}

function bot_send_product(array $c, int $id): void
{
    $p = row('SELECT * FROM products WHERE id = ? AND active = 1', [$id]);
    if (!$p) { bot_say($c, ['type' => 'text', 'text' => 'Sorry, that product is not available right now.']); return; }
    $cap = product_caption($p);
    if ($p['image_file']) bot_say($c, ['type' => 'image', 'file' => $p['image_file'], 'caption' => $cap]);
    else bot_say($c, ['type' => 'text', 'text' => $cap]);
    if ($p['video_file']) bot_say($c, ['type' => 'video', 'file' => $p['video_file']]);
    if ($p['audio_file']) bot_say($c, ['type' => 'audio', 'file' => $p['audio_file']]);
    if ($p['document_file']) bot_say($c, ['type' => 'document', 'file' => $p['document_file'], 'filename' => $p['name'] . '.' . pathinfo($p['document_file'], PATHINFO_EXTENSION)]);
    bot_say($c, ['type' => 'buttons', 'text' => "Would you like to order *{$p['name']}*?", 'buttons' => [
        ['id' => 'order:' . $p['id'], 'title' => '✅ Order now'],
        ['id' => 'menu', 'title' => '🛍️ More products'],
        ['id' => 'agent', 'title' => '👤 Talk to agent'],
    ]]);
}

function bot_send_menu(array $c, int $page = 1): void
{
    $all = rows('SELECT id, name, price, description FROM products WHERE active = 1 ORDER BY sort, id');
    if (!$all) { bot_say($c, ['type' => 'text', 'text' => 'Our product list is being updated. A team member will help you shortly.']); return; }
    $per = 9;
    $slice = array_slice($all, ($page - 1) * $per, $per);
    $rows = [];
    foreach ($slice as $p) {
        $r = ['id' => 'p:' . $p['id'], 'title' => mb_substr($p['name'], 0, 24)];
        $d = mb_substr(implode(' · ', array_filter([$p['price'], $p['description']])), 0, 72);
        if ($d !== '') $r['description'] = $d;
        $rows[] = $r;
    }
    if (count($all) > $page * $per) $rows[] = ['id' => 'menu:' . ($page + 1), 'title' => 'More products ▶'];
    bot_say($c, ['type' => 'list', 'header' => setting('menu_header'), 'body' => setting('menu_body'), 'button' => 'View products',
        'sections' => [['title' => 'Products', 'rows' => $rows]]]);
}

function bot_handoff(array $c, ?string $text = null): void
{
    q('UPDATE contacts SET bot_paused = 1 WHERE id = ?', [$c['id']]);
    bot_say($c, ['type' => 'text', 'text' => $text ?: setting('handoff_text')]);
}

function bot_add_tag(array &$c, string $tag): void
{
    $tags = array_filter(array_map('trim', explode(',', (string)$c['tags'])));
    $tags[] = trim($tag);
    $c['tags'] = implode(', ', array_unique($tags));
    q('UPDATE contacts SET tags = ? WHERE id = ?', [$c['tags'], $c['id']]);
}

function bot_order(array $c, int $id): void
{
    $p = row('SELECT * FROM products WHERE id = ?', [$id]);
    q("UPDATE contacts SET stage = 'hot lead' WHERE id = ?", [$c['id']]);
    if ($p) bot_add_tag($c, 'wants: ' . $p['name']);
    bot_handoff($c, 'Great choice! 🎉 We have noted your interest in *' . ($p['name'] ?? 'this product') . '*. Our team will confirm price, delivery and payment with you here shortly.');
}

function bot_run_actions(array $c, array $actions): void
{
    foreach ($actions as $a) {
        switch ($a['type'] ?? '') {
            case 'text': if (!empty($a['text'])) bot_say($c, ['type' => 'text', 'text' => $a['text']]); break;
            case 'image': case 'audio': case 'video': case 'document':
                if (!empty($a['file'])) bot_say($c, ['type' => $a['type'], 'file' => $a['file'], 'caption' => $a['caption'] ?? null, 'filename' => $a['filename'] ?? null]);
                break;
            case 'product': bot_send_product($c, (int)($a['product_id'] ?? 0)); break;
            case 'menu': bot_send_menu($c); break;
            case 'buttons':
                $btns = [];
                foreach (($a['buttons'] ?? []) as $i => $b) if (!empty($b['title'])) $btns[] = ['id' => $b['id'] ?: 'btn:' . $i . ':' . $b['title'], 'title' => $b['title']];
                if ($btns && !empty($a['text'])) bot_say($c, ['type' => 'buttons', 'text' => $a['text'], 'buttons' => $btns]);
                break;
            case 'handoff': bot_handoff($c, $a['text'] ?? null); break;
            case 'tag': if (!empty($a['value'])) bot_add_tag($c, $a['value']); break;
            case 'stage': if (!empty($a['value'])) q('UPDATE contacts SET stage = ? WHERE id = ?', [$a['value'], $c['id']]); break;
        }
    }
}

function bot_rule_matches(array $r, string $text, string $raw, ?string $btn, bool $first): bool
{
    $v = (string)$r['trigger_value'];
    $parts = array_filter(array_map('trim', explode(',', $v)));
    switch ($r['trigger_type']) {
        case 'first_message': return $first;
        case 'button': return $btn !== null && $btn === $v;
        case 'exact': foreach ($parts as $k) if (norm($k) === $text) return true; return false;
        case 'starts_with': foreach ($parts as $k) if (norm($k) !== '' && str_starts_with($text, norm($k))) return true; return false;
        case 'contains': foreach ($parts as $k) if (has_phrase($text, $k)) return true; return false;
        case 'regex': return $v !== '' && @preg_match('~' . str_replace('~', '\~', $v) . '~iu', $raw) === 1;
    }
    return false;
}

function bot_match_products(string $text): array
{
    if ($text === '') return [];
    $out = [];
    foreach (rows('SELECT * FROM products WHERE active = 1') as $p) {
        $keys = array_filter(array_map('trim', array_merge([$p['name'], (string)$p['sku']], explode(',', (string)$p['keywords']))));
        $best = 0;
        foreach ($keys as $k) if (has_phrase($text, $k)) $best = max($best, mb_strlen(norm($k)));
        if ($best) $out[] = ['p' => $p, 's' => $best];
    }
    usort($out, fn($a, $b) => $b['s'] <=> $a['s']);
    return array_column($out, 'p');
}

/** Main entry, called for each new incoming message. */
function bot_handle(int $contactId, string $raw, ?string $btn, bool $first): void
{
    // One customer at a time, so replies never get mixed up
    $lock = fopen(LOCK_DIR . '/c' . $contactId . '.lock', 'c');
    if ($lock) flock($lock, LOCK_EX);
    try {
        $c = row('SELECT * FROM contacts WHERE id = ?', [$contactId]);
        if (!$c || setting('bot_enabled') !== '1') return;
        $text = norm($raw);
        $exactIn = fn($key) => $text !== '' && in_array($text, array_map('norm', setting_list($key)), true);

        // 1. Opt-out / opt-in — required by WhatsApp policy and protects your quality rating
        if ($exactIn('optout_keywords')) {
            q('UPDATE contacts SET opted_out = 1 WHERE id = ?', [$c['id']]);
            bot_say($c, ['type' => 'text', 'text' => setting('optout_text'), 'allow_opted_out' => true]);
            return;
        }
        if ($c['opted_out']) {
            if ($exactIn('optin_keywords')) {
                q('UPDATE contacts SET opted_out = 0 WHERE id = ?', [$c['id']]);
                $c['opted_out'] = 0;
                bot_say($c, ['type' => 'text', 'text' => setting('optin_text')]);
            }
            return;
        }
        // 2. A person from your team has taken over this chat
        if ($c['bot_paused']) return;

        // 3. Taps on our own buttons / list
        if ($btn !== null) {
            if ($btn === 'menu') { bot_send_menu($c); return; }
            if (str_starts_with($btn, 'menu:')) { bot_send_menu($c, max(1, (int)substr($btn, 5))); return; }
            if ($btn === 'agent') { bot_handoff($c); return; }
            if (str_starts_with($btn, 'p:')) { bot_send_product($c, (int)substr($btn, 2)); return; }
            if (str_starts_with($btn, 'order:')) { bot_order($c, (int)substr($btn, 6)); return; }
        }

        // 4. Your own automation rules (lowest priority number first)
        foreach (rows('SELECT * FROM rules WHERE active = 1 ORDER BY priority, id') as $r) {
            if (bot_rule_matches($r, $text, $raw, $btn, $first)) {
                bot_run_actions($c, json_decode($r['actions'], true) ?: []);
                return;
            }
        }

        // 5. Customer asks for a human
        foreach (setting_list('handoff_keywords') as $k) if (has_phrase($text, $k)) { bot_handoff($c); return; }

        // 6. Product enquiry -> details + photo + recorded voice note
        $found = bot_match_products($text);
        if (count($found) === 1 || (count($found) > 1 && has_phrase($text, $found[0]['name']))) {
            bot_send_product($c, (int)$found[0]['id']);
            return;
        }
        if (count($found) > 1) {
            $rowsOut = array_map(fn($p) => array_filter(['id' => 'p:' . $p['id'], 'title' => mb_substr($p['name'], 0, 24), 'description' => mb_substr((string)$p['price'], 0, 72)]), array_slice($found, 0, 10));
            bot_say($c, ['type' => 'list', 'header' => 'Matching products', 'body' => 'I found a few products for that. Pick one:', 'button' => 'Choose',
                'sections' => [['title' => 'Products', 'rows' => $rowsOut]]]);
            return;
        }

        // 7. Greeting / first-time customer -> welcome + product menu
        $welcome = $first && setting('welcome_enabled') === '1';
        if ($welcome || $exactIn('menu_keywords')) {
            if ($welcome) bot_say($c, ['type' => 'text', 'text' => setting('welcome_text')]);
            bot_send_menu($c);
            return;
        }

        // 8. Fallback, with a cooldown so the bot never spams
        if ($text !== '' && setting('fallback_enabled') === '1') {
            $cool = (int)setting('fallback_cooldown_min') * 60;
            if ($c['last_fallback_at'] && time() - strtotime($c['last_fallback_at']) < $cool) return;
            q('UPDATE contacts SET last_fallback_at = ? WHERE id = ?', [now_iso(), $c['id']]);
            bot_say($c, ['type' => 'buttons', 'text' => setting('fallback_text'), 'buttons' => [
                ['id' => 'menu', 'title' => '🛍️ View products'], ['id' => 'agent', 'title' => '👤 Talk to agent'],
            ]]);
        }
    } finally {
        if ($lock) { flock($lock, LOCK_UN); fclose($lock); }
    }
}
