// Ready-made setups for each kind of business: starter answers and workflow recipes. "Build for my business"
// (Automation → Workflows) picks a business type and goals and creates these — each one can then be changed.
'use strict';

// Customer questions → replies. Words are what customers type (commas = any of them); replies are general:
// each business reads and adjusts them.
const ANSWERS = {
  clinic: [
    [
      'how many sessions, number of sessions, how many days, how many visits, recovery time, how long treatment',
      'It depends on your condition — most patients need 6 to 10 sessions, 2–3 times a week. Your physiotherapist will tell you exactly after the first assessment.',
    ],
    [
      'how long is a session, session duration, session time, how long does a session take',
      'A session takes about 45 minutes. The first visit (assessment) takes 30–40 minutes.',
    ],
    [
      'prescription, referral, doctor letter, need a doctor',
      "You don't need a prescription — you can book directly. Please bring any reports or prescriptions you already have.",
    ],
    [
      'what to wear, what should i bring, what to bring, reports, x-ray, mri, scan',
      'Please wear loose, comfortable clothes and bring any X-ray, MRI or scan reports and prescriptions.',
    ],
    [
      'insurance, cashless, mediclaim, claim',
      'Yes, we give bills you can claim from your health insurance. Ask us if your insurer offers cashless treatment here.',
    ],
    [
      'cancel, reschedule, change appointment, postpone, change time',
      "No problem — tell us the new day and time here, at least 2 hours before your appointment, and we'll move it.",
    ],
    [
      'female, lady, woman therapist, female doctor, lady physio',
      'Yes, we have female physiotherapists. Just mention it when you book.',
    ],
    [
      'hurt, hurts, does it hurt, painful, is it painful',
      "Physiotherapy is usually comfortable. You may feel mild soreness after the first sessions — that's normal and settles quickly.",
    ],
  ],
  salon: [
    [
      'walk in, walk-in, without appointment, without booking',
      'Walk-ins are welcome when a chair is free, but booking ahead guarantees your time.',
    ],
    [
      'how long, how much time, duration',
      "Most services take 30–60 minutes — we'll tell you the exact time when you book.",
    ],
    [
      'cancel, reschedule, change appointment, postpone, change time',
      "No problem — tell us the new day and time here, at least 2 hours before, and we'll move it.",
    ],
    [
      'which products, brand, products used',
      'We use professional, skin-friendly products. Ask us about a specific brand anytime.',
    ],
    [
      'bridal, wedding makeup, bride, party makeup',
      'Yes, we do bridal and party makeup — please book at least a week ahead.',
    ],
  ],
  ecommerce: [
    [
      'delivery time, when will i get, how many days delivery, shipping time, when will it arrive',
      'Orders are delivered in 3–5 working days across India (1–2 days in our city). You get a tracking link on WhatsApp as soon as it ships 🚚',
    ],
    [
      'cod, cash on delivery, pay on delivery',
      'Yes, cash on delivery is available on most orders. You can also pay by UPI or card.',
    ],
    [
      'return, exchange, refund, replace, wrong size, damaged',
      'Easy returns within 7 days of delivery 👍 Send us a photo of the item and your order number here and we will arrange a pickup or exchange.',
    ],
    [
      'track, tracking, where is my order, order status, not received',
      'Please send your order number or the phone number used to order, and we will check the status for you right away.',
    ],
    [
      'size, size chart, fitting, measurements',
      'Tell us your usual size or your measurements and we will suggest the right fit. Size charts are on every product page.',
    ],
    [
      'offer, discount, coupon, sale',
      'Our current offers are shown on the products. Follow us here — we share new offers with our WhatsApp customers first 🎁',
    ],
  ],
  retail: [
    [
      'open, timing, opening hours, closing time, today open, sunday',
      'We are open every day from 10 am to 9 pm. Come in anytime 😊',
    ],
    [
      'location, address, where is the shop, directions, parking',
      'You will find us at our shop address shown in our profile — parking is available nearby. Want me to send the map location?',
    ],
    ['exchange, return, bill', 'Exchanges are welcome within 7 days with the bill and tags attached.'],
    [
      'home delivery, deliver, courier',
      'Yes, we deliver in the city and courier across India. Tell us what you would like and your pincode.',
    ],
    [
      'stock, available, in stock, do you have',
      'Tell me the item (a photo helps!) and I will check if it is in stock right away.',
    ],
  ],
  restaurant: [
    ['menu, what do you have, items, dishes', 'Here is our menu 😋 Tap any dish to see the details and price.'],
    [
      'delivery area, do you deliver, deliver to, pincode',
      'We deliver within about 6 km. Send your location or area name and we will confirm.',
    ],
    [
      'veg, vegetarian, vegan, jain, non veg',
      'Yes — we have plenty of vegetarian dishes, marked 🟢 in our menu. Ask us for vegan or Jain options.',
    ],
    [
      'table, reserve, booking a table, book table, seats',
      'Sure! Tell us the day, time and number of people and we will reserve your table.',
    ],
    [
      'timing, open, closing, lunch time, dinner time',
      'We are open for lunch 12–3:30 pm and dinner 7–11 pm, every day.',
    ],
    [
      'how long, delivery time, when will food come',
      'Food usually reaches you in 30–45 minutes, depending on distance.',
    ],
  ],
  fitness: [
    [
      'trial, free trial, demo, first class',
      'Yes! Your first session is a free trial. Tell us a day and time that suits you.',
    ],
    [
      'timing, batch, morning batch, evening batch',
      'We have morning (6–10 am) and evening (5–9 pm) batches, Monday to Saturday.',
    ],
    ['trainer, personal trainer, pt', 'Personal training is available with certified trainers — ask us for the plans.'],
    [
      'membership, monthly, quarterly, yearly, plans',
      'We have monthly, quarterly and yearly plans — longer plans cost less per month. Shall I share the details?',
    ],
    ['ladies, women, female trainer', 'Yes, we have ladies batches and female trainers.'],
  ],
  education: [
    [
      'demo, demo class, trial class, free class',
      'Yes, you can join a free demo class first. Tell us the course and a convenient day and time.',
    ],
    [
      'batch, timing, schedule, weekend batch',
      'We run weekday and weekend batches, morning and evening. Which suits you better?',
    ],
    ['online, offline, classroom, zoom', 'Classes are available both online and in our classroom.'],
    ['certificate, certification', 'Yes, you get a certificate when you complete the course.'],
    [
      'syllabus, topics, what will i learn, course details',
      'Tell me which course you are interested in and I will send the full syllabus 📄',
    ],
  ],
  realestate: [
    [
      'site visit, visit, see the property, show me',
      'We would be happy to arrange a site visit 🏠 Tell us a day and time that suits you.',
    ],
    [
      'loan, home loan, bank, emi',
      'The project is approved by leading banks and we help you with the home loan process.',
    ],
    [
      'location, where, distance, nearby',
      'The project is well connected — schools, hospitals and shops are nearby. Want me to send the location?',
    ],
    [
      'documents, approval, rera, legal',
      'All approvals are in place and documents are available for verification at our office.',
    ],
    [
      'possession, ready to move, handover',
      'Ask us about possession dates — we have ready-to-move and under-construction options.',
    ],
  ],
  repairs: [
    [
      'service area, do you come, home service, visit',
      'Yes, we come to your home or office in the city. Tell us your area and a good time.',
    ],
    [
      'visit charge, inspection charge, service charge',
      'A small visit charge applies, which is adjusted in the repair bill if you go ahead.',
    ],
    ['warranty, guarantee', 'Every repair comes with a service warranty — the period depends on the work and parts.'],
    [
      'same day, urgent, today',
      'Same-day visits are often possible — tell us the problem and your location and we will check.',
    ],
    [
      'spare, parts, original parts',
      'We use original or high-quality compatible parts, and tell you the cost before replacing anything.',
    ],
  ],
};

