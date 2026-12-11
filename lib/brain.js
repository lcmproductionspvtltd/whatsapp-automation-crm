// The bot's "understanding": finds which product a customer means (even with typos)
// and what they are asking about (price, size, delivery…), in English and Hinglish.
// Fully offline — no AI service needed.
'use strict';
const { norm } = require('./util');

// What customers ask, and the words they use for it. Order matters for display only.
const INTENTS = {
  price: { label: 'Price', product: true, words: ['price', 'prices', 'cost', 'rate', 'rates', 'how much', 'kitna', 'kitne', 'kitni', 'kitne ka', 'kitne ki', 'kya rate', 'daam', 'dam', 'mrp', 'charges', 'charge', 'rupees', 'amount', 'pricing', 'kimat', 'keemat', 'price kya'] },
  stock: { label: 'Availability', product: true, words: ['available', 'availability', 'in stock', 'stock', 'milega', 'milegi', 'mil jayega', 'do you have', 'have it', 'still there', 'sold out', 'hai kya'] },
  size: { label: 'Size / measurements', product: true, words: ['size', 'sizes', 'measurement', 'measurements', 'length', 'width', 'height', 'fit', 'fitting', 'dimension', 'dimensions', 'inch', 'inches', 'cm', 'xl', 'xxl', 'weight', 'kitna bada', 'naap'] },
  colour: { label: 'Colours', product: true, words: ['colour', 'color', 'colours', 'colors', 'shade', 'shades', 'rang', 'other colour', 'other color', 'which colours', 'which colors'] },
  material: { label: 'Material / quality', product: true, words: ['material', 'fabric', 'quality', 'made of', 'made from', 'kapda', 'original', 'genuine', 'durable'] },
  discount: { label: 'Discount / offer', product: true, words: ['discount', 'offer', 'offers', 'sale', 'less', 'kam', 'best price', 'final price', 'last price', 'deal', 'coupon', 'kuch kam', 'thoda kam', 'bargain'] },
  media: { label: 'Photos / details', product: true, words: ['photo', 'photos', 'pic', 'pics', 'picture', 'pictures', 'image', 'images', 'video', 'videos', 'show me', 'dikhao', 'dikha do', 'details', 'detail', 'more info', 'information', 'tell me about', 'catalogue of'] },
  order: { label: 'Order / buy', product: true, words: ['order', 'buy', 'book', 'purchase', 'want to buy', 'i want', 'i will take', 'lena hai', 'chahiye', 'confirm order', 'place order', 'kharidna'] },
  delivery: { label: 'Delivery', words: ['delivery', 'deliver', 'shipping', 'ship', 'courier', 'dispatch', 'kab tak', 'how many days', 'when will i get', 'reach', 'pincode', 'pin code', 'kab milega', 'delivery charge'] },
  payment: { label: 'Payment', words: ['payment', 'pay', 'upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'card', 'bank transfer', 'cod', 'cash on delivery', 'emi', 'qr code', 'account number'] },
  returns: { label: 'Returns / warranty', words: ['return', 'returns', 'exchange', 'refund', 'replace', 'replacement', 'warranty', 'guarantee', 'damaged', 'broken'] },
  location: { label: 'Address / location', words: ['address', 'location', 'where are you', 'shop address', 'store address', 'visit', 'kaha', 'kahan', 'map', 'directions', 'where is your shop'] },
  hours: { label: 'Opening hours', words: ['timing', 'timings', 'open', 'opening', 'closing', 'hours', 'working hours', 'kab khulta', 'what time', 'sunday', 'holiday'] },
  greeting: { label: 'Greeting', chat: true, words: ['hi', 'hello', 'hey', 'hii', 'hiii', 'hlo', 'helo', 'namaste', 'namaskar', 'good morning', 'good afternoon', 'good evening', 'gm', 'yo', 'hey there', 'salaam', 'sat sri akal', 'vanakkam'] },
  thanks: { label: 'Thanks', chat: true, words: ['thanks', 'thank you', 'thank u', 'thx', 'ty', 'tnx', 'shukriya', 'dhanyavad', 'dhanyawad', 'thanku', 'thankyou'] },
  bye: { label: 'Goodbye', chat: true, words: ['bye', 'goodbye', 'see you', 'ok bye', 'tc', 'take care', 'good night', 'gn', 'alvida'] },
  howareyou: { label: 'How are you', chat: true, words: ['how are you', 'how r u', 'how are u', 'kaise ho', 'kaise hain', 'kya haal', 'whats up', 'sup'] },
  bot: { label: 'Are you a bot?', chat: true, words: ['are you a bot', 'are you bot', 'is this a bot', 'robot', 'are you human', 'real person', 'automated', 'are you real', 'bot hai', 'machine'] },
  yes: { label: 'Yes', chat: true, exact: true, words: ['yes', 'yeah', 'yep', 'yup', 'haan', 'han', 'ha', 'ji', 'haan ji', 'ji haan', 'sure', 'yes please', 'pakka', 'confirm', 'book it', 'yes order'] },
  ok: { label: 'OK', chat: true, exact: true, words: ['ok', 'okay', 'k', 'kk', 'ok done', 'done', 'theek hai', 'thik hai', 'chalega', 'fine', 'alright', 'cool', 'great', 'nice', 'good', 'hmm', 'hm'] },
  no: { label: 'No', chat: true, exact: true, words: ['no', 'nope', 'nahi', 'nahin', 'not now', 'na', 'no thanks', 'nhi'] },
  agent: { label: 'Talk to a person', words: ['agent', 'human', 'person', 'call me', 'customer care', 'support', 'talk to someone', 'representative', 'manager', 'owner', 'baat karni hai', 'call karo'] },
};

// ---------- fuzzy word matching (handles small typos) ----------
function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i], best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}
const wordMatch = (w, k) => w === k || (k.length >= 5 && w.length >= 4 && editDistance(w, k, 1) <= 1) || (k.length >= 4 && w === k + 's');

