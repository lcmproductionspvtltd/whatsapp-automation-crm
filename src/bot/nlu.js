// The bot's "understanding": finds which product a customer means (even with typos)
// and what they are asking about (price, size, delivery…), in English, Hinglish, Malayalam, Manglish,
// Hindi and Arabic.
// Fully offline — no AI service needed.
'use strict';
const { norm } = require('../core/util');
const languages = require('./languages');

// What customers ask, and the words they use for it. Order matters for display only.
const INTENTS = {
  price: {
    label: 'Price',
    product: true,
    words: [
      'fee',
      'fees',
      'consultation fee',
      'charge',

      'price',
      'prices',
      'cost',
      'rate',
      'rates',
      'how much',
      'kitna',
      'kitne',
      'kitni',
      'kitne ka',
      'kitne ki',
      'kya rate',
      'daam',
      'dam',
      'mrp',
      'charges',
      'charge',
      'rupees',
      'amount',
      'pricing',
      'kimat',
      'keemat',
      'price kya',
      'വില',
      'എത്രയാ',
      'എത്ര രൂപ',
      'എത്ര ആണ്',
      'റേറ്റ്',
      'വിലയെന്ത്',
      'വിലയെത്ര',
      'vila',
      'ethrayanu',
      'ethra aanu',
      'ethra roopa',
      'rate entha',
      'vila entha',
      'vilayenthu',
      'ethra roopa',
    ],
  },
  stock: {
    label: 'Availability',
    product: true,
    words: [
      'available',
      'availability',
      'in stock',
      'stock',
      'milega',
      'milegi',
      'mil jayega',
      'do you have',
      'have it',
      'still there',
      'sold out',
      'hai kya',
      'ഉണ്ടോ',
      'സ്റ്റോക്ക്',
      'കിട്ടുമോ',
      'ലഭ്യമാണോ',
      'ലഭിക്കുമോ',
      'undo',
      'stock undo',
      'kittumo',
      'kittuo',
      'kittum',
      'labhyamano',
    ],
  },
  size: {
    label: 'Size / measurements',
    product: true,
    words: [
      'size',
      'sizes',
      'measurement',
      'measurements',
      'length',
      'width',
      'height',
      'fit',
      'fitting',
      'dimension',
      'dimensions',
      'inch',
      'inches',
      'cm',
      'xl',
      'xxl',
      'weight',
      'kitna bada',
      'naap',
      'സൈസ്',
      'വലിപ്പം',
      'അളവ്',
      'നീളം',
      'valippam',
      'alavu',
      'neelam',
      'size entha',
    ],
  },
  colour: {
    label: 'Colours',
    product: true,
    words: [
      'colour',
      'color',
      'colours',
      'colors',
      'shade',
      'shades',
      'rang',
      'other colour',
      'other color',
      'which colours',
      'which colors',
      'നിറം',
      'നിറങ്ങൾ',
      'കളർ',
      'കളറുകൾ',
      'niram',
      'nirangal',
      'colour undo',
      'color undo',
    ],
  },
  material: {
    label: 'Material / quality',
    product: true,
    words: [
      'material',
      'fabric',
      'quality',
      'made of',
      'made from',
      'kapda',
      'original',
      'genuine',
      'durable',
      'മെറ്റീരിയൽ',
      'ക്വാളിറ്റി',
      'തുണി',
      'ഗുണനിലവാരം',
      'ഒറിജിനൽ',
      'thuni',
      'quality engane',
      'original ano',
    ],
  },
  discount: {
    label: 'Discount / offer',
    product: true,
    words: [
      'discount',
      'offer',
      'offers',
      'sale',
      'less',
      'kam',
      'best price',
      'final price',
      'last price',
      'deal',
      'coupon',
      'kuch kam',
      'thoda kam',
      'bargain',
      'കുറവ്',
      'കുറച്ച്',
      'ഡിസ്കൗണ്ട്',
      'ഓഫർ',
      'kuravu',
      'kurachu',
      'kurachu tharumo',
      'offer undo',
      'discount undo',
    ],
  },
  media: {
    label: 'Photos / details',
    product: true,
    words: [
      'photo',
      'photos',
      'pic',
      'pics',
      'picture',
      'pictures',
      'image',
      'images',
      'video',
      'videos',
      'show me',
      'dikhao',
      'dikha do',
      'details',
      'detail',
      'more info',
      'information',
      'tell me about',
      'catalogue of',
      'ഫോട്ടോ',
      'ചിത്രം',
      'വീഡിയോ',
      'കാണിക്കൂ',
      'കാണിക്കാമോ',
      'വിവരങ്ങൾ',
      'ഡീറ്റെയിൽസ്',
      'photo ayakku',
      'kanikku',
      'kanikkamo',
      'video ayakku',
      'details ayakku',
    ],
  },
  order: {
    label: 'Order / buy',
    product: true,
    words: [
      'appointment',
      'appointments',
      'appoinment',
      'apointment',
      'appt',
      'booking',
      'book a slot',
      'slot',
      'reserve',
      'reservation',
      'അപ്പോയിന്റ്മെന്റ്',
      'ബുക്കിംഗ്',
      'appointment venam',
      'book cheyyamo',
      'book cheyyanam',

      'order',
      'buy',
      'book',
      'purchase',
      'want to buy',
      'i want',
      'i will take',
      'lena hai',
      'chahiye',
      'confirm order',
      'place order',
      'kharidna',
      'ഓർഡർ',
      'വാങ്ങണം',
      'വാങ്ങാം',
      'വേണം',
      'ബുക്ക്',
      'venam',
      'vanganam',
      'vangam',
      'order cheyyanam',
      'book cheyyu',
    ],
  },
  delivery: {
    label: 'Delivery',
    words: [
      'delivery',
      'deliver',
      'shipping',
      'ship',
      'courier',
      'dispatch',
      'kab tak',
      'how many days',
      'when will i get',
      'reach',
      'pincode',
      'pin code',
      'kab milega',
      'delivery charge',
      'ഡെലിവറി',
      'എത്ര ദിവസം',
      'എപ്പോൾ കിട്ടും',
      'എപ്പോ കിട്ടും',
      'കൊറിയർ',
      'അയക്കുമോ',
      'eppo kittum',
      'eppol kittum',
      'ethra divasam',
      'ayakkumo',
      'delivery undo',
    ],
  },
  payment: {
    label: 'Payment',
    words: [
      'payment',
      'pay',
      'upi',
      'gpay',
      'google pay',
      'phonepe',
      'paytm',
      'card',
      'bank transfer',
      'cod',
      'cash on delivery',
      'emi',
      'qr code',
      'account number',
      'പേയ്മെന്റ്',
      'പണം',
      'ഗൂഗിൾ പേ',
      'യുപിഐ',
      'ക്യാഷ് ഓൺ ഡെലിവറി',
      'gpay undo',
      'cash on delivery undo',
      'payment engane',
    ],
  },
  returns: {
    label: 'Returns / warranty',
    words: [
      'return',
      'returns',
      'exchange',
      'refund',
      'replace',
      'replacement',
      'warranty',
      'guarantee',
      'damaged',
      'broken',
      'റിട്ടേൺ',
      'മാറ്റി തരുമോ',
      'എക്സ്ചേഞ്ച്',
      'വാറന്റി',
      'ഗ്യാരന്റി',
      'maatti tharumo',
      'mati tharumo',
      'return undo',
      'warranty undo',
    ],
  },
  location: {
    label: 'Address / location',
    words: [
      'where is',
      'where are',
      'located',
      'how to reach',
      'how do i reach',
      'route',
      'landmark',
      'parking',
      'clinic address',
      'evide aanu',
      'എവിടെയാണ്',

      'address',
      'location',
      'where are you',
      'shop address',
      'store address',
      'visit',
      'kaha',
      'kahan',
      'map',
      'directions',
      'where is your shop',
      'സ്ഥലം',
      'അഡ്രസ്',
      'വിലാസം',
      'എവിടെ',
      'ഷോപ്പ് എവിടെ',
      'evide',
      'evideya',
      'sthalam',
      'shop evide',
      'location ayakku',
    ],
  },
  hours: {
    label: 'Opening hours',
    words: [
      'timing',
      'timings',
      'open',
      'opening',
      'closing',
      'hours',
      'working hours',
      'kab khulta',
      'what time',
      'sunday',
      'holiday',
      'സമയം',
      'എപ്പോൾ തുറക്കും',
      'ഞായർ',
      'ഞായറാഴ്ച',
      'samayam',
      'eppo thurakkum',
      'eppol thurakkum',
      'sunday open ano',
    ],
  },
  greeting: {
    label: 'Greeting',
    chat: true,
    words: [
      'hi',
      'hello',
      'hey',
      'hii',
      'hiii',
      'hlo',
      'helo',
      'namaste',
      'namaskar',
      'good morning',
      'good afternoon',
      'good evening',
      'gm',
      'yo',
      'hey there',
      'salaam',
      'sat sri akal',
      'vanakkam',
      'നമസ്കാരം',
      'ഹായ്',
      'ഹലോ',
      'namaskaram',
    ],
  },
  thanks: {
    label: 'Thanks',
    chat: true,
    words: [
      'thanks',
      'thank you',
      'thank u',
      'thx',
      'ty',
      'tnx',
      'shukriya',
      'dhanyavad',
      'dhanyawad',
      'thanku',
      'thankyou',
      'നന്ദി',
      'താങ്ക്സ്',
      'വളരെ നന്ദി',
      'nanni',
      'valare nanni',
    ],
  },
  bye: {
    label: 'Goodbye',
    chat: true,
    words: [
      'bye',
      'goodbye',
      'see you',
      'ok bye',
      'tc',
      'take care',
      'good night',
      'gn',
      'alvida',
      'ബൈ',
      'പിന്നെ കാണാം',
      'pinne kanam',
    ],
  },
  howareyou: {
    label: 'How are you',
    chat: true,
    words: [
      'how are you',
      'how r u',
      'how are u',
      'kaise ho',
      'kaise hain',
      'kya haal',
      'whats up',
      'sup',
      'സുഖമാണോ',
      'സുഖമല്ലേ',
      'സുഖം',
      'sukhamano',
      'sugamano',
      'sukhamalle',
      'enthokke und',
    ],
  },
  bot: {
    label: 'Are you a bot?',
    chat: true,
    words: [
      'are you a bot',
      'are you bot',
      'is this a bot',
      'robot',
      'are you human',
      'real person',
      'automated',
      'are you real',
      'bot hai',
      'machine',
      'ബോട്ട് ആണോ',
      'മനുഷ്യൻ ആണോ',
      'bot ano',
      'manushyan ano',
      'aalano',
    ],
  },
  yes: {
    label: 'Yes',
    chat: true,
    exact: true,
    words: [
      'yes',
      'yeah',
      'yep',
      'yup',
      'haan',
      'han',
      'ha',
      'ji',
      'haan ji',
      'ji haan',
      'sure',
      'yes please',
      'pakka',
      'confirm',
      'book it',
      'yes order',
      'അതെ',
      'ഉവ്വ്',
      'ആം',
      'വേണം',
      'athe',
      'uvvu',
      'aam',
      'venam',
    ],
  },
  ok: {
    label: 'OK',
    chat: true,
    exact: true,
    words: [
      'ok',
      'okay',
      'k',
      'kk',
      'ok done',
      'done',
      'theek hai',
      'thik hai',
      'chalega',
      'fine',
      'alright',
      'cool',
      'great',
      'nice',
      'good',
      'hmm',
      'hm',
      'ശരി',
      'ഓക്കെ',
      'ഓക്കേ',
      'shari',
      'sheri',
      'seri',
    ],
  },
  no: {
    label: 'No',
    chat: true,
    exact: true,
    words: [
      'no',
      'nope',
      'nahi',
      'nahin',
      'not now',
      'na',
      'no thanks',
      'nhi',
      'ഇല്ല',
      'വേണ്ട',
      'illa',
      'venda',
      'vendaa',
    ],
  },
  urgent: {
    label: 'Urgent / emergency',
    chat: true, // acted on only by service businesses (clinics…)
    words: [
      'emergency',
      'urgent',
      'urgently',
      'severe pain',
      'unbearable pain',
      'accident',
      'i fell',
      'fell down',
      'cant move',
      'can t move',
      'cannot move',
      'bleeding',
      'unconscious',
      'chest pain',
      'not breathing',
      'അത്യാവശ്യം',
      'അപകടം',
      'വീണു',
      'urgent aanu',
      'apakadam',
      'veenu',
      'इमरजेंसी',
      'तुरंत',
      'बहुत दर्द',
      'गिर गया',
      'गिर गई',
      'दुर्घटना',
      'طوارئ',
      'عاجل',
      'حادث',
    ],
  },
  agent: {
    label: 'Talk to a person',
    words: [
      'talk to',
      'speak to',
      'speak with',
      'call back',
      'callback',
      'call me back',
      'talk with',

      'agent',
      'human',
      'person',
      'call me',
      'customer care',
      'support',
      'talk to someone',
      'representative',
      'manager',
      'owner',
      'baat karni hai',
      'call karo',
      'ആളെ',
      'വിളിക്കൂ',
      'വിളിക്കാമോ',
      'സംസാരിക്കണം',
      'കസ്റ്റമർ കെയർ',
      'vilikku',
      'vilikkamo',
      'samsarikkanam',
    ],
  },
};

