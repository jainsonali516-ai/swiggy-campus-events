# Campus Events: concept prototype

Hackathon prototype for the **Swiggy Food Challenge (Campus Partnerships track)**.
Students at a college fest scan a QR code, order ahead from food stalls, and get notified when their food is ready.

## 🔗 Try it live: **https://swiggy-campus-events.onrender.com**
The link opens a **How it works** page with a 7-minute video with subtitles and music, one-tap logins for all four roles and a 5-minute "try this" path. Or log in with **student@demo.in**, **vendor@demo.in**, **organiser@demo.in** or **swiggy@demo.in** (password **demo1234**). It works on phones too.
*The free server sleeps when unused, so the first visit can take about 1 minute. On the live site, Swiggy uses saved menus (labelled "Simulated Swiggy data"); live Swiggy runs on the team laptop and is shown in the demo video.*

> **Concept prototype.** Not an official Swiggy product. No Swiggy logos are used, and no endorsement is implied.
> Payment is simulated ("Demo payment"). "Order from Swiggy" never places a real order ("Demo checkout").

The full spec is in [PRD.md](PRD.md). The team's changes to it (societies, event registration, "Order from Swiggy") are described in the build prompt.

**Documents:**
- [SUBMISSION.md](SUBMISSION.md): one-page overview for judges
- [Campus_Events_User_Guide.pdf](Campus_Events_User_Guide.pdf): step-by-step guide to every screen, for all four roles (37 pages, updated 22 Dec with pickup times, loyalty, planning, budget and sponsors, and review summaries)
- [docs/Roles_and_Swiggy_Profit.pdf](docs/Roles_and_Swiggy_Profit.pdf): what each role does and how Swiggy profits (2 pages)
- [docs/How_Everyone_Profits.png](docs/How_Everyone_Profits.png): one-slide picture of how all four gain

**Judges:** start with [SUBMISSION.md](SUBMISSION.md), a one-page overview. **Recording the demo video?** Follow [DEMO_SCRIPT.md](DEMO_SCRIPT.md). It has the timings, what to click, what to say, and the "What is real vs simulated" table.

