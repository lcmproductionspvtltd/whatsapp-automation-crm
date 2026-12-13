// A "workspace" = one account's business: its WhatsApp connection, contacts, chats, products and flows.
// Stored as JSON files in data/ws/<accountId>/
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { TEXT_DEFAULTS } = require('../bot/languages');
const { SERVICE_TEXT, BOTH_TEXT } = require('../bot/services');

const DEFAULTS = {
  phone_number_id: '',
  waba_id: '',
  access_token: '',
  app_secret: '',
  verify_token: '',
  display_phone: '',
  coexistence: '0', // 1 = number is also used in the WhatsApp Business app on the phone
  phone_reply_pause_min: '120', // after you reply from the phone, the bot stays quiet in that chat this long
  graph_version: 'v25.0',
  business_name: 'My Business',
  business_type: 'shop', // shop = products & orders | services = services & appointments | both = products and services
  emergency_number: '112', // services: shown when a customer describes an emergency
  appt_check: '1', // services: check opening hours and free slots before taking a request
  appt_hours: '', // JSON {0..6: ['09:00','18:00'] | null}; empty = Mon–Sat 9–6
  appt_slot_min: '30', // length of one appointment slot (minutes)
  appt_capacity: '1', // appointments at the same time (therapists / chairs)
  appt_auto_confirm: '0',
  webhook_auto: '1', // on your own computer: tell Meta the tunnel's new address on every start
  wf_quiet: '1',
  wf_quiet_from: '21:00',
  wf_quiet_to: '08:00',
  review_link: '',
  business_category: '', // 1 = the bot confirms free slots itself; 0 = your team confirms
  bot_enabled: '1',
  welcome_enabled: '1',
  welcome_text:
    '{{greeting}} {{name}}! 👋 Welcome to *{{business}}*.\nAsk me anything about our products — price, sizes, delivery — or tap *View products* below 😊',
  fallback_enabled: '1',
  fallback_text:
    "Sorry, I didn't quite get that 🙈\nYou can type a product name, ask about price or delivery, or tap below.",
  fallback_cooldown_min: '10',
  handoff_keywords: 'agent, human, person, call me, support',
  handoff_text: 'Thanks! A team member will reply to you here shortly. 🙏',
  menu_keywords: 'menu, products, catalog, catalogue, list, price list, hi, hello',
  menu_header: 'Our products',
  menu_body: 'Choose a product to get full details, photos and a voice note.',
  optout_keywords: 'stop, unsubscribe, നിർത്തുക, बंद करो, ايقاف',
  optout_text: "You're unsubscribed and won't get automatic messages. Reply START anytime to resume.",
  optin_keywords: 'start, subscribe',
  optin_text: "Welcome back! You'll get replies again. Type *menu* to see products.",
  max_bot_msgs_per_min: '10',
  languages: 'en,ml,mg', // languages the bot replies in: en ml mg hi ar
  default_language: 'en', // used when a message gives no clue, or its language is switched off
  reply_language: 'auto', // auto = reply in the customer's language | or a fixed language code
  welcome_text_ml:
    'നമസ്കാരം {{name}}! 👋 *{{business}}*-ലേക്ക് സ്വാഗതം.\nഏത് പ്രോഡക്റ്റിനെക്കുറിച്ചും ചോദിക്കാം — വില, സൈസ്, ഡെലിവറി — അല്ലെങ്കിൽ താഴെ *പ്രോഡക്റ്റുകൾ* ടാപ്പ് ചെയ്യൂ 😊',
  fallback_text_ml:
    'ക്ഷമിക്കണം, മനസ്സിലായില്ല 🙈\nഒരു പ്രോഡക്റ്റിന്റെ പേര് ടൈപ്പ് ചെയ്യൂ, അല്ലെങ്കിൽ വില / ഡെലിവറി ചോദിക്കൂ.',
  handoff_text_ml: 'നന്ദി! ഞങ്ങളുടെ ടീമിലെ ഒരാൾ ഉടൻ ഇവിടെ മറുപടി തരും 🙏',
  menu_header_ml: 'ഞങ്ങളുടെ പ്രോഡക്റ്റുകൾ',
  menu_body_ml: 'ഒരു പ്രോഡക്റ്റ് തിരഞ്ഞെടുക്കൂ — ഫോട്ടോയും വിവരങ്ങളും വോയ്സ് നോട്ടും ലഭിക്കും.',
  optout_text_ml:
    'നിങ്ങളെ അൺസബ്സ്ക്രൈബ് ചെയ്തു. ഇനി ഓട്ടോമാറ്റിക് മെസ്സേജുകൾ വരില്ല. വീണ്ടും തുടങ്ങാൻ START എന്ന് അയക്കൂ.',
  human_mode: '1',
  typing_indicator: '1',
  typing_min_ms: '1200',
  typing_max_ms: '6000',
  persona_name: '',
  timezone: 'Asia/Kolkata',
  catalog_id: '', // WhatsApp catalog (Meta Commerce Manager) linked to this number
  catalog_name: '',
  catalog_send: 'card', // card = photo + details message | catalog = native WhatsApp catalog item
  catalog_menu: '0', // 1 = "View catalog" button instead of the product list
  catalog_synced_at: '',
  team_visibility: 'all', // agents see: all chats | assigned = their own + unassigned
  api_webhook_url: '', // Integrations: we POST incoming messages and delivery updates here
  api_webhook_secret: '',
  api_webhook_events: 'message.received,message.status',
  api_bot_reply: '0', // 1 = the bot also chats with contacts created through the API
  // Optional AI brain (the built-in brain always works offline)
  // off | assist = only when the built-in brain doesn't know | smart = AI answers free-form questions
  // | full = the AI answers every message and the built-in automation stays off
  ai_mode: 'off',
  ai_source: 'own', // own = this business's AI account | platform = the owner's shared AI
  ai_provider: 'openai', // see PROVIDERS in src/bot/ai.js (openai, anthropic, gemini, groq, …, ollama, custom)
  ai_fallback: 'builtin', // full mode, AI unavailable: builtin = built-in brain answers | team = tell the customer the team will reply
  ai_base_url: '',
  ai_model: '',
  ai_api_key: '',
  ai_instructions: '',
  ai_daily_limit: '500',
  ai_usage: '',
  send_delay_ms: '900',
  mark_as_read: '1',
};
// Manglish, Hindi and Arabic versions of the customer-facing texts (welcome_text_hi …)
for (const [key, byLang] of Object.entries(TEXT_DEFAULTS))
  for (const [lang, text] of Object.entries(byLang))
    if (!(`${key}_${lang}` in DEFAULTS)) DEFAULTS[`${key}_${lang}`] = text;
