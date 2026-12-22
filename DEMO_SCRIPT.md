# Demo video script: Swiggy Campus Events (about 3 min 35 s)

This follows the video plan in PRD §16, with about 15 s added for "Order from Swiggy" and about 25 s for approvals (organiser + Swiggy team) and the money split.
**Rule for the whole video:** say plainly what is simulated. That means payment, seed data, the Swiggy checkout and its delivery tracking. It protects our credibility with the judges.

---

## Before you record (10 minutes)

1. **Reset the demo data.** In the project folder, run:
   ```bash
   npm run seed
   ```
   This puts everything back to the start: 39 sample orders and 23 student reviews, **student@demo.in not registered yet**, and the **Music Society** and **Slice of Heaven** stall waiting for approval (Slice of Heaven needs both the organiser and the Swiggy team).
2. **Start the app** with `npm run dev`, then open http://localhost:5173.
3. **Check that Swiggy is connected.** Log in as **organiser@demo.in**, open the **Swiggy** tab, and check that it says **Connected**. If it doesn't, click **Connect Swiggy** and sign in with the team account's phone and OTP.
   The connection lasts 5 days and renews itself.
4. **Set up three windows.** All passwords are `demo1234`.

   | Window | Who | Where |
   |---|---|---|
   | Student | **student@demo.in** | Phone, or Chrome on the laptop at phone size (DevTools → device toolbar → iPhone 12 Pro) |
   | Vendor | **vendor@demo.in** (Maggi & Chai Point) | Laptop Chrome |
   | Live board | not logged in | http://localhost:5173/board/1 in a wide window or a second screen |
   | Organiser | **organiser@demo.in** | Laptop Chrome, a separate profile or incognito window |
   | Swiggy team | **swiggy@demo.in** | Another incognito window (or log out of the organiser and log in again) |

5. **If you use a real phone and scan a real QR code:**
   - Open a second Terminal window and run `npm run phone`. Leave it running.
   - Wait about 1 minute, refresh **Organiser → QR codes**, and check that a QR code opens on the phone.
   - On iPhone, notifications need **Share → Add to Home Screen** first. Android Chrome works straight away.
6. **Allow notifications.** On a Mac, check **System Settings → Notifications → Google Chrome** is on. Turn **Do Not Disturb** off.
7. **Practise once.** Then run `npm run seed` again so the recording starts clean.

---

## The script

### 0:00–0:25 · The problem *(slide or face-to-camera)*
> "At college fests, almost everyone buys food: about 95% of the 20 students we surveyed. The biggest pain is long queues, named by 55%, and food running out, named by 25%. Every single respondent said digital ordering would be useful.
> That's an early signal from 20 mostly first-year students, not proof. But it shows a clear problem.
> So we built **Swiggy Campus Events**: scan a QR code at the fest, order from any stall, and get a ping when your food is ready."

**On screen:** the survey charts, then the app's event page.

### 0:25–1:35 · Student journey *(student window)*
1. **Scan the event QR code** (organiser → **QR codes** tab, or the printed code).
   > "Every stall and the event have a QR code. Scanning opens the event."
2. The event page shows **only approved stalls**. Tap **Veg**, then **Non-veg**, and the list changes.
   > "Students can filter by veg, price, or what's available right now."
3. Open **Maggi & Chai Point** and add **Masala Maggi** and a **Cutting Chai**. Tap the cart bar.
4. The cart says **"You need to register for this event before ordering."** Tap **Register for this event**, then **Register**.
   > "Students register for the event first. The server checks this, so nobody can order without it."
5. Tap **Pay · Demo payment**, then **Pay ₹X**.
   > "Payment is simulated. It's clearly labelled Demo payment and no money moves."
