# WhatsApp Automation CRM

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/lcmproductionspvtltd/whatsapp-automation-crm)

**Live demo:** https://claude.ai/artifact/RUAyyiu2T5MNpYDtNK583A. It's the real dashboard with sample data, and "Test the bot" runs the real bot engine in your browser. Nothing is sent to WhatsApp. To build the demo yourself: `node tools/build-demo.js`, then serve the `demo/` folder.

A self-contained WhatsApp CRM for any business, built on the **official WhatsApp Business Cloud API** from Meta.
No unofficial libraries and no WhatsApp Web scraping, so your number isn't at risk from that.

- **No database.** Everything is saved as plain `.json` files in the `data/` folder. Back up by copying that folder.
- **No PHP and no `npm install`.** One Node.js file (`server.js`) with zero dependencies, plus an HTML/CSS/JS dashboard.
- **Runs anywhere:** on your desktop (Windows, Mac, Linux), in the cloud (Render, a VPS, any Docker host) or with cPanel's *Setup Node.js App*.
- **Mobile-friendly, light and dark mode.** Open it on your phone, and "Add to Home screen" to use it like an app.
- **Username and password login.** Each account connects its own WhatsApp number.

---

## What it does

| | |
|---|---|
| 💬 **Inbox** | Every WhatsApp message (customer, bot, you, and your phone app in coexistence mode), with photos, videos, files and live ✓ / ✓✓ / blue ticks. |
| 🎤 **Voice notes** | Record a voice note right in the browser (phone or desktop) and it arrives as a **real WhatsApp voice note** (mic icon, transcription). Customers' voice notes play in the inbox with speed control. Recordings are converted to Ogg/Opus by a built-in converter, no extra software needed. |
| 🧠 **Understands questions** | Works out which product a customer means (even with typos like "sare") and what they're asking: price, availability, size, colour, material, discount, photos, order, delivery, payment, returns, address or timings. Understands **English, Hinglish ("kitne ka hai"), Malayalam ("സാരിയുടെ വില എത്രയാണ്?") and Manglish ("saree ethra aanu", "delivery eppo kittum")**. Fully offline: no AI service and no per-message cost. |
| 🌴 **Malayalam replies** | Customers who write in Malayalam get Malayalam replies. The built-in texts and buttons are translated, and every product or business answer has an optional Malayalam version. Settings → Language can also be set to always English or always Malayalam. |
| 💬 **Per-product answers** | For every product, add answers to each kind of question as **text and/or your own voice note** (e.g. Colours → "Red, maroon and blue 😍" + voice). Add custom questions too ("blouse, stitching" → your reply). Price and availability are answered automatically. |
| 🧷 **Remembers the conversation** | "Saree price?" then "which colours?" is answered about the saree. If it isn't sure which product, it asks and then answers the original question. A plain "yes" after "Would you like to order?" places the order. |
| 🙂 **Chats like a person** | Shows WhatsApp's real **"typing…"** indicator, pauses for a natural typing time, greets by time of day ("Good evening Anita!"), varies its wording, and handles thanks, bye and how-are-you. It is always honest: asked "are you a bot?", it says so and offers a real person. |
| 🏢 **Business answers** | Delivery, payment, returns, address, timings and your own custom questions, once for the whole business, as text and/or voice. |
| 🙋 **Flags what it can't answer** | It tells the customer it will check, and puts the chat under **"Needs you"** in the inbox. |
| 🧪 **Test your bot** | A pretend WhatsApp chat inside the dashboard: type like a customer and see exactly what the bot would reply. Nothing is sent. |
| 🛍️ **Product auto-replies** | Add products with a photo, price, description, keywords, a **pre-recorded voice note**, a video and a PDF. When a customer types the product name or a keyword, the bot sends all of it automatically. |
| 📋 **Product menu** | New customers and "hi / menu" get a tappable WhatsApp list of your products. |
| ✅ **Order buttons** | *Order now · More products · Talk to agent* follow every product. "Order now" marks the customer as a **hot lead** and passes the chat to you. |
| ⚡ **Custom flows** | e.g. *message contains "price, rate"* → send text + PDF + voice note + menu. |
| 👤 **Human take-over** | "agent / human" pauses the bot for that chat. One tap resumes it. |
| 👥 **CRM** | Stages, tags, notes, CSV export. |
| 📋 **Templates** | Message new numbers, or customers after 24 hours, with your Meta-approved templates. |
| 📲 **One-click connect + coexistence** | Meta's official Embedded Signup popup is built in: connect a new number, or keep using the **WhatsApp Business app** on the same number while the CRM automates it. Contacts and up to 6 months of chats are imported, and the bot pauses when you reply from your phone. |
| 🔑 **Accounts** | Username/password logins. Each account has its own number, chats, products and flows. The owner can turn public sign-up on or off and create or remove accounts. |

