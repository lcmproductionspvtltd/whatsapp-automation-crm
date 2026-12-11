// Optional AI brain. The built-in brain always works offline; this adds natural, free-form answers.
// Providers: Anthropic Claude, or any OpenAI-compatible API (OpenAI, Google Gemini, Groq, OpenRouter,
// or Ollama running for free on your own computer — fully self-hosted).
//
// The AI only knows what you put in the CRM (business, products, prices, answers), replies in the
// customer's language, never invents prices or promises, and can ask the bot to send a product card
// ([[product:ID]]), take an order ([[order:ID]]) or hand the chat to you ([[handoff]]).
'use strict';

const LANG_NAMES = {
  en: 'English',
  ml: 'Malayalam (Malayalam script)',
  mg: 'Manglish (Malayalam written in English letters, casual Kerala style)',
  hi: 'Hindi (Devanagari script)',
  ar: 'Arabic',
  ta: 'Tamil',
  te: 'Telugu',
  kn: 'Kannada',
  bn: 'Bengali',
  gu: 'Gujarati',
  pa: 'Punjabi (Gurmukhi)',
};

const enabled = (ws) =>
  ws.get('ai_mode') !== 'off' && Boolean(ws.get('ai_api_key') || ws.get('ai_provider') === 'ollama');

/** Knowledge sheet built from the CRM — the only facts the AI may use. */
function knowledge(ws) {
  const lines = [`Business: ${ws.get('business_name')}`];
  const products = ws.products.filter((p) => p.active).slice(0, 80);
  if (products.length) {
    lines.push('', 'PRODUCTS (id · name · price · details):');
    for (const p of products) {
      const answers = (p.answers || [])
        .map((a) => `${a.intent === 'custom' ? a.words : a.intent}: ${a.text || a.text_ml || a.text_hi || ''}`.trim())
        .filter((x) => !x.endsWith(':'))
        .join(' | ');
      lines.push(
        `- [${p.id}] ${p.name}${p.price ? ` · ${p.price}` : ' · price: ask the team'}${p.in_stock === false ? ' · OUT OF STOCK' : ''}` +
          `${p.description ? ` · ${p.description.replace(/\s+/g, ' ').slice(0, 300)}` : ''}${answers ? ` · ${answers.slice(0, 400)}` : ''}`,
      );
    }
  }
  const faq = (ws.faq || []).filter((f) => f.text);
  if (faq.length) {
    lines.push('', 'BUSINESS ANSWERS:');
    for (const f of faq) lines.push(`- ${f.intent === 'custom' ? f.words : f.intent}: ${f.text.split(/\n---\n/)[0]}`);
  }
  const extra = ws.get('ai_instructions').trim();
  if (extra) lines.push('', 'OWNER NOTES (follow these):', extra.slice(0, 2000));
  return lines.join('\n').slice(0, 14000);
}