6. The confirmation page shows the big order number (for example **#A-006**) and "Go to Maggi & Chai Point and show order number …".
7. Tap **Enable notifications**, then **Allow**. **Close the tab or lock the phone.**
   > "No need to stand in the queue or keep the page open."
8. *(Switch to the vendor window and do steps 1–2 of the next section, then come back.)*
   The notification **"Order #A-006 is ready! 🎉"** pops up. Tap it, and it opens the order page showing **Ready to collect**.
   > "Show the number at the stall, collect, done."

### 1:35–2:35 · Vendor, organiser and Swiggy team *(vendor window, then organiser, then Swiggy team)*
1. The vendor's **Orders** tab shows the new order. Tap **Accept**.
   > "The stall owner sees orders come in live."
2. Tap **Mark ready**. Show the **live board** window: the number moves to **Ready**. Then show the student's notification (step 8 above).
   > "The board by the stall shows numbers only, never names."
3. Open **Menu & stock** and switch **Cheese Maggi** to sold out. In the student window, within about 5 seconds, the item shows **SOLD OUT** and can't be ordered.
   > "No more walking up to a stall to find the food's gone."
4. **Organiser** window → **Approvals** tab. Approve **Music Society**, then approve **Slice of Heaven**. It says **Swiggy food check: waiting**, so it is not live yet.
   > "The college runs the fest. The organiser approves clubs and gives each stall a space."
5. **Swiggy team** window → **Food checks** tab. Show the **FSSAI licence number** on Slice of Heaven and tap **Approve food check**. Show it appear on the student's event page.
   > "Swiggy checks every stall's food licence. A stall goes live only when both approve."
6. Open the **Top stalls** tab: stalls ranked by sales with student ratings. **Shake It Up** is flagged: "needs a food quality check".
   > "Students rate their food after collecting it. Swiggy sees the best sellers and spots bad food early."
7. Open the **Payments** tab.
   > "Every order is split automatically: on ₹100 of food, the student pays ₹103, Swiggy keeps ₹10, the organiser gets ₹3 and the stall gets ₹90. The money is simulated in this prototype."

### 2:35–3:05 · Swiggy MCP: menu import *(vendor window)*
1. **Menu & stock** → **Edit menu** → **⚡ Import menu template from Swiggy**.
2. Search **momos**, open a restaurant, tick 3–4 dishes, and tap **Import**. They arrive as **drafts** with no price.
3. Type your own prices. Try **Publish** before filling in every price to show that it's refused. Then fill in the prices and publish.
   > "Through Swiggy's official MCP server, we search real restaurants and read real menus. Vendors import dishes as a starting template, then set their own prices. If Swiggy can't be reached, they can still add items by hand."

### 3:05–3:20 · Order from Swiggy *(student window)*
1. Event page → **Order from Swiggy** card. Search **biryani**, open a restaurant, add a dish, and open the cart.
   > "Students can also order from real Swiggy restaurants. The search, menu and cart come straight from Swiggy."
2. The cart shows **Swiggy's own bill**. Tap **Place order (Demo checkout)** and confirm.
3. The page shows the **DEMO** banner, a fake order ID and the simulated tracking timeline.
   > "The checkout is a demo. Our backend can't place a real Swiggy order: placing orders and payments are blocked in our code."

### 3:20–3:35 · Architecture and honesty *(one slide)*
Show the "What is real vs simulated" table below.
> "Ordering, the live updates, push notifications, approvals and the Swiggy search, menu and cart are all real. Payment, the Swiggy checkout and tracking, and the event data are simulated.
> Next steps: real payments, vendor interviews, and bringing this inside the Swiggy app for campus partners."

**If you're over time,** shorten the filters (step 2 of the student journey) and the organiser approval.

---

## Extra 60 s: features added on 22 Dec *(optional, after the student journey)*

- **Pickup time dial** (cart → *Pick a time*): "I can also choose when to collect. The dial shows 15-minute times; full ones are greyed out."
- **Loyalty card** (log in as `ishita@demo.in`, open Maggi & Chai Point): "Every app order is a stamp. Ishita is Loyal, so she gets 10% off, and she has a ₹30 code she can use here or at the counter."
- **Redeem at the counter** (`vendor@demo.in` → *🎁 Loyalty* tab → type `CHAI30`): "Only app orders earn stamps, so students and stalls have a reason to stay on the platform."
- **Plan & vendors** (`organiser@demo.in`): "The organiser plans the stalls, asks the Swiggy team for vendors, and a confirmed vendor fills the gap straight away."
- **Review summary** (any stall page): say whether it is the AI summary or the labelled basic one.

## What is real vs simulated

| Part | Status |
|---|---|
| Login for 4 roles (student, stall owner, organiser, Swiggy team), role checks on every server route, password hashing, login rate limit | **Real** (our server and database) |
| Event page, approved stalls only, menus, filters | **Real** |
| Cart (one stall at a time), orders, unique order numbers (A-001…), name and price saved with each order | **Real** |
| Vendor queue: accept, preparing, ready, collected, reject with a reason | **Real** |
| Sold-out and open/closed toggles reaching students within about 5 s | **Real** (the app checks for updates every few seconds) |
| Public live board (order numbers only) | **Real** |
| Push notification "Your order is ready" | **Real** when on HTTPS or localhost with permission. Otherwise an in-app banner and alert are shown |
| **NEW-1:** societies registered by vendors and approved by the organiser; stalls linked to an approved society | **Real** |
| **NEW-2:** students must register for the event before ordering, checked on the server | **Real** |
| Organiser approvals, registered students list, stats, QR codes | **Real** |
| Two approvals per stall: organiser (stall space) + Swiggy team (FSSAI food licence check) | **Real** (licence numbers are sample data) |
| Student reviews (1–5 stars after collecting), stall ratings, stalls sorted by rating, Swiggy team's top stalls and low-rating warning | **Real** (past reviews are sample data) |
| Money split per order: ₹3 platform fee + 7% to Swiggy, 3% to the organiser, the rest to the stall | **Real calculation**; the amounts are **illustrative** |
| Pickup time dial (15-minute slots with a cap per slot), scheduled orders | **Real** |
| Loyalty card: stamps, Regular 5% / Loyal 10% discount, ₹30 reward codes usable in the app or at the counter | **Real** (example settings; amounts are illustrative) |
| Plan & vendors: event type, stalls needed, Find on Swiggy, Swiggy team suggestions, confirmed vendors counted in "Have" | **Real** (the app never contacts vendors) |
| Review summary (Likes / Complaints / Suggestion) | **Real**: written by AI (Claude or Gemini) when the server has a key, otherwise a labelled keyword summary |
| Swiggy menu import for vendors | **Real**: Swiggy MCP search and menu calls through the team's Swiggy account. If Swiggy can't be reached, it uses cached real Swiggy menus, clearly labelled **"Simulated Swiggy data"** |
| **NEW-3:** "Order from Swiggy" search, menu, cart and bill | **Real**: live Swiggy MCP, using the team's Swiggy cart |
| "Order from Swiggy" checkout and delivery tracking | **Simulated**: labelled **"Demo checkout"**, fake order ID and timeline. **No real Swiggy order is ever placed.** The order and payment tools are blocked by an allow-list in the backend |
| Payment for stall orders | **Simulated**: labelled **"Demo payment"**. No money moves and no payment data is stored |
| The event, stalls, menus, students and past orders | **Simulated** sample data |
| Being part of the Swiggy app | **Simulated**: this is a concept prototype with no Swiggy logos and no official endorsement |

### Limitations to mention if asked
- All students share one team Swiggy account, so "Order from Swiggy" has **one shared cart**. It works for a demo, but it isn't multi-user.
- Swiggy results come from near the team account's saved address.
- Live updates check every 3–5 seconds rather than pushing instantly. That is fine for a fest, and it's easy to swap later.
- The survey has only 20 people, and we have no data from vendors yet.
- On iPhone, notifications only work after adding the app to the Home Screen (an iOS rule).

---

## Acceptance check (PRD §13 plus the NEW features): all passing on 21 Dec 2026

| Feature | Result |
|---|---|
| Roles: each role sees only its own area; a student typing /vendor is blocked (on the page and on the server) | ✅ |
| Discovery: only approved stalls are shown; filters change the list (7 → 4 with Non-veg) | ✅ |
| Ordering: one stall per cart (asks before switching); unique order number; confirmation explains how to collect | ✅ |
| Tracking: student sees Ready about 3.4 s after the vendor taps it; live board moves at once | ✅ |
| Push: notification arrives with the tab closed (tested in Chrome, Phase 5) | ✅ |
| Availability: sold-out shows on the student menu within about 4 s; a sold-out item can't be ordered | ✅ |
| MCP onboarding: live search, menu, import as drafts, prices required before publishing; manual add still works when Swiggy is down | ✅ |
| Organiser: approve or reject stalls and societies; QR codes open the right pages | ✅ |
| NEW-1: a stall can't link to a pending society; it can once the organiser approves | ✅ |
| Reviews: only after collecting, once per order, only your own; rating updates the stall; list sorted by rating; top stalls ranked by sales; low-rated stall flagged | ✅ |
| Swiggy team: a stall is hidden until both the organiser and the Swiggy team approve; either one rejecting hides it; each role is blocked from the other's pages; new stalls need a 14-digit FSSAI number; the money split adds up | ✅ |
| NEW-2: an unregistered student can't order (server returns NOT_REGISTERED) | ✅ |
| NEW-3: no real Swiggy order can be placed (allow-list; Swiggy cart empty after testing) | ✅ |
| Error cases (PRD §12): sold out at checkout, rejected order with a reason, Swiggy unreachable, push denied, no connection (banner, retries automatically) | ✅ |
| Speed: event and menu data load in milliseconds locally; a live Swiggy search takes about 1.5–2.5 s | ✅ |
