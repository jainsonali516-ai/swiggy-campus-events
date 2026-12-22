# Swiggy Campus Events
**Swiggy Food Challenge · Campus Partnerships track · Concept prototype**

> Scan a QR code at your college fest, order from any food stall, and get a notification when your food is ready. No queue.

**🔗 Live demo:** https://swiggy-campus-events.onrender.com  ·  **Code:** https://github.com/jainsonali516-ai/swiggy-campus-events  ·  **Guide:** [Campus_Events_User_Guide.pdf](Campus_Events_User_Guide.pdf)  ·  **Roles and business model:** [Roles_and_Swiggy_Profit.pdf](docs/Roles_and_Swiggy_Profit.pdf)
The link opens a **How it works** page: what the app does, the four roles with one-tap logins, a 5-minute walkthrough, the money split and what is real vs simulated. Demo logins (password `demo1234`): **student@demo.in**, **vendor@demo.in**, **organiser@demo.in**, **swiggy@demo.in**. The first visit can take about 1 minute while the free server wakes up.

*Concept prototype. It is not an official Swiggy product, and Swiggy has not endorsed it.*

---

## The problem
Students buy food at almost every college fest, but they lose time in long queues, find out too late that items have run out, and struggle to find stalls.

In our survey of **20 students** (mostly first-years, so an early signal rather than proof):
- **~95%** buy food at college events.
- **55%** say long queues are the biggest problem, and **25%** say food running out.
- **100%** said digital stall browsing and ordering would be useful (60% "definitely").

## Our solution
A mobile-first web app with four roles:

- **Students** scan the event QR code, browse approved stalls and filter them (veg, price, available now). They register for the event once, order with a demo payment, and get a big order number. When the stall marks the order ready, a **push notification** arrives, even if the app is closed. A **live board** at each stall shows order numbers as they become ready.
- **Stall owners (vendors)** see orders arrive live and move each one through accept → preparing → ready → collected, or reject it with a reason. They mark items sold out, and students see the change within about 5 seconds. They can **import their menu from Swiggy** to get started quickly.
- **Organisers** (the college fest committee) run the event: they approve societies, give stalls a space, see who registered, follow orders and revenue per stall, and print QR codes for the event and every stall.
- **The Swiggy team** checks every stall's **food licence (FSSAI)** before it can sell, and sees how the money from every order is split. A stall goes live only when **both** the organiser and the Swiggy team approve it. Its **Top stalls** tab ranks stalls by sales and flags low-rated ones for a food quality check.
- **Reviews:** after collecting their food, students rate it 1–5 stars. Ratings appear on every stall, and the stall list shows the best-rated first.
- **Queue and wait time:** every stall shows how many orders are ahead and about how long a new order would take, based on the stall's own "minutes per order". Long waits (20+ min) show a warning, so students can choose another stall. The order page shows orders before yours and time left.
- **Stall photos:** stall owners upload up to 4 photos. Students see them on the stall page; the Swiggy team uses them in the food check.
- **Pickup time slots:** students can order now or choose a 15-minute pickup slot. Each slot is capped at what the stall can make in 15 minutes, so stalls are not overloaded and students skip the queue.
- **Plan & vendors:** the organiser picks the event type and the food stalls it needs, sees which are missing, and finds vendors: college clubs, local vendors (shareable sign-up link) and restaurants on Swiggy (read-only search). They can ask the Swiggy partnerships team, who suggest restaurant partners from a new Vendor requests tab.
- **AI review summary:** AI (Claude or Google Gemini, whichever key the server has) turns each stall's reviews into Likes / Complaints / Suggestion for students, stall owners and the Swiggy food check. Falls back to a labelled keyword summary when no API key is set.
- **Budget and sponsors:** organisers share event type, expected footfall, budget, "looking for sponsors" and the stalls they need in one request; the Swiggy team matches them with restaurant partners. This is what society organisers asked for in our interview ("a centralised platform where societies can share their event requirements, audience size, expected footfall and budget").
- **Loyalty card:** stamps for every app order at a stall; Regular (5% off) after 3 orders, Loyal (10% off) after 8; every 5th order earns a ₹30 reward code usable in the app or shown at the stall counter on an offline visit. Stalls opt in and fund it; only app orders count, which keeps repeat business on the platform. Example settings, illustrative amounts.

## Business model: how everyone earns
Every campus order is paid through the platform, and the money is split automatically (calculated for every order in the prototype; the figures are illustrative and the payment itself is a demo). For ₹100 of food:

| | Amount |
|---|---|
| Student pays | ₹103 (₹100 food + ₹3 platform fee) |
| **Swiggy** keeps | ₹10 (₹3 platform fee + 7% commission) |
| **Organiser** gets | ₹3 (3%, for the fest committee) |
| **Stall** gets | ₹90 |

