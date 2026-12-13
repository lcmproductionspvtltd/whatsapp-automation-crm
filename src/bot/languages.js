// Languages the bot can reply in, how it recognises them, and the words customers use in Hindi and Arabic.
//   en English · ml Malayalam (മലയാളം) · mg Manglish (Malayalam in English letters) · hi Hindi (हिन्दी) · ar Arabic (العربية)
// Settings: `languages` = languages the business replies in (comma list), `default_language`,
//           `reply_language` = 'auto' (match the customer) or a fixed language code.
'use strict';
const { norm } = require('../util');

const LANGS = {
  en: { name: 'English', native: 'English' },
  ml: { name: 'Malayalam', native: 'മലയാളം' },
  mg: { name: 'Manglish', native: 'Manglish' },
  hi: { name: 'Hindi', native: 'हिन्दी' },
  ar: { name: 'Arabic', native: 'العربية', rtl: true },
  ta: { name: 'Tamil', native: 'தமிழ்' },
  te: { name: 'Telugu', native: 'తెలుగు' },
  kn: { name: 'Kannada', native: 'ಕನ್ನಡ' },
  bn: { name: 'Bengali', native: 'বাংলা' },
  gu: { name: 'Gujarati', native: 'ગુજરાતી' },
  pa: { name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
};
const CODES = Object.keys(LANGS);

// When there is no text in a language, use the next one in its chain
const CHAIN = { en: ['en'], ml: ['ml', 'en'], mg: ['mg', 'en', 'ml'], hi: ['hi', 'en'], ar: ['ar', 'en'] };
for (const c of ['ta', 'te', 'kn', 'bn', 'gu', 'pa']) CHAIN[c] = [c, 'en'];

// Each of these languages has its own script, so one letter is enough to know it
const SCRIPT = {
  ml: /[\u0D00-\u0D7F]/,
  hi: /[\u0900-\u097F]/,
  ar: /[\u0600-\u06FF\u0750-\u077F]/,
  ta: /[\u0B80-\u0BFF]/,
  te: /[\u0C00-\u0C7F]/,
  kn: /[\u0C80-\u0CFF]/,
  bn: /[\u0980-\u09FF]/,
  gu: /[\u0A80-\u0AFF]/,
  pa: /[\u0A00-\u0A7F]/,
};

// Common words that give the language away when written in English letters
const MANGLISH = new Set(
  'enthu entha enthanu enthaanu ethra ethrayanu ethrayaa ethraya undo undu venam veno venda vendaa aanu ano aano alle allo kittum kittumo kittuo evide eppo eppol eppozha sugamano sukhamano sukhamaano chetta chettan chechi njan njaan ningal ningalude ningalkku ille illa illallo cheyyam cheyyamo cheyyamo tharumo tharamo onnu kure nalla mathi pinne vila niram kaanikku kanikku ayakku ayakkamo ayakkumo parayu parayoo paranju sheri shari nanni namaskaram kollam adipoli entho engane enganeya ethu ethaanu kittan vangan vaangan'.split(
    ' ',
  ),
);
const HINGLISH = new Set(
  'kya kyaa hai hain kitna kitne kitni chahiye bhai bhaiya haan haa nahi nahin kab kaise kaisa kaha kahan mujhe aap aapka milega milegi batao bataiye karo kijiye wala wali dikhao dikhaiye accha acha achha theek thik namaste dhanyavad shukriya kripya abhi kal'.split(
    ' ',
  ),
);

/** Which language is this message written in? null when it gives no clue ("ok", "👍", "123"). */
function detect(raw) {
  const s = String(raw || '');
  for (const code of Object.keys(SCRIPT)) if (SCRIPT[code].test(s)) return code;
  const words = norm(s).split(' ').filter(Boolean);
  if (!words.some((w) => /[a-z]/.test(w))) return null;
  let mg = 0,
    hi = 0;
  for (const w of words) {
    if (MANGLISH.has(w)) mg++;
    if (HINGLISH.has(w)) hi++;
  }
  if (mg || hi) return mg >= hi ? 'mg' : 'hi';
  return words.length <= 2 ? null : 'en'; // "ok", "hi there", "price?" could be anyone
}

function enabled(ws) {
  const list = ws.list('languages').filter((c) => LANGS[c]);
  return list.length ? list : ['en'];
}
function defaultLang(ws) {
  const list = enabled(ws);
  const d = ws.get('default_language');
  return list.includes(d) ? d : list[0];
}

/** Pick the reply language for this message. */
function choose(ws, c, raw, button) {
  const mode = ws.get('reply_language') || 'auto';
  if (LANGS[mode]) return mode; // always this language
  const list = enabled(ws);
  const keep = list.includes(c.lang) ? c.lang : defaultLang(ws);
  if (button || !raw) return keep;
  const d = detect(raw);
  if (!d) return keep;
  if (list.includes(d)) return d;
  if (d === 'mg' && list.includes('ml')) return 'ml'; // Manglish off → Malayalam script
  if (d === 'ml' && list.includes('mg')) return 'mg';
  if (d === 'hi' && SCRIPT.hi.test(String(raw)) === false && list.includes('en')) return 'en'; // Hinglish, Hindi off
  return defaultLang(ws);
}

/** First non-empty value along the language chain. get(code) returns the text for that language. */
function pick(lang, get) {
  for (const l of CHAIN[lang] || ['en']) {
    const v = get(l);
    if (v) return v;
  }
  for (const l of CODES) {
    const v = get(l);
    if (v) return v;
  }
  return '';
}

/** Text of a saved answer in this language (answers keep text, text_ml, text_mg, text_hi, text_ar). */
const answerText = (ans, lang) => pick(lang, (l) => (l === 'en' ? ans.text : ans['text_' + l]));
const hasContent = (a) =>
  Boolean(a && (a.voice || a.image || a.file || CODES.some((l) => (l === 'en' ? a.text : a['text_' + l]))));

// ---- Words customers use, in Hindi (Devanagari) and Arabic. Added to the intents in nlu.js ----
const WORDS = {
  price: [
    'पैसे',
    'पैसा',
    'फीस',
    'फ़ीस',
    'चार्ज',
    'शुल्क',
    'लगेंगे',
    'लगेगा',
    'कितने',
    'கட்டணம்',
    'ఫీజు',
    'ಶುಲ್ಕ',
    'ফি',
    'ફી',
    'ਫੀਸ',
    'விலை',
    'எவ்வளவு',
    'ధర',
    'ఎంత',
    'ಬೆಲೆ',
    'ಎಷ್ಟು',
    'দাম',
    'কত',
    'કિંમત',
    'કેટલા',
    'ਕੀਮਤ',
    'ਕਿੰਨੇ',
    'कीमत',
    'दाम',
    'कितने का',
    'कितने की',
    'कितना',
    'रेट',
    'प्राइस',
    'मूल्य',
    'سعر',
    'بكم',
    'كم سعر',
    'كم الثمن',
    'ثمن',
    'قيمه',
    'تكلفه',
  ],
  stock: [
    'இருக்கா',
    'கிடைக்குமா',
    'ఉందా',
    'దొరుకుతుందా',
    'ಇದೆಯಾ',
    'ಸಿಗುತ್ತಾ',
    'আছে',
    'પાસે છે',
    'મળશે',
    'ਮਿਲੇਗਾ',
    'उपलब्ध',
    'स्टॉक',
    'मिलेगा',
    'मिलेगी',
    'है क्या',
    'मौजूद',
    'متوفر',
    'موجود',
    'متاح',
    'عندكم',
    'يوجد',
  ],
  size: ['साइज़', 'साइज', 'नाप', 'माप', 'مقاس', 'مقاسات', 'حجم', 'قياس'],
  colour: ['रंग', 'कलर', 'لون', 'الوان'],
  material: ['कपड़ा', 'मटीरियल', 'फैब्रिक', 'خامه', 'قماش', 'ماده'],
  discount: ['छूट', 'डिस्काउंट', 'ऑफ़र', 'ऑफर', 'सेल', 'خصم', 'تخفيض', 'عرض', 'عروض', 'تخفيضات'],
  media: ['फोटो', 'फ़ोटो', 'तस्वीर', 'वीडियो', 'दिखाओ', 'दिखाइए', 'صوره', 'صور', 'فيديو', 'ارني'],
  order: [
    'अपॉइंटमेंट',
    'अपोइंटमेंट',
    'बुकिंग',
    'बुक करना',
    'बुक',
    'حجز',
    'موعد',
    'احجز',
    'அப்பாயின்ட்மென்ட்',
    'அப்பாயிண்ட்மெண்ட்',
    'புக்',
    'అపాయింట్‌మెంట్',
    'బుక్',
    'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್',
    'ಬುಕ್',
    'অ্যাপয়েন্টমেন্ট',
    'বুক',
    'એપોઇન્ટમેન્ટ',
    'બુક',
    'ਅਪੌਇੰਟਮੈਂਟ',
    'ਬੁੱਕ',
    'ஆர்டர்',
    'ఆర్డర్',
    'ಆರ್ಡರ್',
    'অর্ডার',
    'ઓર્ડર',
    'ਆਰਡਰ',
    'ऑर्डर',
    'खरीदना',
    'लेना है',
    'बुक करो',
    'اطلب',
    'طلب',
    'اريد',
    'شراء',
    'اشتري',
    'احجز',
  ],
  delivery: [
    'டெலிவரி',
    'డెలివరీ',
    'ಡೆಲಿವರಿ',
    'ডেলিভারি',
    'ડિલિવરી',
    'ਡਿਲੀਵਰੀ',
    'डिलीवरी',
    'कब तक',
    'कब मिलेगा',
    'शिपिंग',
    'पहुंचेगा',
    'पहुँचेगा',
    'توصيل',
    'شحن',
    'متى يصل',
    'يوصل',
  ],
  payment: [
    'பணம்',
    'பேமெண்ட்',
    'చెల్లింపు',
    'ಪಾವತಿ',
    'পেমেন্ট',
    'ચુકવણી',
    'ਭੁਗਤਾਨ',
    'पेमेंट',
    'भुगतान',
    'कैश ऑन डिलीवरी',
    'यूपीआई',
    'دفع',
    'الدفع عند الاستلام',
    'تحويل',
    'بطاقه',
    'كاش',
  ],
  returns: ['रिटर्न', 'वापस', 'वापसी', 'बदलना', 'एक्सचेंज', 'ارجاع', 'استرجاع', 'استبدال', 'تبديل'],
  location: ['पता', 'कहाँ', 'कहां', 'दुकान', 'लोकेशन', 'عنوان', 'وين', 'اين', 'موقع', 'المحل'],
  hours: ['समय', 'कब खुलता', 'टाइमिंग', 'खुला', 'ساعات', 'الدوام', 'متى تفتحون', 'مفتوح', 'اوقات', 'مواعيد'],
  greeting: [
    'வணக்கம்',
    'నమస్కారం',
    'ನಮಸ್ಕಾರ',
    'নমস্কার',
    'નમસ્તે',
    'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
    'नमस्ते',
    'नमस्कार',
    'हेलो',
    'हाय',
    'राम राम',
    'مرحبا',
    'السلام عليكم',
    'اهلا',
    'هلا',
    'صباح الخير',
    'مساء الخير',
  ],
  thanks: [
    'நன்றி',
    'ధన్యవాదాలు',
    'ಧನ್ಯವಾದ',
    'ধন্যবাদ',
    'આભાર',
    'ਧੰਨਵਾਦ',
    'धन्यवाद',
    'शुक्रिया',
    'थैंक्स',
    'थैंक यू',
    'شكرا',
    'مشكور',
    'يعطيك العافيه',
  ],
  bye: ['अलविदा', 'बाय', 'फिर मिलेंगे', 'مع السلامه', 'باي', 'وداعا'],
  howareyou: ['कैसे हो', 'कैसे हैं', 'क्या हाल है', 'كيف حالك', 'كيفك', 'شلونك'],
  bot: ['बॉट', 'रोबोट', 'क्या आप इंसान', 'मशीन', 'روبوت', 'بوت', 'هل انت انسان'],
  yes: [
    'ஆமா',
    'சரி',
    'అవును',
    'ಹೌದು',
    'হ্যাঁ',
    'હા',
    'ਹਾਂ',
    'हाँ',
    'हां',
    'जी हाँ',
    'जी',
    'ज़रूर',
    'बिल्कुल',
    'نعم',
    'ايوه',
    'اكيد',
    'تمام',
  ],
  ok: ['ठीक है', 'ओके', 'अच्छा', 'حسنا', 'اوكي', 'ماشي', 'طيب'],
  no: ['இல்லை', 'వద్దు', 'ಬೇಡ', 'না', 'ના', 'ਨਹੀਂ', 'नहीं', 'नही', 'रहने दो', 'لا', 'لا شكرا', 'مو الحين'],
  agent: [
    'एजेंट',
    'इंसान',
    'व्यक्ति से बात',
    'कॉल करो',
    'बात करनी है',
    'موظف',
    'خدمه العملاء',
    'اكلم شخص',
    'اتصل بي',
    'مدير',
  ],
};

// ---- Default texts for the settings that have a version per language ----
const TEXT_DEFAULTS = {
  welcome_text: {
    ta: 'வணக்கம் {{name}}! 👋 *{{business}}*-க்கு வரவேற்கிறோம்.\nஎந்த பொருளைப் பற்றியும் கேளுங்கள் — விலை, அளவு, டெலிவரி — அல்லது கீழே *Products* தட்டவும் 😊',
    te: 'నమస్కారం {{name}}! 👋 *{{business}}*కి స్వాగతం.\nఏ ప్రొడక్ట్ గురించైనా అడగండి — ధర, సైజ్, డెలివరీ — లేదా కింద *Products* నొక్కండి 😊',
    kn: 'ನಮಸ್ಕಾರ {{name}}! 👋 *{{business}}*ಗೆ ಸ್ವಾಗತ.\nಯಾವುದೇ ಉತ್ಪನ್ನದ ಬಗ್ಗೆ ಕೇಳಿ — ಬೆಲೆ, ಗಾತ್ರ, ಡೆಲಿವರಿ — ಅಥವಾ ಕೆಳಗೆ *Products* ಒತ್ತಿ 😊',
    bn: 'নমস্কার {{name}}! 👋 *{{business}}*-এ স্বাগতম।\nযেকোনো পণ্য সম্পর্কে জিজ্ঞাসা করুন — দাম, সাইজ, ডেলিভারি — অথবা নিচে *Products* চাপুন 😊',
    gu: 'નમસ્તે {{name}}! 👋 *{{business}}*માં આપનું સ્વાગત છે.\nકોઈપણ પ્રોડક્ટ વિશે પૂછો — કિંમત, સાઇઝ, ડિલિવરી — અથવા નીચે *Products* દબાવો 😊',
    pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ {{name}}! 👋 *{{business}}* ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ।\nਕਿਸੇ ਵੀ ਪ੍ਰੋਡਕਟ ਬਾਰੇ ਪੁੱਛੋ — ਕੀਮਤ, ਸਾਈਜ਼, ਡਿਲੀਵਰੀ — ਜਾਂ ਹੇਠਾਂ *Products* ਦਬਾਓ 😊',
    mg: 'Namaskaram {{name}}! 👋 *{{business}}*-ilekku swagatham.\nEthu product-ine kurichum chodikkaam — vila, size, delivery — allenkil thaazhe *Products* tap cheyyoo 😊',
    hi: 'नमस्ते {{name}}! 👋 *{{business}}* में आपका स्वागत है।\nकिसी भी प्रोडक्ट के बारे में पूछिए — कीमत, साइज़, डिलीवरी — या नीचे *प्रोडक्ट देखें* पर टैप कीजिए 😊',
    ar: 'مرحباً {{name}}! 👋 أهلاً بك في *{{business}}*.\nاسألني عن أي منتج — السعر، المقاسات، التوصيل — أو اضغط على *عرض المنتجات* بالأسفل 😊',
  },
  fallback_text: {
    ta: 'மன்னிக்கவும், புரியவில்லை 🙈\nபொருளின் பெயரை எழுதுங்கள், அல்லது விலை / டெலிவரி பற்றி கேளுங்கள்.',
    te: 'క్షమించండి, అర్థం కాలేదు 🙈\nప్రొడక్ట్ పేరు రాయండి, లేదా ధర / డెలివరీ గురించి అడగండి.',
    kn: 'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ 🙈\nಉತ್ಪನ್ನದ ಹೆಸರು ಬರೆಯಿರಿ, ಅಥವಾ ಬೆಲೆ / ಡೆಲಿವರಿ ಬಗ್ಗೆ ಕೇಳಿ.',
    bn: 'দুঃখিত, বুঝতে পারিনি 🙈\nপণ্যের নাম লিখুন, অথবা দাম / ডেলিভারি সম্পর্কে জিজ্ঞাসা করুন।',
    gu: 'માફ કરશો, સમજાયું નહીં 🙈\nપ્રોડક્ટનું નામ લખો, અથવા કિંમત / ડિલિવરી વિશે પૂછો.',
    pa: 'ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ 🙈\nਪ੍ਰੋਡਕਟ ਦਾ ਨਾਮ ਲਿਖੋ, ਜਾਂ ਕੀਮਤ / ਡਿਲੀਵਰੀ ਬਾਰੇ ਪੁੱਛੋ।',
    mg: 'Kshamikkanam, manassilaayilla 🙈\nOru product-nte peru type cheyyoo, allenkil vila / delivery chodikkoo.',
    hi: 'माफ़ कीजिए, बात समझ नहीं आई 🙈\nप्रोडक्ट का नाम लिखिए, कीमत या डिलीवरी के बारे में पूछिए, या नीचे टैप कीजिए।',
    ar: 'عذراً، لم أفهم ذلك تماماً 🙈\nاكتب اسم المنتج، أو اسأل عن السعر أو التوصيل، أو اضغط بالأسفل.',
  },
  handoff_text: {
    ta: 'நன்றி! எங்கள் குழுவில் ஒருவர் விரைவில் இங்கே பதில் அளிப்பார் 🙏',
    te: 'ధన్యవాదాలు! మా టీమ్‌లో ఒకరు త్వరలో ఇక్కడ జవాబిస్తారు 🙏',
    kn: 'ಧನ್ಯವಾದ! ನಮ್ಮ ತಂಡದ ಒಬ್ಬರು ಶೀಘ್ರದಲ್ಲೇ ಇಲ್ಲಿ ಉತ್ತರಿಸುತ್ತಾರೆ 🙏',
    bn: 'ধন্যবাদ! আমাদের টিমের একজন শীঘ্রই এখানে উত্তর দেবেন 🙏',
    gu: 'આભાર! અમારી ટીમમાંથી કોઈ ટૂંક સમયમાં અહીં જવાબ આપશે 🙏',
    pa: 'ਧੰਨਵਾਦ! ਸਾਡੀ ਟੀਮ ਵਿੱਚੋਂ ਕੋਈ ਜਲਦੀ ਇੱਥੇ ਜਵਾਬ ਦੇਵੇਗਾ 🙏',
    mg: 'Nanni! Njangalude team-ile oraal udane ivide marupadi tharum 🙏',
    hi: 'धन्यवाद! हमारी टीम का कोई सदस्य जल्द ही यहीं जवाब देगा 🙏',
    ar: 'شكراً لك! سيرد عليك أحد أعضاء فريقنا هنا قريباً 🙏',
  },
  menu_header: {
    mg: 'Njangalude products',
    hi: 'हमारे प्रोडक्ट',
    ar: 'منتجاتنا',
    ta: 'எங்கள் பொருட்கள்',
    te: 'మా ప్రొడక్ట్స్',
    kn: 'ನಮ್ಮ ಉತ್ಪನ್ನಗಳು',
    bn: 'আমাদের পণ্য',
    gu: 'અમારી પ્રોડક્ટ્સ',
    pa: 'ਸਾਡੇ ਪ੍ਰੋਡਕਟ',
  },
  menu_body: {
    ta: 'ஒரு பொருளைத் தேர்ந்தெடுங்கள் — புகைப்படம், விவரங்கள், குரல் செய்தி கிடைக்கும்.',
    te: 'ఒక ప్రొడక్ట్ ఎంచుకోండి — ఫోటో, వివరాలు, వాయిస్ నోట్ వస్తాయి.',
    kn: 'ಒಂದು ಉತ್ಪನ್ನ ಆಯ್ಕೆಮಾಡಿ — ಫೋಟೋ, ವಿವರಗಳು, ವಾಯ್ಸ್ ನೋಟ್ ಸಿಗುತ್ತದೆ.',
    bn: 'একটি পণ্য বেছে নিন — ছবি, বিস্তারিত ও ভয়েস নোট পাবেন।',
    gu: 'એક પ્રોડક્ટ પસંદ કરો — ફોટો, વિગતો અને વૉઇસ નોટ મળશે.',
    pa: 'ਇੱਕ ਪ੍ਰੋਡਕਟ ਚੁਣੋ — ਫੋਟੋ, ਜਾਣਕਾਰੀ ਅਤੇ ਵੌਇਸ ਨੋਟ ਮਿਲੇਗਾ।',
    mg: 'Oru product thiranjedukkoo — photo, details, voice note ellaam kittum.',
    hi: 'कोई प्रोडक्ट चुनिए — फ़ोटो, डिटेल्स और वॉइस नोट मिलेंगे।',
    ar: 'اختر منتجاً لتحصل على التفاصيل الكاملة والصور ورسالة صوتية.',
  },
  optout_text: {
    mg: 'Ningale unsubscribe cheythu. Ini automatic messages varilla. Veendum thudangaan START ennu ayakkoo.',
    hi: 'आपको अनसब्सक्राइब कर दिया गया है, अब ऑटोमैटिक मैसेज नहीं आएँगे। दोबारा शुरू करने के लिए START भेजिए।',
    ar: 'تم إلغاء اشتراكك ولن تصلك رسائل تلقائية. أرسل START في أي وقت للعودة.',
  },
  optin_text: {
    ml: 'വീണ്ടും സ്വാഗതം! ഇനി മറുപടികൾ ലഭിക്കും. പ്രോഡക്റ്റുകൾ കാണാൻ *menu* എന്ന് ടൈപ്പ് ചെയ്യൂ.',
    mg: 'Thirike swagatham! Ini marupadikal kittum. Products kaanaan *menu* ennu type cheyyoo.',
    hi: 'फिर से स्वागत है! अब आपको जवाब मिलेंगे। प्रोडक्ट देखने के लिए *menu* लिखिए।',
    ar: 'أهلاً بعودتك! ستصلك الردود مجدداً. اكتب *menu* لعرض المنتجات.',
  },
};

module.exports = { detect, enabled, defaultLang, choose, pick, answerText, hasContent, WORDS, TEXT_DEFAULTS };