// Hindi (Devanagari) and Arabic words live in languages.js
for (const [intent, words] of Object.entries(languages.WORDS))
  if (INTENTS[intent]) INTENTS[intent].words.push(...words);

// ---------- fuzzy word matching (handles small typos) ----------
function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i],
      best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}
const ML_RE = /[\u0D00-\u0D7F]/;
const AR_RE = /[\u0600-\u06FF]/;
const LATIN_RE = /^[a-z0-9]+$/;
const wordMatch = (w, k) =>
  w === k ||
  (LATIN_RE.test(k) && k.length >= 5 && w.length >= 4 && editDistance(w, k, 1) <= 1) ||
  // Arabic glues "the / and / with" to the front of a word (السعر, والسعر, بالسعر)
  (AR_RE.test(k) &&
    k.length >= 2 &&
    w.length - k.length <= 3 &&
    w.endsWith(k) &&
    /^(ال|وال|بال|فال|لل|و|ب|ف|ل)$/.test(w.slice(0, w.length - k.length))) ||
  (k.length >= 4 && w === k + 's') ||
  // Malayalam joins words together (വില + എത്ര = വിലയെത്ര), so a word can start with the keyword
  (ML_RE.test(k) && k.length >= 2 && w.startsWith(k)) ||
  (!ML_RE.test(k) &&
    k.length >= 4 &&
    /^(vila|ethra|kittu|venam|vanga|niram|evide|samaya|nanni|sukha|alavu|valipp)/.test(k) &&
    w.startsWith(k));

