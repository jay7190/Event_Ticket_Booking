import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CATEGORY_BADGE_STYLES,
  formatCurrency,
  formatDateTime,
  isPastDateTime,
} from "../utils/formatters";
import EventPoster from "./EventPoster";

function HeroEventCard({ event, onBook, isClone = false }) {
  const isSoldOut = event.seats_available <= 0;
  const badgeStyle = CATEGORY_BADGE_STYLES[event.category] || "bg-slate-100 text-slate-800";

  return (
    <div
      aria-hidden={isClone || undefined}
      className="group relative w-72 sm:w-80 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-slate-900/90 shadow-lg transition-transform duration-300 hover:-translate-y-1"
    >
      <div className="relative h-40 w-full overflow-hidden">
        <EventPoster
          event={event}
          className="h-full w-full transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${badgeStyle}`}
          >
            {event.category}
          </span>
          <span className="rounded-full bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-xs">
            {formatCurrency(event.price)}
          </span>
        </div>

        <div className="absolute bottom-3 left-3 right-3">
          <p className="text-[11px] font-medium text-indigo-200 truncate">
            {formatDateTime(event.date_time)}
          </p>
          <h3 className="text-base font-bold text-white truncate">{event.name}</h3>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3.5 py-3 text-xs text-slate-300">
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-200">{event.venue}</p>
          <p className={isSoldOut ? "text-rose-400 font-semibold" : "text-emerald-400 font-semibold"}>
            {isSoldOut ? "Sold out" : `${event.seats_available} seats left`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            to={`/events/${event.id}`}
            tabIndex={isClone ? -1 : undefined}
            className="rounded-lg border border-white/20 px-2.5 py-1.5 font-medium text-white hover:bg-white/10 transition-colors"
          >
            Details
          </Link>
          <button
            type="button"
            tabIndex={isClone ? -1 : undefined}
            disabled={isSoldOut}
            onClick={() => onBook(event)}
            className="rounded-lg bg-indigo-500 px-3 py-1.5 font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400 transition-colors"
          >
            {isSoldOut ? "Full" : "Get Pass"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function UpcomingHero({ events, onBook }) {
  const [isPaused, setIsPaused] = useState(false);

  const upcoming = events.filter((ev) => !isPastDateTime(ev.date_time));
  if (upcoming.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Featured upcoming events"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-5 sm:p-7 text-white shadow-xl border border-slate-800"
    >
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-xs font-semibold text-indigo-200">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Upcoming Spotlight · {upcoming.length} Live Show{upcoming.length === 1 ? "" : "s"}
          </span>
          <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-white">
            Don&apos;t miss what&apos;s coming next on StagePass
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setIsPaused((prev) => !prev)}
          aria-pressed={isPaused}
          className="self-start sm:self-auto rounded-xl border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
        >
          {isPaused ? "Resume Scroll" : "Pause Scroll"}
        </button>
      </div>

      <div
        className="hero-marquee relative overflow-hidden -mx-2 px-2 py-1"
        data-paused={isPaused ? "true" : "false"}
      >
        <div
          data-testid="hero-marquee-track"
          className="animate-marquee-rtl gap-4"
        >
          <div className="flex gap-4">
            {upcoming.map((event) => (
              <HeroEventCard key={event.id} event={event} onBook={onBook} />
            ))}
          </div>
          <div className="flex gap-4 pl-4" aria-hidden="true">
            {upcoming.map((event) => (
              <HeroEventCard key={`clone-${event.id}`} event={event} onBook={onBook} isClone />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