const SECRET_KEYS = ['access_token', 'app_secret', 'ai_api_key'];

class Workspace {
  constructor(id) {
    this.id = Number(id);
    this.base = `ws/${this.id}`;
    this.uploads = path.join(store.DATA_DIR, this.base, 'uploads');
    fs.mkdirSync(this.uploads, { recursive: true });
  }
  _(name, fallback) {
    return store.load(`${this.base}/${name}`, fallback);
  }
  save(name) {
    store.save(`${this.base}/${name}`);
    // contacts or chats changed: open dashboards fetch the inbox again (otherwise polling gets "no change")
    if (name === 'contacts' || name.startsWith('chats/')) this.rev = (this.rev || 0) + 1;
  }

  get settingsRaw() {
    return this._('settings', {});
  }
  get(key) {
    const v = this.settingsRaw[key];
    return v !== undefined && v !== null && v !== '' ? String(v) : (DEFAULTS[key] ?? '');
  }
  /** A customer-facing text: while it is still a stock text, the version for this business type. */
  text(key) {
    const v = this.get(key);
    if (!(key in SERVICE_TEXT) || (v !== DEFAULTS[key] && v !== SERVICE_TEXT[key] && v !== BOTH_TEXT[key])) return v;
    const type = this.get('business_type');
    if (type === 'both' && BOTH_TEXT[key]) return BOTH_TEXT[key];
    return type === 'services' ? SERVICE_TEXT[key] : DEFAULTS[key];
  }
  set(key, value) {
    this.settingsRaw[key] = value == null ? '' : String(value);
    this.save('settings');
  }
  list(key) {
    return this.get(key)
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }

