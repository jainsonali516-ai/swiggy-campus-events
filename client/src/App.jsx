// All screens and their URLs.
import { Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './lib/auth.jsx';
import RequireRole from './components/RequireRole.jsx';
import AppShell from './components/AppShell.jsx';
import { EmptyState } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import EventPage from './pages/EventPage.jsx';
import VendorHome from './pages/VendorHome.jsx';
import VendorSetup from './pages/VendorSetup.jsx';
import MenuEditor from './pages/MenuEditor.jsx';
import OrganiserHome from './pages/OrganiserHome.jsx';
import PartnerHome from './pages/PartnerHome.jsx';
import HowItWorks from './pages/HowItWorks.jsx';
import StallPage from './pages/StallPage.jsx';
import CartPage from './pages/CartPage.jsx';
import OrderPage from './pages/OrderPage.jsx';
import RewardsPage from './pages/RewardsPage.jsx';
import { CartProvider } from './lib/cart.jsx';
import LiveBoard from './pages/LiveBoard.jsx';
import ReadyToast from './components/ReadyToast.jsx';
import ConnectionBanner from './components/ConnectionBanner.jsx';
import SwiggyHome from './pages/SwiggyHome.jsx';
import SwiggyRestaurant from './pages/SwiggyRestaurant.jsx';
import SwiggyCart from './pages/SwiggyCart.jsx';
import SwiggyDemoOrder from './pages/SwiggyDemoOrder.jsx';

function NotFound() {
  return (
    <AppShell>
      <EmptyState icon="🤔" title="Page not found">
        <Link to="/" className="font-semibold text-brand">Go home</Link>
      </EmptyState>
    </AppShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
      <ReadyToast />
      <ConnectionBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        {/* Public explainer for first-time visitors (judges, the Swiggy team) */}
        <Route path="/how-it-works" element={<HowItWorks />} />
        {/* Public: opened by the event QR code */}
        <Route path="/e/:slug" element={<EventPage />} />
        {/* Public: opened by a stall QR code */}
        <Route path="/e/:slug/s/:stallId" element={<StallPage />} />
        <Route path="/cart" element={<CartPage />} />
        {/* Public: live order board for a stall */}
        <Route path="/board/:stallId" element={<LiveBoard />} />
        <Route path="/orders/:id" element={<RequireRole role="student"><OrderPage /></RequireRole>} />
        <Route path="/rewards" element={<RequireRole role="student"><RewardsPage /></RequireRole>} />
        {/* NEW-3 "Order from Swiggy" (students): real Swiggy cart, demo checkout */}
        <Route path="/swiggy" element={<RequireRole role="student"><SwiggyHome /></RequireRole>} />
        <Route path="/swiggy/r/:id" element={<RequireRole role="student"><SwiggyRestaurant /></RequireRole>} />
        <Route path="/swiggy/cart" element={<RequireRole role="student"><SwiggyCart /></RequireRole>} />
        <Route path="/swiggy/demo/:code" element={<RequireRole role="student"><SwiggyDemoOrder /></RequireRole>} />
        {/* Role-only areas (the backend checks roles too) */}
        <Route path="/vendor" element={<RequireRole role="vendor"><VendorHome /></RequireRole>} />
        <Route path="/vendor/setup" element={<RequireRole role="vendor"><VendorSetup /></RequireRole>} />
        <Route path="/vendor/menu/:stallId" element={<RequireRole role="vendor"><MenuEditor /></RequireRole>} />
        <Route path="/vendor/*" element={<RequireRole role="vendor"><VendorHome /></RequireRole>} />
        <Route path="/organiser/*" element={<RequireRole role="organiser"><OrganiserHome /></RequireRole>} />
        {/* Swiggy team: food licence checks for stalls + how the money is split */}
        <Route path="/partner/*" element={<RequireRole role="swiggy"><PartnerHome /></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </CartProvider>
    </AuthProvider>
  );
}
