import { useEffect, useState } from "react";
import { extractApiError } from "../api/auth";
import { bookTickets } from "../api/bookings";
import { useToast } from "../context/ToastContext";
import { formatCurrency, formatDateTime } from "../utils/formatters";
import { AlertBanner } from "./AuthLayout";

const MOBILE_PATTERN = /^\+?[0-9]{10,15}$/;

const PASS_BADGE_STYLES = {
  gold: "bg-amber-100 text-amber-800 border-amber-200",
  platinum: "bg-slate-200 text-slate-800 border-slate-300",
  diamond: "bg-cyan-100 text-cyan-800 border-cyan-200",
  "fan pit": "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200",
};

function normalizeMobile(value) {
  return value.trim().replace(/[\s-]+/g, "");
}

function getInitialPassId(passes, preferredId) {
  if (!Array.isArray(passes) || passes.length === 0) {
    return null;
  }
  if (preferredId && passes.some((p) => p.id === preferredId && p.seats_available > 0)) {
    return preferredId;
  }
  const firstAvailable = passes.find((p) => p.seats_available > 0);
  return firstAvailable ? firstAvailable.id : passes[0].id;
}

export default function BookTicketsModal({ event, initialPassId = null, onClose, onBooked }) {
  const toast = useToast();
  const passes = Array.isArray(event?.passes) ? event.passes : [];
  const hasPasses = passes.length > 0;

  const [selectedPassId, setSelectedPassId] = useState(() =>
    getInitialPassId(passes, initialPassId)
  );
  const [tickets, setTickets] = useState(1);
  const [mobileNumber, setMobileNumber] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setSelectedPassId(getInitialPassId(passes, initialPassId));
    setTickets(1);
    setError("");
  }, [event?.id, initialPassId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, isSubmitting]);

  if (!event) {
    return null;
  }

  const selectedPass = hasPasses
    ? passes.find((p) => p.id === selectedPassId) || passes[0]
    : null;
  const maxSeats = selectedPass ? selectedPass.seats_available : event.seats_available;
  const unitPrice = Number(selectedPass ? selectedPass.price : event.price);

  const parsedTickets = Number(tickets);
  const isValidQuantity =
    Number.isInteger(parsedTickets) && parsedTickets >= 1 && parsedTickets <= maxSeats;
  const normalizedMobile = normalizeMobile(mobileNumber);
  const isValidMobile = MOBILE_PATTERN.test(normalizedMobile);
  const totalPreview = isValidQuantity ? unitPrice * parsedTickets : 0;

  async function handleSubmit(e) {
    e.preventDefault();
    if (hasPasses && !selectedPass) {
      setError("Please select a pass tier.");
      return;
    }
    if (!isValidQuantity) {
      setError(`Choose a whole number between 1 and ${maxSeats}.`);
      return;
    }
    if (!isValidMobile) {
      setError("Enter a valid mobile number (10 to 15 digits, optional '+').");
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      const booking = selectedPass
        ? await bookTickets(event.id, parsedTickets, normalizedMobile, selectedPass.id)
        : await bookTickets(event.id, parsedTickets, normalizedMobile);
      toast.success(`Booked ${parsedTickets} ticket(s) for ${event.name}!`);
      onBooked(event.id, parsedTickets, booking, selectedPass ? selectedPass.id : null);
    } catch (err) {
      const message = extractApiError(err, "Unable to complete booking.");
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="book-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="my-6 w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              {event.code}
            </p>
            <h2 id="book-modal-title" className="mt-1 text-xl font-bold text-slate-900">
              Book Tickets
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close booking dialog"
            className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 space-y-1">
          <p className="font-semibold text-slate-900">{event.name}</p>
          <p>{event.venue}</p>
          <p className="text-xs text-slate-500">{formatDateTime(event.date_time)}</p>
          <div className="pt-2 flex items-center justify-between text-xs font-medium text-slate-600">
            <span>
              Price per ticket: {formatCurrency(unitPrice)}
              {selectedPass ? ` (${selectedPass.name})` : ""}
            </span>
            <span>{maxSeats} seats left</span>
          </div>
        </div>

        <div className="mt-4">
          <AlertBanner variant="error" message={error} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {hasPasses && (
            <div>
              <p className="block text-sm font-medium text-slate-700 mb-2">
                Select pass tier &amp; seating zone
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {passes.map((tier) => {
                  const isSelected = selectedPass?.id === tier.id;
                  const tierSoldOut = tier.seats_available <= 0;
                  const badgeClass =
                    PASS_BADGE_STYLES[tier.name.toLowerCase()] ||
                    "bg-indigo-100 text-indigo-800 border-indigo-200";

                  return (
                    <button
                      key={tier.id}
                      type="button"
                      disabled={tierSoldOut || isSubmitting}
                      onClick={() => {
                        setSelectedPassId(tier.id);
                        if (Number(tickets) > tier.seats_available) {
                          setTickets(Math.max(1, tier.seats_available));
                        }
                        if (error) setError("");
                      }}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-55 ${
                        isSelected
                          ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}
                        >
                          {tier.name}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {formatCurrency(tier.price)}
                        </span>
                      </div>
                      <span className="mt-1.5 text-xs font-medium text-slate-600">
                        {tier.seating_location}
                      </span>
                      <span
                        className={`mt-1 text-[11px] font-semibold ${
                          tierSoldOut ? "text-rose-600" : "text-emerald-700"
                        }`}
                      >
                        {tierSoldOut ? "Sold out" : `${tier.seats_available} seats left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="ticket-quantity"
                className="block text-sm font-medium text-slate-700"
              >
                Number of tickets
              </label>
              <div className="flex items-center gap-1">
                {[1, 2, 4, 6]
                  .filter((preset) => preset <= maxSeats)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setTickets(preset);
                        if (error) setError("");
                      }}
                      className={`rounded-lg px-2 py-0.5 text-xs font-semibold border transition-colors ${
                        Number(tickets) === preset
                          ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                          : "border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
              </div>
            </div>
            <input
              id="ticket-quantity"
              type="number"
              min={1}
              max={maxSeats}
              step={1}
              value={tickets}
              disabled={isSubmitting}
              onChange={(e) => {
                setTickets(e.target.value);
                if (error) setError("");
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            />
          </div>

          <div>
            <label
              htmlFor="booking-mobile"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Mobile number
            </label>
            <input
              id="booking-mobile"
              type="tel"
              required
              aria-required="true"
              value={mobileNumber}
              disabled={isSubmitting}
              onChange={(e) => {
                setMobileNumber(e.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. +919876543210"
              autoComplete="tel"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-sm">
            <div>
              <span className="font-medium text-indigo-950 block">Total</span>
              {selectedPass && (
                <span className="text-[11px] text-indigo-700">
                  {selectedPass.name} · {selectedPass.seating_location}
                </span>
              )}
            </div>
            <span className="text-lg font-bold text-indigo-700">
              {formatCurrency(totalPreview)}
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isValidQuantity}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {isSubmitting ? "Booking..." : "Confirm Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