## Keeping your business number safe

- **24-hour rule:** normal replies only within 24h of the customer's last message. After that, only approved templates can be sent (enforced).
- **Opt-out:** `STOP` unsubscribes and `START` resubscribes. The bot never messages opted-out people.
- **No spam loops:** a per-customer rate limit, a cooldown on "didn't understand" replies, no replies to reactions, and duplicate events are ignored.
- **Signed webhooks:** with your App Secret set, only Meta can post messages into your account.
- **No bulk blasting.**

Meta restricts numbers mostly when people **block or report** them. Message only people who contacted you or agreed to hear from you. The Connect page shows your **quality rating**.

---

## 1. Run it

You only need **Node.js 18 or newer**: download the LTS version from <https://nodejs.org>.

### On your desktop
- **Windows:** double-click `start-windows.bat`.
- **Mac:** double-click `start-mac.command` (the first time: right-click → Open).
- **Linux / terminal:** `node server.js`

The browser opens at <http://localhost:3000>. The terminal also prints an address like `http://192.168.1.5:3000` that you can open **on your phone** on the same Wi-Fi.

Create the first account (it becomes the **owner**), then go to **Connect** and add your WhatsApp number.

> **Desktop + internet, built in:** the launchers start the app with `--tunnel`, which opens a free, secure Cloudflare tunnel (Cloudflare's official `cloudflared` is downloaded automatically the first time). Your computer gets a public `https://….trycloudflare.com` address. The **Connect** page shows the matching Callback URL to paste in Meta, and you can open the same address on your phone from anywhere, voice recording included. Run it yourself with `node server.js --tunnel`. This quick-tunnel address changes each time the app restarts, so paste the new one in Meta when it does. For a fixed address that stays up around the clock, use the cloud (below) or a named Cloudflare tunnel with `PUBLIC_URL`.

### In the cloud: Render
1. In Render: **New → Blueprint** → pick this repository. It reads `render.yaml` (Node + a 1 GB disk for your JSON data).
2. Open the URL Render gives you, create your account and connect your number. The webhook address on the Connect page is already correct.

> The free Render plan has no disk (data is wiped on every deploy) and sleeps when idle, which delays replies. Use **Starter**.

### Other places
- **cPanel:** *Setup Node.js App* → Node 18+ → Application root = this folder → Startup file = `server.js` → Create. (Add an env var `DATA_DIR` pointing to a folder outside `public_html` if you like.)
- **VPS / Docker:** `docker build -t wacrm . && docker run -d -p 3000:3000 -v wacrm-data:/data wacrm`
- **Settings via env vars:** `PORT` (default 3000), `DATA_DIR` (default `./data`), `PUBLIC_URL` (forces the webhook address shown).

## 2. Connect a WhatsApp number (one time, about 20 minutes)

The **Connect** page walks you through it:

1. <https://developers.facebook.com/apps> → **Create app** → **Business** → add **WhatsApp**.
2. **WhatsApp → API Setup → Add phone number**, then verify it by SMS or call. Copy the **Phone number ID** and **WhatsApp Business Account ID**.
3. Create a permanent token: **Business settings → System users** → Add → *Add assets* (your app) → **Generate token** with `whatsapp_business_messaging` + `whatsapp_business_management`.
4. **App settings → Basic** → copy the **App secret**.
5. Paste them on the Connect page → **Connect my WhatsApp number**. It checks them with WhatsApp straight away.
6. In Meta: **WhatsApp → Configuration → Webhook → Edit**. Paste the **Callback URL** and **Verify token** shown on the Connect page → *Verify and save* → subscribe to **messages** (plus **smb_message_echoes** if you use coexistence).
7. Add a payment method in WhatsApp Manager and switch the app to **Live**.

Send "hi" to your business number from another phone. The welcome message and product list arrive, and the chat appears in the inbox.

> A number on the official API can't be logged in to the normal WhatsApp app at the same time, unless Meta onboards it in **coexistence** mode with the WhatsApp Business app.

## Keep your WhatsApp Business app on the same number (coexistence)

Coexistence lets one number work in the **WhatsApp Business app on your phone and this CRM at the same time**. It's Meta's official feature. You can't switch it on in Meta Business Suite: it only works through Meta's **Embedded Signup** popup, run by a Meta **Tech Provider** app. This CRM includes that popup, so once your Meta app is set up as a Tech Provider, every account gets a **Connect in one click** button.

### A. One-time setup in Meta (owner)
1. **Verify your business:** [business.facebook.com](https://business.facebook.com) → Settings → Business info / Security centre → **Start verification** (company documents and website).
2. **Create the app:** [developers.facebook.com/apps](https://developers.facebook.com/apps) → Create app → type **Business** → link it to your verified business portfolio → add **WhatsApp**.
3. **Become a Tech Provider:** in the app dashboard, under WhatsApp, follow **Become a Tech Provider** (or Meta's *Tech Provider onboarding* guide). Then request **Advanced access** in App Review for `whatsapp_business_management` and `whatsapp_business_messaging`. Until that's approved, only people with a role on your app (admins, developers, testers) can use the popup, which is enough to connect your own number.
4. **Create the signup configuration:** App dashboard → **Facebook Login for Business → Configurations → Create** → login variation **Embedded Signup** → choose WhatsApp Cloud API and the two permissions above. Copy the **Configuration ID**.
5. **App settings → Basic:** copy the **App ID** and **App secret**. Add your CRM domain (e.g. `your-crm.onrender.com`) to **App Domains**. Under Facebook Login for Business → Settings, add it to **Allowed domains for the JavaScript SDK**. It must be https.
6. **Webhook:** App → WhatsApp → **Configuration**. Paste the Callback URL and Verify token from the CRM's **Accounts → Meta app** card, then subscribe to **messages, smb_message_echoes, history, smb_app_state_sync, account_update**.
7. **In the CRM:** go to **Accounts → Meta app**, enter the App ID, Configuration ID and App secret, then save.

### B. Connect a number that's already in the WhatsApp Business app
1. Update **WhatsApp Business** on your phone to the latest version, and keep the phone nearby.
2. In the CRM, go to **Connect → "I already use this number in the WhatsApp Business app"**.
3. In Meta's popup, log in with Facebook, choose your business, then enter the number. Meta then asks you to confirm on the phone: scan the code shown, or approve in WhatsApp Business.
4. Done. The CRM asks Meta for your contacts and **up to 6 months of chat history**, which appear in the inbox over the next minutes. If anything is missing, Connect → **Import contacts & chat history again** (Meta only accepts this for a short time after connecting).

### What changes for you
- Messages you send from the phone show in the inbox as **From phone**. The bot then stays quiet in that chat for 2 hours (Settings → *After you reply from your phone*), so you never talk over each other.
- **Open the WhatsApp Business app at least every 13 days**, or Meta disconnects the number from the API.
- Groups, broadcast lists, disappearing and view-once messages stay on the phone only. API throughput is lower than for API-only numbers (fine for a shop).
- Messages from the phone app stay free. Messages the bot and CRM send use normal WhatsApp API pricing.
- To stop: in the WhatsApp Business app, go to **Settings → Account → Business Platform → Disconnect**.

> **Other ways to use an existing number:** a regular (non-Business) WhatsApp number, or a Business number you don't want to keep in the app, has to be **deleted from the app** first and then connected as a new number. That loses its chat history on the phone. Using a fresh SIM for the CRM is the simplest option of all.

## 3. Daily use

- **Products:** add a photo, price, description and the **keywords customers actually type**. Then tap **Record voice note** (or upload MP3, M4A, OGG, AAC or AMR, up to 16 MB).
- **Microphone:** browsers allow recording only on `https://` or `http://localhost`. On a phone, open the cloud (https) address to record.
- **Product answers:** open a product → *Answers to customer questions* → add Colours, Size, Material… with your reply text and/or a recorded voice reply. Add more versions of a reply separated by a line with `---` and the bot picks one at random.
- **Automation:** fill in *Business answers* (delivery, payment, address…), then click **Test your bot** and chat like a customer. *Custom rules* run before everything else, for special cases.
- **Settings → Talk like a person:** typing indicator, typing pauses, assistant name and time zone.
- **Inbox:** "👤 Needs human" lists chats waiting for you. **Take over** pauses the bot and **Resume bot** turns it back on. 🛍️ sends a product by hand.
- **Settings:** edit the welcome, fallback, hand-over and opt-out texts, and change your password.

## Selling it

- **One server, many clients:** keep sign-up off (Accounts page) and create an account for each client. Each connects their own number. Everything is stored separately under `data/ws/<account-id>/`.
- **Or one copy per client:** give each client their own folder or Render service.
- **White-label:** change the colours at the top of `public/style.css`.

## Files

```
server.js            web server (zero dependencies)
lib/store.js         JSON-file storage (atomic writes)
lib/auth.js          accounts, passwords (scrypt), sessions
lib/ws.js            per-account data + default bot texts
lib/wa.js            official WhatsApp Cloud API client
lib/messenger.js     sending + 24h / opt-out rules
lib/brain.js         understands messages: products (typo-tolerant), questions (English + Hinglish)
lib/bot.js           conversation engine: answers, memory, human-like replies, test mode
lib/webhook.js       receives WhatsApp events, routes them to the right account
lib/tunnel.js        desktop hosting over the internet (Cloudflare quick tunnel)
lib/ogg.js           converts browser recordings (WebM/Opus) to WhatsApp voice notes (Ogg/Opus)
lib/api.js           JSON API for the dashboard
public/              dashboard (index.html, app.js, style.css)
demo/, tools/        live demo (sample data, bot runs in the browser) + its build script
data/                created automatically: accounts.json, sessions.json, ws/<id>/{settings,contacts,products,rules}.json, chats/, uploads/
```

## Troubleshooting

| Problem | Fix |
|---|---|
| Webhook won't verify | Use the exact Callback URL + Verify token from the Connect page, over **https**. On a desktop, use the tunnel. |
| Messages reach Meta but not the inbox | Check the **messages** webhook field is subscribed, and that the App secret is from the **same** Meta app. Run with `WA_LOG_WEBHOOKS=1` to print raw events. |
| "[190] … access token" | The token expired. Use a System User permanent token. |
| "[131047] Re-engagement message" | More than 24h passed. Send a template. |
| "[131030] Recipient not in allowed list" | The app is in test mode. Add the number in API Setup, or go Live. |
| Port already in use | Run with another port, e.g. `PORT=4000 node server.js` (Windows: `set PORT=4000 && node server.js`). |