  nextId(kind) {
    const meta = this._('meta', { seq: {} });
    meta.seq[kind] = (meta.seq[kind] || 0) + 1;
    this.save('meta');
    return meta.seq[kind];
  }

  get contacts() {
    return this._('contacts', []);
  }
  get products() {
    return this._('products', []);
  }
  get rules() {
    return this._('rules', []);
  }
  get faq() {
    return this._('faq', []);
  }
  get mediaCache() {
    return this._('media_cache', {});
  }
  get waIndex() {
    return this._('wa_index', {});
  } // wamid -> [contactId, messageId]
  // Integrations: API keys (only a hash is stored) and lookups for messages sent through the API
  get apiKeys() {
    return this._('api_keys', []);
  }
  get apiIndex() {
    return this._('api_index', { refs: {}, msgs: {} });
  }
  get apiRefs() {
    return this.apiIndex.refs;
  } // reference -> { id, at }
  // Appointments (service businesses)
  get bookings() {
    return this._('bookings', []);
  }
  // Connected apps (Google Sheets, Slack, Discord, Teams, Telegram, webhooks)
  get apps() {
    return this._('apps', []);
  }
  get apiMsgs() {
    return this.apiIndex.msgs;
  } // message id -> contact id

  contact(id) {
    return this.contacts.find((c) => c.id === Number(id));
  }
  contactByWa(waId) {
    return this.contacts.find((c) => c.wa_id === waId);
  }
  chat(contactId) {
    return this._(`chats/${Number(contactId)}`, []);
  }
  saveChat(contactId) {
    this.save(`chats/${Number(contactId)}`);
  }

  connected() {
    return Boolean(this.get('access_token') && this.get('phone_number_id'));
  }
  uploadPath(file) {
    return path.join(this.uploads, path.basename(file));
  }
}

const cache = new Map();
function getWs(id) {
  id = Number(id);
  if (!cache.has(id)) cache.set(id, new Workspace(id));
  return cache.get(id);
}

function initWs(id, businessName) {
  const w = getWs(id);
  if (!w.get('verify_token')) w.set('verify_token', crypto.randomBytes(12).toString('hex'));
  if (businessName) w.set('business_name', businessName);
  return w;
}

// Optional: WhatsApp details from the environment (handy on hosts without a disk, e.g. Render's free plan).
// Only fills settings that are still empty, so anything saved in the app wins.
const ENV_SETTINGS = {
  WA_PHONE_NUMBER_ID: 'phone_number_id',
  WA_WABA_ID: 'waba_id',
  WA_ACCESS_TOKEN: 'access_token',
  WA_APP_SECRET: 'app_secret',
  WA_VERIFY_TOKEN: 'verify_token',
  BUSINESS_NAME: 'business_name',
};
function applyEnv(w) {
  for (const [env, key] of Object.entries(ENV_SETTINGS)) {
    const v = (process.env[env] || '').trim();
    if (v && !w.settingsRaw[key]) w.set(key, v);
  }
  return w;
}

// Forget the in-memory copy of a workspace (after its files were replaced, e.g. by a restore)
function reloadWs(id) {
  id = Number(id);
  store.flushAll();
  store.forget(`ws/${id}`);
  cache.delete(id);
}

// Forget every workspace held in memory (after a server restore)
function forgetAll() {
  cache.clear();
}

function deleteWs(id) {
  cache.delete(Number(id));
  store.removeDir(`ws/${Number(id)}`);
}

module.exports = { getWs, initWs, deleteWs, reloadWs, forgetAll, applyEnv, DEFAULTS, SECRET_KEYS };
