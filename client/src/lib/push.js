// Browser side of push notifications.
//   pushSupport()      -> 'ok' | 'unsupported' | 'ios-needs-install' | 'insecure'
//   enablePush(order)  -> asks permission (only when the student taps the button),
//                         subscribes, and sends the subscription to our backend.
import { api } from './api.js';

export function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Service worker failed:', e));
  }
}

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function pushSupport() {
  if (!window.isSecureContext) return 'insecure'; // needs HTTPS (or localhost)
  if (isIOS() && !isStandalone()) return 'ios-needs-install'; // iPhone: only after "Add to Home Screen"
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export const permission = () => (typeof Notification === 'undefined' ? 'denied' : Notification.permission);

// VAPID public key comes as base64url; the browser wants raw bytes
function keyToBytes(base64url) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Returns 'granted' | 'denied' | 'default' | 'error'.
// If it is already running, callers share the same attempt (avoids duplicate subscriptions).
let inFlight = null;
export function enablePush(orderId) {
  if (!inFlight) inFlight = doEnablePush(orderId).finally(() => { inFlight = null; });
  return inFlight;
}

async function doEnablePush(orderId) {
  try {
    const result = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (result !== 'granted') return result;

    const { enabled, publicKey } = await api('/push/public-key');
    if (!enabled) return 'error';

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      // Give up after 10 s (some browsers hang here when their push service is unreachable)
      sub = await Promise.race([
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Push subscribe timed out')), 10000)),
      ]);
    }

    await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON(), order_id: orderId } });
    return 'granted';
  } catch (e) {
    console.warn('Push setup failed:', e);
    return 'error';
  }
}