/** Does the (normalised) message contain this phrase? Single words allow 1 typo; phrases need each word in order. */
function contains(text, tokens, phrase) {
  const p = norm(phrase);
  if (!p) return false;
  if (` ${text} `.includes(` ${p} `)) return true;
  const pw = p.split(' ');
  if (pw.length === 1) return tokens.some((t) => wordMatch(t, pw[0]));
  // multi-word: every word present (fuzzy), in order
  let at = 0;
  for (const w of pw) {
    let found = -1;
    for (let i = at; i < tokens.length; i++)
      if (wordMatch(tokens[i], w)) {
        found = i;
        break;
      }
    if (found < 0) return false;
    at = found + 1;
  }
  return true;
}

// Words so general ("is there?", "will I get") that they only count when nothing more specific was asked
const WEAK = new Set([
  'എത്രയാ',
  'എത്ര ആണ്',
  'ethrayanu',
  'ethra aanu',
  'undo',
  'ഉണ്ടോ',
  'hai kya',
  'do you have',
  'have it',
  'kittum',
  'kittumo',
  'kittuo',
  'കിട്ടുമോ',
  'available',
  'milega',
  'milegi',
  'venam',
  'വേണം',
  'i want',
  'chahiye',
]);

function analyse(raw) {
  const text = norm(raw);
  const tokens = text ? text.split(' ') : [];
  const intents = [],
    weakOnly = new Set();
  for (const [name, def] of Object.entries(INTENTS)) {
    const hits = def.exact
      ? def.words.filter((w) => norm(w) === text)
      : def.words.filter((w) => {
          const n = norm(w);
          // short latin words (hi, ok, ty…) must be whole words, never fuzzy
          return n.length <= 3 && !ML_RE.test(n) ? ` ${text} `.includes(` ${n} `) : contains(text, tokens, w);
        });
    if (hits.length) {
      intents.push(name);
      if (hits.every((w) => WEAK.has(w))) weakOnly.add(name);
    }
  }
  // "gpay undo?" is about payment, not stock; "delivery eppo kittum" is about delivery
  if (intents.some((i) => !weakOnly.has(i) && !INTENTS[i].chat)) {
    for (const w of weakOnly) if (!INTENTS[w].chat || w === 'yes') intents.splice(intents.indexOf(w), 1);
  }
  // "hi, price?" is a question, not just a greeting
  const greeted = intents.includes('greeting');
  if (greeted && intents.some((i) => !INTENTS[i].chat)) intents.splice(intents.indexOf('greeting'), 1);
  return { text, tokens, intents, greeted };
}

