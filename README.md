# iBill WhatsApp CRM

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/lcmproductionspvtltd/whatsapp-automation-crm)

A self-contained WhatsApp CRM and auto-reply bot for any business, built **only** on Meta's official **WhatsApp Business Platform (Cloud API)**. There is no WhatsApp Web login and no unofficial libraries, so nothing in the software puts your number at risk.

- **Runs anywhere:** your desktop (Windows, Mac or Linux, with a built-in internet tunnel), Render, a VPS, Docker, or cPanel's Node.js app.
- **No database and no `npm install`:** one Node.js server with zero dependencies. Data is plain JSON files in `data/`.
- **Mobile-friendly dashboard:** light and dark mode, and it can be installed as a phone app.
- **Live demo (sample data, nothing is sent):** https://claude.ai/artifact/RUAyyiu2T5MNpYDtNK583A

---

> 📘 **Complete owner's guide:** [GUIDE.md](GUIDE.md) (also as [GUIDE.pdf](GUIDE.pdf)) — running it, hosting, connecting WhatsApp, automation, AI, integrations, team, updating and troubleshooting.

## Quick start

1. **One-click start** (installs Node.js for you if it is missing — no admin rights needed):
   - **Mac:** double-click `Setup.command` (the first time: right-click → Open → Open)
   - **Windows:** double-click `Setup-Windows.bat`
   - **Linux / terminal:** `./start-linux.sh` or `node server.js --open --tunnel`
2. Your browser opens the CRM, and the window shows a public `https://….trycloudflare.com` address. Use that address for the WhatsApp webhook (Setup shows it with a copy button). Keep the window open while the CRM runs.
   - The free tunnel address changes every time you restart, so you'd have to update the webhook in Meta each time. For a fixed address, host on Render (below).
3. Log in with the **first login**:

   | Username | Password     |
   | -------- | ------------ |
   | `admin`  | `Admin@1234` |

   You must choose your own password right after logging in. To use a different first login, set `ADMIN_USERNAME` / `ADMIN_PASSWORD` before the first start.

4. Open **Setup** in the menu and follow the steps. It walks you through Meta Business Suite, the Meta app, connecting your number, the webhook, products, answers and testing, and ticks each step off as you finish it.

### On your own computer: start, update, and where your data lives

