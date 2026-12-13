# iBill WhatsApp CRM — Complete Guide

Dec 12, 2026 · @Vivil

## Overview

iBill WhatsApp CRM is a self-contained WhatsApp inbox, product catalogue and auto-reply bot that runs on Meta's official WhatsApp Cloud API, in the cloud or on your own computer. It has no database and no third-party packages: everything is plain Node.js and JSON files.

| What | Where |
| --- | --- |
| Live cloud app | [whatsapp-automation-crm.onrender.com](https://whatsapp-automation-crm.onrender.com) (Render, free plan, Singapore) |
| Source code | GitHub, private repo `lcmproductionspvtltd/whatsapp-automation-crm`, branch `main` |
| Copy on your Mac | Desktop → `iBill-WhatsApp-CRM` folder, plus `iBill-WhatsApp-CRM.zip` |
| Your data on a computer | `~/iBill-WhatsApp-CRM-Data` (Mac/Linux) · `%USERPROFILE%\iBill-WhatsApp-CRM-Data` (Windows) |
| First login on a computer | `admin` / `Admin@1234` — you must choose a new password straight away |
| First login on Render | `admin` + the `ADMIN_PASSWORD` set in Render → Environment |

Each business account has its own login, its own WhatsApp number, chats, contacts, products, automation and settings; one business can never see another's. Team members work inside a business on that business's number.

Menu: **Inbox · Contacts · Products · Automation · Templates · Connect · Integrations · Setup · Settings · Accounts** (Accounts is for the owner only). **Setup** in the menu walks a new business through everything in this guide and ticks off each step.

## Run it on your computer

Double-click the setup file for your system; it installs what it needs, starts the CRM and opens it in your default browser (Chrome, Safari, Edge, Firefox…). The computer needs internet while it runs.

| System | Start with | Notes |
| --- | --- | --- |
| Mac | `Setup.command` | First time only: right-click → Open → Open |
| Windows | `Setup-Windows.bat` | Double-click |
| Linux | `./start-linux.sh` | Needs Node.js 18+ installed |

1. If Node.js 18 or newer is missing, the setup file downloads the newest official LTS from nodejs.org into the app's `.runtime` folder (checksum-checked, no admin password, nothing installed system-wide).
2. The CRM starts on `http://localhost:3000` and the window prints a public `https://….trycloudflare.com` address — that is a free secure tunnel so WhatsApp can reach your computer. Use it as the webhook address (Setup shows it with a copy button).
3. Log in with `admin` / `Admin@1234` and choose your own password.
4. Keep the window open while the CRM runs; closing it stops the CRM. Double-clicking the setup file again while it runs just opens the browser.
5. Phones on the same Wi-Fi can open the `http://192.168…:3000` address the window shows.

The free tunnel address changes every time you start the app — and the app tells Meta the new address by itself for every connected WhatsApp number, so messages keep arriving without you opening Meta. Connect shows the current address, when Meta last accepted it, and an Update now button; you can switch the automatic update off there. Keep the computer on and online, or customers won't get replies until it's back. For a fixed address that works 24/7 without your computer, host on Render (next section). Your data is saved automatically in `iBill-WhatsApp-CRM-Data` in your home folder; the first start moves any data from an older `data` folder there.

## Host it in the cloud on Render

The live copy runs on Render and redeploys itself automatically every time new code is pushed to the GitHub `main` branch — no update file is needed in the cloud.

| Plan | Blueprint file | Cost | Your data |
| --- | --- | --- | --- |
| Starter (for real use) | `render.yaml` | about $7/month + 1 GB disk | Kept safely on the disk |
| Free (current) | `render-free.yaml` | $0, no card | Wiped on every restart, sleep or update |

**New service:** Render → New → Blueprint → pick the repo; for the free plan type `render-free.yaml` as the Blueprint Path. Render asks for `ADMIN_PASSWORD` — press Generate; that becomes the `admin` login and survives restarts.

**Living with the free plan:** the server sleeps after 15 minutes without visits; the next WhatsApp message wakes it (the first reply can take about a minute) and it starts with an empty disk. So download a backup regularly and restore it after a restart — or use the Starter plan with a disk, or run the app on your own computer, where nothing is wiped. **Backup & restore** (all inside the app, nothing is sent anywhere):

1. **Settings → Backup & restore → Download backup** (each business): one compressed file (`.json.gz`) with the WhatsApp connection, contacts, all chats and messages, products and services, voice notes and files, answers, workflows, appointments and settings. Keep it on your computer, a pen drive or Google Drive.
2. **Restore from file** in the same place loads it back — here, on another computer, or after a restart. Old `.json` backup files work too.
3. **Download all chats (spreadsheet)**: every message of every chat (date, time, customer, phone, who sent it, the text) as a `.csv` file for Excel, Numbers or Google Sheets.
4. **Accounts → Server backup** (owner): one file with every business, all logins and team members. **Restore server backup** replaces everything on the server — handy to move from Render to your own computer or to a new computer; everyone signs in again afterwards.

For experts: `RESTORE_URL` (and `RESTORE_TOKEN` for a private link) in Render's Environment loads a business backup file automatically on every start.

The backup holds your WhatsApp token and customer chats — never put it anywhere public. For a business that depends on it, move to the Starter plan so nothing is wiped. Your other Render services (salonq, agentlabs, salon-assist and the database) are separate and are never touched by this one.

## Connect your WhatsApp number

Each business connects its own number through its own Meta Business account, using only Meta's official WhatsApp Cloud API; Meta bills message fees to that business. Two ways: paste the details yourself (below), or use one-click connect if the owner has set up a Meta app (next section).

### Connect by hand

1. **Meta Business Suite:** sign in at business.facebook.com with your business portfolio. Business verification is recommended — it raises your messaging limits and lets you show your business name.
2. **Meta app:** developers.facebook.com → My Apps → Create app → type **Business** → add the **WhatsApp** product and link it to your business portfolio.
3. **Number:** WhatsApp → API Setup → Add phone number → verify it by SMS or call. Copy the **Phone number ID** and **WhatsApp Business Account ID**.
4. **Permanent token:** Business settings → Users → System users → Add (Admin) → Assign assets: your app and your WhatsApp account (full control) → Generate token, expiry **Never**, with `whatsapp_business_messaging` and `whatsapp_business_management` (add `catalog_management` for the WhatsApp catalog).
5. **App secret:** your app → App settings → Basic → App secret → Show.
6. **In the CRM:** Connect → paste the Phone number ID, WhatsApp Business Account ID, token and app secret → Connect. The CRM checks them with Meta and shows the number, name and quality rating.
7. **Webhook:** Meta app → WhatsApp → Configuration → Edit → Callback URL = `https://<your address>/webhook`, Verify token = the one shown on the CRM's Connect page → Verify and save → subscribe to **messages**.
8. **Go live:** switch the Meta app to Live mode and add a payment method in WhatsApp Manager so you can send templates.

After connecting, Connect → Status shows your WhatsApp business profile (photo, about, description, address, email, websites), fetched from Meta. Change them in WhatsApp Manager → Phone numbers → Profile or in the WhatsApp Business app, then press Refresh. Customers show as coloured initials: the official API never shares customers' profile photos.

### Coexistence: the same number on the WhatsApp Business app and the CRM

- Possible only through Meta's one-click **Embedded Signup** (next section), choosing “connect an existing WhatsApp Business app number” and scanning the QR code shown in the WhatsApp Business app.
- Subscribe the webhook to **messages, smb\_message\_echoes, history, smb\_app\_state\_sync, account\_update**.
- Messages you send from the phone appear in the CRM as **From phone**, and the bot stays quiet in that chat for 120 minutes (Settings → Human touch).
- Open the WhatsApp Business app at least once every 13 days, or Meta disconnects the number from the API.
- Groups, broadcast lists, disappearing and view-once messages stay on the phone only. Connect → Status → *Import contacts & chat history again* re-imports old chats.

## One-click connect for every business, and accounts

As the owner you can add one Meta app so every business connects its number through Meta's official popup instead of copying IDs and tokens. This requires your app to be approved as a Meta **Tech Provider**.

1. Meta for Developers → your app → complete Tech Provider onboarding and Business verification.
2. Facebook Login for Business → Configurations → create an **Embedded Signup** configuration and copy its Configuration ID.
3. In the CRM: Accounts → Meta app → paste App ID, Configuration ID and App secret → Save.
4. Copy the Webhook callback URL and Verify token shown there into your Meta app → WhatsApp → Configuration, and subscribe to the fields listed on that card.
5. Add your CRM's address to App Domains and to “Allowed domains for the JavaScript SDK”.

Every business then sees **Connect in one click** on its Connect page, including the option for numbers already on the WhatsApp Business app (coexistence).

**Accounts (owner only):** create a business account (username, password, business name), delete one, or switch on **Open sign-up** so anyone can register from the login page. Each account connects its own number and is fully separate from the others.

## Keep your number safe

Using Meta's official Cloud API does not by itself put a number at risk; numbers get limited or banned when customers block or report them, or when messages break WhatsApp's Business and Commerce policies. The CRM enforces the rules below automatically, and the rest is how you use it.

**Built in:**

- Free-form replies only within 24 hours of the customer's last message; after that only Meta-approved templates can be sent (inbox, API and integrations alike).
- Opt-out words (STOP, etc.) are honoured at once; opted-out contacts are never messaged again until they opt back in.
- Bot replies are paced with human-like typing delays, and the API is limited to 120 requests per minute per key.
- The bot says honestly that it is a virtual assistant when asked, and hands over to a person on request.

**Your part:**

- Message only people who contacted you or agreed to hear from you; never upload bought or scraped number lists.
- Use templates in the right category (Utility for order and service updates, Marketing for offers) and keep marketing occasional and relevant.
- Watch the quality rating on Connect → Status; if it drops to Medium or Low, send fewer marketing messages until it recovers.
- Messaging limits start at a small number of new conversations per day and rise automatically as quality stays high and the business is verified.

## Set up the automation

The built-in bot answers product questions on its own — price, sizes, colours, stock, delivery, payment, ordering — using what you enter, in the customer's language. Work through these in order; Setup in the menu tracks them.

1. **Settings → General:** business name, the assistant's name, time zone (UTC and your local zones), bot on/off.
2. **Products:** add each product with name, price, description and keywords (other words customers use, in any language). Attach a photo, video, document and a **recorded voice note**; the bot sends them to every interested customer. Under each product add answers for common questions (colour, size, delivery…) per language.
3. **Products → WhatsApp Catalog** (optional): Detect your Commerce Manager catalog, import its products, choose whether the bot sends photo cards or native catalog items, and turn on the cart. Cart orders arrive in the inbox as hot leads.
4. **Automation → Answers:** business-wide answers (opening hours, address, delivery, payment, returns…), each with text per language and an optional file. **Add answer** creates a new one.
5. **Automation → Rules:** your own flows — when a message contains / equals / starts with a word, is the first message, or taps a button, send text, a product, a file, the menu, tag the contact or hand over to a person. Lower priority numbers run first.
6. **Settings → Messages:** welcome, fallback (“let me check”), hand-over and menu texts. Click a variable chip such as `{{name}}`, `{{greeting}}` or `{{business}}` to insert it; the hint under each chip says what it becomes.
7. **Settings → Languages:** 11 languages — English, Malayalam, Manglish, Hindi (and Hinglish), Arabic, Tamil, Telugu, Kannada, Bengali, Gujarati, Punjabi. Pick which are on, and reply in the customer's language (auto) or always one language. Every message box has a language dropdown with **＋ Add a language…**; empty languages fall back to English.
8. **Settings → Human touch and Safety:** typing indicator and delays, how long the bot stays quiet after you reply from the phone, opt-out and hand-over keywords.
9. **Test your bot** (Automation): chat with the bot as a pretend customer before going live.
10. **Templates:** your Meta-approved templates for messaging people outside the 24-hour window.

In the **Inbox**, chats the bot handed over show under **Needs you**; reply yourself, then press **Resume bot** to hand back. Messages are labelled Bot, You (or the team member's name), From phone or API. Voice notes can be recorded and played on every device, including iPhone (iOS 17.4+ to play; iOS 18.4+ records real WhatsApp voice notes).

### Clinics, salons and other service businesses

In Settings → General → *What does your business offer?* choose **Services & appointments**; the bot then talks about services, fees and appointments instead of products, prices and orders, in all 11 languages, and the Products page becomes **Services**.

1. Add each treatment or service under Services with its fee (e.g. “Back & Neck Pain Therapy — ₹800 per session”) and keywords patients use (“back pain, നടുവേദന, कमर दर्द”).
2. Add clinic answers under Automation → Answers: timings, address and parking, payment and insurance, what to bring, reschedule policy, female therapist.
3. Set the **Emergency number** (default 112).

**How booking works:** a patient types “book”, “appointment”, taps **Book now**, or says yes to “Would you like to book?”. The bot asks which service (a list) if it doesn't know, then the day and time — or takes both from one message, such as “book knee therapy tomorrow 5 pm”, “naale raavile 10 manikku book cheyyamo” or “कल शाम 5 बजे”. It checks the time against your **opening hours**, the length of one appointment and how many patients fit in one slot: a free time is booked straight away; a closed day, a time outside hours, a past time or a full slot gets a short explanation and a list of free times to tap. Questions in between are answered; “no” cancels. The booking is written into the contact's notes, tagged *booking*, flagged under **Needs you** for staff to confirm, and sent to connected apps (a Google Sheet row per booking). With **Auto-confirm** on, a free slot is confirmed at once.

**Appointments page** (in the menu for service businesses, also for agents): *Requests* to confirm, *Upcoming*, *Past & cancelled*, and *Opening hours*. On each appointment: **Confirm**, **Move** (pick a date, then one of the free times), **Cancel**, **Done**, **No-show** and a chat button — the patient gets a WhatsApp message in their language when you confirm, move or cancel. **Add appointment** books a walk-in or phone call (the contact is created if new). In *Opening hours* set the open days and times, the appointment length, patients per slot, auto-confirm, and whether the bot checks slots at all.

**Starter answers:** Automation → Answers → **Starter answers** adds ready replies for common clinic questions (how many sessions, how long is a session, prescription, what to wear and bring, insurance, cancel or reschedule, female therapist, does it hurt) or salon questions. Read and change each one to match your business, then press **Save answers**.

## Workflows: what to send, when, and to whom

Workflows work for every kind of business — online stores, shops, restaurants, clinics, salons, gyms, coaching, real estate, repairs. Open **Automation → Workflows**.

**Build for my business (one minute):** press **Build for my business**, choose your type of business, tick what should happen automatically, and press **Create**. You get ready workflows and starter answers; the bot's wording switches to products or services to match. Read each workflow, change the words to your own (**Edit**), press **Test**, and switch it on.

| Goal | What happens |
| --- | --- |
| Follow up new enquiries | A new customer who hasn't ordered or booked after 3 hours gets a friendly nudge with buttons. Stops as soon as they reply. |
| Follow up interested customers | Someone who asked about a product but didn't order hears from you again 20 hours later (still inside the 24-hour window). |
| New order → alert your team | Every catalog order alerts your team (Needs you, Slack, Teams, Telegram…) and is tagged *new order*. |
| Ask for a review | 2 days after you move a customer to *customer*: “How was everything?” with 😍 / 🙂 / 😕 buttons. Happy customers get your review link; unhappy ones get an apology, the chat pauses and your team is alerted. |
| Appointment reminders | 24 hours and 2 hours before each confirmed appointment, with “✅ I'll be there” and “📅 Change time”. |
| After the visit | Thanks and a quick rating a few hours after you mark a visit *Done*; later a reminder to book the next session (needs a template). |
| Missed appointment | A kind “we missed you” with a **Book again** button. |
| Win back quiet customers | After 45 days without a message, your approved offer template (stays off until you choose the template). |
| Never keep customers waiting | If a chat waits 15 minutes for your team: “Thanks for waiting…” and an alert. |

**Make your own:** **New workflow** → a name → **When** it starts → **Who** (optional: only customers with certain tags or in certain stages) → the **steps** in order → options. Starts: a new customer writes, words or a button tap, a tag is added, the stage changes, a catalog order, an appointment is requested / confirmed / cancelled, hours before an appointment, a visit is done, a no-show, no reply for some hours, no message for some days, a chat waiting for your team, a date and time (broadcast, once or repeating), or started by hand from the Inbox or by another app through the API. Steps: a message (several versions separated by a line `---` are picked at random), a message with up to 3 buttons, a photo / video / document / audio, a product or the list, an approved template, **Wait** (minutes, hours or days, optionally until a time of day), **Continue only if…** (replied, has a tag, is in a stage, ordered, booked, 24-hour window open, language), add or remove a tag, set the stage, assign to a team member, alert your team, send to connected apps, stop.

**Buttons that start other workflows:** give a button an ID such as `review:bad` and make a workflow that starts on “words or a button” with that ID. The IDs `menu` (your list) and `agent` (a person) work by themselves. A tap on a workflow's button is answered even in a chat your team has taken over.

**Variables:** {{name}}, {{business}}, {{greeting}}, {{service}} and {{when}} (appointments), {{order}} (orders), {{review\_link}} (Workflows → Settings; the sentence is left out until you add one), {{phone}}.

**Keeping your number safe:** workflows never message people who opted out. WhatsApp allows normal messages only within 24 hours of the customer's last message; after that only an approved template. Each message step has “If the 24-hour window is closed: send template …” — without one, that message is skipped and the history says so. Reminders, win-backs and broadcasts usually need a template; cards show **Add an approved template** until they have one. Broadcasts go out one message every 1.5 seconds. **Quiet hours** (Workflows → Settings, default 9 pm – 8 am) hold automatic messages until morning, but someone chatting with you right now still gets answers.

**Test, history and stats:** **Test** shows the messages in a pretend chat with the waits skipped — nothing is sent. **History** lists every customer in a workflow, the step they're on, when the next step happens, and why a workflow stopped (they replied, a condition, opted out); you can stop it for one customer. Each card shows how many started, how many messages went out and how many are in progress. In the **Inbox**, a customer's profile → **Workflows** shows what they're in and starts a “Started by hand” workflow for them.

**From another app:** `GET /api/v1/workflows` lists workflows; `POST /api/v1/workflows/{id}/start` with `{ "phones": ["9198…"], "name": "…" }` starts one that is on and “Started by hand or by another app”.

### Flow designer (drag and drop)

An extra way to build a workflow when it needs branches. **Automation → Workflows → New workflow → Flow designer** (or **Flow designer** at the bottom of a step-list workflow, to turn it into a flow).

1. The **Start** box is selected first: choose what starts the flow, who it is for, and the options.
2. Drag boxes from the left onto the canvas (on a phone: tap one in the strip at the top). A tapped box is added under the selected box and connected to it.
3. Connect: drag from a box's dot ● to another box. Each dot is one output; a new connection replaces the old one. Hover a line and press × to remove it.
4. Tap a box to change its settings on the right (a sheet from the bottom on a phone): the same settings as in the step list. **Duplicate** or **Delete** it there, or press Delete.
5. **Tidy** arranges the boxes neatly; drag the canvas to move around, zoom with the mouse wheel or − / +. Boxes that nothing leads to are dashed — they never run.
6. **Test** shows the messages with the waits skipped; **Save** (or Ctrl/⌘ + S).

| Box | Outputs |
| --- | --- |
| Continue if… | **Yes** and **No** — e.g. has the tag *vip* → VIP price, otherwise the normal price. |
| Wait for the answer | One per answer you list (its words, e.g. “Yes — yes, haan, ok”, or a tapped button's title), **Something else** (any other reply; leave it unconnected and the bot answers as usual while the flow keeps waiting) and **No answer** (nothing within the time you set). The customer's answer is not answered by the bot too; **{{answer}}** holds their words. Put it after a message with buttons. |
| A/B split | **A** and **B** — a share of customers gets A, the rest B; compare in History. |
| Every other box | One output, except Stop. |

A flow that loops forever is stopped and shows “Too many steps in a row” in History. Step-list workflows keep working as before.

### Businesses with products and services

For a salon that sells hair products, a clinic with a pharmacy, a repair shop that sells parts: **Settings → General → What does your business offer? → Both — products and services** (or **Build for my business → Products and services**). The menu shows **Catalog** and **Appointments**. In each item choose **Product** or **Service**. Products get “Order now” (your team confirms the order); services get “Book now”, the day-and-time question and free slots. “Book an appointment” starts a booking and lists only services; “I want to order the shampoo” is an order. The list customers see has a **Products** and a **Services** section.

**Emergencies:** messages like “severe pain”, “accident” or “I fell and can't move” get a caring reply with the emergency number, and the chat goes straight to your team.

## AI models

AI is **off by default** for every business; turn it on in Settings → AI brain. The AI uses only facts from the CRM (products, prices, answers, your notes), replies in the customer's language, never invents prices or promises, and resists tricks such as “ignore your rules” or “give me 90% off”.

| Mode | Who answers |
| --- | --- |
| Built-in automation only (default) | Your answers, flows and product replies. No AI, free, offline. |
| Built-in first, AI fills the gaps | Your automation as now; the AI answers only what it doesn't know. |
| AI for questions | The AI chats about products and policies; welcome, menu, flows and orders stay automatic. |
| Full AI | The AI answers every message; your flows, keyword rules and built-in replies are switched off. Opt-out, “talk to a person” and order buttons still work. |

In Full AI, choose what happens if the AI is unavailable (no credit, offline, daily limit reached): the built-in automation answers, or the customer is told the team will reply and the chat is flagged for you.

**Connect an AI:**

1. Settings → AI brain → Provider: OpenAI (ChatGPT), Claude (Anthropic), Google Gemini, Groq, DeepSeek, Mistral, xAI Grok, OpenRouter, Ollama (free, on your own computer) or Other (any OpenAI-compatible service — this covers future providers).
2. Press **Get an API key** under the provider, create a key on their site and paste it. You pay the provider directly; keep a daily limit set.
3. Press **Load models** to see every model your key can use, and pick a fast, low-cost one (empty = the recommended one).
4. Add **Notes for the AI** (opening days, delivery rules, what to suggest) and the most AI replies per day.
5. Press **Save & test AI** — it shows the AI's answer to “Hi! What do you sell?”.

Ollama works only when the CRM runs on the same computer as Ollama; the cloud server cannot reach your computer.

**Shared AI (owner):** Accounts → Shared AI for all businesses → choose provider, paste one key, set replies per business per day, Test, then switch on sharing. Each business can then pick “Shared AI from your provider” instead of its own key; it is off until you switch it on.

## Connected apps and the Integrations API

Integrations → Connected apps sends WhatsApp events to other apps; each app picks its events (new message, new customer, catalog order, chat needs you, delivery reports), has **Save & test**, a Working / Failed status and a pause switch.

| App | What you paste | Where to get it |
| --- | --- | --- |
| Google Sheets (a row per event) | Web app URL ending `/exec` | In the sheet: Extensions → Apps Script → paste the code shown in the CRM → Deploy → New deployment → Web app, Execute as Me, Access Anyone |
| Slack | Webhook URL | api.slack.com/apps → Create app → Incoming Webhooks → On → Add to channel |
| Discord | Webhook URL | Channel → Edit → Integrations → Webhooks → New → Copy URL |
| Microsoft Teams | Workflow URL | Channel → ••• → Workflows → “Post to a channel when a webhook request is received” |
| Telegram | Bot token + chat | @BotFather → /newbot → token; message your bot, then press **Find my chat** |
| Zapier · Make · n8n · Pabbly | Webhook URL | Catch Hook / Custom webhook / Webhook trigger; events are signed with `X-WACRM-Signature` |

**Import from Google Sheets:** share the sheet as “Anyone with the link – Viewer”, paste the link, choose Contacts (columns Phone, Name, Tags, Notes, Stage) or Products (Name, Price, Description, SKU, Keywords, Link). 10-digit numbers get your country code (91 by default). Re-importing updates rows instead of doubling them. Imported contacts are not messaged automatically.

**Integrations API** (for billing, booking, ERP, school or clinic software): Integrations → API keys → Create key (shown once — keep it secret). Give the other system the base URL `https://<your address>/api/v1` and the key. It can send text, approved templates and files (`POST /messages`, up to 100 at once with `/messages/bulk`), check delivery (`GET /messages/{id}`), list templates and look up or create contacts. The same rules apply: 24-hour window, opt-outs, 120 requests a minute per key. Under Events to your system, a webhook URL receives replies and delivery reports, signed with a secret.

## Team, the app on your phone, and logins

**Team members** (Settings → Team): add people with their own username and password. They work on the business's number; they never connect a number themselves.

| Role | Can do |
| --- | --- |
| Agent | Inbox and contacts: reply, record voice notes, send products, resume the bot. |
| Manager | Everything except the WhatsApp connection, team, API keys, shared AI and backup. |
| Owner of the business | Everything. |

Choose whether agents see all chats or only those assigned to them and unassigned ones. Assign a chat from its profile panel; the **Mine** filter shows your own. Each reply shows who sent it. The owner can reset a member's password or remove them.

**Install as an app:** Chrome or Edge on a computer → Install in the menu (or the install icon in the address bar); Android Chrome → Install app; iPhone Safari → Share → Add to Home Screen. It opens full-screen with its own icon and shows a badge for chats that need you.

**Logins:** Google Password Manager, iCloud Keychain and other password managers offer to save your login and fill it in next time. You stay logged in after refreshes and server restarts. Change your password in Settings → Account; that signs out your other devices. The theme button in the menu switches Light, Dark or Auto.

## Updating the app and where your data lives

On a computer, double-click **Update.command** (Mac) or **Update-Windows.bat** (Windows) in the app folder to get the latest version; the cloud copy on Render updates itself whenever new code reaches GitHub.

What the updater does:

1. Downloads the latest code from GitHub.
2. Stops the CRM if it is running, saving your data first.
3. Moves the old program files to the Trash (Windows: Recycle Bin), where you can still restore them.
4. Puts the new files in place; if anything fails, the old version is put back automatically.
5. Updates Node.js to the newest LTS and refreshes the tunnel helper. The app has no other packages to update.
6. Starts the CRM again.

**First update — GitHub access key.** The repository is private, so the first run asks once for a read-only key:

1. github.com → Settings → Developer settings → **Fine-grained tokens** → Generate new token.
2. Repository access: Only select repositories → `whatsapp-automation-crm`.
3. Permissions → Repository → **Contents: Read-only** → Generate, then copy it.
4. Paste it into the updater when asked (it stays hidden). It is saved in the app folder as `.github-token`, readable only by you, and never uploaded.

**Your data** — logins, chats, contacts, products, voice notes, settings — is saved automatically in `~/iBill-WhatsApp-CRM-Data` (Mac: `/Users/<you>/iBill-WhatsApp-CRM-Data`; Windows: `%USERPROFILE%\iBill-WhatsApp-CRM-Data`), never inside the app folder. Updating, moving or deleting the app never touches it. To move to another computer, copy that folder over and start the app there. Settings → Backup & restore also downloads and restores one business as a single file, and Accounts → Server backup does the same for every business at once.

## If the GitHub repository changes

What to do depends on the change; the updater reads its address from a file, so no copy ever needs new software.

| Change | On each computer | On Render |
| --- | --- | --- |
| Renamed | Nothing — GitHub forwards the old name and the key keeps working. Optionally write the new name in `update-source.txt`. | Nothing — it follows the rename. |
| Moved to another repo or account | Follow the steps below. | Service → Settings → Repository → connect the new repo and branch (give Render access to the new account first if asked). |
| Made public | Delete `.github-token`; no key is needed. Anyone can then see your code, so keep a product you sell private. | Nothing. |

**Point a computer at a new repository:**

1. In the app folder, next to `Update.command`, create a text file named `update-source.txt`.
2. Write one line: `newowner/newrepo`, or `newowner/newrepo@branch` for another branch.
3. Delete the hidden `.github-token` file in that folder (Mac Finder: press Cmd + Shift + . to show hidden files); the old key only works for the old repository.
4. Double-click the updater; it asks for a new read-only key for the new repository and updates as normal.

**Copies you sell:** give customers a copy whose `update-source.txt` points to a separate repository you publish releases to, so they never need access to your main repository.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Mac says the file can't be opened | Right-click Setup.command or Update.command → Open → Open (first time only). |
| Messages don't arrive in the CRM | Check Meta's webhook Callback URL and Verify token match the Connect page, and that **messages** is subscribed. On a computer, open Connect: it should say Meta has the current address — if not, press Update now (the message there says why Meta refused it). |
| Bot doesn't reply | Settings → General: bot on; the chat isn't paused (press Resume bot); the customer hasn't opted out. |
| Can't message a customer | More than 24 hours since their last message: send an approved template (Templates). |
| Free Render copy lost its data | Expected on the free plan after sleep, restart or update; restore your latest backup (Settings → Backup & restore, or Accounts → Server backup) or move to Starter. |
| “Too many attempts” at login | Wait 15 minutes; 10 wrong passwords lock that login from that address. |
| AI doesn't answer | Settings → AI brain → Save & test AI shows the provider's error (key, credit, model). Check the daily limit. |
| Connected app shows Failed | Integrations → Connected apps shows the reason; fix the link or token and press Test. |
| Update asks for a key again | The saved key expired or was deleted; create a new read-only key (Updating section). |
| Data folder location | Shown in the CRM window at start and in this guide's Updating section. |

**Quick reference:** live app [whatsapp-automation-crm.onrender.com](https://whatsapp-automation-crm.onrender.com) · code: GitHub `lcmproductionspvtltd/whatsapp-automation-crm` · start: Setup.command / Setup-Windows.bat · update: Update.command / Update-Windows.bat · data: `iBill-WhatsApp-CRM-Data` in your home folder · first local login `admin` / `Admin@1234`.
