import { Link } from "react-router-dom";

export default function AuthLayout({
  title,
  subtitle,
  footerText,
  footerLinkLabel,
  footerLinkTo,
  children,
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="w-full max-w-md sm:max-w-lg lg:max-w-5xl grid grid-cols-1 lg:grid-cols-2 rounded-3xl overflow-hidden shadow-2xl border border-white/10 bg-white">
        {/* Left brand panel (visible on desktop lg+) */}
        <aside className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700 p-10 text-white">
          <div>
            <div className="inline-flex items-center gap-2.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-medium backdrop-blur-sm">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-300" />
              StagePass Tickets
            </div>
            <h2 className="mt-8 text-3xl font-bold leading-tight tracking-tight">
              Book live concerts, sports, conferences, and theatre in seconds.
            </h2>
            <p className="mt-4 text-indigo-100 text-sm leading-relaxed">
              Real-time seat availability, instant booking confirmations, and seamless
              cancellation management.
            </p>
          </div>

          <ul className="space-y-3 text-sm text-indigo-100">
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-semibold"
              >
                1
              </span>
              Browse &amp; filter upcoming events by category, date, and price
            </li>
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-semibold"
              >
                2
              </span>
              Reserve seats atomically with zero overselling
            </li>
            <li className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-semibold"
              >
                3
              </span>
              Manage or cancel upcoming bookings anytime
            </li>
          </ul>
        </aside>

        {/* Right form card */}
        <main className="p-6 sm:p-10 flex flex-col justify-center bg-white">
          <div className="mb-7 sm:mb-8">
            <p className="lg:hidden text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-2">
              StagePass Tickets
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {title}
            </h1>
            <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
          </div>

          {children}

          <p className="mt-6 text-center text-sm text-slate-600">
            {footerText}{" "}
            <Link
              to={footerLinkTo}
              className="rounded-md px-1 py-0.5 font-semibold text-indigo-600 hover:text-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </main>
      </div>
    </div>
  );
}

export function FormField({
  id,
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  required = true,
  disabled = false,
  rightElement,
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          aria-required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${
            rightElement ? "pr-16" : ""
          } ${
            error
              ? "border-rose-400 bg-rose-50/40 hover:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-200"
              : "border-slate-300 bg-white hover:border-slate-400 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
          }`}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-2 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function AlertBanner({ variant = "error", message }) {
  if (!message) {
    return null;
  }

  const styles =
    variant === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
      : "border-rose-200 bg-rose-50 text-rose-800";

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      aria-live={variant === "error" ? "assertive" : "polite"}
      className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${styles}`}
    >
      {message}
    </div>
  );
}
