import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';

const ALERT_STYLES = {
  info: {
    container: 'border-sky-200 bg-sky-50 text-sky-900',
    Icon: Info,
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-900',
    Icon: TriangleAlert,
  },
  error: {
    container: 'border-rose-200 bg-rose-50 text-rose-900',
    Icon: AlertCircle,
  },
};

export function Alert({ variant = 'info', title, children, className = '' }) {
  const { container, Icon } = ALERT_STYLES[variant] || ALERT_STYLES.info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex gap-3 rounded-xl border p-3.5 text-sm ${container} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}
