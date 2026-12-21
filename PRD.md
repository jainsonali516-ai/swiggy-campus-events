PRD: Swiggy Campus Events
Swiggy Food Challenge – Campus Partnerships | Hackathon MVP | Draft v1, 19 Dec 2026 | Submission deadline: 22 Dec 2026
Status labels used in this document: [Verified] = confirmed in Swiggy’s official docs. [Assumption] = our decision, not yet confirmed. [Simulated] = faked on purpose for the demo. [To verify] = Claude Code must check before building.

1. Product overview and objective
What it is: A QR-enabled, mobile-first web experience, positioned as an extension of Swiggy (“Swiggy Campus Events”), that lets students discover stalls at a college event, order ahead, track their order number and get a push notification when food is ready to collect. Stall owners get a simple order-management view. Organisers set up the event and approve stalls.
Objective of the prototype: Demonstrate, in a short video, (1) a clear problem-solution fit for queues at college events, (2) the complete core journey from QR scan to collection, (3) a meaningful use of Swiggy MCP, and (4) that the idea is feasible.
Guiding principle: the smallest convincing prototype, not the biggest app.
Demo scenario [Assumption]: A 2–3 day college fest, 1,000+ attendees, 6–8 food stalls (club stalls and outside vendors treated the same).
2. Problem statement and research evidence
Problem: Students regularly buy food at college events but face long queues, uncertainty about what is available, and difficulty finding stalls.
Evidence (our Google Form survey, n = 20, mostly first-year students; early signal only, not proof of adoption):
Finding
Result
Buy food at college events at least occasionally
~95% (50% almost every event, 25% occasionally, 10% frequently, 10% rarely, 5% never)
Biggest inconveniences (multi-select)
Long queues 55%, high prices 45%, limited options 25%, food running out 25%, difficulty finding stalls 5%, payment inconvenience 5%
Digital stall browsing and ordering useful
60% “definitely useful”, 40% “yes”, 0% “no”
Limits of the evidence (state these honestly in the video or notes): n = 20 (one respondent = 5%); ~80% first-years, ~65% live with family, ~25% hostel, ~10% PG; no data yet on vendor willingness. Some uploaded charts showed 22 responses; the team confirmed 20.
3. Target users and needs
User
Who
Need
Source
Student / visitor
Attendee buying food at the event
Skip queues, see what’s available and at what price, know when food is ready
Survey: queues 55%, availability 25%, finding stalls 5%
Vendor owner
Runs a stall (club or outside vendor)
Get set up fast, receive orders clearly, mark items sold out, update order status
Hackathon scope; needed to make the student journey real
Event organiser
Runs the fest
Add the event, approve stalls, share QR codes, see basic activity
Hackathon scope; event-level discovery
4. Proposed solution and value proposition
	•	One event QR opens the event page listing all approved stalls; an optional stall QR opens that stall’s menu directly. [Assumption – chosen by team]
	•	Students order from one stall per order, pay (simulated), get an order number, watch a live “Preparing / Ready” board, and receive a push notification when ready.
	•	Vendors see an order queue, change status, and toggle items sold out.
	•	Vendor onboarding is accelerated with Swiggy MCP: a vendor imports a nearby Swiggy restaurant’s menu as an editable starting template instead of typing every item.
	•	Value: shorter waiting (order ahead, collect when notified), less uncertainty (live availability), easier vendor setup (MCP template).
	•	What we do NOT claim: that this removes queues entirely, or that Swiggy MCP runs campus ordering. It does not.
5. Core features and functional requirements
Priority: P0 = must work in demo, P1 = should, P2 = stretch.
5.1 Accounts and roles (P0)
	•	FR-1: Sign up and log in with email + password. Roles: student, vendor, organiser. Each role lands on its own interface.
	•	FR-2: Students self-register. Vendors self-register but their stall is pending until an organiser approves. Organiser accounts are seeded (not self-registered) so nobody can make themselves an organiser. [Assumption]
	•	FR-3: Route guards: a student cannot open vendor or organiser pages and vice versa (checked on the backend, not only the UI).
	•	FR-4: Pre-seeded demo accounts for each role so the video recording is reliable.
