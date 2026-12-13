// Everything the bot says by itself, in English, Malayalam, Manglish, Hindi and Arabic.
// {{name}} {{business}} {{persona}} {{greeting}} {{product}} {{price}} {{topic}} are filled in when sending.
// Several versions of one reply are joined with a '---' line; one is picked at random.
'use strict';
const { pick } = require('./languages');
const { SVC } = require('./services');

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
  menu_empty: 'പ്രോഡക്റ്റ് ലിസ്റ്റ് അപ്ഡേറ്റ് ചെയ്യുകയാണ്. ഞങ്ങളുടെ ടീം ഉടൻ സഹായിക്കും 🙏',
  cart_received:
    'ഓർഡറിന് നന്ദി 🎉 ലഭിച്ചത്: *{{product}}*. ആകെ തുക, ഡെലിവറി, പേയ്മെന്റ് എന്നിവ ഞങ്ങളുടെ ടീം ഉടൻ ഇവിടെ സ്ഥിരീകരിക്കും 🙏',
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
  menu_empty: 'Our product list is being updated. A team member will help you shortly 🙏',
  cart_received:
    'Thank you for your order 🎉 We received: *{{product}}*. Our team will confirm the total, delivery and payment with you here shortly 🙏',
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
// Manglish: Malayalam written in English letters
const MG = {
  greeting: ['Namaskaram {{name}}! 😊 Enthu sahayam venam?', 'Hai {{name}}! 👋 Enthaanu nokkunnath?'],
  thanks: ['Santhosham {{name}}! 😊', 'Eppozhum swagatham 🙏 Vere enthenkilum venamenkil parayoo.'],
  bye: ['Shari {{name}}, nalla oru divasam aashamsikkunnu! 👋', 'Veendum kaanam 😊 Eppo venamenkilum message cheyyoo.'],
  howareyou: ['Sukhamaanu, chodichathinu nanni! 😊 Enthu sahayam venam?'],
  bot: [
    'Njan {{persona}}, {{business}}-nte virtual assistant aanu 🤖 Mikka chodyangalkkum udane marupadi tharaam — oru aalumaayi samsarikkanamenkil *agent* ennu type cheyyoo.',
  ],
  yes: ['👍 Shari! Vere enthenkilum sahayam veno?', 'Okay 😊 Vere enthenkilum venamenkil parayoo.'],
  no: ['Kuzhappamilla! 😊 Vere enthenkilum kaananamenkil parayoo.'],
  ask_which: ['Theerchayaayum! Ethu product-ine kurichaanu chodikkunnath? 😊'],
  check_later: ['Nalla chodyam! *{{product}}*-nte {{topic}} check cheythu udane marupadi tharaam 🙏'],
  check_later_general: ['Athu check cheythu udane marupadi tharaam 🙏'],
  price: ['*{{product}}*-nte vila {{price}} aanu 😊', '*{{product}}* — {{price}} maathram 😊'],
  stock: ['Undu, *{{product}}* stock-il undu ✅'],
  order_q: ['Order cheyyatte? 😊', 'Onnu book cheyyatte?'],
  intro: ['Theerchayaayum! Details ithaa 👇', 'Ithaa 😊'],
  menu_empty: 'Product list update cheyyukayaanu. Njangalude team udane sahaayikkum 🙏',
  cart_received:
    'Order-inu nanni 🎉 Kittiyath: *{{product}}*. Total, delivery, payment ellaam njangalude team udane ivide confirm cheyyum 🙏',
  hello: ['Namaskaram {{name}}! 😊'],
  want_order: '*{{product}}* order cheyyano?',
  ordered:
    'Nalla choice 🎉 *{{product}}*-nu ulla order note cheythu. Vila, delivery, payment ellaam njangalude team udane ivide confirm cheyyum 🙏',
  which_one: 'Kurachu products kandu 😊 Ethaanu vendath?',
  unavailable: 'Kshamikkanam, aa product ippol available alla 🙏',
  b_order: '✅ Order cheyyam',
  b_more: '🛍️ Kooduthal',
  b_agent: '👤 Samsarikkam',
  b_details: '📷 Details',
  b_view: '🛍️ Products',
  list_button: 'Products',
  choose: 'Thiranjedukkoo',
  which: 'Ethaanu?',
  more_rows: 'Kooduthal ▶',
  topics: {
    price: 'vila',
    stock: 'stock',
    size: 'size',
    colour: 'colours',
    material: 'material',
    discount: 'offer',
    delivery: 'delivery',
    payment: 'payment',
    returns: 'return',
  },
};