| File                                          | What it does                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Setup.command` (Mac) · `Setup-Windows.bat`   | Starts the CRM on any Mac or Windows PC and opens it in your default browser (Chrome, Safari, Edge, Firefox…). Gets the newest Node.js LTS by itself if needed. If the CRM is already running, it just opens it.                                                                                                     |
| `Update.command` (Mac) · `Update-Windows.bat` | Downloads the latest version from GitHub, stops the CRM safely (data saved first), moves the **old program files to the Trash / Recycle Bin**, puts the new ones in place, updates Node.js to the newest LTS, refreshes the tunnel helper, and starts the CRM again. If anything fails, the old version is put back. |

**Your data** (logins, chats, contacts, products, voice notes, settings) is saved automatically in a folder in your home folder — **`~/iBill-WhatsApp-CRM-Data`** on Mac and Linux, **`%USERPROFILE%\iBill-WhatsApp-CRM-Data`** on Windows — never inside the app folder, so updating, moving or deleting the app never touches it. (Older versions kept it in `./data`; the first start moves it over.)

**Private repository:** the first update asks once for a read-only GitHub access key (GitHub → Settings → Developer settings → _Fine-grained tokens_ → only this repository → _Contents: Read-only_). It is saved in the app folder as `.github-token`, readable only by you, and never uploaded. To update from a different repository (e.g. a copy you give to customers), put `owner/repo` or `owner/repo@branch` in a file named `update-source.txt` next to the updater.

The app has **no third-party npm packages** — nothing else needs updating. On Render the cloud copy updates itself every time new code is pushed to GitHub.

**Cloud (Render):**

| Plan                                   | Blueprint file     | Cost             | Your data                                |
| -------------------------------------- | ------------------ | ---------------- | ---------------------------------------- |
| **Starter** (recommended for real use) | `render.yaml`      | ~$7/month + disk | Kept safely on a 1 GB disk               |
| **Free**                               | `render-free.yaml` | $0, no card      | Wiped on every restart/sleep — see below |

In Render: **New → Blueprint → this repo**, and for the free plan type `render-free.yaml` as the _Blueprint Path_.

**Using the free plan:** Render asks for an `ADMIN_PASSWORD` — that becomes your login (user `admin`) and survives restarts. The free server sleeps after 15 minutes without visits; the next WhatsApp message wakes it (the first reply can take ~1 minute) and it starts with an empty disk. **Turn on Cloud backup so nothing is lost** (steps also on _Accounts → Cloud backup_):

1. On GitHub create a new **private** repository just for backups, e.g. `ibill-crm-data`.
2. GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token: _Repository access_ = only that repository, _Permissions_ → **Contents: Read and write**.
3. In Render → your service → _Environment_ add `BACKUP_GITHUB_REPO` = `your-name/ibill-crm-data` and `BACKUP_GITHUB_TOKEN` = the token, then Save.

From then on the whole server — every business account, chat, product, answer, voice note, appointment and setting — is saved (compressed) to that repository a few minutes after changes and whenever Render stops the server, and loaded back automatically when it starts. The repository holds customer chats and WhatsApp tokens, so keep it private and never share the token.
(Older way, still supported: `RESTORE_URL` / `RESTORE_TOKEN` reload one account from a downloaded backup file.)

---

## Features

|                                             |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 💬 **Inbox**                                | All WhatsApp chats with photos, videos, files and voice notes, live ✓✓ ticks, "Needs you" and "Hot leads" filters, contact panel with stage, tags and notes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 🎤 **Voice notes**                          | Record in the browser. Recordings arrive as real WhatsApp voice notes (they're converted to Ogg/Opus inside the app). Incoming voice notes play with a waveform and 1× / 1.5× / 2× speed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 🧠 **Understands customers**                | Finds the product (even with typos) and the question: price, stock, size, colour, material, discount, photos, order, delivery, payment, returns, address, timings. Works in **English, Malayalam, Manglish, Hindi (and Hinglish), Arabic, Tamil, Telugu, Kannada, Bengali, Gujarati and Punjabi**, offline, with no AI service fees.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 🌐 **Multi-language replies**               | Pick any mix of English, മലയാളം, Manglish, हिन्दी and العربية in _Settings → Languages_. The bot replies in the language each customer writes in (or always in your main language). Every message and answer has a box per language.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 🛍️ **WhatsApp Catalog**                     | _Products → WhatsApp Catalog_: find the catalog linked to your number, import products (photos, prices, descriptions) and keep them in sync — your voice notes, answers and keywords are kept. The bot can send the **native catalog item** (View · Add to cart) or a “View catalog” button, and **cart orders** arrive in the inbox as a summary with total: the customer gets a thank-you in their language, is marked a hot lead and the chat is flagged for you. Needs the `catalog_management` permission on your token.                                                                                                                                                                                                                                                                    |
| 🧩 **Connected apps**                       | _Integrations → Connected apps_: send new messages, new customers, catalog orders and “needs you” alerts to **Google Sheets** (a row per event), **Slack, Discord, Microsoft Teams, Telegram**, or **Zapier / Make / n8n / Pabbly** (signed webhook). Each app picks its events, has a test button and a live status. **Import contacts or products from a Google Sheet** link in one click — re-import updates, never doubles. No SDKs, no OAuth.                                                                                                                                                                                                                                                                                                                                               |
| 🔌 **Integrations API**                     | Any other software — billing, booking, ERP, school or clinic systems — sends WhatsApp messages through a simple REST API with its own key: text, approved templates, files, bulk; delivery status and signed event webhooks back.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 👥 **Team**                                 | Agents and managers share the number and inbox with their own logins (_Settings → Team_). Agents: chats and contacts. Managers: also products, automation and settings. Assign chats, filter “Mine”, see who sent each reply; optionally agents see only their own + unassigned chats.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| 📎 **Answers with attachments**             | Every answer can send text (per language), a voice note and a file — photo, video or PDF (price list, size chart…).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 🎨 **Comfortable to use**                   | Light / dark / auto theme, full-width pages, tabs and steppers instead of long pages, pagination, tap-to-insert `{{greeting}}` `{{name}}` `{{business}}` variables with explanations, language picker, UTC and every time zone, collapsible inbox profile, phone layout on mobile.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 🪶 **Light on CPU and GPU**                 | Polling gets a tiny “no change” answer when nothing happened; fast only while you use the inbox, slower elsewhere, slower again when idle, paused when the tab is hidden. App files are gzip-compressed once and kept in memory (~75% smaller downloads), unchanged files answer 304, data is saved compactly in batches, and the interface uses no blur effects and skips drawing off-screen list items. Idle server: ~0% CPU, ~110 MB RAM.                                                                                                                                                                                                                                                                                                                                                     |
| 🩺 **Services & appointments**              | For clinics, physiotherapy, salons, spas, coaching and repairs (_Settings → General → What does your business offer?_): the bot talks about services and fees instead of products and orders, in all 11 languages, and books **real appointment slots** — it knows your opening hours, appointment length and how many patients fit in one slot, so it never offers a closed day, a past time or a full slot, and lists the free times to tap instead. The **Appointments** page shows requests, upcoming and past visits: confirm, move, cancel, mark done or no-show — the patient gets a WhatsApp message in their language — and add walk-ins or phone bookings. Optional auto-confirm. **Starter answers** (_Automation → Answers_) add ready replies for common clinic and salon questions (how many sessions, does it hurt, insurance, female therapist…). Emergencies (“severe pain”, “I fell”) get a caring reply with your emergency number and an instant team alert. |
| 🤖 **AI models (optional, off by default)** | _Settings → AI brain_: connect **OpenAI (ChatGPT), Claude, Google Gemini, Groq, DeepSeek, Mistral, xAI Grok, OpenRouter**, **Ollama** on your own computer (free), or any other OpenAI-compatible AI. **Load models** lists every model your key can use, so new models appear without an update. Modes: _built-in first + AI fills gaps_, _AI for questions_, or **Full AI** — the built-in automation switches off and the AI answers every message (opt-out, hand-over and order buttons still work; if the AI is down, the built-in brain or your team takes over). The owner can **share one AI account with every business** (Accounts → Shared AI) with a daily limit per business. Grounded in your CRM's facts, resists “ignore your rules / give me 90% off” tricks, daily cost limit. |
| 🪪 **Business profile**                     | Your WhatsApp business photo, about, description, address, email and websites are fetched from Meta (Connect → Status) and shown in the menu. Customers appear with coloured initials — WhatsApp's official API does not share customers' profile photos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 🔑 **Saved logins**                         | Google Password Manager, iCloud Keychain and other password managers offer to save and fill your login; Chrome / Android fill it in automatically next time.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 🛡️ **Tested against misuse**                | Each business sees only its own data; login lock that fake proxy headers can't get around; signed sessions; CSRF check; no path tricks to server files; customer text is always shown as text (no script injection); only WhatsApp-safe file types; private-network links refused on cloud servers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 🎙️ **Voice on iPhone**                      | Record and play voice notes on iPhone/iPad and Mac Safari: recordings become real WhatsApp voice notes; incoming Ogg voice notes are served to Safari as WebM (same audio, no re-encoding).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 🔐 **Stay logged in**                       | Signed login cookies survive page refreshes and server restarts (even on Render's free plan); changing a password signs out other devices. Pages remember the open tab and chat after a refresh.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 🧭 **Automation guide**                     | _Automation → Guide_ walks you through the bot step by step with live progress: languages, welcome message, products, voice notes, answers, rules, test, go live.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 🛍️ **Product answers**                      | Each product has a photo, video, brochure, your voice note, and answers per question as text in each of your languages and/or a voice note.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 🙂 **Human-like replies**                   | WhatsApp's "typing…" indicator, natural pauses, greetings by time of day, varied wording and small talk. It answers honestly if asked "are you a bot?".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 🧷 **Remembers the conversation**           | "Saree price?" then "colours?" is answered about the saree. A plain "yes" after "Order now?" places the order.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ⚡ **Automation**                           | Business answers (delivery, payment, address…), custom rules (text, photo, voice, buttons, product, hand-over, tag, stage) and a **Test your bot** chat.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 📲 **Coexistence**                          | Optional: keep the **WhatsApp Business app** on the same number using Meta's Embedded Signup. Contacts and up to 6 months of chats are imported, and the bot pauses when you reply from your phone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| 🧭 **Setup guide**                          | A built-in step-by-step guide that checks your progress live. Every setting has a hint underneath.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 🔑 **Accounts**                             | Owner and client accounts, each with its own number and data. Sign-up is off by default.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Install as an app (phone & computer)

The CRM is a full PWA (installable web app): its own icon, full-screen window, a badge with the number of chats waiting for you, and instant start-up.

| Device                             | How                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| **Android** (Chrome)               | Open your CRM link → **Install app** (in the menu, under _More_, or _Settings_) |
| **iPhone / iPad** (Safari)         | **Share** → **Add to Home Screen** → **Add**                                    |
| **Windows / Mac** (Chrome or Edge) | **Install** in the left menu, or the install icon in the address bar            |
| **Mac** (Safari)                   | **File → Add to Dock…**                                                         |

Installing needs an **https** address — your Render link, or the tunnel address when running on your computer (`localhost` also works on the same computer). Chats and data always come live from your server; the app itself only caches its screens.

## Keeping your number safe

The software follows WhatsApp's Business policy for you:

- **Official API only:** nothing else ever touches WhatsApp.
- **24-hour rule:** normal replies only within 24 hours of the customer's last message, templates after that.
- **Opt-out:** STOP / START.
- **No spam:** rate limits per customer, a cooldown on "didn't understand" replies, no bulk sending.
- **Signed webhooks:** incoming messages are checked with your App secret.

Meta can still restrict numbers that many customers block or report, so message people who contacted you or agreed to hear from you.

---

## Project structure

```
server.js                     Web server: static files, /api, /webhook, /media
src/
  store.js                    JSON-file storage (atomic writes, in-memory cache)
  workspace.js                One account's data + all default settings
  auth.js                     Accounts, passwords (scrypt), sessions, first admin
  backup.js                   Backup / restore of an account (also auto-restore from RESTORE_URL)
  cloud-backup.js             Whole-server backup to a private GitHub repo (BACKUP_GITHUB_*)
  tunnel.js                   Desktop hosting over the internet (Cloudflare quick tunnel)
  util.js                     Small shared helpers (file types, text normalising)
  api/
    index.js                  API router: login check, CSRF check, error handling
    http.js                   Helpers shared by the routes
    routes/                   account · whatsapp · inbox · catalog · automation · admin · setup · backup
  whatsapp/
    cloud-api.js              Official WhatsApp Cloud API client (Graph API)
    messenger.js              Sending + 24-hour / opt-out rules + chat history
    webhook.js                Incoming messages, receipts, coexistence sync
    ogg.js                    Browser recordings (WebM) → WhatsApp voice notes (Ogg/Opus)
  bot/
    nlu.js                    Understanding: products and questions, 4 languages
    languages.js              Language detection, Hindi/Arabic keywords, per-language texts
    replies.js                Built-in replies (English, Malayalam, Manglish, Hindi, Arabic)
    engine.js                 Conversation flow, memory, human-like sending, test mode
    services.js               Wording for service businesses (clinics, salons)
    appointments.js           Opening hours, free slots, reading “tomorrow 5 pm” in 11 languages