5.2 Event and stall discovery (P0)
	•	FR-5: Event QR encodes /e/<event-slug>; opening it shows the event name, dates and list of approved stalls.
	•	FR-6: Stall QR encodes /e/<event-slug>/s/<stall-id> and opens that stall’s menu. (P1 if time is short; the stall page itself is P0.)
	•	FR-7: Filters on the stall list and menu: veg / non-veg, price (sort low-to-high or max price), availability (hide sold-out).
	•	FR-8: Each stall card shows name, cuisine/tag, veg/non-veg mix and an “open / closed” state.
5.3 Menu, cart and ordering (P0)
	•	FR-9: Menu shows item name, price, veg/non-veg marker, availability.
	•	FR-10: Sold-out items are visible but disabled (never silently hidden unless the filter is on).
	•	FR-11: Cart holds items from one stall only. Adding from a second stall prompts “Clear cart and switch stall?”.
	•	FR-12: Checkout shows item total and a simulated payment step (clearly labelled “Demo payment”).
	•	FR-13: On success, the order is created and the student sees a confirmation: order number, stall name, items, total, and collection instructions (“Go to <stall> and show order number #A-014”).
	•	FR-14: Order numbers are short and unique per stall per event (e.g. A-014).
5.4 Order tracking and notifications (P0)
	•	FR-15: Order status page for the student: Placed → Preparing → Ready → Collected, updating without manual refresh (polling every 3–5 seconds is acceptable).
	•	FR-16: Live board per stall (public page): lists order numbers currently “Preparing” and “Ready” so students can see ongoing order numbers.
	•	FR-17: Push notification when the order becomes Ready, delivered even if the app/tab is closed (see 9.4). Permission is requested after the order is placed (contextual), not on first load.
	•	FR-18: Fallback if push is unavailable or denied: in-app banner/toast and a clear “Ready” state on the status page.
5.5 Vendor interface (P0)
	•	FR-19: Vendor dashboard: incoming orders queue (newest first), each with items, order number and action buttons: Accept/Preparing, Ready, Collected, Reject (with reason).
	•	FR-20: Item availability toggle (in stock / sold out) that updates the student menu within a few seconds.
	•	FR-21: Stall open/closed toggle (P1).
5.6 Vendor onboarding with Swiggy MCP (P0 for the MCP criterion)
	•	FR-22: In vendor setup, “Import menu template from Swiggy”: the vendor searches for a Swiggy restaurant by keyword (e.g. “biryani”), picks one, and the backend fetches that restaurant’s menu through Swiggy MCP.
	•	FR-23: Imported items appear as drafts (name, category, veg/non-veg where available). The vendor must review, edit, delete and set their own prices before publishing. Imported prices are not auto-published.
	•	FR-24: Manual add/edit of menu items always works, independent of MCP (the flow must not depend on Swiggy being reachable).
	•	FR-25: A one-time “Connect Swiggy” step (organiser/admin or team demo account) performs OAuth; the backend stores the token server-side only. Students and vendors never sign in to Swiggy.
	•	Fallback if MCP cannot be connected by the Day 2 checkpoint: use a cached sample response, shown with a visible “Simulated Swiggy data” label.
5.7 Organiser interface (P0 minimal)
	•	FR-26: Create/edit the event (name, dates, location text).
	•	FR-27: Review pending stalls: Approve / Reject.
	•	FR-28: Download/display the event QR and each stall’s QR.
	•	FR-29: Basic stats: total orders, orders per stall, orders by status (P1).
6. User journeys
Student: Scan event QR → event page (stall list) → filter (veg, price, available) → open stall → add items → checkout (demo pay) → confirmation with order number → allow notifications → watch status/board → push “Order #A-014 is ready” → collect at the stall → status becomes Collected.
Vendor: Register → create stall → “Import from Swiggy” template → edit items and prices → submit for approval → (organiser approves) → dashboard shows incoming orders → Preparing → Ready (student is notified) → Collected; toggle an item sold out.
Organiser: Log in (seeded) → create event → approve stalls → show/print QR codes → view stats.
7. MVP scope, priorities and non-goals
In scope (MVP): everything marked P0 above.
Explicit non-goals:
	•	Real payments (UPI/cards) and refunds
	•	Multi-stall orders in one cart
	•	Real Swiggy ordering, delivery, riders or cart for campus orders (campus orders never go through Swiggy MCP)
	•	Native Android/iOS apps
	•	Price benchmarking against Swiggy prices (dropped; the team chose onboarding only)
	•	Ratings, reviews, coupons, loyalty
	•	Order cancellation by students, vendor payouts, analytics beyond basics
	•	Production scaling, multi-college support, real identity verification
Stretch (P2, only if all P0 work): stock counts per item, estimated wait time, stall QR printable sheet, vendor sales summary.
8. Screen-level requirements
#
Screen
Key elements and interactions
S1
Login / Sign up
Role selection on sign up (student or vendor), email, password, validation errors
S2
Event home (student)
Event header, stall cards, filter chips (Veg / Non-veg / Price / Available), empty and loading states
S3
Stall menu
Item list with veg dot, price, availability, add/remove buttons, sticky cart bar
S4
Cart & checkout
Items, total, switch-stall warning, “Demo payment” button
S5
Order confirmation
Large order number, collection instructions, “Enable notifications” prompt
S6
Order status
Stepper (Placed/Preparing/Ready/Collected), live updates, ready banner
S7
Live board (public)
Two columns: Preparing / Ready, large numbers, auto-refresh
S8
Vendor dashboard
Order queue with action buttons, availability toggles tab
S9
Vendor onboarding
Stall details, “Import from Swiggy” search → pick → draft items list → edit → submit
S10
Organiser dashboard
Event form, pending stalls with Approve/Reject, QR codes, stats
S11
Connect Swiggy
One-time OAuth connect and status (Connected / Not connected)
Design guidance (not mandatory): use the team’s design reference: Swiggy orange #ff5200, near-black text, grey tones, Figtree (open alternative to Gilroy), ~16px rounded cards, white backgrounds with hairline borders, green chips. Mobile-first, tested at ~390px width. The reference is an unofficial web analysis, so treat it as inspiration. Do not copy Swiggy logos or imply official endorsement; add a small “Concept prototype” label.
9. Technical requirements
9.1 Suggested stack [Assumption – open to change by the team]
	•	Frontend: React + Vite, mobile-first CSS (Tailwind optional), installable PWA (manifest + service worker)
	•	Backend: Node.js + Express
	•	Database: SQLite (single file; simple for beginners) with a seed script
	•	Live updates: polling (every 3–5 s) is enough; Server-Sent Events optional
	•	MCP client: official MCP TypeScript SDK in the backend (Streamable HTTP transport)
	•	Push: Web Push with VAPID keys (e.g. the web-push npm package)
9.2 Core data model (minimum)
User(id, name, email, password_hash, role) · Event(id, name, slug, dates, location) · Stall(id, event_id, owner_id, name, tag, status[pending/approved/rejected], is_open) · MenuItem(id, stall_id, name, price, is_veg, is_available, source[manual/swiggy_import]) · Order(id, stall_id, student_id, order_no, status[placed/preparing/ready/collected/rejected], total, created_at) · OrderItem(order_id, item_id, name_snapshot, price_snapshot, qty) · PushSubscription(id, user_id, order_id?, endpoint, keys) · SwiggyConnection(token storage, server-side only).
9.3 API outline
Auth (/auth/*), events/stalls (GET /events/:slug, GET /stalls/:id/menu), orders (POST /orders, GET /orders/:id, PATCH /orders/:id/status vendor-only), vendor (/vendor/menu, /vendor/items/:id/availability), organiser (/organiser/stalls/:id/approve), push (POST /push/subscribe), Swiggy (/swiggy/connect, /swiggy/search, /swiggy/menu).
9.4 Push notifications
	•	Service worker receives the push and shows the notification even when the tab is closed or the browser is in the background.
	•	The backend sends a push when an order’s status changes to ready.
	•	Constraints Claude Code must handle [To verify]: service workers and Web Push need HTTPS, except on localhost. A phone cannot reach the laptop’s localhost, so for a phone demo use an HTTPS tunnel (e.g. ngrok or Cloudflare Tunnel). On iPhone, Web Push only works after the site is added to the Home Screen as an installed web app; on Android Chrome it works in the browser. Safest demo plan: record push on Android or on the laptop browser.
	•	A push can only be sent if the student granted permission; always keep FR-18 as the fallback.
10. Swiggy MCP integration
10.1 Verified from official docs
	•	[Verified] Swiggy MCP uses Streamable HTTP, one endpoint per server; the Food server is https://mcp.swiggy.com/food. It runs in stateless JSON mode and every request carries its own Bearer token.
	•	[Verified] Authentication is OAuth 2.1 with PKCE, with Dynamic Client Registration and discovery documents. tools/list returns the tools available to the signed-in user.
	•	[Verified] Everything works on http://localhost without production approval; going to production needs approval (the application includes a demo video).
	•	[Verified] The Food server lists 20 tools (docs navigation). get_food_cart and place_food_order exist; place_food_order is a delivery order that requires a delivery address ID and explicit user confirmation. Cancellation is not a tool (customer care by phone).
	•	[Verified] Swiggy MCP is available only as hosted endpoints (no local server).
10.2 Intended usage (read-only)
Use only read-only discovery/menu tools to power vendor onboarding (FR-22 to FR-25). [To verify] Tool names such as search_restaurants and search_menu and their response fields (item name, price, veg flag, category) must be confirmed from the live tools/list and a real response before building. Never call place_food_order or modify a real cart in this project.
10.3 Not provided by Swiggy MCP (we build or simulate)
Temporary college stalls, event/stall onboarding, QR event discovery, pickup orders, vendor order management, push notifications, order numbers. No evidence was found that any of these exist. Do not claim otherwise.
10.4 Security and credentials
	•	OAuth tokens, client secrets and VAPID private keys live in .env and server-side storage only; never in frontend code or Git (.gitignore the .env).
	•	Use a dedicated or team-controlled Swiggy account for the one-time connect; use no one’s personal account that holds real orders or payment risk.
	•	[To verify] Read Swiggy’s Builders Club guidelines/terms for limits on reusing menu data. We present imported data only as an editable draft template.
	•	Prototype limitation: one account’s connection serves the whole app. This is acceptable for a localhost demo and not acceptable for production.
11. Simulated vs genuinely functional
Component
Status
Role-based login, event/stall/menu browsing, filters
Real (our database)
Cart, order creation, order numbers, status updates, live board
Real
Vendor queue, availability toggles, organiser approvals, QR codes
Real
Web push on “Ready”
Real, if HTTPS/permission conditions met; otherwise in-app fallback
Swiggy menu import for onboarding
Real MCP call if sign-in works; otherwise Simulated with a visible label
Payment
Simulated (“Demo payment”)
Events, stalls, menus, students
Simulated seed data
Swiggy branding/integration into Swiggy’s own app
Simulated (a concept prototype, not inside the real Swiggy app)
12. Error handling, security and non-functional requirements
	•	Passwords hashed (bcrypt); server-side role checks on every protected route; input validation; basic rate limiting on login (P1).
	•	Student cannot see vendor or organiser data; vendor can only manage their own stall.
	•	Prices and item names are snapshotted in OrderItem so later edits don’t change past orders.
	•	Handle: item becomes sold out between cart and checkout (show message, block order), vendor rejects order (student sees reason), MCP unreachable/auth expired (show “Couldn’t reach Swiggy, add items manually”), push denied (fallback banner), network loss (retry message).
	•	Performance: menu and status screens load in under ~2 s on a mobile connection with seed data; handles a few dozen concurrent users (a demo is not a load test).
	•	Privacy: collect only name, email and order data; no real payment data stored.
13. Acceptance and success criteria
Feature
Acceptance criteria
Roles
Each role logs in and sees only its own interface; a student URL-hacking to /vendor is blocked
Discovery
Scanning/opening the event link shows only approved stalls; filters change the list correctly
Ordering
Cart restricts to one stall; order is created with a unique order number; confirmation shows collection instructions
Tracking
When the vendor taps Ready, the student’s status page updates within ~5 s and the live board moves the number to “Ready”
Push
With permission granted, a notification appears on Ready while the app is closed (on the tested device)
Availability
Vendor sold-out toggle shows on the student menu within ~5 s; sold-out item cannot be ordered
MCP onboarding
Vendor searches a Swiggy restaurant, imports a menu as drafts, edits prices and publishes; manual add still works if MCP fails
Organiser
Pending stall can be approved/rejected; QR opens the correct page
Prototype success criteria: the full student → vendor → student loop runs end to end on video without a crash; MCP import shown working (or clearly labelled simulated); every claim in the video matches what is real.
14. Assumptions, dependencies, risks, open questions
Assumptions: demo scenario in 1; stack in 9.1; seeded organiser accounts; vendors self-register with approval; simulated payment; one stall per order; demo recorded on localhost (with an HTTPS tunnel only if a phone is used for push).
Dependencies: a Swiggy account that can sign in to MCP OAuth; Swiggy docs access; Claude Code; a device for push testing (Android recommended).
Risk
Likelihood
Mitigation
MCP sign-in or response format blocks the import
Medium
Day 2 go/no-go: spike first; fall back to labelled simulated data
Push fails on iPhone/HTTP
High if untested
Test on Android/laptop; fallback banner; tunnel for HTTPS
Scope creep with 3 roles in 3 days
High
Build P0 only; organiser UI minimal; cut P1/P2 first
Team doesn’t understand generated code
Medium
Build one feature at a time, test each, review code together
Vendor participation is unproven
Certain
State it as a limitation; only the survey shows student interest
Swiggy data-use terms
Unknown
Check terms; keep imports as editable drafts
Unresolved questions: (1) Can a teammate sign in to a Swiggy account for MCP? (2) Exact fields returned by the menu tool [To verify]. (3) Which device will be used to record the push notification? (4) Is the team happy with Web Push being demoed on Android/laptop?
15. Build plan (19–22 Dec)
When
Goals
19 Dec (evening)
Project setup, database + seed data, auth with 3 roles, MCP spike: sign in, run tools/list, inspect one real menu response
20 Dec
Student flow (event → menu → cart → order → status), vendor dashboard (queue, status, availability), live board. Go/no-go on real MCP by midday
21 Dec
Push notifications, vendor onboarding with MCP import, organiser screens and QR codes, error states
22 Dec
Bug fixing, rehearse, record video, submit (leave buffer; submission failures happen late)
16. Video demonstration plan (~3 minutes)
Time
Content
Judging criterion
0:00–0:25
The problem and survey evidence: 95% buy at events, 55% name long queues, 100% positive on digital ordering (n = 20, early signal)
Problem-solution fit
0:25–1:35
Student journey: scan event QR → filter → order → confirmation → push notification on Ready → collect
Complete core journey
1:35–2:10
Vendor: queue, Preparing/Ready, sold-out toggle (student menu updates)
Core journey / feasibility
2:10–2:40
Swiggy MCP: vendor imports a Swiggy menu as a draft template, edits prices, publishes. Say what MCP provides and what we built
Swiggy MCP usage
2:40–3:00
Architecture slide: what is real vs simulated, limitations, and how it extends the Swiggy ecosystem
Feasibility
Rule: say plainly what is simulated (payment, seed data, and the Swiggy import if mocked). It protects credibility with the judges.