// Business types: which bot wording (products vs services) and which answers and goals fit
const CATEGORIES = {
  ecommerce: {
    label: 'Online store / e-commerce',
    icon: 'bag',
    type: 'shop',
    answers: 'ecommerce',
    goals: ['followup', 'lead', 'order', 'review', 'winback', 'team'],
  },
  retail: {
    label: 'Shop / showroom',
    icon: 'bag',
    type: 'shop',
    answers: 'retail',
    goals: ['followup', 'lead', 'order', 'review', 'team'],
  },
  restaurant: {
    label: 'Restaurant / café / cloud kitchen',
    icon: 'bag',
    type: 'shop',
    answers: 'restaurant',
    goals: ['followup', 'order', 'review', 'team'],
  },
  clinic: {
    label: 'Clinic / physiotherapy / dental',
    icon: 'calendar',
    type: 'services',
    answers: 'clinic',
    goals: ['followup', 'reminder', 'after', 'noshow', 'team'],
    rebook_days: 7,
    visit: 'session',
  },
  salon: {
    label: 'Salon / spa / beauty',
    icon: 'calendar',
    type: 'services',
    answers: 'salon',
    goals: ['followup', 'reminder', 'after', 'noshow', 'team'],
    rebook_days: 30,
    visit: 'visit',
  },
  fitness: {
    label: 'Gym / yoga / fitness',
    icon: 'calendar',
    type: 'services',
    answers: 'fitness',
    goals: ['followup', 'reminder', 'noshow', 'team'],
    rebook_days: 14,
    visit: 'session',
  },
  education: {
    label: 'Coaching / tuition / courses',
    icon: 'calendar',
    type: 'services',
    answers: 'education',
    goals: ['followup', 'reminder', 'noshow', 'team'],
    visit: 'class',
  },
  realestate: {
    label: 'Real estate',
    icon: 'calendar',
    type: 'services',
    answers: 'realestate',
    goals: ['followup', 'reminder', 'after', 'team'],
    visit: 'site visit',
  },
  repairs: {
    label: 'Repairs / home services',
    icon: 'calendar',
    type: 'services',
    answers: 'repairs',
    goals: ['followup', 'reminder', 'after', 'team'],
    visit: 'visit',
  },
  mixed: {
    label: 'Products and services (e.g. salon that sells products, clinic with pharmacy, repair shop with parts)',
    icon: 'grid',
    type: 'both',
    answers: '',
    goals: ['followup', 'lead', 'order', 'reminder', 'noshow', 'team'],
    visit: 'appointment',
  },
  other: { label: 'Other business', icon: 'grid', type: 'shop', answers: '', goals: ['followup', 'lead', 'team'] },
};

