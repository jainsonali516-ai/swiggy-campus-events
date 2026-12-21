// S7: Public live board for one stall (/board/:stallId). Meant for a TV/laptop at the stall,
// but works on a phone too. Two columns: Preparing / Ready. Refreshes every 3 s.
// Shows only order numbers (no names), so it is safe to display publicly.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { usePolling } from '../lib/usePolling.js';

export default function LiveBoard() {
  const { stallId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [lastOk, setLastOk] = useState(null);

  const load = useCallback(() => {
    api(`/stalls/${stallId}/board`).then((d) => { setData(d); setError(''); setLastOk(new Date()); }).catch((e) => setError(e.message));
  }, [stallId]);
  useEffect(() => { load(); }, [load]);
  usePolling(load, 3000);

  if (!data) {
    return (
      <div className="grid min-h-full place-items-center bg-ink p-6 text-center text-white">
        {error ? <p>{error}</p> : <p className="opacity-60">Loading board…</p>}
      </div>
    );
  }

  const Column = ({ title, numbers, ready }) => (
    <section className={`flex min-h-0 flex-col rounded-3xl p-4 sm:p-6 ${ready ? 'bg-ok' : 'bg-white/[0.06]'}`}>
      <h2 className={`flex items-center justify-between text-lg font-extrabold uppercase tracking-wider sm:text-2xl ${ready ? 'text-white' : 'text-white/80'}`}>
        {title}<span className="text-sm font-bold opacity-70 sm:text-lg">{numbers.length}</span>
      </h2>
      <div className="mt-4 grid grid-cols-1 content-start gap-2 sm:grid-cols-2 sm:gap-3">
        {numbers.length === 0 && <p className={`text-sm ${ready ? 'text-white/80' : 'text-white/40'}`}>{ready ? 'Nothing ready yet' : 'No orders in progress'}</p>}
        {numbers.map((n) => (
          <div key={n} className={`rounded-2xl px-3 py-3 text-center text-3xl font-extrabold tracking-tight [animation:pop_.3s_ease-out] sm:text-5xl ${
            ready ? 'bg-white text-ok' : 'bg-white/10 text-white'}`}>
            {n}
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="flex min-h-full flex-col bg-ink p-4 text-white sm:p-8">
      <header className="mb-4 flex items-end justify-between gap-3 sm:mb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand sm:text-sm">Live order board</p>
          <h1 className="text-2xl font-extrabold sm:text-5xl">{data.stall.name}</h1>
          <p className="text-sm text-white/60 sm:text-base">{data.stall.event_name}</p>
        </div>
        <div className="text-right text-xs text-white/50 sm:text-sm">
          <p className="flex items-center justify-end gap-1.5"><span className={`h-2 w-2 rounded-full ${error ? 'bg-nonveg' : 'animate-pulse bg-ok'}`} />{error ? 'Reconnecting…' : 'Live'}</p>
          {lastOk && <p>Updated {lastOk.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</p>}
        </div>
      </header>
      {!data.stall.is_open && <p className="mb-4 rounded-xl bg-nonveg/20 p-3 text-center font-semibold">This stall is closed right now</p>}
      <div className="grid flex-1 grid-cols-2 gap-3 sm:gap-6">
        <Column title="Preparing" numbers={data.preparing} />
        <Column title="Ready" numbers={data.ready} ready />
      </div>
      <p className="mt-4 text-center text-xs text-white/40">Show your order number at the counter when it appears under <b>Ready</b> · Concept prototype</p>
    </div>
  );
}
