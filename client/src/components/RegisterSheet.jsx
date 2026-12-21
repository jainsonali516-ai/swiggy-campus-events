// NEW-2: "Register for this event" pop-up. Name and email come from the account;
// roll number and phone are optional.
import { useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { BottomSheet } from './food.jsx';
import { Button, Input, ErrorBox } from './ui.jsx';

export default function RegisterSheet({ open, onClose, event, onRegistered }) {
  const { user } = useAuth();
  const [roll, setRoll] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function register() {
    setBusy(true); setError(''); setFieldErrors({});
    try {
      const d = await api(`/events/${event.slug}/register`, { method: 'POST', body: { roll_no: roll, phone } });
      onRegistered(d.registration);
    } catch (e) {
      setError(e.message); setFieldErrors(e.fields || {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose}>
      <h2 className="text-xl font-extrabold">Register for {event?.name}</h2>
      <p className="mt-1 text-sm text-muted">Registration is free and lets you order from the stalls.</p>

      <div className="mt-4 rounded-xl bg-surface p-3 text-sm">
        <div className="font-semibold">{user?.name}</div>
        <div className="text-muted">{user?.email}</div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Input label="Roll no. (optional)" value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="CS22-001" />
        <Input label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="98xxxxxxxx" error={fieldErrors.phone} />
      </div>

      {error && <div className="mt-3"><ErrorBox>{error}</ErrorBox></div>}

      <Button onClick={register} loading={busy} className="mt-5 w-full">Register</Button>
    </BottomSheet>
  );
}