## Requirements
- **Node.js 22.5 or newer** (we use Node's built-in SQLite). On a Mac: `brew install node`.

## Run it

```bash
npm install            # installs everything (root, server, client)
cp .env.example .env   # then fill in JWT_SECRET and the VAPID keys (see comments in the file)
npm run seed           # creates server/data/campus.db with demo data (re-run any time to reset)
npm run dev            # starts backend (http://localhost:4000) + frontend (http://localhost:5173)
```

Open **http://localhost:5173**.

## Demo accounts

All passwords: **`demo1234`**

| Role | Email | Notes |
|---|---|---|
| Organiser | `organiser@demo.in` | Seeded only. Nobody can sign up as an organiser. Runs the fest: stall spaces, societies, students, QR codes |
| Swiggy team | `swiggy@demo.in` | Seeded only. Checks each stall's food licence (FSSAI) and sees how the money is split |
| Student | `student@demo.in` | **Not** registered for the event yet, so the demo can show "Register for this event" |
| Vendor | `vendor@demo.in` | Owns *Maggi & Chai Point* (by Dance Club) |
| Other vendors | `chaat@`, `momo@`, `biryani@`, `dosa@`, `rolls@`, `shakes@`, `pizza@demo.in` | One stall each. `pizza@` has a **pending** stall and the pending *Music Society* |
| Other students | `ishita@`, `vivaan@`, `ananya@`, `kunal@`, `meera@`, `sid@`, `diya@`, `yash@demo.in` | Already registered for the event |

Event: **Utsav '26**. Its slug is `utsav-2026` and its page is `/e/utsav-2026`.

## Who does what (and how everyone earns)

| | College organiser | Swiggy team |
|---|---|---|
| Event details, stall spaces, societies, students, QR codes | ✅ | |
| Food licence (FSSAI) and hygiene check for every stall | | ✅ |
| Payments and the money split | | ✅ |

A stall is shown to students only after **both** the organiser and the Swiggy team approve it.

**Reviews:** after collecting an order, a student rates it 1–5 stars (plus an optional comment). Students see each stall's rating, and the stall list shows the best-rated stalls first. The Swiggy team's **Top stalls** tab ranks stalls by sales and flags any stall that 3+ students rated below 3.5 for a food quality check.

**Queue and wait time:** every stall shows how many orders are waiting and about how long a new order would take (orders ahead + 1) × the stall's **minutes per order**, which the stall owner sets. Students see this on the stall list, the stall page and the cart, with a warning when the wait is 20 minutes or more, so they can pick a shorter queue. After ordering, the order page shows how many orders are before theirs and the time left.

**Stall photos:** stall owners add up to 4 photos of their stall (resized on the phone before upload). Students see them on the stall list and stall page; the Swiggy team sees them on the food-check cards for the hygiene check.

**Pickup time slots:** in the cart a student chooses **As soon as possible** or **Pick a time** (15-minute slots for the next 6 hours, starting at least 20 minutes ahead). Each slot only takes as many orders as the stall can make in 15 minutes (15 ÷ minutes per order), so full slots are greyed out. The server checks the slot again when the order is placed. Scheduled orders don't make the live queue longer: the stall owner sees them under **Scheduled for later**, and each one moves to **New** 15 minutes before its pickup time.

**Plan & vendors (organiser):** a new organiser tab to plan the food for an event. The organiser picks the **type of event** (cultural fest, tech fest / hackathon, sports meet, freshers / farewell night, food fest, workshop / seminar, or something else), which fills in a suggested starting mix of stalls, then sets how many of each **stall type** they need (snacks & chai, chaat, biryani & meals, momos & Chinese, South Indian, rolls, pizza & burgers, juices & shakes, desserts, healthy). The app compares this with the stalls already at the event and shows what is **still missing**. It also shows **where to find vendors**: college societies and clubs, local vendors and the canteen (with a copyable stall-owner sign-up link), and restaurants on Swiggy. **Find on Swiggy** looks up restaurants for a missing stall type with the read-only `search_restaurants` tool (cached results are labelled "Simulated Swiggy data"). The organiser can shortlist vendors, and can **ask the Swiggy team for help**: the request shows up in the Swiggy team's new **Vendor requests** tab, where they search Swiggy or type in a vendor they know and press **Suggest**. Suggestions appear in the organiser's vendor list, where they mark each one shortlisted, contacted or not needed. Suggestions are only leads: the app never contacts a restaurant.

**Confirmed vendors count straight away:** on the vendor list the organiser can press **✅ Confirm vendor** (e.g. a restaurant the Swiggy team suggested and the organiser has agreed with). It counts towards "Have" at once, shown as "confirmed vendor (stall not set up yet)", and the Swiggy team sees "Confirmed by organiser ✅". When the vendor registers their stall, the organiser links it ("Their stall in the app"), so it is counted once, under the right stall type, even if its cuisine words don't match. In **Approvals**, every stall has a **"Counts in your plan as"** choice.

**Budget and sponsors:** in the plan the organiser can also enter a **budget in ₹** (optional) and tick **"We're also looking for sponsors"**. The Swiggy team sees both in **Vendor requests** ("🤝 Also looking for sponsors"), next to the event type, expected people and missing stalls. The app records the request only; sponsorship deals themselves are not part of the prototype.

**AI review summary:** each stall's reviews are summarised as **Likes / Complaints / Suggestion**. Students see it on the stall page, the stall owner on their dashboard, and the Swiggy team inside the food quality alert. The summary is written by AI on the server only: Claude (model `claude-opus-5-5`, through the official `@anthropic-ai/sdk`) when `ANTHROPIC_API_KEY` is set, or Google Gemini (default model `gemini-3.8-flash`, change it with `GEMINI_MODEL`) when `GEMINI_API_KEY` is set. If both are set, Claude is tried first. The label says which AI wrote it; only star ratings and review text are sent, no names. It is saved and only made again when a new review arrives. Without a key, a simple keyword summary is shown instead, clearly labelled as "Basic keyword summary". The AI version is labelled "AI summary … It can make mistakes".

**Pickup time dial:** "Pick a time" in the cart shows a clock face for one hour at a time, with the 15-minute slots on the rim; arrows move to the next hour, and full slots are greyed out.

**Loyalty card (student rewards):** each student has a loyalty card at every stall that joins (the stall owner turns it on in the **🎁 Loyalty** tab, because the stall pays for the discounts). Every order **collected through the app** is a stamp. After 3 orders at a stall the student is a **Regular (5% off)**, after 8 **Loyal (10% off)**; the discount is worked out on the server at checkout. Every 5th order earns a **₹30 reward code** (valid 30 days, one use) that the student can use in the app or **show at the stall counter on an offline visit**: the stall owner types the code in, the app checks it belongs to their stall and marks it used. A rejected order gives back a reward used on it. Students see all their cards under **🎁 Rewards**. Only app orders earn stamps, so it also gives students and vendors a reason not to go around the app. These are example settings; amounts are illustrative. Demo: `ishita@demo.in` is "Loyal" at Maggi & Chai Point with reward code `CHAI30`; `vendor@demo.in` can redeem codes.

**Money split for every campus order** (illustrative figures; payments are demo only). Example for ₹100 of food:

| | Amount |
|---|---|
| Student pays | ₹103 (₹100 food + ₹3 platform fee) |
| Swiggy keeps | ₹10 (₹3 platform fee + 7% commission) |
| Organiser gets | ₹3 (3%) |
| Stall gets | ₹90 |

The rates are in [server/src/fees.js](server/src/fees.js).

## Project structure

```
swiggy-campus-events/
├─ package.json          # root: `npm run dev` starts both apps
├─ .env.example          # copy to .env (git-ignored)
├─ PRD.md                # product spec (source of truth)
├─ docs/mcp-samples/     # raw Swiggy MCP responses from the spike (+ fallback data)
├─ server/               # Node + Express + SQLite
│  ├─ src/index.js       # Express app and routes
│  ├─ src/db.js          # database schema (all tables)
│  ├─ src/seed.js        # demo data
│  ├─ src/swiggy/        # Swiggy MCP: OAuth + client with tool allow-list
│  └─ scripts/mcp-spike.js
└─ client/               # React + Vite + Tailwind (PWA)
```

## Deploying (free, on Render)

The repository includes [`render.yaml`](render.yaml), so Render sets everything up by itself:

1. Sign in at **render.com** with GitHub.
2. Choose **New → Blueprint** and pick this repository, then **Apply**.
3. Wait about 5 minutes. The site is live at `https://swiggy-campus-events.onrender.com` (or a similar address Render shows you).

**How the hosted version differs from the laptop version:**
- **Swiggy uses saved menus**, labelled "Simulated Swiggy data" (`SWIGGY_FORCE_FALLBACK=true`). The team's Swiggy sign-in stays on the laptop, so nobody on the public site can use the team's real Swiggy cart. Live Swiggy is shown in the demo video.
- **The demo data resets** on every restart or deploy (`npm run start:demo` seeds, then starts). On the live site the stall boards start empty (`SEED_TODAY_ORDERS=false`), so new orders are easy to see; past orders with reviews and loyalty stamps stay. Locally, `npm run seed` also adds today's sample orders.
- **The free plan sleeps** after 15 minutes without visitors, so the first visit after that takes about 1 minute.
- Notification keys and the login secret are created automatically. Push works because the site is HTTPS.
- QR codes use the site's own address automatically (`RENDER_EXTERNAL_URL`).

## Swiggy MCP

- The app uses only the **Food** server: `https://mcp.swiggy.com/food` (Streamable HTTP, Bearer token).
- Sign-in is OAuth 2.1 + PKCE with Dynamic Client Registration. The callback is `http://localhost/callback`, which is on Swiggy's documented allow-list. That means the sign-in step briefly listens on **port 80** of your laptop.
- The token is stored **server-side only**, in the SQLite `swiggy_connection` table (the .db file is git-ignored). Students and vendors never sign in to Swiggy.
- **Allow-list:** the backend can call only `search_restaurants`, `get_restaurant_menu`, `search_menu`, `get_addresses`, `update_food_cart`, `get_food_cart` and `flush_food_cart`. `place_food_order`, `confirm_order` and the payment and coupon tools are blocked in code. See `server/src/swiggy/client.js`.
- **Prototype limitation:** all students share the team's single Swiggy connection and its one cart. This is fine for a localhost demo and not for production.
- **Fallback:** if Swiggy can't be reached, the app uses cached or sample data and shows a visible **"Simulated Swiggy data"** label.

### "Order from Swiggy" (students)
From the event page, students can open **Order from Swiggy**:

| Step | Real or simulated |
|---|---|
| Search restaurants, open a menu | **Real** (`search_restaurants`, `get_restaurant_menu`) |
| Add, change or remove dishes; see items and the bill (item total, delivery, taxes, to pay) | **Real Swiggy cart** (`update_food_cart`, `get_food_cart`) |
| "Place order" | **Demo checkout**: a fake order ID (`DEMO-XXXXXX`), nothing is sent to the restaurant, nothing is paid. Then the real cart is emptied (`flush_food_cart`) |
| Tracking (Order confirmed → Preparing → Out for delivery → Delivered) | **Simulated**: moves forward on a timer (0 s / 15 s / 35 s / 60 s) |

Limitations to state in the demo:
- **All students share the team's single Swiggy connection and its one cart.** If two students use it at once, they see the same cart.
- Delivery goes to the Swiggy account's saved address, not to campus. The address is only needed so Swiggy can build a cart.
- Dishes with size or add-on choices can't be added in this prototype.
- A Swiggy cart holds one restaurant at a time, so the app asks before replacing it.

### Run the MCP spike

```bash
npm run spike                  # sign in (browser opens; phone + OTP), then read-only calls
npm run spike -- --cart-write  # also adds 1 item to the real cart, reads it back, then clears it
npm run spike -- --login       # force a fresh sign-in
```

Responses are saved to `docs/mcp-samples/`, with phone numbers and address lines masked. Use a **team-controlled Swiggy account** that has a saved delivery address. The spike never places an order.

## Push notifications ("your order is ready")

- After placing an order, the order page shows **Enable notifications**. Permission is only asked when the student taps it.
- When the vendor taps **Mark ready**, the backend sends a Web Push. The service worker (`client/public/sw.js`) shows it **even if the tab is closed**. Tapping it opens the order page.
- **Fallbacks:** if notifications are blocked or unsupported, the card explains it, the order page updates live with a big green banner, and a green "Order #A-006 is ready!" alert appears on any page of the app.
- Keys: `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in `.env`. Generate them with `npx web-push generate-vapid-keys`.

**On your laptop:** Chrome or Edge on `http://localhost:5173` works without HTTPS.
On a Mac, allow notifications for Chrome in **System Settings → Notifications → Google Chrome**.

### Testing on a phone (needs HTTPS)
Web Push only works on `https://` (or `localhost`). A phone can't open your laptop's `localhost`, so use a free HTTPS tunnel to the frontend (port 5173). The frontend forwards `/api` to the backend, so one tunnel is enough.

```bash
npm run dev      # Terminal window 1: the app
npm run phone    # Terminal window 2: prints a https://….trycloudflare.com link
```

`npm run phone` needs `cloudflared` once (`brew install cloudflared`). It saves the link as `PUBLIC_APP_URL` in `.env`, so the **QR codes switch to it automatically** with no restart. A brand-new link needs about 1 minute before it opens. Free links stop working after some hours: press Ctrl+C and run `npm run phone` again, then reprint any QR codes. Ctrl+C puts the QR codes back to `localhost`.

Open the printed link on the phone.

- **Android (Chrome):** works in the browser. This is the recommended device for the demo video.
- **iPhone (iOS 16.4+):** push only works after **Share → Add to Home Screen**, then opening the app from the home-screen icon. In Safari itself the app shows the fallback message.
- The tunnel link is a different website from `localhost`, so turn on notifications again there.
