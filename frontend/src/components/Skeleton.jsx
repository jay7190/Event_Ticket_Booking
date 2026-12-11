export function SkeletonBlock({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`}
    />
  );
}

export function EventGridSkeleton({ count = 6 }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading upcoming events"
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      <span className="sr-only">Loading upcoming events...</span>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="h-4 w-24" />
            </div>
            <SkeletonBlock className="mt-4 h-6 w-3/4" />
            <SkeletonBlock className="mt-2 h-4 w-1/2" />
            <div className="mt-4 space-y-2">
              <SkeletonBlock className="h-4 w-2/3" />
              <SkeletonBlock className="h-4 w-1/3" />
            </div>
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <SkeletonBlock className="h-6 w-16" />
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function BookingListSkeleton({ count = 4 }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading your bookings"
      className="space-y-4"
    >
      <span className="sr-only">Loading your bookings...</span>
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-2.5 flex-1">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="h-4 w-28" />
            </div>
            <SkeletonBlock className="h-5 w-2/3 sm:w-1/2" />
            <SkeletonBlock className="h-4 w-1/2 sm:w-1/3" />
          </div>
          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <SkeletonBlock className="h-6 w-20" />
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminTableSkeleton({ rows = 5 }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading admin events"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <span className="sr-only">Loading events management table...</span>
      <div className="divide-y divide-slate-100 p-4 sm:p-6 space-y-4">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-3 pt-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-5 w-48" />
              <SkeletonBlock className="h-4 w-64 max-w-full" />
            </div>
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-8 w-20 rounded-lg" />
              <SkeletonBlock className="h-8 w-16 rounded-lg" />
              <SkeletonBlock className="h-8 w-16 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