const HI = {
  greeting: ['नमस्ते {{name}}! 😊 बताइए, आपको क्या चाहिए?', 'हाय {{name}}! 👋 आज आप क्या ढूँढ रहे हैं?'],
  thanks: ['आपका स्वागत है, {{name}}! 😊', 'खुशी हुई! 🙏 कुछ और चाहिए तो बताइए।'],
  bye: ['अलविदा {{name}}, आपका दिन शुभ हो! 👋', 'ध्यान रखिए! कभी भी मैसेज कीजिए 😊'],
  howareyou: ['मैं बढ़िया हूँ, पूछने के लिए धन्यवाद! 😊 बताइए, क्या मदद चाहिए?'],
  bot: [
    'मैं {{persona}} हूँ — {{business}} का वर्चुअल असिस्टेंट 🤖 ज़्यादातर सवालों के जवाब यहीं तुरंत मिल जाएँगे। किसी व्यक्ति से बात करनी हो तो *agent* लिखिए।',
  ],
  yes: ['👍 बढ़िया! और कुछ मदद चाहिए?', 'ठीक है 😊 कुछ और चाहिए तो बताइए।'],
  no: ['कोई बात नहीं! 😊 कुछ और देखना हो तो बताइए।'],
  ask_which: ['ज़रूर! आप किस प्रोडक्ट के बारे में पूछ रहे हैं? 😊'],
  check_later: ['अच्छा सवाल! *{{product}}* के {{topic}} के बारे में चेक करके अभी बताते हैं 🙏'],
  check_later_general: ['यह चेक करके जल्द ही बताते हैं 🙏'],
  price: ['*{{product}}* की कीमत {{price}} है 😊', '*{{product}}* — सिर्फ़ {{price}} 😊'],
  stock: ['हाँ, *{{product}}* स्टॉक में है ✅'],
  order_q: ['क्या आप ऑर्डर करना चाहेंगे? 😊', 'आपके लिए एक बुक कर दें?'],
  intro: ['ज़रूर! ये रहीं डिटेल्स 👇', 'ये लीजिए 😊'],
  menu_empty: 'प्रोडक्ट लिस्ट अपडेट हो रही है। हमारी टीम जल्द ही आपकी मदद करेगी 🙏',
  cart_received:
    'आपके ऑर्डर के लिए धन्यवाद 🎉 हमें मिला: *{{product}}*। कुल राशि, डिलीवरी और पेमेंट हमारी टीम जल्द ही यहीं कन्फ़र्म करेगी 🙏',
  hello: ['नमस्ते {{name}}! 😊'],
  want_order: 'क्या आप *{{product}}* ऑर्डर करना चाहेंगे?',
  ordered:
    'बढ़िया चुनाव 🎉 *{{product}}* का आपका ऑर्डर नोट कर लिया है। कीमत, डिलीवरी और पेमेंट हमारी टीम जल्द ही यहीं कन्फ़र्म करेगी 🙏',
  which_one: 'इसके लिए कुछ प्रोडक्ट मिले 😊 आप कौन-सा चाहते हैं?',
  unavailable: 'माफ़ कीजिए, यह प्रोडक्ट अभी उपलब्ध नहीं है 🙏',
  b_order: '✅ ऑर्डर करें',
  b_more: '🛍️ और प्रोडक्ट',
  b_agent: '👤 बात करें',
  b_details: '📷 डिटेल्स',
  b_view: '🛍️ प्रोडक्ट देखें',
  list_button: 'प्रोडक्ट देखें',
  choose: 'चुनें',
  which: 'कौन-सा?',
  more_rows: 'और प्रोडक्ट ▶',
  topics: {
    price: 'कीमत',
    stock: 'उपलब्धता',
    size: 'साइज़',
    colour: 'रंग',
    material: 'मटीरियल',
    discount: 'ऑफ़र',
    delivery: 'डिलीवरी',
    payment: 'पेमेंट',
    returns: 'रिटर्न',
  },
};