/** Products the message refers to, best first. */
function findProducts(products, a) {
  if (!a.text) return [];
  const out = [];
  for (const p of products) {
    const keys = [p.name, p.sku, ...String(p.keywords || '').split(',')]
      .map((k) => String(k || '').trim())
      .filter(Boolean);
    let best = 0;
    for (const k of keys)
      if (contains(a.text, a.tokens, k)) best = Math.max(best, norm(k).length + (norm(k) === norm(p.name) ? 2 : 0));
    if (best) out.push({ p, s: best });
  }
  if (!out.length) return partialProducts(products, a);
  return out.sort((x, y) => y.s - x.s).map((x) => x.p);
}

// Part of a name: "knee pain" → Knee Pain Therapy; "pain therapy" → Back Pain Therapy + Knee Pain Therapy.
// Used only when no full name or keyword matched, and only when the message isn't really about something
// else (where are you, timings…) — so a common word alone ("pain", "home") never picks a product.
const NAME_STOP = new Set(
  'the and for with from our your new best special full basic premium pack set combo plus one two per day days hour hours session sessions package service services item items product products size small medium large'.split(
    ' ',
  ),
);
const nameWords = (name) =>
  norm(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !NAME_STOP.has(w) && !/^\d+$/.test(w));
function partialProducts(products, a) {
  if (!a.tokens.length || a.tokens.length > 12) return [];
  const otherTopic = (a.intents || []).some((i) => INTENTS[i] && !INTENTS[i].product && !INTENTS[i].chat);
  const freq = {};
  const words = products.map((p) => [...new Set(nameWords(p.name))]);
  for (const ws of words) for (const w of ws) freq[w] = (freq[w] || 0) + 1;
  const out = [];
  products.forEach((p, i) => {
    const hits = words[i].filter((w) => a.tokens.some((t) => wordMatch(t, w)));
    // two words of the name; or (when not about something else) one word only this product has,
    // or a one/two-word message naming a word several products share ("saree")
    const ok =
      hits.length >= 2 || (!otherTopic && hits.some((w) => w.length >= 4 && (freq[w] === 1 || a.tokens.length <= 2)));
    if (ok) out.push({ p, s: hits.length * 10 + hits.filter((w) => freq[w] === 1).length * 5 });
  });
  if (!out.length) return [];
  out.sort((x, y) => y.s - x.s);
  return out.filter((x) => x.s === out[0].s || x.s >= 20).map((x) => x.p);
}

/** Does a custom question (comma-separated words) match? */
const matchesWords = (a, words) =>
  String(words || '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
    .some((w) => contains(a.text, a.tokens, w));

// Pick one version at random. Versions are separated by a line containing only ---
function variant(text) {
  const parts = String(text || '')
    .split(/\n\s*-{3,}\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts[Math.floor(Math.random() * parts.length)] : '';
}

module.exports = { INTENTS, analyse, findProducts, matchesWords, contains, variant };