function systemPrompt(ws, c, product) {
  const persona = ws.get('persona_name') || 'the assistant';
  const tz = ws.get('timezone') || 'Asia/Kolkata';
  let now = '';
  try {
    now = new Intl.DateTimeFormat('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  } catch {
    now = new Date().toISOString();
  }
  return `You are ${persona}, the WhatsApp assistant of "${ws.get('business_name')}". Local time: ${now}.
Customer: ${(c.name || c.profile_name || 'unknown').split(' ')[0]}. Reply ONLY in ${LANG_NAMES[c._lang] || 'English'}.
${product ? `They are currently talking about product [${product.id}] ${product.name}.` : ''}

How to reply:
- Sound like a friendly, helpful shop assistant on WhatsApp: short (1–3 sentences), warm, natural, at most one emoji. WhatsApp formatting: *bold*, no markdown headings or links you were not given.
- Use ONLY the facts below. Never invent prices, stock, sizes, colours, discounts, delivery times, addresses or policies. If the facts don't answer it, say you'll check with the team and add [[handoff]].
- If asked whether you are a bot or a person, say honestly that you are ${persona}, a virtual assistant, and offer a team member.
- To show a product's photo and full details, add [[product:ID]] at the very end (max 2). If the customer clearly wants to buy, add [[order:ID]]. If they want a person, are upset, or need something you can't do, add [[handoff]].
- Never ask for card numbers, passwords or OTPs. Don't give medical, legal or financial advice.

FACTS:
${knowledge(ws)}`;
}

/** Last messages of this chat as alternating user / assistant turns. */
function history(ws, c, raw) {
  const turns = [];
  const chat = c.sim ? c.sim_history || [] : ws.chat(c.id).slice(-14);
  for (const m of chat) {
    const role = m.direction === 'in' ? 'user' : 'assistant';
    const text = String(m.body || '').slice(0, 600);
    if (!text) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content += '\n' + text;
    else turns.push({ role, content: text });
  }
  // the message we are answering is the last user turn
  if (!turns.length || turns[turns.length - 1].role !== 'user' || !turns[turns.length - 1].content.includes(raw))
    turns.push({ role: 'user', content: raw });
  while (turns.length && turns[0].role !== 'user') turns.shift();
  return turns.slice(-12);
}

async function callProvider(ws, system, messages) {
  const provider = ws.get('ai_provider') || 'anthropic';
  const key = ws.get('ai_api_key');
  const model = ws.get('ai_model') || (provider === 'anthropic' ? 'claude-haiku-5-5' : 'gpt-4o-mini');
  const signal = AbortSignal.timeout(25000);
  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 400, temperature: 0.4, system, messages }),
      signal,
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((d.error && d.error.message) || `AI error ${res.status}`);
    return (d.content || [])
      .map((b) => b.text || '')
      .join('')
      .trim();
  }
  const base = (
    ws.get('ai_base_url') || (provider === 'ollama' ? 'http://localhost:11434/v1' : 'https://api.openai.com/v1')
  ).replace(/\/$/, '');
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({
      model,
      max_tokens: 400,
      temperature: 0.4,
      messages: [{ role: 'system', content: system }, ...messages],
    }),
    signal,
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((d.error && (d.error.message || d.error)) || `AI error ${res.status}`);
  return String((d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '').trim();
}

/** Daily cap so a busy day (or a loop) can never run up a big AI bill. */
function underLimit(ws) {
  const day = new Date().toISOString().slice(0, 10);
  const u = ws.get('ai_usage') ? JSON.parse(ws.get('ai_usage')) : {};
  if (u.day !== day) {
    u.day = day;
    u.n = 0;
  }
  if (u.n >= (Number(ws.get('ai_daily_limit')) || 500)) return false;
  u.n++;
  ws.set('ai_usage', JSON.stringify(u));
  return true;
}

/**
 * Ask the AI for a reply. Returns null when the AI is off, over its daily limit, or failed —
 * the built-in brain then answers as usual.
 */
async function reply(ws, c, raw, { product = null } = {}) {
  if (!enabled(ws) || !raw || !raw.trim()) return null;
  if (!c.sim && !underLimit(ws)) return null;
  let text;
  try {
    text = await callProvider(ws, systemPrompt(ws, c, product), history(ws, c, raw));
  } catch (e) {
    console.warn('[ai]', e.message);
    return null;
  }
  if (!text) return null;
  const products = [...text.matchAll(/\[\[product:(\d+)\]\]/g)].map((m) => Number(m[1])).slice(0, 2);
  const order = (/\[\[order:(\d+)\]\]/.exec(text) || [])[1];
  const handoff = /\[\[handoff\]\]/.test(text);
  text = text
    .replace(/\[\[[^\]]*\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const known = (id) => ws.products.some((p) => p.id === id && p.active);
  return {
    text,
    products: products.filter(known),
    order: order && known(Number(order)) ? Number(order) : null,
    handoff,
  };
}

/** "Test AI" button in Settings. */
async function test(ws) {
  if (!enabled(ws)) throw new Error('Turn the AI on and add your API key first.');
  const c = { name: 'Test', _lang: 'en', sim: [] };
  const t = await callProvider(ws, systemPrompt(ws, c), [{ role: 'user', content: 'Hi! What do you sell?' }]);
  return t.replace(/\[\[[^\]]*\]\]/g, '').trim();
}

module.exports = { reply, test, enabled };
