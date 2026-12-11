// Everything the bot says by itself, in English and Malayalam.
// {{name}} {{business}} {{persona}} {{greeting}} {{product}} {{price}} {{topic}} are filled in when sending.
// Several versions of one reply are joined with a '---' line; one is picked at random.
'use strict';

const SMALL_TALK = {
  greeting: [
    '{{greeting}} {{name}}! 😊 How can I help you today?',
    'Hi {{name}}! 👋 What are you looking for today?',
    'Hello {{name}}! Nice to hear from you 😊 How can I help?',
  ],
  thanks: ["You're welcome, {{name}}! 😊", 'Happy to help! 🙏 Let me know if you need anything else.', 'Anytime! 😊'],
  bye: [
    'Bye {{name}}, have a lovely day! 👋',
    'Take care! Message us anytime 😊',
    'Thank you for chatting with us! 🙏',
  ],
  howareyou: [
    "I'm doing great, thanks for asking! 😊 How can I help you today?",
    'All good here, thank you! What can I do for you?',
  ],
  // Honest by design: the assistant never claims to be a human.
  bot: [
    "I'm {{persona}}, {{business}}'s virtual assistant 🤖 I can answer most questions right away — and if you'd like a person, just type *agent* and our team will reply here.",
  ],
  yes: ['👍 Great! Anything else I can help you with?', 'Perfect 😊 Let me know if you need anything else.'],
  no: [
    "No problem at all! 😊 Let me know if you'd like to see anything else.",
    "Sure, no worries! I'm here if you need anything.",
  ],
  ask_which: ['Sure! Which product are you asking about? 😊', 'Happy to help — which product do you mean?'],
  check_later: [
    'Good question! Let me check the {{topic}} for *{{product}}* and get back to you shortly 🙏',
    "Let me confirm the {{topic}} for *{{product}}* with the team — I'll reply here in a moment.",
  ],
  check_later_general: [
    'Let me check that and get back to you shortly 🙏',
    "Good question — I'll confirm with the team and reply here soon.",
  ],
};
const AUTO = {
  price: [
    '*{{product}}* is {{price}} 😊',
    'The price of *{{product}}* is {{price}}.',
    '*{{product}}* — {{price}} only 😊',
  ],
  stock: ['Yes, *{{product}}* is available ✅', 'Yes! *{{product}}* is in stock right now 😊'],
  order_q: ['Would you like to order it? 😊', 'Shall I book one for you?'],
};

