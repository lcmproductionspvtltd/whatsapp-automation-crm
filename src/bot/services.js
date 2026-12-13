// "Services & appointments" businesses (clinics, physiotherapy, salons, spas, coaching, repairs…):
// the bot talks about services, fees and appointments instead of products, prices and orders,
// and a "book" request becomes a short appointment request (which service → which day/time).
'use strict';

// Reply wording that replaces the shop wording (per language; anything missing uses the shop bank)
const SVC = {
  en: {
    appt_ok:
      '✅ Your appointment is confirmed, {{name}}:\n📅 *{{product}}* — *{{when}}*\nSee you then! Reply here if you need to change it.',
    appt_cancel:
      '❌ Your appointment for *{{product}}* on *{{when}}* has been cancelled. Reply here if you would like a new time 🙏',
    appt_moved:
      "🔁 Your appointment has been moved:\n📅 *{{product}}* — *{{when}}*\nReply here if this time doesn't suit you.",
    book_confirmed:
      "You're booked, {{name}} ✅\n📅 *{{product}}* — *{{when}}*\nSee you then! Reply here if you need to change it.",
    book_pick: 'Here are the free times{{day}} — tap one, or type another day and time 📅',
    book_closed_day: "We're closed on {{day}} 🙏 Our hours: {{hours}}.",
    book_closed_time: 'That time is outside our hours ({{hours}}) 🙏',
    book_full: '*{{when}}* is already booked 🙏',
    book_past: 'That time has already passed 🙂',
    book_none:
      "Sorry, there are no free slots in the next 2 weeks 🙏 I've asked our team to contact you to find a time.",
    b_times: 'Free times',
    ask_which: ['Sure! Which treatment or service are you asking about? 😊'],
    which_one: 'I found a few services for that 😊 Which one do you mean?',
    unavailable: 'Sorry, that service is not available right now 🙏',
    b_order: '📅 Book now',
    b_more: '📋 Other services',
    b_view: '📋 Our services',
    b_details: '📋 Details',
    list_button: 'View services',
    list_section: 'Services',
    more_rows: 'More services ▶',
    order_q: ['Would you like to book an appointment? 😊', 'Shall I book a slot for you?'],
    want_order: 'Would you like to book *{{product}}*?',
    menu_empty: 'Our service list is being updated. A team member will help you shortly 🙏',
    book_which: 'Sure! Which service would you like to book? 📅',
    book_when: 'Great 😊 What day and time would suit you for *{{product}}*? (for example: tomorrow 6 pm)',
    book_done:
      'Thank you, {{name}} 🙏 Your appointment request is noted:\n📅 *{{product}}* — *{{when}}*\nOur team will confirm your slot here shortly.',
    book_cancel: "No problem — I haven't booked anything. Message us whenever you're ready 😊",
    urgent:
      "I'm sorry you're going through this 🙏 I've alerted our team to contact you right away.\nIf this is a medical emergency, please call *{{emergency}}* or go to the nearest hospital.",
  },
  ml: {
    appt_ok:
      '✅ നിങ്ങളുടെ അപ്പോയിന്റ്മെന്റ് ഉറപ്പായി, {{name}}:\n📅 *{{product}}* — *{{when}}*\nഅപ്പോൾ കാണാം! മാറ്റണമെങ്കിൽ ഇവിടെ മറുപടി അയക്കൂ.',
    appt_cancel:
      '❌ *{{when}}*-ലെ *{{product}}* അപ്പോയിന്റ്മെന്റ് റദ്ദാക്കി. പുതിയ സമയം വേണമെങ്കിൽ ഇവിടെ മറുപടി അയക്കൂ 🙏',
    appt_moved:
      '🔁 നിങ്ങളുടെ അപ്പോയിന്റ്മെന്റ് മാറ്റി:\n📅 *{{product}}* — *{{when}}*\nഈ സമയം സൗകര്യമല്ലെങ്കിൽ ഇവിടെ മറുപടി അയക്കൂ.',
    book_confirmed:
      'ബുക്കിംഗ് ഉറപ്പായി, {{name}} ✅\n📅 *{{product}}* — *{{when}}*\nഅപ്പോൾ കാണാം! മാറ്റണമെങ്കിൽ ഇവിടെ മറുപടി അയക്കൂ.',
    book_pick: 'ഒഴിവുള്ള സമയങ്ങൾ{{day}} — ഒന്ന് തിരഞ്ഞെടുക്കൂ, അല്ലെങ്കിൽ മറ്റൊരു ദിവസവും സമയവും ടൈപ്പ് ചെയ്യൂ 📅',
    book_closed_day: '{{day}} ഞങ്ങൾ അവധിയാണ് 🙏 സമയം: {{hours}}.',
    book_closed_time: 'ആ സമയം ഞങ്ങളുടെ പ്രവർത്തന സമയത്തിന് പുറത്താണ് ({{hours}}) 🙏',
    book_full: '*{{when}}* ഇതിനകം ബുക്ക് ചെയ്തിട്ടുണ്ട് 🙏',
    book_past: 'ആ സമയം കഴിഞ്ഞുപോയി 🙂',
    book_none: 'ക്ഷമിക്കണം, അടുത്ത 2 ആഴ്ചയിൽ ഒഴിവില്ല 🙏 സമയം കണ്ടെത്താൻ ഞങ്ങളുടെ ടീം ബന്ധപ്പെടും.',
    b_times: 'ഒഴിവുള്ള സമയം',
    ask_which: ['തീർച്ചയായും! ഏത് ചികിത്സ / സേവനത്തെക്കുറിച്ചാണ് ചോദിക്കുന്നത്? 😊'],
    which_one: 'ഇതിന് കുറച്ച് സേവനങ്ങൾ ഉണ്ട് 😊 ഏതാണ് ഉദ്ദേശിച്ചത്?',
    unavailable: 'ക്ഷമിക്കണം, ഈ സേവനം ഇപ്പോൾ ലഭ്യമല്ല 🙏',
    b_order: '📅 ബുക്ക് ചെയ്യാം',
    b_more: '📋 മറ്റ് സേവനങ്ങൾ',
    b_view: '📋 സേവനങ്ങൾ',
    b_details: '📋 വിവരങ്ങൾ',
    list_button: 'സേവനങ്ങൾ കാണുക',
    list_section: 'സേവനങ്ങൾ',
    more_rows: 'കൂടുതൽ സേവനങ്ങൾ ▶',
    order_q: ['അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്യട്ടെ? 😊'],
    want_order: '*{{product}}* ബുക്ക് ചെയ്യണോ?',
    menu_empty: 'സേവനങ്ങളുടെ ലിസ്റ്റ് അപ്ഡേറ്റ് ചെയ്യുകയാണ്. ഞങ്ങളുടെ ടീം ഉടൻ സഹായിക്കും 🙏',
    book_which: 'തീർച്ചയായും! ഏത് സേവനമാണ് ബുക്ക് ചെയ്യേണ്ടത്? 📅',
    book_when: 'നല്ലത് 😊 *{{product}}*-ന് ഏത് ദിവസവും സമയവുമാണ് സൗകര്യം? (ഉദാ: നാളെ വൈകിട്ട് 6 മണി)',
    book_done:
      'നന്ദി {{name}} 🙏 നിങ്ങളുടെ അപ്പോയിന്റ്മെന്റ് അഭ്യർത്ഥന രേഖപ്പെടുത്തി:\n📅 *{{product}}* — *{{when}}*\nസമയം ഞങ്ങളുടെ ടീം ഉടൻ ഇവിടെ സ്ഥിരീകരിക്കും.',
    book_cancel: 'ശരി — ഒന്നും ബുക്ക് ചെയ്തിട്ടില്ല. തയ്യാറാകുമ്പോൾ മെസ്സേജ് ചെയ്യൂ 😊',
    urgent:
      'ഇത് കേട്ടതിൽ വിഷമമുണ്ട് 🙏 ഉടൻ ബന്ധപ്പെടാൻ ഞങ്ങളുടെ ടീമിനെ അറിയിച്ചിട്ടുണ്ട്.\nഅടിയന്തര സാഹചര്യമാണെങ്കിൽ ദയവായി *{{emergency}}*-ൽ വിളിക്കുക അല്ലെങ്കിൽ അടുത്തുള്ള ആശുപത്രിയിൽ പോകുക.',
  },
  mg: {
    appt_ok:
      '✅ Ningalude appointment urappaayi, {{name}}:\n📅 *{{product}}* — *{{when}}*\nAppo kaanaam! Maattanamenkil ivide reply cheyyoo.',
    appt_cancel:
      '❌ *{{when}}*-le *{{product}}* appointment cancel cheythu. Puthiya samayam venamenkil ivide reply cheyyoo 🙏',
    appt_moved:
      '🔁 Ningalude appointment maatti:\n📅 *{{product}}* — *{{when}}*\nEe samayam saukaryamallenkil ivide reply cheyyoo.',
    book_confirmed:
      'Booking urappaayi, {{name}} ✅\n📅 *{{product}}* — *{{when}}*\nAppo kaanaam! Maattanamenkil ivide reply cheyyoo.',
    book_pick: 'Ozhivulla samayangal{{day}} — onnu thiranjedukkoo, allenkil vere divasavum samayavum type cheyyoo 📅',
    book_closed_day: '{{day}} njangal avadhiyaanu 🙏 Samayam: {{hours}}.',
    book_closed_time: 'Aa samayam njangalude working hours-nu purathaanu ({{hours}}) 🙏',
    book_full: '*{{when}}* already book aayi 🙏',
    book_past: 'Aa samayam kazhinjupoyi 🙂',
    book_none: 'Kshamikkanam, adutha 2 aazhcha ozhivilla 🙏 Samayam kandethaan njangalude team bandhappedum.',
    b_times: 'Free times',
    ask_which: ['Theerchayaayum! Ethu treatment / service-ine kurichaanu chodikkunnath? 😊'],
    which_one: 'Ithinu kurachu services undu 😊 Ethaanu udheshichath?',
    unavailable: 'Kshamikkanam, ee service ippo labhyamalla 🙏',
    b_order: '📅 Book cheyyam',
    b_more: '📋 Mattu services',
    b_view: '📋 Services',
    b_details: '📋 Details',
    list_button: 'Services kaanuka',
    list_section: 'Services',
    more_rows: 'Kooduthal services ▶',
    order_q: ['Appointment book cheyyatte? 😊'],
    want_order: '*{{product}}* book cheyyano?',
    menu_empty: 'Services list update cheyyukayaanu. Njangalude team udane sahayikkum 🙏',
    book_which: 'Theerchayaayum! Ethu service aanu book cheyyendath? 📅',
    book_when: 'Nallathu 😊 *{{product}}*-nu ethu divasavum samayavum aanu saukaryam? (udaa: naale vaikittu 6 mani)',
    book_done:
      'Nanni {{name}} 🙏 Ningalude appointment request note cheythu:\n📅 *{{product}}* — *{{when}}*\nSamayam njangalude team udane ivide confirm cheyyum.',
    book_cancel: 'Shari — onnum book cheythittilla. Ready aakumbol message cheyyoo 😊',
    urgent:
      'Ithu kettathil vishamamundu 🙏 Udane bandhappedaan njangalude team-ine ariyichittundu.\nEmergency aanenkil dayavaayi *{{emergency}}*-il vilikkuka allenkil aduthulla hospital-il pokuka.',
  },
  hi: {
    appt_ok:
      '✅ आपका अपॉइंटमेंट पक्का हो गया है, {{name}}:\n📅 *{{product}}* — *{{when}}*\nमिलते हैं! बदलना हो तो यहीं जवाब दीजिए।',
    appt_cancel:
      '❌ *{{when}}* का आपका *{{product}}* अपॉइंटमेंट रद्द कर दिया गया है। नया समय चाहिए तो यहीं जवाब दीजिए 🙏',
    appt_moved:
      '🔁 आपका अपॉइंटमेंट बदल दिया गया है:\n📅 *{{product}}* — *{{when}}*\nयह समय ठीक न हो तो यहीं जवाब दीजिए।',
    book_confirmed:
      'आपकी बुकिंग पक्की हो गई, {{name}} ✅\n📅 *{{product}}* — *{{when}}*\nमिलते हैं! बदलना हो तो यहीं जवाब दीजिए।',
    book_pick: 'खाली समय{{day}} — कोई एक चुनिए, या कोई और दिन और समय लिखिए 📅',
    book_closed_day: '{{day}} हम बंद रहते हैं 🙏 हमारा समय: {{hours}}।',
    book_closed_time: 'यह समय हमारे खुलने के समय से बाहर है ({{hours}}) 🙏',
    book_full: '*{{when}}* पहले से बुक है 🙏',
    book_past: 'यह समय निकल चुका है 🙂',
    book_none: 'माफ़ कीजिए, अगले 2 हफ़्तों में कोई खाली समय नहीं है 🙏 हमारी टीम समय तय करने के लिए आपसे संपर्क करेगी।',
    b_times: 'खाली समय',
    ask_which: ['ज़रूर! आप किस इलाज / सेवा के बारे में पूछ रहे हैं? 😊'],
    which_one: 'इसके लिए कुछ सेवाएँ हैं 😊 आप कौन-सी पूछ रहे हैं?',
    unavailable: 'माफ़ कीजिए, यह सेवा अभी उपलब्ध नहीं है 🙏',
    b_order: '📅 बुक करें',
    b_more: '📋 अन्य सेवाएँ',
    b_view: '📋 सेवाएँ देखें',
    b_details: '📋 जानकारी',
    list_button: 'सेवाएँ देखें',
    list_section: 'सेवाएँ',
    more_rows: 'और सेवाएँ ▶',
    order_q: ['क्या आपके लिए अपॉइंटमेंट बुक कर दूँ? 😊'],
    want_order: 'क्या आप *{{product}}* बुक करना चाहेंगे?',
    menu_empty: 'हमारी सेवाओं की सूची अपडेट हो रही है। हमारी टीम जल्द मदद करेगी 🙏',
    book_which: 'ज़रूर! आप कौन-सी सेवा बुक करना चाहेंगे? 📅',
    book_when: 'बढ़िया 😊 *{{product}}* के लिए आपको कौन-सा दिन और समय ठीक रहेगा? (जैसे: कल शाम 6 बजे)',
    book_done:
      'धन्यवाद {{name}} 🙏 आपका अपॉइंटमेंट अनुरोध दर्ज हो गया है:\n📅 *{{product}}* — *{{when}}*\nहमारी टीम जल्द ही यहीं आपका समय पक्का करेगी।',
    book_cancel: 'कोई बात नहीं — कुछ भी बुक नहीं हुआ है। जब चाहें मैसेज कीजिए 😊',
    urgent:
      'यह सुनकर दुख हुआ 🙏 मैंने हमारी टीम को तुरंत आपसे संपर्क करने के लिए कह दिया है।\nअगर यह मेडिकल इमरजेंसी है, तो कृपया *{{emergency}}* पर कॉल करें या नज़दीकी अस्पताल जाएँ।',
  },
  ar: {
    appt_ok: '✅ تم تأكيد موعدك يا {{name}}:\n📅 *{{product}}* — *{{when}}*\nنراك قريباً! راسلنا هنا إذا أردت التغيير.',
    appt_cancel: '❌ تم إلغاء موعدك لـ *{{product}}* في *{{when}}*. راسلنا هنا إذا أردت موعداً جديداً 🙏',
    appt_moved: '🔁 تم تغيير موعدك:\n📅 *{{product}}* — *{{when}}*\nراسلنا هنا إذا لم يناسبك هذا الوقت.',
    book_confirmed:
      'تم تأكيد حجزك يا {{name}} ✅\n📅 *{{product}}* — *{{when}}*\nنراك قريباً! راسلنا هنا إذا أردت التغيير.',
    book_pick: 'هذه الأوقات المتاحة{{day}} — اختر واحداً، أو اكتب يوماً ووقتاً آخر 📅',
    book_closed_day: 'نحن مغلقون يوم {{day}} 🙏 ساعات العمل: {{hours}}.',
    book_closed_time: 'هذا الوقت خارج ساعات العمل ({{hours}}) 🙏',
    book_full: '*{{when}}* محجوز بالفعل 🙏',
    book_past: 'هذا الوقت قد مضى 🙂',
    book_none: 'عذراً، لا توجد مواعيد متاحة خلال الأسبوعين القادمين 🙏 سيتواصل معك فريقنا لتحديد موعد.',
    b_times: 'الأوقات المتاحة',
    ask_which: ['بالتأكيد! عن أي علاج أو خدمة تسأل؟ 😊'],
    which_one: 'وجدت عدة خدمات لذلك 😊 أيها تقصد؟',
    unavailable: 'عذراً، هذه الخدمة غير متاحة حالياً 🙏',
    b_order: '📅 احجز الآن',
    b_more: '📋 خدمات أخرى',
    b_view: '📋 خدماتنا',
    b_details: '📋 التفاصيل',
    list_button: 'عرض الخدمات',
    list_section: 'الخدمات',
    more_rows: 'المزيد من الخدمات ▶',
    order_q: ['هل تود حجز موعد؟ 😊'],
    want_order: 'هل تود حجز *{{product}}*؟',
    menu_empty: 'قائمة خدماتنا قيد التحديث. سيساعدك أحد أعضاء فريقنا قريباً 🙏',
    book_which: 'بالتأكيد! أي خدمة تود حجزها؟ 📅',
    book_when: 'رائع 😊 ما اليوم والوقت المناسبان لك لـ *{{product}}*؟ (مثلاً: غداً الساعة 6 مساءً)',
    book_done: 'شكراً {{name}} 🙏 تم تسجيل طلب موعدك:\n📅 *{{product}}* — *{{when}}*\nسيؤكد فريقنا موعدك هنا قريباً.',
    book_cancel: 'لا مشكلة — لم يتم حجز أي شيء. راسلنا متى شئت 😊',
    urgent:
      'يؤسفني سماع ذلك 🙏 لقد نبهت فريقنا للتواصل معك فوراً.\nإذا كانت حالة طبية طارئة، يرجى الاتصال بـ *{{emergency}}* أو التوجه إلى أقرب مستشفى.',
  },
  ta: {
    ask_which: ['எந்த சிகிச்சை / சேவை பற்றி கேட்கிறீர்கள்? 😊'],
    b_order: '📅 புக் செய்க',
    order_q: ['அப்பாயின்ட்மென்ட் புக் செய்யட்டுமா? 😊'],
    want_order: '*{{product}}* புக் செய்யட்டுமா?',
    book_which: 'எந்த சேவையை புக் செய்ய வேண்டும்? 📅',
    book_when: 'நல்லது 😊 *{{product}}*-க்கு எந்த நாள், நேரம் வசதி? (உதா: நாளை மாலை 6 மணி)',
    book_done:
      'நன்றி {{name}} 🙏 உங்கள் அப்பாயின்ட்மென்ட் கோரிக்கை பதிவு செய்யப்பட்டது:\n📅 *{{product}}* — *{{when}}*\nஎங்கள் குழு விரைவில் இங்கே நேரத்தை உறுதி செய்யும்.',
    urgent:
      'இதைக் கேட்டு வருந்துகிறோம் 🙏 உடனே உங்களைத் தொடர்பு கொள்ள எங்கள் குழுவிடம் தெரிவித்துள்ளோம்.\nஅவசர நிலை என்றால் *{{emergency}}*-ஐ அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனைக்குச் செல்லவும்.',
  },
  te: {
    ask_which: ['ఏ చికిత్స / సేవ గురించి అడుగుతున్నారు? 😊'],
    b_order: '📅 బుక్ చేయండి',
    order_q: ['అపాయింట్‌మెంట్ బుక్ చేయమంటారా? 😊'],
    want_order: '*{{product}}* బుక్ చేయమంటారా?',
    book_which: 'ఏ సేవను బుక్ చేయాలి? 📅',
    book_when: 'మంచిది 😊 *{{product}}* కోసం ఏ రోజు, ఏ సమయం సరిపోతుంది? (ఉదా: రేపు సాయంత్రం 6 గంటలకు)',
    book_done:
      'ధన్యవాదాలు {{name}} 🙏 మీ అపాయింట్‌మెంట్ అభ్యర్థన నమోదైంది:\n📅 *{{product}}* — *{{when}}*\nమా టీమ్ త్వరలో ఇక్కడ సమయాన్ని ధృవీకరిస్తుంది.',
    urgent:
      'ఇది విని బాధగా ఉంది 🙏 మిమ్మల్ని వెంటనే సంప్రదించమని మా టీమ్‌కు తెలియజేశాను.\nఅత్యవసర పరిస్థితి అయితే దయచేసి *{{emergency}}*కి కాల్ చేయండి లేదా దగ్గరలోని ఆసుపత్రికి వెళ్ళండి.',
  },
  kn: {
    ask_which: ['ಯಾವ ಚಿಕಿತ್ಸೆ / ಸೇವೆಯ ಬಗ್ಗೆ ಕೇಳುತ್ತಿದ್ದೀರಿ? 😊'],
    b_order: '📅 ಬುಕ್ ಮಾಡಿ',
    order_q: ['ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಲೇ? 😊'],
    want_order: '*{{product}}* ಬುಕ್ ಮಾಡಲೇ?',
    book_which: 'ಯಾವ ಸೇವೆಯನ್ನು ಬುಕ್ ಮಾಡಬೇಕು? 📅',
    book_when: 'ಒಳ್ಳೆಯದು 😊 *{{product}}*ಗೆ ಯಾವ ದಿನ ಮತ್ತು ಸಮಯ ಅನುಕೂಲ? (ಉದಾ: ನಾಳೆ ಸಂಜೆ 6 ಗಂಟೆ)',
    book_done:
      'ಧನ್ಯವಾದ {{name}} 🙏 ನಿಮ್ಮ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ವಿನಂತಿ ದಾಖಲಾಗಿದೆ:\n📅 *{{product}}* — *{{when}}*\nನಮ್ಮ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಇಲ್ಲಿ ಸಮಯವನ್ನು ಖಚಿತಪಡಿಸುತ್ತದೆ.',
    urgent:
      'ಇದನ್ನು ಕೇಳಿ ಬೇಸರವಾಯಿತು 🙏 ನಿಮ್ಮನ್ನು ತಕ್ಷಣ ಸಂಪರ್ಕಿಸಲು ನಮ್ಮ ತಂಡಕ್ಕೆ ತಿಳಿಸಿದ್ದೇನೆ.\nತುರ್ತು ಪರಿಸ್ಥಿತಿಯಾದರೆ ದಯವಿಟ್ಟು *{{emergency}}*ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ.',
  },
  bn: {
    ask_which: ['কোন চিকিৎসা / পরিষেবা সম্পর্কে জানতে চান? 😊'],
    b_order: '📅 বুক করুন',
    order_q: ['অ্যাপয়েন্টমেন্ট বুক করে দেব? 😊'],
    want_order: '*{{product}}* বুক করে দেব?',
    book_which: 'কোন পরিষেবা বুক করতে চান? 📅',
    book_when: 'ভালো 😊 *{{product}}*-এর জন্য কোন দিন ও সময় সুবিধা হবে? (যেমন: কাল সন্ধ্যা ৬টায়)',
    book_done:
      'ধন্যবাদ {{name}} 🙏 আপনার অ্যাপয়েন্টমেন্টের অনুরোধ নথিভুক্ত হয়েছে:\n📅 *{{product}}* — *{{when}}*\nআমাদের টিম শীঘ্রই এখানে সময় নিশ্চিত করবে।',
    urgent:
      'এটা শুনে খারাপ লাগছে 🙏 আপনার সঙ্গে এখনই যোগাযোগ করতে আমাদের টিমকে জানিয়েছি।\nজরুরি অবস্থা হলে দয়া করে *{{emergency}}*-এ কল করুন বা নিকটতম হাসপাতালে যান।',
  },
  gu: {
    ask_which: ['કઈ સારવાર / સેવા વિશે પૂછો છો? 😊'],
    b_order: '📅 બુક કરો',
    order_q: ['એપોઇન્ટમેન્ટ બુક કરી દઉં? 😊'],
    want_order: '*{{product}}* બુક કરી દઉં?',
    book_which: 'કઈ સેવા બુક કરવી છે? 📅',
    book_when: 'સરસ 😊 *{{product}}* માટે કયો દિવસ અને સમય અનુકૂળ છે? (દા.ત.: કાલે સાંજે 6 વાગ્યે)',
    book_done:
      'આભાર {{name}} 🙏 તમારી એપોઇન્ટમેન્ટ વિનંતી નોંધાઈ ગઈ છે:\n📅 *{{product}}* — *{{when}}*\nઅમારી ટીમ ટૂંક સમયમાં અહીં સમય પાકો કરશે.',
    urgent:
      'આ સાંભળીને દુઃખ થયું 🙏 તમારો તરત સંપર્ક કરવા અમારી ટીમને જાણ કરી છે.\nજો મેડિકલ ઇમરજન્સી હોય તો કૃપા કરીને *{{emergency}}* પર કૉલ કરો અથવા નજીકની હોસ્પિટલમાં જાઓ.',
  },
  pa: {
    ask_which: ['ਤੁਸੀਂ ਕਿਹੜੇ ਇਲਾਜ / ਸੇਵਾ ਬਾਰੇ ਪੁੱਛ ਰਹੇ ਹੋ? 😊'],
    b_order: '📅 ਬੁੱਕ ਕਰੋ',
    order_q: ['ਅਪੌਇੰਟਮੈਂਟ ਬੁੱਕ ਕਰ ਦੇਵਾਂ? 😊'],
    want_order: '*{{product}}* ਬੁੱਕ ਕਰ ਦੇਵਾਂ?',
    book_which: 'ਕਿਹੜੀ ਸੇਵਾ ਬੁੱਕ ਕਰਨੀ ਹੈ? 📅',
    book_when: 'ਵਧੀਆ 😊 *{{product}}* ਲਈ ਕਿਹੜਾ ਦਿਨ ਅਤੇ ਸਮਾਂ ਠੀਕ ਰਹੇਗਾ? (ਜਿਵੇਂ: ਕੱਲ੍ਹ ਸ਼ਾਮ 6 ਵਜੇ)',
    book_done:
      'ਧੰਨਵਾਦ {{name}} 🙏 ਤੁਹਾਡੀ ਅਪੌਇੰਟਮੈਂਟ ਬੇਨਤੀ ਦਰਜ ਹੋ ਗਈ ਹੈ:\n📅 *{{product}}* — *{{when}}*\nਸਾਡੀ ਟੀਮ ਜਲਦੀ ਇੱਥੇ ਸਮਾਂ ਪੱਕਾ ਕਰੇਗੀ।',
    urgent:
      "ਇਹ ਸੁਣ ਕੇ ਦੁੱਖ ਹੋਇਆ 🙏 ਤੁਹਾਡੇ ਨਾਲ ਤੁਰੰਤ ਸੰਪਰਕ ਕਰਨ ਲਈ ਸਾਡੀ ਟੀਮ ਨੂੰ ਦੱਸ ਦਿੱਤਾ ਹੈ।\nਜੇ ਮੈਡੀਕਲ ਐਮਰਜੈਂਸੀ ਹੈ ਤਾਂ ਕਿਰਪਾ ਕਰਕੇ *{{emergency}}* 'ਤੇ ਕਾਲ ਕਰੋ ਜਾਂ ਨੇੜਲੇ ਹਸਪਤਾਲ ਜਾਓ।",
  },
};

