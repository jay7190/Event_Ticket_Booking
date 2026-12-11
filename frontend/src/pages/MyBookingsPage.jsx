import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { extractApiError } from "../api/auth";
import { cancelBooking, fetchMyBookings } from "../api/bookings";
import { AlertBanner } from "../components/AuthLayout";
import EventPoster from "../components/EventPoster";
import { BookingListSkeleton } from "../components/Skeleton";
import TicketPassModal from "../components/TicketPassModal";
import { useToast } from "../context/ToastContext";
import { formatCurrency, formatDateTime, isPastDateTime } from "../utils/formatters";

export default function MyBookingsPage() {
  const toast = useToast();
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);
  const [selectedPass, setSelectedPass] = useState(null);
  const [error, setError] = useState("");

  const loadBookings = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await fetchMyBookings();
      setBookings(data);
    } catch (err) {
      const msg = extractApiError(err, "Failed to load your bookings.");
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function handleCancel(bookingId) {
    setCancellingId(bookingId);
    try {
      const updated = await cancelBooking(bookingId);
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? { ...item, ...updated } : item))
      );
      toast.success("Booking cancelled and tickets returned.");
    } catch (err) {
      toast.error(extractApiError(err, "Could not cancel booking."));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section aria-labelledby="bookings-heading" className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            id="bookings-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your reservations, open digital e-ticket passes, and cancel upcoming bookings.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          Browse Events
        </Link>
      </div>

      <AlertBanner variant="error" message={error} />

      {isLoading ? (
        <BookingListSkeleton />
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No bookings yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Explore upcoming events to book your first tickets.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Find Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const details = booking.event_details;
            const isConfirmed = booking.status === "confirmed";
            const eventStarted = details?.date_time ? isPastDateTime(details.date_time) : false;
            const canCancel = isConfirmed && !eventStarted;
            const isCancelling = cancellingId === booking.id;

            return (
              <article
                key={booking.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                  {details && (
                    <div className="h-32 w-full sm:h-20 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <EventPoster event={details} className="h-full w-full" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                          isConfirmed
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {booking.status}
                      </span>
                      <span className="text-xs font-mono text-slate-500">
                        {details?.code || `Booking #${booking.id}`}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {details?.name || `Event #${booking.event}`}
                    </h2>

                    <p className="text-sm text-slate-600">
                      {details?.venue ? `${details.venue} · ` : ""}
                      {details?.date_time ? formatDateTime(details.date_time) : ""}
                    </p>

                    <p className="text-xs text-slate-500">
                      Booked on {formatDateTime(booking.booked_at)} · {booking.tickets} ticket
                      {booking.tickets === 1 ? "" : "s"}
                      {booking.pass_name ? ` · ${booking.pass_name}` : ""}
                      {booking.seating_location ? ` (${booking.seating_location})` : ""}
                      {booking.mobile_number ? ` · ${booking.mobile_number}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0 sm:justify-end">
                  <div className="text-left sm:text-right mr-1">
                    <span className="block text-xs text-slate-500">Total paid</span>
                    <span className="text-lg font-bold text-slate-900">
                      {formatCurrency(booking.total_price)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPass(booking)}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
                  >
                    View Pass
                  </button>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => handleCancel(booking.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                    >
                      {isCancelling && (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-rose-700 border-t-transparent" />
                      )}
                      {isCancelling ? "Cancelling..." : "Cancel"}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedPass && (
        <TicketPassModal booking={selectedPass} onClose={() => setSelectedPass(null)} />
      )}
    </section>
  );
}