const GOALS = {
  followup: {
    label: 'Follow up new enquiries',
    desc: 'A new customer who hasn’t ordered or booked after 3 hours gets a friendly nudge.',
  },
  lead: {
    label: 'Follow up interested customers',
    desc: 'Someone who asked about a product but didn’t order hears from you again the next day.',
  },
  order: {
    label: 'New order → alert your team',
    desc: 'Every catalog order alerts the team and connected apps (Slack, Sheets…).',
  },
  review: {
    label: 'Ask for a review after delivery',
    desc: '2 days after you move a customer to “customer”, ask how it went; unhappy answers go straight to you.',
  },
  reminder: {
    label: 'Appointment reminders',
    desc: 'A reminder 24 hours and 2 hours before each confirmed appointment, with “I’ll be there / Change time”.',
  },
  after: {
    label: 'After the visit: feedback and rebooking',
    desc: 'Thanks and a quick rating after a visit is marked done; later, a reminder to book the next one.',
  },
  noshow: { label: 'Missed appointment → rebook', desc: 'A kind “we missed you” with a button to pick another time.' },
  winback: {
    label: 'Win back quiet customers',
    desc: 'After 45 days without a message, an approved template with an offer (choose the template first).',
  },
  team: {
    label: 'Never keep customers waiting',
    desc: 'If a chat waits 15 minutes for your team: a polite “we’ll be right with you” and an alert.',
  },
};

