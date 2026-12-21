// Public "How it works" page: the first thing a visitor (judges, the Swiggy team) sees at "/".
// Explains the idea, the four roles with one-tap demo logins, a 5-minute "try this" path,
// how the money is split, what is real vs simulated, and how Swiggy MCP is used.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppShell from '../components/AppShell.jsx';
import { useAuth, homePathFor } from '../lib/auth.jsx';

const GITHUB = 'https://github.com/jainsonali516-ai/swiggy-campus-events';
const GUIDE = `${GITHUB}/blob/main/Campus_Events_User_Guide.pdf`;

const ROLES = [
  { icon: '🎓', title: 'Student', email: 'student@demo.in', color: '#8a5cf6',
    does: 'Scans the fest QR, browses stalls (best rated first), registers once, orders with a demo payment, gets a ping when food is ready, then rates it.',
    gets: 'No queues' },
  { icon: '🧑‍🍳', title: 'Stall owner', email: 'vendor@demo.in', color: '#1ba672',
    does: 'Sets up a stall with a food licence, imports a menu from Swiggy, accepts orders and marks them ready, switches items to sold out.',
    gets: '₹90 of every ₹100' },
  { icon: '📋', title: 'Organiser', email: 'organiser@demo.in', color: '#5b6cff',
    does: 'The college fest committee. Approves clubs and gives stalls a space, sees registrations and live stats, prints QR codes.',
    gets: '₹3 of every ₹100' },
  { icon: '✅', title: 'Swiggy team', email: 'swiggy@demo.in', color: '#ff5200',
    does: 'Checks every stall’s food licence before it can sell, sees the top-selling stalls and low-rating warnings, and the payment split.',
    gets: '₹10 of every ₹100' },
];

// The 5-minute path for a first-time visitor
const STEPS = [
  ['🎓 Student', 'Open a stall, add food, tap Pay. Register for the fest when asked (one tap), then pay with the demo payment. You get an order number.'],
  ['🧑‍🍳 Stall owner', 'Log in as the stall owner: the order is there. Tap Accept, then Mark ready (the student is notified), then Collected.'],
  ['🎓 Student', 'Back as the student: give stars and write a review in the yellow “Rate and review” box. The stall list re-sorts by rating, and the review shows on the stall page.'],
  ['📋 Organiser', 'Approvals tab: approve Music Society and the Slice of Heaven stall. It says “Swiggy food check: waiting”.'],
  ['✅ Swiggy team', 'Food checks: approve Slice of Heaven’s licence. Now it’s live for students. Then open Top stalls and Payments.'],
  ['🛵 Order from Swiggy', 'As a student, open “Order from Swiggy”: real Swiggy restaurants, menus and cart (via Swiggy MCP), with a demo checkout.'],
];

// Where each part of the video starts (seconds)
const CHAPTERS = [['Intro', 0], ['Student', 44], ['Stall owner', 125], ['Organiser', 173], ['Swiggy team', 204], ['Order from Swiggy', 265]];