Swiggy also earns the usual commission and delivery fees on **"Order from Swiggy"** orders, and gains new student customers. The college runs the fest and Swiggy handles food checks and payments, so each partner does what it does best.

**Three additions beyond our original plan:**
1. **Societies:** college clubs register a society, the organiser approves it, and stalls can then be linked to it.
2. **Register before ordering:** students must register for the event before ordering, and the server enforces this.
3. **Order from Swiggy:** students can also browse real Swiggy restaurants near the campus, using real search, menus, cart and bill, followed by a demo checkout.

## How we use Swiggy MCP
We connect to Swiggy's official **MCP Food server** (`mcp.swiggy.com/food`). A team Swiggy account signs in once with OAuth 2.1 + PKCE, and the token stays on our server. Students and vendors never sign in to Swiggy.

| Swiggy MCP gives us | We built on top |
|---|---|
| `search_restaurants`, `get_restaurant_menu`, `search_menu` | **Menu import:** vendors search Swiggy, pick dishes, and import them as **drafts**. They must set their own prices before publishing. If Swiggy can't be reached, a clear message appears and manual entry still works |
| `update_food_cart`, `get_food_cart`, `flush_food_cart`, `get_addresses` | **Order from Swiggy:** a real Swiggy cart and bill inside our app, then a clearly labelled **Demo checkout** with simulated tracking. The cart is cleared afterwards |

**Safety:** the backend has an **allow-list** of these 7 read and cart tools, and any other tool is refused in code. `place_food_order`, payment and order-confirmation tools can never be called, so **no real Swiggy order is ever placed.** If Swiggy is unreachable, the app uses cached real Swiggy menus, labelled **"Simulated Swiggy data"**.

## What is real vs simulated
- **Real:**
  - logins and role checks
  - stalls, menus and filters
  - cart, orders and order numbers
  - the vendor queue and status updates
  - sold-out toggles and the live board
  - push notifications (on HTTPS or localhost, with permission)
  - society and stall approvals (stalls need both the organiser and the Swiggy team), event registration and QR codes
  - the money split worked out for every order (illustrative figures; no real money moves)
  - student reviews, stall ratings and the top-stalls ranking
  - Swiggy search, menus, cart and bill.
- **Simulated:**
  - payment (labelled **"Demo payment"**)
  - the Swiggy checkout and delivery tracking (labelled **"Demo checkout"**)
  - the event, stalls, menus and students (sample data)
  - being part of the real Swiggy app.

The full table is in [DEMO_SCRIPT.md](DEMO_SCRIPT.md#what-is-real-vs-simulated).

## Tech
- **Frontend:** React, Vite and Tailwind. An installable PWA with a service worker for Web Push.
- **Backend:** Node.js and Express, with SQLite (built into Node).
- **Security:**
  - passwords hashed with bcrypt, and JWT logins
  - role checks on every protected route, and vendors can manage only their own stall
  - login rate limiting
  - prices are always taken from the server
  - each order saves the item names and prices as they were at the time.
- **Live updates:** the app polls every 3–5 seconds, plus Web Push (VAPID) for "order ready".
- **Testing:** an automated walk-through of every acceptance criterion (84 checks, all passing), covering the server and the screens at phone size.

## Limitations (honest)
- "Order from Swiggy" uses **one shared team account**, so all students share one Swiggy cart. That's fine for a demo but not for real use; it would need per-user Swiggy sign-in or a partner API.
- Swiggy results are based on the team account's saved address.
- Updates use polling (3–5 s) instead of a live connection.
- On iPhone, push only works after **Add to Home Screen** (an iOS rule).
- The survey has only 20 people, and we haven't spoken to vendors yet.

## What's next
Real payments (UPI), vendor interviews and a pilot at one college fest, and per-student Swiggy sign-in. After that, this could live **inside the Swiggy app** as a "Campus" section: fest discovery for students, and a simple way for campus vendors to join Swiggy.

## Try it
**Online:** https://swiggy-campus-events.onrender.com. On the live site, Swiggy uses saved menus ("Simulated Swiggy data"); live Swiggy MCP runs on the team laptop and is shown in the video.

**On your own computer:**
```bash
npm install
cp .env.example .env   # add a JWT secret and VAPID keys (steps in the file)
npm run seed     # sample event, stalls and orders
npm run dev      # open http://localhost:5173
```
Demo logins (password `demo1234`): **student@demo.in**, **vendor@demo.in**, **organiser@demo.in**, **swiggy@demo.in**.
See [README.md](README.md) for setup, including Swiggy sign-in and phone testing.