/** Does the (normalised) message contain this phrase? Single words allow 1 typo; phrases need each word in order. */
function contains(text, tokens, phrase) {
  const p = norm(phrase);
  if (!p) return false;
  if ((` ${text} `).includes(` ${p} `)) return true;
  const pw = p.split(' ');
  if (pw.length === 1) return tokens.some((t) => wordMatch(t, pw[0]));
  // multi-word: every word present (fuzzy), in order
  let at = 0;
  for (const w of pw) {
    let found = -1;
    for (let i = at; i < tokens.length; i++) if (wordMatch(tokens[i], w)) { found = i; break; }
    if (found < 0) return false;
    at = found + 1;
  }
  return true;
}

function analyse(raw) {
  const text = norm(raw);
  const tokens = text ? text.split(' ') : [];
  const intents = [];
  for (const [name, def] of Object.entries(INTENTS)) {
    const hit = def.exact ? def.words.some((w) => norm(w) === text) : def.words.some((w) => {
      const n = norm(w);
      // short words (hi, ok, ty…) must be whole words, never fuzzy
      return n.length <= 3 ? (` ${text} `).includes(` ${n} `) : contains(text, tokens, w);
    });
    if (hit) intents.push(name);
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
    const keys = [p.name, p.sku, ...String(p.keywords || '').split(',')].map((k) => String(k || '').trim()).filter(Boolean);
    let best = 0;
    for (const k of keys) if (contains(a.text, a.tokens, k)) best = Math.max(best, norm(k).length + (norm(k) === norm(p.name) ? 2 : 0));
    if (best) out.push({ p, s: best });
  }
  return out.sort((x, y) => y.s - x.s).map((x) => x.p);
}

/** Does a custom question (comma-separated words) match? */
const matchesWords = (a, words) => String(words || '').split(',').map((w) => w.trim()).filter(Boolean).some((w) => contains(a.text, a.tokens, w));

// Pick one version at random. Versions are separated by a line containing only ---
function variant(text) {
  const parts = String(text || '').split(/\n\s*-{3,}\s*\n/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts[Math.floor(Math.random() * parts.length)] : '';
}

module.exports = { INTENTS, analyse, findProducts, matchesWords, contains, variant, editDistance };