const AR = {
  greeting: ['مرحباً {{name}}! 😊 كيف يمكنني مساعدتك اليوم؟', 'أهلاً {{name}}! 👋 عن ماذا تبحث اليوم؟'],
  thanks: ['العفو يا {{name}}! 😊', 'بكل سرور! 🙏 أخبرني إذا احتجت أي شيء آخر.'],
  bye: ['مع السلامة يا {{name}}، نتمنى لك يوماً سعيداً! 👋', 'في أمان الله! راسلنا في أي وقت 😊'],
  howareyou: ['أنا بخير، شكراً لسؤالك! 😊 كيف يمكنني مساعدتك؟'],
  bot: [
    'أنا {{persona}}، المساعد الافتراضي لـ {{business}} 🤖 أستطيع الإجابة عن معظم الأسئلة فوراً — وإذا أردت التحدث مع شخص، اكتب *agent* وسيرد عليك فريقنا هنا.',
  ],
  yes: ['👍 رائع! هل يمكنني مساعدتك في شيء آخر؟', 'ممتاز 😊 أخبرني إذا احتجت أي شيء آخر.'],
  no: ['لا مشكلة! 😊 أخبرني إذا أردت رؤية أي شيء آخر.'],
  ask_which: ['بالتأكيد! عن أي منتج تسأل؟ 😊'],
  check_later: ['سؤال جيد! سأتحقق من {{topic}} لـ *{{product}}* وأرد عليك قريباً 🙏'],
  check_later_general: ['سأتحقق من ذلك وأرد عليك قريباً 🙏'],
  price: ['سعر *{{product}}* هو {{price}} 😊', '*{{product}}* — {{price}} فقط 😊'],
  stock: ['نعم، *{{product}}* متوفر ✅'],
  order_q: ['هل تود أن تطلبه؟ 😊', 'هل أحجز لك واحداً؟'],
  intro: ['بالتأكيد! إليك التفاصيل 👇', 'تفضل 😊'],
  menu_empty: 'قائمة المنتجات قيد التحديث. سيساعدك أحد أعضاء فريقنا قريباً 🙏',
  cart_received:
    'شكراً لطلبك 🎉 استلمنا: *{{product}}*. سيؤكد فريقنا المبلغ الإجمالي والتوصيل والدفع معك هنا قريباً 🙏',
  hello: ['مرحباً {{name}}! 😊'],
  want_order: 'هل تود طلب *{{product}}*؟',
  ordered: 'اختيار رائع 🎉 سجلت طلبك لـ *{{product}}*. سيؤكد فريقنا السعر والتوصيل والدفع معك هنا قريباً 🙏',
  which_one: 'وجدت عدة منتجات 😊 أيها تقصد؟',
  unavailable: 'عذراً، هذا المنتج غير متوفر حالياً 🙏',
  b_order: '✅ اطلب الآن',
  b_more: '🛍️ منتجات أخرى',
  b_agent: '👤 تحدث مع موظف',
  b_details: '📷 التفاصيل',
  b_view: '🛍️ عرض المنتجات',
  list_button: 'عرض المنتجات',
  choose: 'اختر',
  which: 'أيها؟',
  more_rows: 'المزيد ▶',
  topics: {
    price: 'السعر',
    stock: 'التوفر',
    size: 'المقاسات',
    colour: 'الألوان',
    material: 'الخامة',
    discount: 'العروض',
    delivery: 'التوصيل',
    payment: 'الدفع',
    returns: 'الإرجاع',
  },
};