// Malayalam versions, used when the customer writes in Malayalam (or the default language is Malayalam)
const ML = {
  greeting: ['നമസ്കാരം {{name}}! 😊 എങ്ങനെ സഹായിക്കാം?', 'ഹായ് {{name}}! 👋 എന്താണ് അന്വേഷിക്കുന്നത്?'],
  thanks: ['സന്തോഷം {{name}}! 😊', 'എപ്പോഴും സ്വാഗതം 🙏 വേറെ എന്തെങ്കിലും വേണമെങ്കിൽ പറയൂ.'],
  bye: ['ശരി {{name}}, നല്ലൊരു ദിവസം ആശംസിക്കുന്നു! 👋', 'വീണ്ടും കാണാം 😊 എപ്പോൾ വേണമെങ്കിലും മെസ്സേജ് ചെയ്യൂ.'],
  howareyou: ['സുഖമാണ്, ചോദിച്ചതിന് നന്ദി! 😊 എങ്ങനെ സഹായിക്കാം?'],
  bot: [
    'ഞാൻ {{persona}}, {{business}}-ന്റെ വെർച്വൽ അസിസ്റ്റന്റ് ആണ് 🤖 മിക്ക ചോദ്യങ്ങൾക്കും ഉടൻ മറുപടി തരാം — ഒരാളുമായി സംസാരിക്കണമെങ്കിൽ *agent* എന്ന് ടൈപ്പ് ചെയ്യൂ.',
  ],
  yes: ['👍 ശരി! വേറെ എന്തെങ്കിലും സഹായം വേണോ?', 'ഓക്കേ 😊 വേറെ എന്തെങ്കിലും വേണമെങ്കിൽ പറയൂ.'],
  no: ['കുഴപ്പമില്ല! 😊 വേറെ എന്തെങ്കിലും കാണണമെങ്കിൽ പറയൂ.'],
  ask_which: ['തീർച്ചയായും! ഏത് പ്രോഡക്റ്റിനെക്കുറിച്ചാണ് ചോദിക്കുന്നത്? 😊'],
  check_later: ['നല്ല ചോദ്യം! *{{product}}*-ന്റെ {{topic}} പരിശോധിച്ച് ഉടൻ മറുപടി തരാം 🙏'],
  check_later_general: ['അത് പരിശോധിച്ച് ഉടൻ മറുപടി തരാം 🙏'],
  price: ['*{{product}}*-ന്റെ വില {{price}} ആണ് 😊', '*{{product}}* — {{price}} മാത്രം 😊'],
  stock: ['ഉണ്ട്, *{{product}}* സ്റ്റോക്കിൽ ഉണ്ട് ✅'],
  order_q: ['ഓർഡർ ചെയ്യട്ടെ? 😊', 'ഒന്ന് ബുക്ക് ചെയ്യട്ടെ?'],
  intro: ['തീർച്ചയായും! വിവരങ്ങൾ ഇതാ 👇', 'ഇതാ 😊'],
  hello: ['നമസ്കാരം {{name}}! 😊'],
  want_order: 'ഓർഡർ ചെയ്യണോ *{{product}}*?',
  ordered:
    'നല്ല തിരഞ്ഞെടുപ്പ് 🎉 *{{product}}*-നുള്ള ഓർഡർ രേഖപ്പെടുത്തി. വില, ഡെലിവറി, പേയ്മെന്റ് എന്നിവ ഞങ്ങളുടെ ടീം ഉടൻ ഇവിടെ സ്ഥിരീകരിക്കും 🙏',
  which_one: 'കുറച്ച് പ്രോഡക്റ്റുകൾ കണ്ടു 😊 ഏതാണ് വേണ്ടത്?',
  unavailable: 'ക്ഷമിക്കണം, ആ പ്രോഡക്റ്റ് ഇപ്പോൾ ലഭ്യമല്ല 🙏',
  b_order: '✅ ഓർഡർ ചെയ്യാം',
  b_more: '🛍️ കൂടുതൽ',
  b_agent: '👤 സംസാരിക്കാം',
  b_details: '📷 വിവരങ്ങൾ',
  b_view: '🛍️ പ്രോഡക്റ്റുകൾ',
  list_button: 'പ്രോഡക്റ്റുകൾ',
  choose: 'തിരഞ്ഞെടുക്കൂ',
  which: 'ഏതാണ്?',
  more_rows: 'കൂടുതൽ ▶',
  topics: {
    price: 'വില',
    stock: 'ലഭ്യത',
    size: 'സൈസ്',
    colour: 'നിറങ്ങൾ',
    material: 'മെറ്റീരിയൽ',
    discount: 'ഓഫർ',
    delivery: 'ഡെലിവറി',
    payment: 'പേയ്മെന്റ്',
    returns: 'റിട്ടേൺ',
  },
};
const EN = {
  ...SMALL_TALK,
  ...AUTO,
  intro: ['Sure! Here are the details 😊', 'Of course! Sharing the details now 👇', 'Here you go 😊'],
  hello: ['{{greeting}} {{name}}! 😊', 'Hi {{name}}! 👋', 'Hello {{name}} 😊'],
  want_order: 'Would you like to order *{{product}}*?',
  ordered:
    "Great choice 🎉 I've noted your order for *{{product}}*. Our team will confirm price, delivery and payment with you here shortly 🙏",
  which_one: 'I found a few products for that 😊 Which one do you mean?',
  unavailable: 'Sorry, that product is not available right now 🙏',
  b_order: '✅ Order now',
  b_more: '🛍️ More products',
  b_agent: '👤 Talk to agent',
  b_details: '📷 See details',
  b_view: '🛍️ View products',
  list_button: 'View products',
  choose: 'Choose',
  which: 'Which one?',
  more_rows: 'More products ▶',
  topics: {},
};
const L = (c) => (c._lang === 'ml' ? ML : EN);
const V = (c, key) => [].concat(L(c)[key] || EN[key]).join('\n---\n');
// a setting with an optional Malayalam version (e.g. welcome_text / welcome_text_ml)
const S = (ws, c, key) => (c._lang === 'ml' && ws.get(key + '_ml')) || ws.get(key);

module.exports = { L, V, S };
