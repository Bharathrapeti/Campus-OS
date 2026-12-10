export function Card({ children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}>
      {children}
    </section>
  );
}

export function CardHeader({ children, className = '' }) {
  return (
    <div className={`border-b border-slate-100 px-5 py-4 sm:px-6 ${className}`}>{children}</div>
  );
}

export function CardTitle({ children, className = '' }) {
  return <h2 className={`text-base font-semibold text-slate-900 ${className}`}>{children}</h2>;
}

export function CardDescription({ children, className = '' }) {
  return <p className={`mt-1 text-sm text-slate-600 ${className}`}>{children}</p>;
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-5 sm:p-6 ${className}`}>{children}</div>;
}