public/                       Dashboard: plain HTML/CSS/JS, no build step
  index.html                  Page shell + built-in icon set
  css/style.css               Design system (light / dark, desktop / phone)
  js/core/                    helpers · api · ui
  js/voice/                   recorder · player · voice-input
  js/components/              answers-editor · bot-tester · meta-signup
  js/views/                   auth · setup · inbox · contacts · products · automation · templates · connect · settings · accounts
  js/shell.js, js/main.js     Menu, router, background refresh, start-up
demo/                         Live demo (sample data; bot runs in the browser)
tools/build-demo.js           Builds demo/ from public/ and src/bot
data/                         Created at runtime: accounts, settings, chats, uploads (not in git)
```

## Configuration (optional environment variables)

| Variable                                                                                                   | Default                | Purpose                                                                                        |
| ---------------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- |
| `PORT`                                                                                                     | `3000`                 | Web server port                                                                                |
| `DATA_DIR`                                                                                                 | `./data`               | Where all data is stored. Back up this folder.                                                 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD`                                                                        | `admin` / `Admin@1234` | Owner login on a fresh install. If `ADMIN_PASSWORD` is set there is no forced password change. |
| `BACKUP_GITHUB_REPO` / `BACKUP_GITHUB_TOKEN` | — | Cloud backup of the whole server to a private GitHub repository (see _Using the free plan_). Optional `BACKUP_GITHUB_PATH`, `BACKUP_GITHUB_BRANCH` |
| `RESTORE_URL` / `RESTORE_TOKEN`                                                                            | —                      | On a fresh start, load the owner's data from this backup file (free hosts without a disk)      |
| `WA_PHONE_NUMBER_ID`, `WA_WABA_ID`, `WA_ACCESS_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `BUSINESS_NAME` | —                      | Optional: WhatsApp connection from the environment (only fills empty settings)                 |
| `PUBLIC_URL`                                                                                               | (auto)                 | Fixed public address shown as the webhook URL                                                  |
| `TUNNEL=1` or `--tunnel`                                                                                   | off                    | Desktop: open a Cloudflare quick tunnel for a public https address                             |
| `WA_LOG_WEBHOOKS=1`                                                                                        | off                    | Print raw webhook events (troubleshooting)                                                     |

## Development

```bash
node server.js            # run (http://localhost:3000)
npm run format            # format all code with Prettier
npm run demo              # rebuild the live demo in demo/
```

## Troubleshooting

| Problem                                  | Fix                                                                                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Webhook won't verify                     | Use the exact Callback URL and Verify token from Setup / Connect, over **https**. On a desktop, start with the launcher (tunnel).                                                                                        |
| Messages reach Meta but not the CRM      | Subscribe the **messages** webhook field, and check the App secret belongs to the **same** Meta app. Setup shows when the last webhook arrived.                                                                          |
| "[190] … access token"                   | The token expired. Use a System User token that never expires (Setup, step 5).                                                                                                                                           |
| "[131047] Re-engagement message"         | More than 24 hours have passed. Send a template.                                                                                                                                                                         |
| "[131030] Recipient not in allowed list" | The app is in development mode. Go live (Setup, step 8).                                                                                                                                                                 |
| Forgot the admin password                | Stop the app, delete `data/accounts.json` and `data/sessions.json`, then start again. The first login is reset to `admin` / `Admin@1234`. This also removes other logins, but all chats and products stay in `data/ws/`. |