// Default customer-facing texts for service businesses. Used while a text is still the stock text,
// so switching the business type changes them; a text you edited yourself is always kept.
const SERVICE_TEXT = {
  welcome_text:
    '{{greeting}} {{name}}! 👋 Welcome to *{{business}}*.\nAsk me about our services, fees and timings — or book an appointment right here 📅',
  welcome_text_ml:
    'നമസ്കാരം {{name}}! 👋 *{{business}}*-ലേക്ക് സ്വാഗതം.\nഞങ്ങളുടെ സേവനങ്ങൾ, ഫീസ്, സമയം എന്നിവ ചോദിക്കാം — അല്ലെങ്കിൽ ഇവിടെത്തന്നെ അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്യാം 📅',
  welcome_text_mg:
    'Namaskaram {{name}}! 👋 *{{business}}*-ilekku swagatham.\nServices, fees, timings ellaam chodikkaam — allenkil ivide thanne appointment book cheyyaam 📅',
  welcome_text_hi:
    'नमस्ते {{name}}! 👋 *{{business}}* में आपका स्वागत है।\nहमारी सेवाओं, फ़ीस और समय के बारे में पूछिए — या यहीं अपॉइंटमेंट बुक कीजिए 📅',
  welcome_text_ar:
    'مرحباً {{name}}! 👋 أهلاً بك في *{{business}}*.\nاسألني عن خدماتنا والرسوم ومواعيد العمل — أو احجز موعدك هنا مباشرة 📅',
  welcome_text_ta:
    'வணக்கம் {{name}}! 👋 *{{business}}*-க்கு வரவேற்கிறோம்.\nஎங்கள் சேவைகள், கட்டணம், நேரம் பற்றி கேளுங்கள் — அல்லது இங்கேயே அப்பாயின்ட்மென்ட் புக் செய்யுங்கள் 📅',
  welcome_text_te:
    'నమస్కారం {{name}}! 👋 *{{business}}*కి స్వాగతం.\nమా సేవలు, ఫీజు, సమయాల గురించి అడగండి — లేదా ఇక్కడే అపాయింట్‌మెంట్ బుక్ చేయండి 📅',
  welcome_text_kn:
    'ನಮಸ್ಕಾರ {{name}}! 👋 *{{business}}*ಗೆ ಸ್ವಾಗತ.\nನಮ್ಮ ಸೇವೆಗಳು, ಶುಲ್ಕ, ಸಮಯದ ಬಗ್ಗೆ ಕೇಳಿ — ಅಥವಾ ಇಲ್ಲೇ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಬುಕ್ ಮಾಡಿ 📅',
  welcome_text_bn:
    'নমস্কার {{name}}! 👋 *{{business}}*-এ স্বাগতম।\nআমাদের পরিষেবা, ফি ও সময় সম্পর্কে জিজ্ঞাসা করুন — অথবা এখানেই অ্যাপয়েন্টমেন্ট বুক করুন 📅',
  welcome_text_gu:
    'નમસ્તે {{name}}! 👋 *{{business}}*માં આપનું સ્વાગત છે.\nઅમારી સેવાઓ, ફી અને સમય વિશે પૂછો — અથવા અહીં જ એપોઇન્ટમેન્ટ બુક કરો 📅',
  welcome_text_pa:
    'ਸਤ ਸ੍ਰੀ ਅਕਾਲ {{name}}! 👋 *{{business}}* ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ।\nਸਾਡੀਆਂ ਸੇਵਾਵਾਂ, ਫੀਸ ਅਤੇ ਸਮੇਂ ਬਾਰੇ ਪੁੱਛੋ — ਜਾਂ ਇੱਥੇ ਹੀ ਅਪੌਇੰਟਮੈਂਟ ਬੁੱਕ ਕਰੋ 📅',
  fallback_text:
    "Sorry, I didn't quite get that 🙈\nYou can ask about our services, fees or timings, or type *book* to book an appointment.",
  fallback_text_ml:
    'ക്ഷമിക്കണം, മനസ്സിലായില്ല 🙈\nസേവനങ്ങൾ, ഫീസ്, സമയം എന്നിവ ചോദിക്കാം, അല്ലെങ്കിൽ അപ്പോയിന്റ്മെന്റിന് *book* എന്ന് ടൈപ്പ് ചെയ്യൂ.',
  fallback_text_mg:
    'Kshamikkanam, manassilaayilla 🙈\nServices, fees, timings chodikkaam, allenkil appointment-nu *book* ennu type cheyyoo.',
  fallback_text_hi:
    'माफ़ कीजिए, बात समझ नहीं आई 🙈\nसेवाओं, फ़ीस या समय के बारे में पूछिए, या अपॉइंटमेंट के लिए *book* लिखिए।',
  fallback_text_ar: 'عذراً، لم أفهم ذلك تماماً 🙈\nاسأل عن خدماتنا أو الرسوم أو المواعيد، أو اكتب *book* لحجز موعد.',
  fallback_text_ta:
    'மன்னிக்கவும், புரியவில்லை 🙈\nசேவைகள், கட்டணம், நேரம் பற்றி கேளுங்கள், அல்லது அப்பாயின்ட்மென்ட்டுக்கு *book* என்று எழுதுங்கள்.',
  fallback_text_te:
    'క్షమించండి, అర్థం కాలేదు 🙈\nసేవలు, ఫీజు, సమయాల గురించి అడగండి, లేదా అపాయింట్‌మెంట్ కోసం *book* అని రాయండి.',
  fallback_text_kn:
    'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ 🙈\nಸೇವೆಗಳು, ಶುಲ್ಕ, ಸಮಯದ ಬಗ್ಗೆ ಕೇಳಿ, ಅಥವಾ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್‌ಗೆ *book* ಎಂದು ಬರೆಯಿರಿ.',
  fallback_text_bn:
    'দুঃখিত, বুঝতে পারিনি 🙈\nপরিষেবা, ফি বা সময় সম্পর্কে জিজ্ঞাসা করুন, অথবা অ্যাপয়েন্টমেন্টের জন্য *book* লিখুন।',
  fallback_text_gu: 'માફ કરશો, સમજાયું નહીં 🙈\nસેવાઓ, ફી અથવા સમય વિશે પૂછો, અથવા એપોઇન્ટમેન્ટ માટે *book* લખો.',
  fallback_text_pa: 'ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ 🙈\nਸੇਵਾਵਾਂ, ਫੀਸ ਜਾਂ ਸਮੇਂ ਬਾਰੇ ਪੁੱਛੋ, ਜਾਂ ਅਪੌਇੰਟਮੈਂਟ ਲਈ *book* ਲਿਖੋ।',
  menu_header: 'Our services',
  menu_header_ml: 'ഞങ്ങളുടെ സേവനങ്ങൾ',
  menu_header_mg: 'Njangalude services',
  menu_header_hi: 'हमारी सेवाएँ',
  menu_header_ar: 'خدماتنا',
  menu_header_ta: 'எங்கள் சேவைகள்',
  menu_header_te: 'మా సేవలు',
  menu_header_kn: 'ನಮ್ಮ ಸೇವೆಗಳು',
  menu_header_bn: 'আমাদের পরিষেবা',
  menu_header_gu: 'અમારી સેવાઓ',
  menu_header_pa: 'ਸਾਡੀਆਂ ਸੇਵਾਵਾਂ',
  menu_body: 'Choose a service to see the details and fees, or to book an appointment.',
  menu_body_ml: 'വിവരങ്ങളും ഫീസും അറിയാനോ അപ്പോയിന്റ്മെന്റ് ബുക്ക് ചെയ്യാനോ ഒരു സേവനം തിരഞ്ഞെടുക്കൂ.',
  menu_body_mg: 'Details, fees ariyaano appointment book cheyyaano oru service thiranjedukkoo.',
  menu_body_hi: 'जानकारी और फ़ीस देखने या अपॉइंटमेंट बुक करने के लिए कोई सेवा चुनिए।',
  menu_body_ar: 'اختر خدمة لمعرفة التفاصيل والرسوم أو لحجز موعد.',
  menu_body_ta: 'விவரங்கள், கட்டணம் அறிய அல்லது புக் செய்ய ஒரு சேவையைத் தேர்ந்தெடுங்கள்.',
  menu_body_te: 'వివరాలు, ఫీజు తెలుసుకోవడానికి లేదా బుక్ చేయడానికి ఒక సేవను ఎంచుకోండి.',
  menu_body_kn: 'ವಿವರ, ಶುಲ್ಕ ತಿಳಿಯಲು ಅಥವಾ ಬುಕ್ ಮಾಡಲು ಒಂದು ಸೇವೆ ಆಯ್ಕೆಮಾಡಿ.',
  menu_body_bn: 'বিস্তারিত ও ফি জানতে বা বুক করতে একটি পরিষেবা বেছে নিন।',
  menu_body_gu: 'વિગતો અને ફી જાણવા અથવા બુક કરવા માટે એક સેવા પસંદ કરો.',
  menu_body_pa: 'ਜਾਣਕਾਰੀ ਅਤੇ ਫੀਸ ਲਈ ਜਾਂ ਬੁੱਕ ਕਰਨ ਲਈ ਇੱਕ ਸੇਵਾ ਚੁਣੋ।',
  optin_text: "Welcome back! You'll get replies again. Type *menu* to see our services.",
  optin_text_ml: 'വീണ്ടും സ്വാഗതം! ഇനി മറുപടികൾ ലഭിക്കും. സേവനങ്ങൾ കാണാൻ *menu* എന്ന് ടൈപ്പ് ചെയ്യൂ.',
  optin_text_mg: 'Thirike swagatham! Ini marupadikal kittum. Services kaanaan *menu* ennu type cheyyoo.',
  optin_text_hi: 'फिर से स्वागत है! अब आपको जवाब मिलेंगे। सेवाएँ देखने के लिए *menu* लिखिए।',
  optin_text_ar: 'أهلاً بعودتك! ستصلك الردود مجدداً. اكتب *menu* لعرض خدماتنا.',
};