// More Indian languages: the everyday replies; anything not here is sent in English
const MORE = {
  ta: {
    greeting: ['வணக்கம் {{name}}! 😊 உங்களுக்கு என்ன உதவி வேண்டும்?'],
    hello: ['வணக்கம் {{name}}! 😊'],
    thanks: ['மகிழ்ச்சி {{name}}! 😊 வேறு ஏதாவது வேண்டுமா?'],
    bye: ['நன்றி {{name}}, இனிய நாளாகட்டும்! 👋'],
    yes: ['👍 சரி! வேறு ஏதாவது உதவி வேண்டுமா?'],
    no: ['பரவாயில்லை! 😊 வேறு ஏதாவது பார்க்க வேண்டுமென்றால் சொல்லுங்கள்.'],
    price: ['*{{product}}* விலை {{price}} 😊'],
    stock: ['ஆமாம், *{{product}}* இருப்பில் உள்ளது ✅'],
    ask_which: ['நிச்சயமாக! எந்த பொருளைப் பற்றி கேட்கிறீர்கள்? 😊'],
    check_later_general: ['அதை சரிபார்த்து விரைவில் பதில் தருகிறோம் 🙏'],
    intro: ['இதோ விவரங்கள் 👇'],
    order_q: ['ஆர்டர் செய்யலாமா? 😊'],
    want_order: '*{{product}}* ஆர்டர் செய்ய வேண்டுமா?',
    ordered:
      'அருமையான தேர்வு 🎉 *{{product}}* ஆர்டரைக் குறித்துக்கொண்டோம். விலை, டெலிவரி, பணம் செலுத்துதல் பற்றி எங்கள் குழு விரைவில் இங்கே உறுதிப்படுத்தும் 🙏',
    unavailable: 'மன்னிக்கவும், அந்த பொருள் இப்போது கிடைக்கவில்லை 🙏',
    b_order: '✅ ஆர்டர் செய்',
    b_more: '🛍️ மேலும்',
    b_agent: '👤 பேசலாம்',
    b_view: '🛍️ பொருட்கள்',
  },
  te: {
    greeting: ['నమస్కారం {{name}}! 😊 మీకు ఏం సహాయం కావాలి?'],
    hello: ['నమస్కారం {{name}}! 😊'],
    thanks: ['సంతోషం {{name}}! 😊 ఇంకేమైనా కావాలా?'],
    bye: ['ధన్యవాదాలు {{name}}, శుభదినం! 👋'],
    yes: ['👍 సరే! ఇంకేమైనా సహాయం కావాలా?'],
    no: ['పర్వాలేదు! 😊 ఇంకేమైనా చూడాలంటే చెప్పండి.'],
    price: ['*{{product}}* ధర {{price}} 😊'],
    stock: ['అవును, *{{product}}* స్టాక్‌లో ఉంది ✅'],
    ask_which: ['తప్పకుండా! మీరు ఏ ప్రొడక్ట్ గురించి అడుగుతున్నారు? 😊'],
    check_later_general: ['అది చెక్ చేసి త్వరలో చెప్తాం 🙏'],
    intro: ['ఇదిగో వివరాలు 👇'],
    order_q: ['ఆర్డర్ చేయమంటారా? 😊'],
    want_order: '*{{product}}* ఆర్డర్ చేయాలా?',
    ordered:
      'మంచి ఎంపిక 🎉 *{{product}}* ఆర్డర్ నమోదు చేశాం. ధర, డెలివరీ, చెల్లింపు గురించి మా టీమ్ త్వరలో ఇక్కడ నిర్ధారిస్తుంది 🙏',
    unavailable: 'క్షమించండి, ఆ ప్రొడక్ట్ ఇప్పుడు అందుబాటులో లేదు 🙏',
    b_order: '✅ ఆర్డర్ చేయండి',
    b_more: '🛍️ మరిన్ని',
    b_agent: '👤 మాట్లాడండి',
    b_view: '🛍️ ప్రొడక్ట్స్',
  },
  kn: {
    greeting: ['ನಮಸ್ಕಾರ {{name}}! 😊 ನಿಮಗೆ ಏನು ಸಹಾಯ ಬೇಕು?'],
    hello: ['ನಮಸ್ಕಾರ {{name}}! 😊'],
    thanks: ['ಸಂತೋಷ {{name}}! 😊 ಬೇರೆ ಏನಾದರೂ ಬೇಕೇ?'],
    bye: ['ಧನ್ಯವಾದ {{name}}, ಶುಭ ದಿನ! 👋'],
    yes: ['👍 ಸರಿ! ಬೇರೆ ಏನಾದರೂ ಸಹಾಯ ಬೇಕೇ?'],
    no: ['ಪರವಾಗಿಲ್ಲ! 😊 ಬೇರೆ ಏನಾದರೂ ನೋಡಬೇಕಿದ್ದರೆ ಹೇಳಿ.'],
    price: ['*{{product}}* ಬೆಲೆ {{price}} 😊'],
    stock: ['ಹೌದು, *{{product}}* ಸ್ಟಾಕ್‌ನಲ್ಲಿದೆ ✅'],
    ask_which: ['ಖಂಡಿತ! ಯಾವ ಉತ್ಪನ್ನದ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದೀರಿ? 😊'],
    check_later_general: ['ಅದನ್ನು ಪರಿಶೀಲಿಸಿ ಶೀಘ್ರದಲ್ಲೇ ತಿಳಿಸುತ್ತೇವೆ 🙏'],
    intro: ['ಇಲ್ಲಿದೆ ವಿವರಗಳು 👇'],
    order_q: ['ಆರ್ಡರ್ ಮಾಡಲೇ? 😊'],
    want_order: '*{{product}}* ಆರ್ಡರ್ ಮಾಡಬೇಕೇ?',
    ordered:
      'ಉತ್ತಮ ಆಯ್ಕೆ 🎉 *{{product}}* ಆರ್ಡರ್ ದಾಖಲಿಸಿದ್ದೇವೆ. ಬೆಲೆ, ಡೆಲಿವರಿ, ಪಾವತಿ ಬಗ್ಗೆ ನಮ್ಮ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಇಲ್ಲಿ ಖಚಿತಪಡಿಸುತ್ತದೆ 🙏',
    unavailable: 'ಕ್ಷಮಿಸಿ, ಆ ಉತ್ಪನ್ನ ಈಗ ಲಭ್ಯವಿಲ್ಲ 🙏',
    b_order: '✅ ಆರ್ಡರ್ ಮಾಡಿ',
    b_more: '🛍️ ಇನ್ನಷ್ಟು',
    b_agent: '👤 ಮಾತನಾಡಿ',
    b_view: '🛍️ ಉತ್ಪನ್ನಗಳು',
  },
  bn: {
    greeting: ['নমস্কার {{name}}! 😊 কীভাবে সাহায্য করতে পারি?'],
    hello: ['নমস্কার {{name}}! 😊'],
    thanks: ['আপনাকে স্বাগতম {{name}}! 😊 আর কিছু লাগবে?'],
    bye: ['ধন্যবাদ {{name}}, দিনটি ভালো কাটুক! 👋'],
    yes: ['👍 ঠিক আছে! আর কোনো সাহায্য লাগবে?'],
    no: ['কোনো সমস্যা নেই! 😊 আর কিছু দেখতে চাইলে বলুন।'],
    price: ['*{{product}}*-এর দাম {{price}} 😊'],
    stock: ['হ্যাঁ, *{{product}}* স্টকে আছে ✅'],
    ask_which: ['অবশ্যই! কোন পণ্যের কথা জিজ্ঞাসা করছেন? 😊'],
    check_later_general: ['এটা দেখে শীঘ্রই জানাচ্ছি 🙏'],
    intro: ['এই নিন বিস্তারিত 👇'],
    order_q: ['অর্ডার করবেন? 😊'],
    want_order: '*{{product}}* অর্ডার করতে চান?',
    ordered:
      'দারুণ পছন্দ 🎉 *{{product}}*-এর অর্ডার নোট করেছি। দাম, ডেলিভারি ও পেমেন্ট আমাদের টিম শীঘ্রই এখানে নিশ্চিত করবে 🙏',
    unavailable: 'দুঃখিত, এই পণ্যটি এখন পাওয়া যাচ্ছে না 🙏',
    b_order: '✅ অর্ডার করুন',
    b_more: '🛍️ আরও পণ্য',
    b_agent: '👤 কথা বলুন',
    b_view: '🛍️ পণ্য দেখুন',
  },
  gu: {
    greeting: ['નમસ્તે {{name}}! 😊 હું તમારી શું મદદ કરી શકું?'],
    hello: ['નમસ્તે {{name}}! 😊'],
    thanks: ['આપનો આભાર {{name}}! 😊 બીજું કંઈ જોઈએ છે?'],
    bye: ['આભાર {{name}}, તમારો દિવસ શુભ રહે! 👋'],
    yes: ['👍 સારું! બીજી કોઈ મદદ જોઈએ છે?'],
    no: ['કોઈ વાંધો નહીં! 😊 બીજું કંઈ જોવું હોય તો કહો.'],
    price: ['*{{product}}*ની કિંમત {{price}} છે 😊'],
    stock: ['હા, *{{product}}* સ્ટોકમાં છે ✅'],
    ask_which: ['ચોક્કસ! તમે કઈ પ્રોડક્ટ વિશે પૂછો છો? 😊'],
    check_later_general: ['તે તપાસીને જલ્દી જણાવીએ છીએ 🙏'],
    intro: ['આ રહી વિગતો 👇'],
    order_q: ['ઓર્ડર કરું? 😊'],
    want_order: 'શું તમે *{{product}}* ઓર્ડર કરવા માંગો છો?',
    ordered:
      'સરસ પસંદગી 🎉 *{{product}}*નો ઓર્ડર નોંધી લીધો છે. કિંમત, ડિલિવરી અને ચુકવણી અમારી ટીમ જલ્દી અહીં કન્ફર્મ કરશે 🙏',
    unavailable: 'માફ કરશો, આ પ્રોડક્ટ હાલમાં ઉપલબ્ધ નથી 🙏',
    b_order: '✅ ઓર્ડર કરો',
    b_more: '🛍️ વધુ પ્રોડક્ટ',
    b_agent: '👤 વાત કરો',
    b_view: '🛍️ પ્રોડક્ટ જુઓ',
  },
  pa: {
    greeting: ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ {{name}}! 😊 ਮੈਂ ਤੁਹਾਡੀ ਕੀ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?'],
    hello: ['ਸਤ ਸ੍ਰੀ ਅਕਾਲ {{name}}! 😊'],
    thanks: ['ਤੁਹਾਡਾ ਸੁਆਗਤ ਹੈ {{name}}! 😊 ਹੋਰ ਕੁਝ ਚਾਹੀਦਾ ਹੈ?'],
    bye: ['ਧੰਨਵਾਦ {{name}}, ਤੁਹਾਡਾ ਦਿਨ ਵਧੀਆ ਰਹੇ! 👋'],
    yes: ['👍 ਠੀਕ ਹੈ! ਹੋਰ ਕੋਈ ਮਦਦ ਚਾਹੀਦੀ ਹੈ?'],
    no: ['ਕੋਈ ਗੱਲ ਨਹੀਂ! 😊 ਹੋਰ ਕੁਝ ਦੇਖਣਾ ਹੋਵੇ ਤਾਂ ਦੱਸੋ।'],
    price: ['*{{product}}* ਦੀ ਕੀਮਤ {{price}} ਹੈ 😊'],
    stock: ['ਹਾਂ, *{{product}}* ਸਟਾਕ ਵਿੱਚ ਹੈ ✅'],
    ask_which: ['ਜ਼ਰੂਰ! ਤੁਸੀਂ ਕਿਹੜੇ ਪ੍ਰੋਡਕਟ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ? 😊'],
    check_later_general: ['ਇਹ ਚੈੱਕ ਕਰਕੇ ਜਲਦੀ ਦੱਸਦੇ ਹਾਂ 🙏'],
    intro: ['ਇਹ ਰਹੀ ਜਾਣਕਾਰੀ 👇'],
    order_q: ['ਆਰਡਰ ਕਰਾਂ? 😊'],
    want_order: 'ਕੀ ਤੁਸੀਂ *{{product}}* ਆਰਡਰ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?',
    ordered:
      'ਵਧੀਆ ਚੋਣ 🎉 *{{product}}* ਦਾ ਆਰਡਰ ਨੋਟ ਕਰ ਲਿਆ ਹੈ। ਕੀਮਤ, ਡਿਲੀਵਰੀ ਅਤੇ ਭੁਗਤਾਨ ਸਾਡੀ ਟੀਮ ਜਲਦੀ ਇੱਥੇ ਪੱਕਾ ਕਰੇਗੀ 🙏',
    unavailable: 'ਮਾਫ਼ ਕਰਨਾ, ਇਹ ਪ੍ਰੋਡਕਟ ਹੁਣ ਉਪਲਬਧ ਨਹੀਂ ਹੈ 🙏',
    b_order: '✅ ਆਰਡਰ ਕਰੋ',
    b_more: '🛍️ ਹੋਰ ਪ੍ਰੋਡਕਟ',
    b_agent: '👤 ਗੱਲ ਕਰੋ',
    b_view: '🛍️ ਪ੍ਰੋਡਕਟ ਦੇਖੋ',
  },
};
const BANKS = { en: EN, ml: ML, mg: MG, hi: HI, ar: AR };
for (const [code, bank] of Object.entries(MORE)) BANKS[code] = { ...EN, ...bank, topics: {} };
// Service businesses (c._svc): "services / appointments" wording on top of the language's bank
const SVC_BANKS = {};
const BOTH_BANKS = {};
const L = (c) => {
  const base = BANKS[c._lang] || EN;
  if (c._both && !c._svc) {
    // products and services: the shop wording, plus the appointment texts it doesn't have
    const lang = c._lang || 'en';
    if (!BOTH_BANKS[lang]) {
      BOTH_BANKS[lang] = { ...L({ _lang: lang, _svc: true }), ...pickShop(base) };
      delete BOTH_BANKS[lang].list_section; // lists name their own sections (products / services)
    }
    return BOTH_BANKS[lang];
  }
  if (!c._svc) return base;
  const lang = c._lang || 'en';
  if (!SVC_BANKS[lang]) {
    // the language's own service wording first; then its own (shop) wording; English only where it has none
    const bank = { ...base };
    for (const [k, v] of Object.entries(SVC.en)) if (lang === 'en' || !(k in base) || base[k] === EN[k]) bank[k] = v;
    SVC_BANKS[lang] = Object.assign(bank, SVC[lang] || {});
  }
  return SVC_BANKS[lang];
};
// keys the shop wording really has (so appointment-only keys come from the service wording)
const pickShop = (base) => Object.fromEntries(Object.entries(base).filter(([k]) => k in EN));
const V = (c, key) => [].concat(L(c)[key] || EN[key]).join('\n---\n');
// A setting with a version per language (welcome_text, welcome_text_ml, welcome_text_hi …)
const S = (ws, c, key) => pick(c._lang || 'en', (l) => ws.text(l === 'en' ? key : `${key}_${l}`));

module.exports = { L, V, S };