// ---------- recipes ----------
const T = (text) => ({ type: 'text', text });
const W = (amount, unit, at) => ({ type: 'wait', amount, unit, ...(at ? { at } : {}) });
const B = (text, ...buttons) => ({
  type: 'buttons',
  text,
  buttons: buttons.map(([title, id]) => ({ title, id: id || '' })),
});
const IF = (check, value, negate) => ({
  type: 'condition',
  check,
  ...(value ? { value } : {}),
  ...(negate ? { negate: true } : {}),
});
const wf = (name, trigger, steps, o = {}) => ({
  name,
  trigger,
  steps,
  active: o.active !== false,
  stop_on_reply: Boolean(o.stop),
  once: Boolean(o.once),
  audience: o.audience || {},
  description: o.desc || '',
});

function recipes(goal, cat) {
  const svc = cat.type === 'services';
  const visit = cat.visit || 'appointment';
  switch (goal) {
    case 'followup':
      return [
        wf(
          'Follow up new enquiries',
          { type: 'contact.created' },
          cat.type === 'both'
            ? [
                W(3, 'hours'),
                IF('ordered', '', true),
                IF('booked', '', true),
                B(
                  'Hi {{name}} 👋 Looking for something? Tap below to see our products and services, or book an appointment.',
                  ['See the list', 'menu'],
                  ['Book appointment'],
                  ['Talk to us', 'agent'],
                ),
              ]
            : svc
              ? [
                  W(3, 'hours'),
                  IF('booked', '', true),
                  B(
                    'Hi {{name}} 😊 Would you like to book a ' +
                      visit +
                      ' at {{business}}? Reply with a day and time, or tap below.',
                    ['Book appointment'],
                    ['Our services', 'menu'],
                    ['Talk to us', 'agent'],
                  ),
                ]
              : [
                  W(3, 'hours'),
                  IF('ordered', '', true),
                  B(
                    'Hi {{name}} 👋 Still looking for something? Tap below to see what we have, or just tell me what you need.',
                    ['See products', 'menu'],
                    ['Talk to us', 'agent'],
                  ),
                ],
          { stop: true, once: true, desc: 'Stops as soon as the customer replies.' },
        ),
      ];
    case 'lead':
      return [
        wf(
          'Follow up interested customers',
          { type: 'stage.changed', value: 'hot lead' },
          [
            W(20, 'hours'),
            IF('stage', 'hot lead'),
            IF('ordered', '', true),
            B(
              'Hi {{name}}, any questions before you order? I’m happy to help right here 😊',
              ['Order now', 'agent'],
              ['See products', 'menu'],
            ),
          ],
          { stop: true, desc: 'Sent within the 24-hour window, so no template is needed.' },
        ),
      ];
    case 'order':
      return [
        wf('New order → alert the team', { type: 'order.received' }, [
          { type: 'notify', text: 'New order from {{name}} — confirm payment and delivery:\n{{order}}' },
          { type: 'tag', value: 'new order' },
        ]),
      ];
    case 'review':
      return [
        wf(
          'Ask for a review',
          { type: 'stage.changed', value: 'customer' },
          [
            W(2, 'days', '11:00'),
            B(
              'Hi {{name}}, how was everything with your order from {{business}}? 😊',
              ['😍 Loved it', 'review:great'],
              ['🙂 It was OK', 'review:ok'],
              ['😕 Not happy', 'review:bad'],
            ),
          ],
          { once: true, desc: 'Outside the 24-hour window add a template to the message step, or it is skipped.' },
        ),
        ...feedbackReplies(),
      ];
    case 'reminder':
      return [
        wf(
          'Reminder 24 hours before',
          { type: 'appointment.before', hours: 24 },
          [
            B(
              'Hi {{name}} 👋 A reminder of your ' + visit + ' at {{business}}:\n📅 *{{service}}* — *{{when}}*',
              ['✅ I’ll be there', 'appt:yes'],
              ['📅 Change time', 'appt:change'],
            ),
          ],
          { desc: 'Outside the 24-hour window add an approved reminder template to the step.' },
        ),
        wf('Reminder 2 hours before', { type: 'appointment.before', hours: 2 }, [
          T('See you soon, {{name}}! Your ' + visit + ' (*{{service}}*) is at *{{when}}* 😊'),
        ]),
        wf('Reply: I’ll be there', { type: 'keyword', value: 'appt:yes, i’ll be there, i will be there' }, [
          T('Great, see you then! 😊'),
          { type: 'tag', value: 'confirmed by customer' },
        ]),
        wf('Reply: Change time', { type: 'keyword', value: 'appt:change, change time, reschedule' }, [
          T('Of course — which day and time would suit you better? Our team will move it for you 📅'),
          { type: 'notify', text: '{{name}} wants to change the time of their appointment' },
        ]),
      ];
    case 'after': {
      const out = [
        wf(
          'After the visit: feedback',
          { type: 'appointment.done' },
          [
            W(3, 'hours'),
            B(
              'Thank you for visiting {{business}}, {{name}} 🙏 How was your ' + visit + '?',
              ['😍 Very good', 'review:great'],
              ['🙂 It was OK', 'review:ok'],
              ['😕 Not happy', 'review:bad'],
            ),
          ],
          { desc: 'Sent within the 24-hour window when the patient wrote recently; otherwise add a template.' },
        ),
        ...feedbackReplies(),
      ];
      if (cat.rebook_days)
        out.push(
          wf(
            'Time for the next ' + visit,
            { type: 'appointment.done' },
            [
              W(cat.rebook_days, 'days', '10:30'),
              IF('booked', '', true),
              { type: 'template', template: '', template_params: '{{name}}' },
            ],
            {
              active: false,
              desc: `${cat.rebook_days} days later — needs an approved template (WhatsApp’s 24-hour rule). Choose it, then switch on.`,
            },
          ),
        );
      return out;
    }
    case 'noshow':
      return [
        wf(
          'Missed appointment → rebook',
          { type: 'appointment.no_show' },
          [
            W(1, 'hours'),
            B(
              'We missed you today, {{name}} 😊 Would you like to pick another time?',
              ['Book again'],
              ['Talk to us', 'agent'],
            ),
          ],
          { desc: 'Outside the 24-hour window add a template, or it is skipped.' },
        ),
      ];
    case 'winback':
      return [
        wf(
          'Win back quiet customers',
          { type: 'inactive', days: 45 },
          [
            { type: 'template', template: '', template_params: '{{name}}' },
            { type: 'tag', value: 'win-back sent' },
          ],
          {
            active: false,
            once: true,
            desc: 'Needs an approved marketing template with your offer. Choose it, then switch on.',
          },
        ),
      ];
    case 'team':
      return [
        wf('Never keep customers waiting', { type: 'chat.waiting', minutes: 15 }, [
          T('Thanks for waiting, {{name}} 🙏 Someone from our team will reply in a few minutes.'),
          { type: 'notify', text: '{{name}} has been waiting 15 minutes for a reply' },
        ]),
      ];
    default:
      return [];
  }
}
function feedbackReplies() {
  return [
    wf('Reply: happy customer', { type: 'keyword', value: 'review:great, loved it, very good' }, [
      T('Thank you so much, {{name}}! 😍 It would mean a lot if you shared a review: {{review_link}}'),
      { type: 'tag', value: 'happy' },
    ]),
    wf('Reply: OK', { type: 'keyword', value: 'review:ok, it was ok' }, [
      T('Thanks for telling us, {{name}}. What could we do better? Your reply goes straight to our team 🙏'),
      { type: 'tag', value: 'feedback: ok' },
    ]),
    wf('Reply: not happy', { type: 'keyword', value: 'review:bad, not happy' }, [
      T('We’re really sorry, {{name}} 🙏 Someone from our team will call or message you shortly to put it right.'),
      { type: 'tag', value: 'unhappy' },
      { type: 'notify', text: '{{name}} is not happy — please reach out', pause_bot: true },
    ]),
  ];
}

/** Workflows for a business type and chosen goals (feedback replies only once). */
function build(catKey, goals) {
  const cat = CATEGORIES[catKey] || CATEGORIES.other;
  const out = [];
  const names = new Set();
  for (const g of goals)
    for (const w of recipes(g, cat)) if (!names.has(w.name)) names.add(w.name), out.push({ ...w, category: catKey });
  return out;
}

module.exports = { ANSWERS, CATEGORIES, GOALS, build };