// Does a message say when? (day, date or time — in any of the bot's languages)
const WHEN_RE = new RegExp(
  [
    // English
    "\\b(today|tonight|tomorrow|tmrw|tmr|tomo|day after|this (morning|afternoon|evening|week|weekend)|next (week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|mon(day)?|tue(s|sday)?|wed(nesday)?|thu(rs|rsday)?|fri(day)?|sat(urday)?|sun(day)?|morning|afternoon|evening|noon|weekend|asap|o'?clock)\\b",
    '\\b\\d{1,2}(:\\d{2})?\\s*(am|pm|a\\.m\\.?|p\\.m\\.?|hrs|baje|manikku|mani)\\b',
    '\\b\\d{1,2}[:.]\\d{2}\\b',
    '\\b\\d{1,2}[\\/-]\\d{1,2}([\\/-]\\d{2,4})?\\b',
    '\\b\\d{1,2}(st|nd|rd|th)\\b',
    '\\b\\d{1,2}\\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\b',
    '\\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s*\\d{1,2}\\b',
    // Manglish / Hinglish
    '\\b(innu|naale|nale|mattannal|raavile|ravile|uchakku|uchaykku|vaikittu|vaikunneram|raathri|rathri|thinkal|chovva|budhan|vyazham|velli|shani|njayar|manikku|monikku|aaj|kal|parso|parson|subah|dopahar|shaam|sham|raat|baje)\\b',
    // Malayalam, Hindi, Arabic, Tamil, Telugu, Kannada, Bengali, Gujarati, Punjabi
    'ഇന്ന്|നാളെ|മറ്റന്നാൾ|രാവിലെ|ഉച്ച|വൈകിട്ട്|വൈകുന്നേരം|രാത്രി|മണി|തിങ്കൾ|ചൊവ്വ|ബുധൻ|വ്യാഴം|വെള്ളി|ശനി|ഞായർ',
    'आज|कल|परसों|सुबह|दोपहर|शाम|रात|बजे|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार',
    'اليوم|غدا|غداً|بكرة|صباح|مساء|الساعة|الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت',
    'இன்று|நாளை|காலை|மாலை|மணி|ఈరోజు|రేపు|ఉదయం|సాయంత్రం|గంటలకు|ಇಂದು|ನಾಳೆ|ಬೆಳಿಗ್ಗೆ|ಸಂಜೆ|ಗಂಟೆ',
    'আজ|কাল|সকাল|বিকাল|সন্ধ্যা|টায়|આજે|કાલે|સવારે|સાંજે|વાગ્યે|ਅੱਜ|ਕੱਲ੍ਹ|ਸਵੇਰੇ|ਸ਼ਾਮ|ਵਜੇ',
  ].join('|'),
  'i',
);
const hasWhen = (text) => WHEN_RE.test(String(text || ''));