export default function HowItWorks() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function tryAs(email) {
    setBusy(email); setError('');
    try {
      const u = await login(email, 'demo1234');
      navigate(homePathFor(u.role));
    } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }

  return (
    <AppShell width="wide">
      <div className="space-y-8 p-4 pb-12 md:p-10">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-card bg-gradient-to-br from-brand to-[#ff8a4c] p-6 text-white md:p-10">
          <div className="absolute -bottom-8 -right-6 text-[150px] opacity-15 md:text-[220px]">🎪</div>
          <p className="text-xs font-bold uppercase tracking-wider opacity-90">Swiggy Food Challenge · Campus Partnerships · concept prototype</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-5xl">Skip the queue at your college fest.</h1>
          <p className="mt-3 max-w-2xl text-base opacity-95 md:text-lg">
            Students order from fest food stalls on their phone and get a ping when it’s ready. The college runs the fest,
            Swiggy checks the food and handles payments, and everyone earns from every order.
          </p>
          <div className="relative mt-5 flex flex-wrap gap-2">
            <a href="#video" className="rounded-xl bg-white px-4 py-2.5 font-bold text-brand">▶ Watch the 5-minute video</a>
            <a href="#try" className="rounded-xl border border-white/60 px-4 py-2.5 font-semibold">Try it yourself ↓</a>
            <a href={GUIDE} target="_blank" rel="noreferrer" className="rounded-xl border border-white/60 px-4 py-2.5 font-semibold">User guide (PDF) ↗</a>
            <a href={GITHUB} target="_blank" rel="noreferrer" className="rounded-xl border border-white/60 px-4 py-2.5 font-semibold">Code on GitHub ↗</a>
          </div>
        </section>

        {/* Video */}
        <section id="video" className="scroll-mt-20">
          <h2 className="text-2xl font-extrabold">See how it works in 5 minutes</h2>
          <p className="mt-1 text-sm text-muted">A narrated walkthrough of every part, in simple English. Turn on sound, or tap CC in the player for captions.</p>
          <div className="mt-3 overflow-hidden rounded-card border border-line bg-black shadow-sm md:mx-auto md:max-w-4xl">
            <video
              id="hiw-video"
              className="aspect-video w-full"
              controls
              playsInline
              preload="metadata"
              poster="/how-it-works-poster.jpg"
            >
              <source src="/how-it-works.mp4" type="video/mp4" />
              <track kind="captions" src="/how-it-works.vtt" srcLang="en" label="English" />
              Your browser can’t play this video. <a href="/how-it-works.mp4">Download it</a>.
            </video>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 md:justify-center">
            <span className="self-center text-xs font-semibold text-muted">Jump to:</span>
            {CHAPTERS.map(([label, t]) => (
              <button
                key={label}
                onClick={() => { const v = document.getElementById('hiw-video'); v.currentTime = t; v.play().catch(() => {}); }}
                className="rounded-full border border-line bg-white px-3 py-1.5 text-sm font-semibold hover:border-brand hover:text-brand"
              >
                {label} <span className="font-normal text-faint">{Math.floor(t / 60)}:{String(Math.floor(t % 60)).padStart(2, '0')}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Problem */}
        <section className="grid gap-3 md:grid-cols-3">
          {[['55%', 'of students say long queues are the biggest problem at fest food stalls'],
            ['25%', 'say food running out is the biggest problem'],
            ['100%', 'said ordering from stalls on their phone would help']].map(([n, t]) => (
            <div key={n} className="rounded-card border border-line bg-white p-4">
              <p className="text-3xl font-extrabold text-brand">{n}</p>
              <p className="text-sm text-muted">{t}</p>
            </div>
          ))}
          <p className="text-xs text-faint md:col-span-3">Our survey of 20 students (mostly first-years): an early signal, not proof.</p>
        </section>

        {/* Roles */}
        <section>
          <h2 className="text-2xl font-extrabold">Four roles. Tap one to log in.</h2>
          <p className="text-sm text-muted">Every demo account uses the password <b className="text-ink">demo1234</b>. You can switch any time with Log out.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {ROLES.map((r) => (
              <div key={r.email} className="flex flex-col rounded-card border border-line bg-white p-4" style={{ borderTop: `6px solid ${r.color}` }}>
                <div className="text-3xl">{r.icon}</div>
                <h3 className="mt-1 text-lg font-extrabold">{r.title}</h3>
                <p className="mt-1 flex-1 text-sm text-muted">{r.does}</p>
                <p className="mt-2 text-sm font-bold" style={{ color: r.color }}>Gets: {r.gets}</p>
                <button onClick={() => tryAs(r.email)} disabled={Boolean(busy)}
                  className="mt-3 rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-60" style={{ background: r.color }}>
                  {busy === r.email ? 'Logging in…' : user ? `Switch to ${r.title}` : `Try as ${r.title}`}
                </button>
                <p className="mt-1 text-center text-[11px] text-faint">{r.email}</p>
              </div>
            ))}
          </div>
          {error && <p className="mt-2 text-sm text-nonveg">{error}</p>}
          <p className="mt-2 text-xs text-faint">The first visit can take about a minute while the free server wakes up.</p>
        </section>

        {/* Try it */}
        <section id="try" className="scroll-mt-20">
          <h2 className="text-2xl font-extrabold">Try the whole flow in 5 minutes</h2>
          <ol className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {STEPS.map(([who, what], i) => (
              <li key={i} className="flex gap-3 rounded-card border border-line bg-white p-4">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand font-extrabold text-white">{i + 1}</span>
                <span><b className="block">{who}</b><span className="text-sm text-muted">{what}</span></span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-faint">Tip: use two browser windows (one normal, one private) to be the student and the stall owner at the same time.</p>
        </section>

        {/* Money */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-card border border-line bg-white p-5">
            <h2 className="text-xl font-extrabold">How everyone earns</h2>
            <p className="text-sm text-muted">Every order is paid through Swiggy. For ₹100 of food the student pays ₹103:</p>
            <div className="mt-3 flex h-10 overflow-hidden rounded-xl text-sm font-bold text-white">
              <div className="flex items-center justify-center bg-ok" style={{ width: '87.4%' }}>Stall ₹90</div>
              <div className="flex items-center justify-center bg-brand" style={{ width: '9.7%' }}>₹10</div>
              <div className="flex items-center justify-center bg-[#5b6cff]" style={{ width: '2.9%' }} />
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              <li><b className="text-brand">Swiggy ₹10</b>: ₹3 platform fee + 7% commission</li>
              <li><b className="text-[#5b6cff]">Organiser ₹3</b>: 3% for the fest committee</li>
              <li><b className="text-ok">Stall ₹90</b>: the rest</li>
            </ul>
            <p className="mt-2 text-sm text-muted">Swiggy also gains new young customers, verified campus vendors and college partnerships, plus normal fees on “Order from Swiggy”.</p>
          </div>
          <div className="rounded-card border border-line bg-white p-5">
            <h2 className="text-xl font-extrabold">How we use Swiggy MCP</h2>
            <p className="text-sm text-muted">We connect to Swiggy’s official MCP Food server with one team account (OAuth, token on our server only).</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              <li>🔎 <b>Search and menus</b> (<code>search_restaurants</code>, <code>get_restaurant_menu</code>, <code>search_menu</code>): stall owners import a menu template; students browse real restaurants.</li>
              <li>🛒 <b>Cart</b> (<code>update_food_cart</code>, <code>get_food_cart</code>, <code>flush_food_cart</code>, <code>get_addresses</code>): a real Swiggy cart and bill inside our app.</li>
              <li>🔒 <b>Safety:</b> an allow-list in our code blocks <code>place_food_order</code> and payment tools, so no real order is ever placed.</li>
            </ul>
            <p className="mt-2 rounded-xl bg-surface p-2.5 text-xs text-muted">On this hosted demo, Swiggy screens use real Swiggy menus saved earlier (labelled “Simulated Swiggy data”). The live MCP connection runs on the team laptop and is shown in our demo video.</p>
          </div>
        </section>

        {/* Real vs simulated */}
        <section className="rounded-card border border-line bg-white p-5">
          <h2 className="text-xl font-extrabold">What is real and what is simulated</h2>
          <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
            <div>
              <p className="font-bold text-ok">✓ Real (working code)</p>
              <p className="text-muted">Logins and role checks · stalls, menus, filters · orders, order numbers, live status · push notifications · sold-out switches · live board · society and two-step stall approvals · event registration · reviews and ratings · top stalls · money split per order · QR codes · Swiggy search, menu and cart</p>
            </div>
            <div>
              <p className="font-bold text-[#b26a00]">◐ Simulated</p>
              <p className="text-muted">Payments (“Demo payment”, no money moves) · Swiggy checkout and tracking (“Demo checkout”) · the fest, stalls, students, past orders, reviews and licence numbers (sample data) · being part of the official Swiggy app</p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-faint">Concept prototype for the Swiggy Food Challenge. Not an official Swiggy product; no Swiggy logos are used.</p>
          <Link to="/login" className="font-semibold text-brand">Log in with your own account →</Link>
        </div>
      </div>
    </AppShell>
  );
}
