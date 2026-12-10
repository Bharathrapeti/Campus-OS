export function FormField({ id, label, hint, error, required = false, children }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

const inputBaseClass =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none';

export function TextInput({ id, error, className = '', ...props }) {
  return (
    <input
      id={id}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputBaseClass} ${
        error
          ? 'border-rose-400 focus:border-rose-500'
          : 'border-slate-300 focus:border-emerald-700'
      } ${className}`}
      {...props}
    />
  );
}

export function SelectInput({ id, error, children, className = '', ...props }) {
  return (
    <select
      id={id}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputBaseClass} ${
        error
          ? 'border-rose-400 focus:border-rose-500'
          : 'border-slate-300 focus:border-emerald-700'
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function TextArea({ id, error, rows = 3, className = '', ...props }) {
  return (
    <textarea
      id={id}
      rows={rows}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? `${id}-error` : undefined}
      className={`${inputBaseClass} ${
        error
          ? 'border-rose-400 focus:border-rose-500'
          : 'border-slate-300 focus:border-emerald-700'
      } ${className}`}
      {...props}
    />
  );
}
