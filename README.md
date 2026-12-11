# WhatsApp Automation CRM

A self-hosted WhatsApp CRM for any business, built on the **official WhatsApp Business Cloud API** from Meta.
No unofficial libraries and no WhatsApp Web scraping, so your number isn't at risk from that.

**Built with:** HTML + CSS + plain JavaScript for the dashboard, plus a few small PHP files and a built-in SQLite database file.
There's no Node, no npm, no build step and no MySQL to set up. It runs on **any cPanel hosting**, on your own computer, or on **Render**.

---

## What it does

| | |
|---|---|
| 💬 **Team inbox** | Every WhatsApp message (customer, bot, agent, and your phone app in coexistence mode) in one place, with photos, voice notes, videos and files. Live ✓ / ✓✓ / blue-tick status. |
| 🛍️ **Product auto-replies** | Add products with a photo, price, description, keywords, a **pre-recorded voice note**, a video and a PDF brochure. When a customer types the product name or a keyword, the bot sends all of it automatically. |
| 📋 **Product menu** | New customers and "hi / menu" get a WhatsApp list of your products. Tapping one sends its full details. |
| ✅ **Order buttons** | Each product ends with *Order now · More products · Talk to agent*. "Order now" marks the contact as a **hot lead**, tags the product and hands the chat to your team. |
| ⚡ **Custom flows** | Rules like *"message contains price, rate → send price list PDF + voice note + menu"*. Steps can be text, photo, audio, video, document, product, menu, buttons, hand-over, tag or stage. |
| 👤 **Human hand-over** | "agent / human" (or a button) pauses the bot for that chat so a person can reply. One click resumes it. |
| 👥 **CRM** | Contacts with stages (new → interested → hot lead → customer), tags, notes and a CSV export. |
| 📋 **Templates** | Start new chats and message customers after 24 hours with your Meta-approved templates. |
| 🧑‍💼 **Team** | Admin and agent logins. |

## Keeping your business number safe

The system enforces WhatsApp's Business Messaging Policy for you:

- **24-hour rule:** free-form replies only within 24h of the customer's last message. After that, only approved templates can be sent, and the dashboard blocks anything else.
- **Opt-out:** `STOP` unsubscribes instantly (`START` resubscribes). The bot never messages opted-out contacts.
- **No spam loops:** a per-customer rate limit (8 bot messages a minute by default), a cooldown on "didn't understand" replies (once every 10 min), no replies to reactions, and duplicate webhook events are ignored.
- **Signed webhooks:** with the App Secret set, only Meta can post to your webhook.
- **No bulk blasting.** Templates go to one person at a time.

Meta bans numbers mostly because users **block or report** them. Message only people who contacted you or agreed to hear from you, keep replies useful, and watch the **quality rating** (Settings → Test connection shows it).

---

## 1. Meta / WhatsApp setup (one time, about 20 minutes)

1. Go to <https://developers.facebook.com/apps> → **Create app** → type **Business** → add the **WhatsApp** product.
2. In **WhatsApp → API Setup**, add and verify your business phone number. Copy the **Phone number ID** and **WhatsApp Business Account ID**.
   > A number registered on the Cloud API can't be used in the normal WhatsApp app at the same time, unless you onboard it with Meta's *coexistence* option for the WhatsApp Business app. In coexistence mode, messages you send from your phone also appear in this inbox.
3. Create a **permanent token**: Business Settings → Users → **System users** → Add (Admin) → *Add assets* → your app (full control) → **Generate token** with `whatsapp_business_messaging` and `whatsapp_business_management` permissions. (The 24-hour test token stops working the next day.)
4. **App settings → Basic** → copy the **App secret**.
5. Install this CRM (section 2), open **Settings**, paste the values above and click **Test connection**.
6. Back in Meta: **WhatsApp → Configuration → Webhook → Edit**. Paste the **Callback URL** and **Verify token** shown on the Settings page → *Verify and save* → **Manage** → subscribe to **messages**. (For coexistence also subscribe to **smb_message_echoes**.)
7. Add a payment method in WhatsApp Manager and switch the app to **Live** mode.

