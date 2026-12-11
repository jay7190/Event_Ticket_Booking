import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { extractApiError } from "../api/auth";
import { fetchEventDetail } from "../api/events";
import { AlertBanner } from "../components/AuthLayout";
import BookTicketsModal from "../components/BookTicketsModal";
import EventPoster from "../components/EventPoster";
import { SkeletonBlock } from "../components/Skeleton";
import TicketPassModal from "../components/TicketPassModal";
import { useToast } from "../context/ToastContext";
import {
  CATEGORY_BADGE_STYLES,
  formatCurrency,
  formatDateTime,
  isPastDateTime,
} from "../utils/formatters";

export default function EventDetailPage() {
  const { eventId } = useParams();
  const toast = useToast();
  const [event, setEvent] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedPassId, setSelectedPassId] = useState(null);
  const [latestBookingPass, setLatestBookingPass] = useState(null);

  const loadEvent = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await fetchEventDetail(eventId);
      setEvent(data);
    } catch (err) {
      const msg = extractApiError(err, "Unable to load event details.");
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [eventId, toast]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  function handleBooked(_eventId, tickets, booking, passId = null) {
    const currentEvent = event;
    setEvent((prev) => {
      if (!prev) return prev;
      const updatedPasses = Array.isArray(prev.passes) && passId
        ? prev.passes.map((p) =>
            p.id === passId
              ? { ...p, seats_available: Math.max(0, p.seats_available - tickets) }
              : p
          )
        : prev.passes;
      return {
        ...prev,
        seats_available: Math.max(0, prev.seats_available - tickets),
        passes: updatedPasses,
      };
    });
    setShowBookingModal(false);
    setSelectedPassId(null);
    if (booking) {
      setLatestBookingPass({
        ...booking,
        event_details: booking.event_details || currentEvent || null,
      });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-5 w-32" />
        <div className="rounded-3xl border border-slate-200 bg-white p-8 space-y-4">
          <SkeletonBlock className="h-8 w-2/3" />
          <SkeletonBlock className="h-4 w-1/3" />
          <SkeletonBlock className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="space-y-4">
        <Link
          to="/"
          className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-500"
        >
          ← Back to events
        </Link>
        <AlertBanner variant="error" message={error || "Event not found."} />
      </div>
    );
  }

  const isSoldOut = event.seats_available <= 0;
  const hasStarted = isPastDateTime(event.date_time);
  const isSellingFast = !isSoldOut && !hasStarted && event.seats_available <= 10;
  const badgeStyle =
    CATEGORY_BADGE_STYLES[event.category] || "bg-slate-100 text-slate-800";

  return (
    <section aria-labelledby="event-detail-heading" className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1 rounded-lg px-1 py-0.5 text-sm font-medium text-indigo-600 hover:text-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        ← Back to all events
      </Link>

      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="relative overflow-hidden bg-slate-950 px-6 py-8 sm:px-8 text-white">
          <EventPoster
            event={event}
            className="absolute inset-0 h-full w-full opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-indigo-950/70" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="h-36 w-full sm:w-56 shrink-0 overflow-hidden rounded-2xl border border-white/20 shadow-lg">
              <EventPoster event={event} className="h-full w-full" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className={`inline-flex rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${badgeStyle}`}
                >
                  {event.category}
                </span>
                <span className="text-xs font-mono text-indigo-200">{event.code}</span>
                {isSellingFast && (
                  <span className="inline-flex rounded-full bg-amber-400/20 px-3 py-0.5 text-xs font-semibold text-amber-200">
                    Selling Fast · {event.seats_available} left
                  </span>
                )}
              </div>

              <h1
                id="event-detail-heading"
                className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight"
              >
                {event.name}
              </h1>
              <p className="mt-2 text-sm sm:text-base text-indigo-100">
                {event.venue} · {formatDateTime(event.date_time)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 p-6 sm:p-8 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900">About this event</h2>
              <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                {event.description?.trim()
                  ? event.description
                  : `Join us live at ${event.venue} for ${event.name}. Reserve your seats early for instant digital pass confirmation.`}
              </p>
            </div>

            {Array.isArray(event.passes) && event.passes.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-lg font-bold text-slate-900">
                  Passes &amp; Seating Locations
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {event.passes.map((tier) => {
                    const tierUnavailable = tier.seats_available <= 0 || hasStarted;
                    return (
                      <div
                        key={tier.id}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900">{tier.name}</span>
                            <span className="text-base font-bold text-indigo-700">
                              {formatCurrency(tier.price)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-slate-600">
                            {tier.seating_location}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-3">
                          <span
                            className={`text-xs font-semibold ${
                              tier.seats_available <= 0 ? "text-rose-600" : "text-emerald-700"
                            }`}
                          >
                            {tier.seats_available <= 0
                              ? "Sold out"
                              : `${tier.seats_available} seats left`}
                          </span>
                          <button
                            type="button"
                            disabled={tierUnavailable}
                            onClick={() => {
                              setSelectedPassId(tier.id);
                              setShowBookingModal(true);
                            }}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                          >
                            {hasStarted ? "Started" : tier.seats_available <= 0 ? "Full" : `Book ${tier.name}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4 h-fit">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {Array.isArray(event.passes) && event.passes.length > 1
                  ? "Starting Price"
                  : "Ticket Price"}
              </span>
              <span className="text-2xl font-bold text-slate-900">
                {formatCurrency(event.price)}
              </span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Availability</span>
              <span
                className={`font-semibold ${
                  isSoldOut ? "text-rose-600" : "text-emerald-700"
                }`}
              >
                {isSoldOut ? "Sold out" : `${event.seats_available} seats`}
              </span>
            </div>

            <button
              type="button"
              disabled={isSoldOut || hasStarted}
              onClick={() => setShowBookingModal(true)}
              className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 transition-colors"
            >
              {hasStarted ? "Event Started" : isSoldOut ? "Sold Out" : "Book Tickets"}
            </button>
          </aside>
        </div>
      </div>

      {showBookingModal && (
        <BookTicketsModal
          event={event}
          initialPassId={selectedPassId}
          onClose={() => {
            setShowBookingModal(false);
            setSelectedPassId(null);
          }}
          onBooked={handleBooked}
        />
      )}

      {latestBookingPass && (
        <TicketPassModal
          booking={latestBookingPass}
          onClose={() => setLatestBookingPass(null)}
        />
      )}
    </section>
  );
}
