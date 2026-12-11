/* Live demo backend: runs entirely in the browser with sample data.
   The real bot engine (src/bot/*) powers "Test your bot". Nothing is sent to WhatsApp. */
(() => {
  'use strict';
  const { bot, DEFAULTS } = window.CRM;
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  window.DEMO_MEDIA = (f) => (!f ? '' : /^(blob:|data:|https?:)/.test(f) ? f : 'media/' + f);

  // ---------------- sample business ----------------
  const settings = {
    business_name: 'Kerala Silks',
    persona_name: 'Anu',
    timezone: 'Asia/Kolkata',
    languages: 'en,ml,mg,hi,ar',
    phone_number_id: 'demo',
    waba_id: 'demo',
    access_token: 'demo-token-not-real',
    app_secret: 'demo-secret-000000000000',
    display_phone: '',
    verify_token: '3f9a7c21d0b84e6a9c55',
  };
  const products = [
    {
      id: 1,
      name: 'Kasavu Saree',
      price: '₹3,250',
      sku: 'KS-101',
      active: true,
      sort: 1,
      description: 'Pure handloom cotton with a golden zari border. 6.25 m with blouse piece.',
      keywords: 'kasavu, kasavu saree, onam saree, set saree, saree, കസവ്, കസവ് സാരി, സാരി',
      image_file: 'kasavu.svg',
      audio_file: 'voice1.mp3',
      answers: [
        {
          intent: 'colour',
          text: 'Available with classic gold, green and maroon borders 😍',
          text_ml: 'ഗോൾഡ്, പച്ച, മറൂൺ ബോർഡറുകളിൽ ലഭ്യമാണ് 😍',
          voice: 'voice2.mp3',
        },
        {
          intent: 'material',
          text: '100% handloom cotton with real zari ✨',
          text_ml: '100% ഹാൻഡ്‌ലൂം കോട്ടൺ, ഒറിജിനൽ സരി ✨',
        },
        {
          intent: 'size',
          text: '6.25 m saree + 80 cm blouse piece 📏',
          text_ml: '6.25 മീറ്റർ സാരി + 80 സെ.മീ ബ്ലൗസ് പീസ് 📏',
        },
        {
          intent: 'discount',
          text: 'Onam offer 🎉 10% off when you buy 2 or more!\n---\nWe have an Onam offer right now: 10% off on 2 or more sarees 🎉',
          text_ml: 'ഓണം ഓഫർ 🎉 2 എണ്ണം വാങ്ങിയാൽ 10% കിഴിവ്!',
        },
        {
          intent: 'custom',
          words: 'blouse, stitching, tailor',
          text: 'Yes! Blouse piece included. Stitching is ₹450 extra (ready in 4 days) 🧵',
          text_ml: 'ബ്ലൗസ് പീസ് ഉണ്ട്. സ്റ്റിച്ചിംഗ് ₹450 അധികം (4 ദിവസം) 🧵',
        },
      ],
    },
    {
      id: 2,
      name: 'Indigo Cotton Kurti',
      price: '₹1,199',
      sku: 'KT-220',
      active: true,
      sort: 2,
      description: 'Hand block-printed indigo cotton, breathable and soft.',
      keywords: 'kurti, cotton kurti, indigo kurti, kurta, കുർത്തി',
      image_file: 'kurti.svg',
      audio_file: null,
      answers: [
        {
          intent: 'size',
          text: 'Sizes S, M, L, XL and XXL — chest 36 to 46 inches 👗',
          text_ml: 'S, M, L, XL, XXL സൈസുകൾ — ചെസ്റ്റ് 36 മുതൽ 46 ഇഞ്ച് വരെ 👗',
        },
      ],
    },
    {
      id: 3,
      name: 'Kerala Mundu',
      price: '₹899',
      sku: 'MD-310',
      active: true,
      sort: 3,
      description: 'Soft cotton mundu with a gold kasavu border.',
      keywords: 'mundu, dhoti, veshti, kasavu mundu, മുണ്ട്',
      image_file: 'mundu.svg',
      audio_file: null,
      answers: [
        {
          intent: 'size',
          text: 'Single (2 m) and double (4 m) available.',
          text_ml: 'ഒറ്റമുണ്ട് (2 മീ), ഡബിൾ മുണ്ട് (4 മീ) ലഭ്യമാണ്.',
        },
      ],
    },
    {
      id: 4,
      name: 'Silk Dupatta',
      price: '₹1,650',
      sku: 'DP-415',
      active: true,
      sort: 4,
      description: 'Rich red silk with zari tassels.',
      keywords: 'dupatta, silk dupatta, shawl, ദുപ്പട്ട',
      image_file: 'silk.svg',
      audio_file: null,
      answers: [],
    },
  ];
  const faq = [
    {
      intent: 'delivery',
      text: 'We deliver all over India in 3–5 days 🚚 Free delivery in Kerala!',
      text_ml: 'ഇന്ത്യയിൽ എവിടെയും 3–5 ദിവസത്തിനുള്ളിൽ ഡെലിവറി 🚚 കേരളത്തിൽ ഫ്രീ ഡെലിവറി!',
    },
    {
      intent: 'payment',
      text: 'UPI, cards and Cash on Delivery are all fine 💳',
      text_ml: 'UPI, കാർഡ്, ക്യാഷ് ഓൺ ഡെലിവറി — എല്ലാം സ്വീകരിക്കും 💳',
    },
    {
      intent: 'returns',
      text: 'Easy 7-day exchange if the product is unused with tags 🔄',
      text_ml: 'ഉപയോഗിക്കാത്ത പ്രോഡക്റ്റ് 7 ദിവസത്തിനുള്ളിൽ മാറ്റി തരാം 🔄',
    },
    {
      intent: 'location',
      text: 'Kerala Silks, MG Road, Kochi 📍 https://maps.google.com/?q=MG+Road+Kochi',
      text_ml: 'കേരള സിൽക്സ്, എം.ജി. റോഡ്, കൊച്ചി 📍',
    },
    {
      intent: 'hours',
      text: 'Open every day 10am–9pm (Sunday 11am–6pm) 🕘',
      text_ml: 'എല്ലാ ദിവസവും രാവിലെ 10 മുതൽ രാത്രി 9 വരെ (ഞായർ 11–6) 🕘',
    },
    {
      intent: 'custom',
      words: 'wholesale, bulk, reseller',
      text: 'Yes, we do wholesale 🙌 Minimum 10 pieces. Our team will share the rate list here.',
      text_ml: 'ഹോൾസെയിൽ ഉണ്ട് 🙌 കുറഞ്ഞത് 10 എണ്ണം. റേറ്റ് ലിസ്റ്റ് ടീം അയച്ചുതരും.',
    },
  ];
  const rules = [
    {
      id: 1,
      name: 'Onam greeting',
      trigger_type: 'contains',
      trigger_value: 'onam, ഓണം',
      priority: 10,
      active: true,
      actions: [
        { type: 'text', text: 'Happy Onam {{name}}! 🌼 Our Onam collection is here — 10% off on 2 or more.' },
        { type: 'menu' },
      ],
    },
  ];

  // ---------------- sample chats ----------------
  let seq = 100;
  const contacts = [];
  const chats = {};
  const mk = (c, msgs) => {
    contacts.push(c);
    chats[c.id] = msgs.map(([dir, src, type, body, min, extra]) => ({
      id: ++seq,
      contact_id: c.id,
      direction: dir,
      source: src,
      type,
      body,
      created_at: ago(min),
      status: dir === 'in' ? 'received' : 'read',
      media_file: null,
      ...(extra || {}),
    }));
    const last = chats[c.id][chats[c.id].length - 1];
    c.last_message_at = last.created_at;
    c.last_message_preview = String(last.body).slice(0, 120);
  };
  mk(
    {
      id: 1,
      wa_id: '910000000101',
      name: 'Lakshmi Nair',
      profile_name: 'Lakshmi',
      stage: 'hot lead',
      tags: 'wants: Kasavu Saree',
      notes: 'Wants green border, for Onam.',
      opted_out: false,
      bot_paused: true,
      needs_reply: true,
      unread: 1,
      lang: 'ml',
      created_at: ago(3000),
      last_inbound_at: ago(6),
    },
    [
      ['in', 'customer', 'text', 'നമസ്കാരം', 38],
      [
        'out',
        'bot',
        'text',
        'നമസ്കാരം Lakshmi! 👋 *Kerala Silks*-ലേക്ക് സ്വാഗതം.\nഏത് പ്രോഡക്റ്റിനെക്കുറിച്ചും ചോദിക്കാം — വില, സൈസ്, ഡെലിവറി — അല്ലെങ്കിൽ താഴെ *പ്രോഡക്റ്റുകൾ* ടാപ്പ് ചെയ്യൂ 😊',
        38,
      ],
      [
        'out',
        'bot',
        'list',
        'ഒരു പ്രോഡക്റ്റ് തിരഞ്ഞെടുക്കൂ — ഫോട്ടോയും വിവരങ്ങളും വോയ്സ് നോട്ടും ലഭിക്കും.\n[പ്രോഡക്റ്റുകൾ]',
        38,
      ],
      ['in', 'customer', 'text', 'കസവ് സാരിയുടെ വില എത്രയാണ്?', 30],
      ['out', 'bot', 'text', '*Kasavu Saree*-ന്റെ വില ₹3,250 ആണ് 😊', 30],
      ['out', 'bot', 'buttons', 'ഓർഡർ ചെയ്യട്ടെ? 😊\n[✅ ഓർഡർ ചെയ്യാം] | [📷 വിവരങ്ങൾ] | [🛍️ കൂടുതൽ]', 30],
      ['in', 'customer', 'text', 'പച്ച ബോർഡർ ഉണ്ടോ? ഏതൊക്കെ നിറങ്ങൾ?', 12],
      ['out', 'bot', 'text', 'ഗോൾഡ്, പച്ച, മറൂൺ ബോർഡറുകളിൽ ലഭ്യമാണ് 😍', 12],
      ['out', 'bot', 'audio', '🎤 Voice note', 12, { media_file: 'voice2.mp3' }],
      ['in', 'customer', 'interactive', '✅ ഓർഡർ ചെയ്യാം', 6],
      [
        'out',
        'bot',
        'text',
        'നല്ല തിരഞ്ഞെടുപ്പ് 🎉 *Kasavu Saree*-നുള്ള ഓർഡർ രേഖപ്പെടുത്തി. വില, ഡെലിവറി, പേയ്മെന്റ് എന്നിവ ഞങ്ങളുടെ ടീം ഉടൻ ഇവിടെ സ്ഥിരീകരിക്കും 🙏',
        6,
      ],
    ],
  );
  mk(
    {
      id: 2,
      wa_id: '910000000202',
      name: 'Rahul Menon',
      profile_name: 'Rahul',
      stage: 'interested',
      tags: 'voice',
      notes: '',
      opted_out: false,
      bot_paused: true,
      needs_reply: false,
      unread: 1,
      created_at: ago(5000),
      last_inbound_at: ago(3),
    },
    [
      ['in', 'customer', 'audio', '🎤 Voice note', 55, { media_file: 'voice3.mp3' }],
      ['out', 'agent', 'text', 'Hi Rahul! Yes, the Kasavu Saree is ₹3,250 and we do have the green border 💚', 50],
      ['out', 'agent', 'audio', '🎤 Voice note', 49, { media_file: 'voice1.mp3' }],
      ['in', 'customer', 'text', "Lovely, I'll take one 👍", 3],
    ],
  );
  mk(
    {
      id: 3,
      wa_id: '910000000303',
      name: '',
      profile_name: 'Priya Sharma',
      stage: 'interested',
      tags: '',
      notes: '',
      opted_out: false,
      bot_paused: false,
      needs_reply: false,
      unread: 0,
      created_at: ago(400),
      last_inbound_at: ago(80),
    },
    [
      ['in', 'customer', 'text', 'kurti kitne ka hai?', 95],
      ['out', 'bot', 'text', 'Hi Priya! 👋', 95],
      ['out', 'bot', 'text', '*Indigo Cotton Kurti* is ₹1,199 😊', 95],
      [
        'out',
        'bot',
        'buttons',
        'Shall I book one for you?\n[✅ Order now] | [📷 See details] | [🛍️ More products]',
        95,
      ],
      ['in', 'customer', 'text', 'XL size milega? delivery kab tak?', 82],
      ['out', 'bot', 'text', 'Sizes S, M, L, XL and XXL — chest 36 to 46 inches 👗', 82],
      ['out', 'bot', 'text', 'We deliver all over India in 3–5 days 🚚 Free delivery in Kerala!', 82],
      ['in', 'customer', 'text', 'thanks', 80],
      ['out', 'bot', 'text', 'Happy to help! 🙏 Let me know if you need anything else.', 80],
    ],
  );
  mk(
    {
      id: 4,
      wa_id: '910000000404',
      name: 'Arjun',
      profile_name: 'Arjun K',
      stage: 'new',
      tags: '',
      notes: '',
      opted_out: false,
      bot_paused: false,
      needs_reply: false,
      unread: 0,
      created_at: ago(1500),
      last_inbound_at: ago(240),
    },
    [
      ['in', 'customer', 'text', 'mundu ethra aanu', 250],
      ['out', 'bot', 'text', 'Hi Arjun! 👋', 250],
      ['out', 'bot', 'text', 'The price of *Kerala Mundu* is ₹899.', 250],
      [
        'out',
        'bot',
        'buttons',
        'Would you like to order it? 😊\n[✅ Order now] | [📷 See details] | [🛍️ More products]',
        250,
      ],
      ['in', 'customer', 'text', 'shop evide aanu?', 242],
      ['out', 'bot', 'text', 'Kerala Silks, MG Road, Kochi 📍 https://maps.google.com/?q=MG+Road+Kochi', 242],
    ],
  );
  mk(
    {
      id: 5,
      wa_id: '910000000505',
      name: 'Fathima',
      profile_name: 'Fathima R',
      stage: 'new',
      tags: '',
      notes: '',
      opted_out: false,
      bot_paused: false,
      needs_reply: false,
      unread: 0,
      created_at: ago(2900),
      last_inbound_at: ago(1500),
    },
    [
      ['in', 'customer', 'text', 'silk dupatta photos', 1510],
      ['out', 'bot', 'text', 'Of course! Sharing the details now 👇', 1510],
      [
        'out',
        'bot',
        'image',
        '📷 *Silk Dupatta*\n💰 ₹1,650\n\nRich red silk with zari tassels.',
        1510,
        { media_file: 'silk.svg' },
      ],
      [
        'out',
        'bot',
        'buttons',
        'Would you like to order *Silk Dupatta*?\n[✅ Order now] | [🛍️ More products] | [👤 Talk to agent]',
        1510,
      ],
    ],
  );
  for (const c of contacts)
    chats[c.id].forEach((m, i, a) => {
      if (m.direction === 'out' && i === a.length - 1 && c.id === 5) m.status = 'delivered';
    });

  const ws = {
    id: 1,
    settingsRaw: settings,
    products,
    rules,
    faq,
    contacts,
    get(k) {
      const v = settings[k];
      return v !== undefined && v !== null && v !== '' ? String(v) : (DEFAULTS[k] ?? '');
    },
    set(k, v) {
      settings[k] = v == null ? '' : String(v);
    },
    list(k) {
      return this.get(k)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    },
    contact(id) {
      return contacts.find((c) => c.id === Number(id));
    },
    contactByWa(w) {
      return contacts.find((c) => c.wa_id === w);
    },
    chat(id) {
      return (chats[id] = chats[id] || []);
    },
    save() {},
    saveChat() {},
    connected: () => true,
    nextId: () => ++seq,
  };

  const windowOpen = (c) => Boolean(c.last_inbound_at && Date.now() - Date.parse(c.last_inbound_at) < 86400e3);
  const preview = (s) =>
    ({
      text: s.text,
      image: '📷 ' + (s.caption || 'Photo'),
      audio: '🎤 Voice note',
      video: '🎬 Video',
      document: '📄 ' + (s.filename || 'Document'),
      buttons: (s.text || '') + '\n' + (s.buttons || []).map((b) => `[${b.title}]`).join(' | '),
      list: (s.body || '') + `\n[${s.button || 'View'}]`,
      template: '📋 Template: ' + s.name,
    })[s.type] || s.type;
  function push(c, m) {
    const msg = {
      id: ++seq,
      contact_id: c.id,
      created_at: new Date().toISOString(),
      status: 'sent',
      media_file: null,
      ...m,
    };
    ws.chat(c.id).push(msg);
    c.last_message_at = msg.created_at;
    c.last_message_preview = String(msg.body).slice(0, 120);
    if (msg.direction === 'out') {
      setTimeout(() => {
        msg.status = 'delivered';
      }, 1500);
      setTimeout(() => {
        msg.status = 'read';
      }, 4500);
    }
    return msg;
  }
  const files = {};
  const setupMarks = { portfolio: true, meta_app: true, token: true };
  let simContact = null,
    allowSignup = true;
  const accounts = [
    {
      id: 1,
      username: 'demo',
      name: 'Demo Owner',
      business: 'Kerala Silks',
      role: 'owner',
      created_at: ago(9000),
      connected: true,
      phone: 'Demo number',
      contacts: 5,
    },
    {
      id: 2,
      username: 'malabar.spices',
      name: 'Shameer',
      business: 'Malabar Spices',
      role: 'user',
      created_at: ago(6000),
      connected: true,
      phone: 'Demo number',
      contacts: 128,
    },
    {
      id: 3,
      username: 'cochin.mobiles',
      name: 'Biju',
      business: 'Cochin Mobiles',
      role: 'user',
      created_at: ago(2000),
      connected: false,
      phone: '',
      contacts: 0,
    },
  ];
  let loggedIn = true;

  const H = {
    me: () => ({
      account: loggedIn ? accounts[0] : null,
      needs_setup: false,
      allow_signup: true,
      connected: true,
      business_name: ws.get('business_name'),
      languages: ws.list('languages'),
    }),
    login: () => {
      loggedIn = true;
      return { ok: true };
    },
    signup: () => {
      loggedIn = true;
      return { ok: true };
    },
    logout: () => {
      loggedIn = false;
      return { ok: true };
    },
    password: () => ({ ok: true }),
    conversations: ({ query }) => {
      const q = (query.q || '').toLowerCase(),
        f = query.filter || 'all';
      const list = contacts
        .filter(
          (c) =>
            (!q || [c.name, c.profile_name, c.wa_id, c.tags].join(' ').toLowerCase().includes(q)) &&
            (f === 'unread'
              ? c.unread > 0
              : f === 'human'
                ? c.bot_paused || c.needs_reply
                : f === 'hot'
                  ? c.stage === 'hot lead'
                  : true),
        )
        .sort((a, b) => String(b.last_message_at).localeCompare(String(a.last_message_at)));
      return {
        contacts: list.map((c) => ({ ...c, window_open: windowOpen(c) })),
        human_waiting: contacts.filter((c) => c.needs_reply || (c.bot_paused && c.unread)).length,
      };
    },
    messages: ({ query }) => {
      const c = ws.contact(query.contact_id);
      const after = Number(query.after || 0);
      const chat = ws.chat(c.id);
      c.unread = 0;
      return {
        contact: { ...c, window_open: windowOpen(c) },
        messages: after ? chat.filter((m) => m.id > after) : chat.slice(-300),
        recent: after ? chat.slice(-60).filter((m) => m.id <= after) : [],
      };
    },
    send: ({ body }) => {
      const c = ws.contact(body.contact_id);
      if (!windowOpen(c))
        throw new Error('The 24-hour window is closed. WhatsApp only allows an approved template message now.');
      if (body.file) {
        const kind =
          /\.(ogg|opus|webm|weba|m4a|mp3|aac|amr)$/i.test(files[body.file]?.name || body.file) ||
          files[body.file]?.voice
            ? 'audio'
            : /\.(jpe?g|png|webp|svg)$/i.test(files[body.file]?.name || '')
              ? 'image'
              : /\.(mp4|3gp)$/i.test(files[body.file]?.name || '')
                ? 'video'
                : 'document';
        push(c, {
          direction: 'out',
          source: 'agent',
          type: kind,
          body: preview({ type: kind, caption: body.text, filename: body.filename }),
          media_file: body.file,
        });
      } else push(c, { direction: 'out', source: 'agent', type: 'text', body: body.text });
      c.needs_reply = false;
      return { ok: true };
    },
    send_product: async ({ body }) => {
      const c = ws.contact(body.contact_id);
      const tmp = { ...c, bot_paused: false, sim: [] };
      await bot.sendProduct(ws, tmp, body.product_id, { intro: false });
      for (const s of tmp.sim)
        push(c, { direction: 'out', source: 'bot', type: s.type, body: preview(s), media_file: s.file || null });
      c.needs_reply = false;
      return { ok: true };
    },
    send_template: ({ body }) => {
      let c = body.contact_id ? ws.contact(body.contact_id) : null;
      if (!c) {
        const phone = String(body.phone || '').replace(/\D+/g, '');
        if (phone.length < 8) throw new Error('Enter the phone number with country code, e.g. 919876543210');
        c = {
          id: ++seq,
          wa_id: phone,
          name: body.contact_name || '',
          profile_name: '',
          stage: 'new',
          tags: '',
          notes: '',
          unread: 0,
          created_at: new Date().toISOString(),
        };
        contacts.push(c);
      }
      push(c, {
        direction: 'out',
        source: 'agent',
        type: 'template',
        body:
          preview({ type: 'template', name: body.name }) +
          (body.params && body.params.filter(Boolean).length ? ` (${body.params.filter(Boolean).join(', ')})` : ''),
      });
      return { ok: true, contact_id: c.id };
    },
    contact_update: ({ body }) => {
      const c = ws.contact(body.id);
      for (const f of ['name', 'tags', 'notes', 'stage']) if (f in body) c[f] = body[f];
      if (body.bot_paused === 0 || body.bot_paused === false) c.needs_reply = false;
      for (const f of ['bot_paused', 'opted_out', 'needs_reply'])
        if (f in body) c[f] = Boolean(Number(body[f]) || body[f] === true);
      return { ok: true, contact: c };
    },
    contact_delete: ({ body }) => {
      const i = contacts.findIndex((c) => c.id === Number(body.id));
      if (i >= 0) contacts.splice(i, 1);
      return { ok: true };
    },
    stats: () => {
      let inn = 0,
        b = 0;
      for (const c of contacts)
        for (const m of ws.chat(c.id)) {
          if (Date.now() - Date.parse(m.created_at) > 86400e3) continue;
          if (m.direction === 'in') inn++;
          if (m.source === 'bot') b++;
        }
      return {
        contacts: contacts.length,
        hot: contacts.filter((c) => c.stage === 'hot lead').length,
        in_24h: inn,
        bot_24h: b,
        failed_24h: 0,
      };
    },
    products: () => ({ products }),
    product_save: ({ body }) => {
      let p = body.id ? products.find((x) => x.id === Number(body.id)) : null;
      if (!p) {
        p = { id: ++seq };
        products.push(p);
      }
      for (const f of ['name', 'sku', 'price', 'description', 'keywords', 'link']) p[f] = String(body[f] ?? '').trim();
      p.active = Boolean(body.active);
      p.sort = Number(body.sort) || 0;
      for (const k of ['image', 'audio', 'video', 'document'])
        if (k + '_file' in body) p[k + '_file'] = body[k + '_file'];
      if (Array.isArray(body.answers)) p.answers = body.answers.filter((a) => a.text || a.text_ml || a.voice);
      return { ok: true, product: p };
    },
    product_delete: ({ body }) => {
      const i = products.findIndex((p) => p.id === Number(body.id));
      if (i >= 0) products.splice(i, 1);
      return { ok: true };
    },
    rules: () => ({ rules }),
    rule_save: ({ body }) => {
      let r = body.id ? rules.find((x) => x.id === Number(body.id)) : null;
      if (!r) {
        r = { id: ++seq };
        rules.push(r);
      }
      Object.assign(r, {
        name: body.name,
        trigger_type: body.trigger_type,
        trigger_value: body.trigger_value,
        actions: body.actions || [],
        priority: Number(body.priority ?? 100),
        active: Boolean(body.active),
      });
      return { ok: true };
    },
    rule_delete: ({ body }) => {
      const i = rules.findIndex((r) => r.id === Number(body.id));
      if (i >= 0) rules.splice(i, 1);
      return { ok: true };
    },
    upload: ({ query, raw }) => {
      const url = URL.createObjectURL(raw);
      files[url] = { name: query.name || 'file', voice: query.voice === '1' };
      return { ok: true, file: url };
    },
    templates: () => ({
      templates: [
        {
          name: 'hello_world',
          language: 'en_US',
          status: 'APPROVED',
          category: 'UTILITY',
          components: [{ type: 'BODY', text: 'Hello {{1}}! Thanks for contacting Kerala Silks 🙏' }],
        },
        {
          name: 'order_update',
          language: 'en_US',
          status: 'APPROVED',
          category: 'UTILITY',
          components: [{ type: 'BODY', text: 'Hi {{1}}, your order {{2}} has been shipped 🚚' }],
        },
        {
          name: 'onam_offer_ml',
          language: 'ml',
          status: 'APPROVED',
          category: 'MARKETING',
          components: [{ type: 'BODY', text: 'നമസ്കാരം {{1}}! ഓണം ഓഫർ: എല്ലാ സാരികൾക്കും 10% കിഴിവ് 🌼' }],
        },
        {
          name: 'festival_sale',
          language: 'en_US',
          status: 'PENDING',
          category: 'MARKETING',
          components: [{ type: 'BODY', text: 'Festival sale is live! Reply STOP to opt out.' }],
        },
      ],
    }),
    settings: () => {
      const out = {};
      for (const k of Object.keys(DEFAULTS)) {
        let v = ws.get(k);
        if ((k === 'access_token' || k === 'app_secret') && v) v = '••••••••' + v.slice(-4);
        out[k] = v;
      }
      return {
        settings: out,
        webhook_url: 'https://your-crm.onrender.com/webhook',
        connected: true,
        tunnel: { status: 'off' },
        public_url: 'https://your-crm.onrender.com',
      };
    },
    settings_save: ({ body }) => {
      for (const [k, v] of Object.entries(body)) if (k in DEFAULTS && !String(v).startsWith('••••')) ws.set(k, v);
      return { ok: true };
    },
    team: () => ({
      visibility: 'all',
      members: [
        { id: 1, username: 'admin', name: 'Admin', team_role: 'owner' },
        { id: 2, username: 'anjali', name: 'Anjali', team_role: 'agent', workspace_id: 1 },
      ],
    }),
    api_keys: () => ({
      base_url: 'https://your-crm.onrender.com/api/v1',
      keys: [{ id: 'demo', name: 'HRM', prefix: 'wcrm_demo…', created_at: ago(4000), last_used_at: ago(30) }],
      webhook: {
        url: 'https://hr.example.com/whatsapp/events',
        secret: 'demo-secret',
        events: ['message.received', 'message.status'],
      },
      events: ['message.received', 'message.status'],
      bot_reply: false,
    }),
    catalog_info: () => ({
      connected: true,
      waba: true,
      catalog_id: '',
      catalog_name: '',
      catalog_send: 'card',
      catalog_menu: '0',
      linked_products: 0,
      commerce: null,
    }),
    catalog_detect: () => {
      throw new Error(
        'This is the live demo — in your own copy this finds the catalog linked to your WhatsApp Business Account.',
      );
    },
    catalog_set: () => {
      throw new Error('This is the live demo — link your catalog in your own copy.');
    },
    connect: () => ({ ok: true, info: { display_phone_number: 'Demo number', verified_name: 'Kerala Silks' } }),
    disconnect: () => {
      throw new Error('This is the live demo — connect / disconnect works in your own copy.');
    },
    test_connection: () => ({
      ok: true,
      info: {
        display_phone_number: 'Demo number',
        verified_name: 'Kerala Silks',
        quality_rating: 'GREEN',
        messaging_limit_tier: 'TIER_1K',
      },
    }),
    faq: () => ({ faq, intents: window.CRM.intents }),
    faq_save: ({ body }) => {
      faq.splice(0, faq.length, ...(body.faq || []));
      return { ok: true };
    },
    simulate: async ({ body }) => {
      if (body.reset || !simContact) {
        simContact = {
          id: -1,
          wa_id: '910000000000',
          name: 'Customer',
          profile_name: '',
          stage: 'new',
          tags: '',
          opted_out: false,
          bot_paused: false,
          created_at: new Date().toISOString(),
        };
        if (body.reset && !body.text && !body.button) return { replies: [] };
      }
      const replies = await bot.simulate(ws, simContact, {
        text: String(body.text || ''),
        button: body.button || null,
      });
      const c = simContact;
      return {
        replies,
        contact: {
          stage: c.stage,
          tags: c.tags,
          bot_paused: c.bot_paused,
          needs_reply: Boolean(c.needs_reply),
          opted_out: c.opted_out,
          product: (products.find((p) => p.id === c.ctx_product) || {}).name || null,
        },
      };
    },
    setup: () => ({
      owner: true,
      webhook_url: 'https://your-crm.onrender.com/webhook',
      verify_token: ws.get('verify_token'),
      done: {
        password: true,
        business: true,
        connected: true,
        webhook: true,
        products: true,
        answers: true,
        tested: Boolean(simContact),
        ...setupMarks,
      },
      counts: { products: products.length, answers: faq.length },
      last_webhook_at: new Date().toISOString(),
    }),
    setup_mark: ({ body }) => {
      setupMarks[body.step] = Boolean(body.done);
      return { ok: true };
    },
    accounts: () => ({ allow_signup: allowSignup, accounts }),
    signup_toggle: ({ body }) => {
      allowSignup = Boolean(body.allow_signup);
      return { ok: true };
    },
    account_create: ({ body }) => {
      accounts.push({
        id: ++seq,
        username: body.username,
        name: body.name,
        business: body.business,
        role: 'user',
        created_at: new Date().toISOString(),
        connected: false,
        contacts: 0,
      });
      return { ok: true };
    },
    account_password: () => ({ ok: true }),
    account_delete: ({ body }) => {
      const i = accounts.findIndex((a) => a.id === Number(body.id));
      if (i > 0) accounts.splice(i, 1);
      return { ok: true };
    },
  };

  window.DEMO_API = async (action, { body, query, raw }) => {
    await new Promise((r) => setTimeout(r, 60));
    const fn = H[action];
    if (!fn) throw new Error('Not available in the demo');
    return JSON.parse(
      JSON.stringify(await fn({ body: body || {}, query: query || {}, raw }), (k, v) => (k === 'sim' ? undefined : v)),
    );
  };
})();