Send "hi" to your business number from another phone. The welcome message and product list should arrive, and the chat appears in the inbox.

## 2. Install

### Option A: cPanel (shared hosting)
1. Download this repo as a ZIP (**Code → Download ZIP**).
2. cPanel → **File Manager** → `public_html` (or a subdomain folder like `crm.yourdomain.com`) → **Upload** the ZIP → **Extract**.
3. cPanel → **MultiPHP Manager**: choose **PHP 8.1 or newer**. The usual extensions (`pdo_sqlite`, `curl`, `mbstring`) are on by default.
4. Make sure **SSL** is on (cPanel → SSL/TLS Status → AutoSSL). Meta only accepts `https://` webhooks.
5. Open `https://yourdomain.com/` and create the admin account. Done.

The database and media live in `data/`, which is blocked from the web by `.htaccess`. To back up, download the `data/` folder.

### Option B: on your computer
```bash
php -S localhost:8000
```
Open <http://localhost:8000>. To receive real WhatsApp messages locally, expose it with a tunnel (e.g. `cloudflared tunnel --url http://localhost:8000` or `ngrok http 8000`) and use the https URL as the webhook.

### Option C: Render
1. On Render: **New → Blueprint** → pick this repository. It reads `render.yaml` (Docker + a 1 GB persistent disk for your data).
2. When it's live, open the URL, create the admin account and finish **Settings**.
   You can also put the credentials in Render environment variables (`WA_PHONE_NUMBER_ID`, `WA_BUSINESS_ACCOUNT_ID`, `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`). Those then override the Settings page.

> Render's free plan has no persistent disk (data is wiped on each deploy) and it sleeps when idle, which delays replies. Use the **Starter** plan for real use.

## 3. Daily use

- **Products:** add each product with a photo, price, description and **keywords** customers actually type (e.g. `red saree, silk saree, saree price`). Upload your recorded voice note (MP3, M4A, OGG, AAC or AMR, up to 16 MB).
- **Flows:** add rules for common questions (price, location, delivery, timings). Rules run top to bottom by priority, before the built-in flow.
- **Inbox:** "👤 Needs human" shows chats waiting for a person. Click **Take over** to pause the bot, reply, then **Resume bot**. 🛍️ in the composer sends a product card by hand.
- **Settings → Bot replies:** edit the welcome, fallback, hand-over and opt-out texts. `{{name}}` and `{{business}}` are filled in automatically.

## Selling this to clients

Each client gets their **own copy** (their own cPanel folder, subdomain or Render service) with their own WhatsApp number and Meta app. Their data stays separate and Meta bills them directly for conversations. Rename the business in Settings, and change the colours in `assets/style.css` (`--green` etc.) for white-labelling.

## Files

```
index.html        dashboard page
assets/app.js     dashboard logic (plain JS)
assets/style.css  styles
api.php           JSON API for the dashboard
webhook.php       receives WhatsApp events from Meta
media.php         serves photos / voice notes to logged-in users
lib/              database, WhatsApp API client, sending rules, bot engine
data/             SQLite database + uploaded/received media (created automatically, not public)
Dockerfile, render.yaml   for Render / Docker
```

## Troubleshooting

| Problem | Fix |
|---|---|
| Webhook won't verify | Use the exact Callback URL and Verify token from Settings, over **https**. |
| Messages arrive in Meta but not in the inbox | Check you subscribed to the **messages** webhook field. If you set an App Secret, it must be the secret of the **same** app. Set the env var `WA_LOG_WEBHOOKS=1` to log raw events to `data/webhook.log`. |
| "[190] … access token" errors | The token expired. Use a System User permanent token. |
| "[131047] Re-engagement message" | More than 24h passed. Send a template. |
| "[131030] Recipient not in allowed list" | In test mode, add the customer's number to the allowed list in API Setup, or switch the app to Live. |
| Uploads fail on cPanel | Raise `upload_max_filesize` / `post_max_size` in cPanel → MultiPHP INI Editor (32M). |
| "Can't reach the server" page | PHP isn't running for this folder. Check the PHP version in MultiPHP Manager. |