// Words that may sit inside a day/time ("tomorrow AT 6", "next week ON monday", "10 30")
const JOIN = new Set([
  'at',
  'on',
  'by',
  'around',
  'after',
  'before',
  'or',
  'and',
  'the',
  'of',
  'next',
  'this',
  'to',
  '-',
  '–',
  'ke',
  'ko',
  'ku',
  'il',
  'നു',
  'को',
  'के',
  'बजे',
  'في',
]);
const EDGE = new Set(['at', 'on', 'by', 'for', 'the', 'to', 'and', 'or', '-', '–']);
/** Just the day / time part of a message: "Can I book for Saturday 5pm?" → "Saturday 5pm". */
function whenPart(text) {
  const words = String(text || '')
    .replace(/[?!.,;]+(\s|$)/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const isWhen = (w) => hasWhen(w) || /^\d{1,2}([:.]\d{2})?(am|pm)?$/i.test(w) || /^(am|pm|a\.m\.?|p\.m\.?)$/i.test(w);
  let first = -1,
    last = -1;
  words.forEach((w, i) => {
    if (isWhen(w)) {
      if (first < 0) first = i;
      last = i;
    }
  });
  if (first < 0)
    return String(text || '')
      .trim()
      .slice(0, 140);
  // "next monday", "this evening", "coming saturday": keep the word in front
  if (first > 0 && /^(next|this|coming|upcoming|following)$/i.test(words[first - 1])) first--;
  const span = words.slice(first, last + 1);
  // drop joiners at the edges, keep those inside
  while (span.length > 1 && EDGE.has(span[0].toLowerCase())) span.shift();
  return span.join(' ').slice(0, 140);
}

// Words that mean an appointment (not a product order) — used when a business sells both
const BOOK_RE =
  /\b(appoint\w*|appt|book(ing)?|slot|reserv\w*|consult\w*|session)\b|അപ്പോയിന്റ്|ബുക്ക്|अपॉइंट|अपोइंट|बुक|बुकिंग|حجز|موعد|அப்பாயின்|புக்|అపాయింట్|బుక్|ಅಪಾಯಿಂಟ್|ಬುಕ್|অ্যাপয়েন্ট|বুক|એપોઇન્ટ|બુક|ਅਪੌਇੰਟ|ਬੁੱਕ/i;

// Businesses with products AND services: stock texts that mention both (English; other languages keep theirs)
const BOTH_TEXT = {
  welcome_text:
    '{{greeting}} {{name}}! 👋 Welcome to *{{business}}*.\nAsk me about our products and services — prices, details, delivery — or book an appointment right here 📅',
  fallback_text:
    "Sorry, I didn't quite get that 🙈\nAsk about a product or service, prices or timings — or type *book* to book an appointment.",
  menu_header: 'Products & services',
  menu_body: 'Choose a product or service to see the details and price — or to order or book.',
};

module.exports = { SVC, SERVICE_TEXT, BOTH_TEXT, BOOK_RE, hasWhen, whenPart };
