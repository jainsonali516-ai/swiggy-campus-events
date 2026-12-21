// Small reusable building blocks so every screen looks the same.

export function Button({ variant = 'primary', className = '', loading = false, children, ...props }) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-brand-dark disabled:bg-brand/50',
    secondary: 'bg-white text-ink border border-line hover:bg-surface',
    ghost: 'bg-transparent text-brand hover:bg-brand-soft',
    danger: 'bg-white text-nonveg border border-nonveg/40 hover:bg-nonveg/5',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition disabled:cursor-not-allowed ${styles[variant]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Input({ label, error, className = '', ...props }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      <input
        className={`w-full rounded-xl border bg-white px-3 py-3 text-base outline-none transition focus:border-brand ${
          error ? 'border-nonveg' : 'border-line'
        }`}
        {...props}
      />
      {error && <span className="mt-1 block text-sm text-nonveg">{error}</span>}
    </label>
  );
}

export function Card({ className = '', children, ...props }) {
  return <div className={`rounded-card border border-line bg-white ${className}`} {...props}>{children}</div>;
}

export function Spinner({ small = false }) {
  const size = small ? 'h-4 w-4 border-2' : 'h-8 w-8 border-[3px]';
  return <span className={`inline-block animate-spin rounded-full border-current border-t-transparent ${size}`} />;
}

export function FullPageSpinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center text-brand">
      <Spinner />
    </div>
  );
}

export function ErrorBox({ children, onRetry }) {
  return (
    <div className="rounded-card border border-nonveg/30 bg-nonveg/5 p-4 text-sm text-nonveg">
      <p>{children}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-semibold underline">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = '🍽️', title, children }) {
  return (
    <div className="px-6 py-12 text-center">
      <div className="mb-2 text-4xl">{icon}</div>
      <p className="font-semibold">{title}</p>
      {children && <p className="mt-1 text-sm text-muted">{children}</p>}
    </div>
  );
}

// Small rounded label, e.g. "Pending", "by Dance Club"
export function Chip({ tone = 'grey', children }) {
  const tones = {
    grey: 'bg-surface text-muted',
    green: 'bg-ok-soft text-ok',
    orange: 'bg-brand-soft text-brand',
    red: 'bg-nonveg/10 text-nonveg',
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}
