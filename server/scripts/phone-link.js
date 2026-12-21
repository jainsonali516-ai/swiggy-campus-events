// npm run phone
// Makes a temporary HTTPS link to the app so phones can open it and scan the
// QR codes. Uses Cloudflare's free "quick tunnel" (install once: brew install cloudflared).
// Keep this running while you demo. Press Ctrl+C to stop. Run it again for a new link
// whenever the old one stops working: the QR codes switch over automatically.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from '../src/config.js';

const ENV_FILE = path.join(ROOT_DIR, '.env');
const APP = 'http://localhost:5173';

function setPublicUrl(url) {
  let text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  text = /^PUBLIC_APP_URL=.*$/m.test(text)
    ? text.replace(/^PUBLIC_APP_URL=.*$/m, `PUBLIC_APP_URL=${url}`)
    : `${text.trimEnd()}\nPUBLIC_APP_URL=${url}\n`;
  fs.writeFileSync(ENV_FILE, text);
}

try { await fetch(APP, { signal: AbortSignal.timeout(3000) }); }
catch { console.error(`\n✗ The app isn't running. Start it first in another Terminal window:  npm run dev\n`); process.exit(1); }

const tunnel = spawn('cloudflared', ['tunnel', '--url', APP, '--no-autoupdate'], { stdio: ['ignore', 'pipe', 'pipe'] });
tunnel.on('error', () => {
  console.error('\n✗ cloudflared is not installed. Install it once with:  brew install cloudflared\n');
  process.exit(1);
});

// Wait for cloudflared to say the link is live. Don't test it from this Mac too
// early: macOS remembers a "not found" answer for a while, so the link would
// look broken here even though it works on phones.
let found = false;
let url = null;
let log = '';
const onOutput = (chunk) => {
  log += String(chunk);
  url = url || log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
  if (found || !url || !/Registered tunnel connection/.test(log)) return;
  found = true;
  setPublicUrl(url);
  setTimeout(() => {
    console.log(`\n  📱 Phone link:  ${url}\n`);
    console.log('  • QR codes (Organiser → QR codes) now point to this link. Refresh that page.');
    console.log('  • A brand-new link needs about 1 minute before it opens. Wait, then try.');
    console.log('  • Keep this window open while you demo. Ctrl+C stops the link.');
    console.log('  • Link stopped working? Press Ctrl+C and run  npm run phone  again.\n');
  }, 3000);
};
console.log('Creating a phone link (takes about 10 seconds)…');
tunnel.stdout.on('data', onOutput);
tunnel.stderr.on('data', onOutput);

const stop = () => { setPublicUrl(APP); tunnel.kill(); console.log('\nPhone link stopped. QR codes point to localhost again.'); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
tunnel.on('exit', () => { if (!found) console.error('\n✗ cloudflared stopped before giving a link. Try again in a minute.'); setPublicUrl(APP); process.exit(1); });
