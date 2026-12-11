import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { extractApiError } from "../api/auth";
import { fetchUpcomingEvents, searchEvents } from "../api/events";
import { AlertBanner } from "../components/AuthLayout";
import BookTicketsModal from "../components/BookTicketsModal";
import EventPoster from "../components/EventPoster";
import { EventGridSkeleton } from "../components/Skeleton";
import TicketPassModal from "../components/TicketPassModal";
import UpcomingHero from "../components/UpcomingHero";
import { useToast } from "../context/ToastContext";
import {
  CATEGORY_BADGE_STYLES,
  CATEGORY_OPTIONS,
  formatCurrency,
  formatDateTime,
  isPastDateTime,
} from "../utils/formatters";

const INITIAL_FILTERS = {
  name: "",
  venue: "",
  category: "",
  date_from: "",
  date_to: "",
  min_price: "",
  max_price: "",
  sort: "date_asc",
};

const SORT_OPTIONS = [
  { value: "date_asc", label: "Soonest first" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "seats_desc", label: "Most seats left" },
];

export default function EventsPage() {
  const toast = useToast();
  const [events, setEvents] = useState([]);
  const [heroEvents, setHeroEvents] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [latestBookingPass, setLatestBookingPass] = useState(null);

  const loadUpcoming = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const data = await fetchUpcomingEvents();
      setEvents(data);
      setHeroEvents(data);
    } catch (err) {
      const msg = extractApiError(err, "Failed to load upcoming events.");
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadUpcoming();
  }, [loadUpcoming]);

  async function runSearch(nextFilters) {
    const hasActiveQuery = Object.entries(nextFilters).some(
      ([key, value]) => key !== "sort" && String(value).trim() !== ""
    );
    const hasCustomSort = nextFilters.sort && nextFilters.sort !== "date_asc";

    if (!hasActiveQuery && !hasCustomSort) {
      await loadUpcoming();
      return;
    }

    setIsSearching(true);
    setError("");
    try {
      const data = await searchEvents(nextFilters);
      setEvents(data);
    } catch (err) {
      const msg = extractApiError(err, "Invalid search filters.");
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSearching(false);
    }
  }

  function handleFilterChange(field) {
    return (e) => {
      setFilters((prev) => ({ ...prev, [field]: e.target.value }));
    };
  }

  async function handleSearch(e) {
    e.preventDefault();
    await runSearch(filters);
  }

  async function handleCategoryQuickPick(categoryValue) {
    const nextFilters = { ...filters, category: categoryValue };
    setFilters(nextFilters);
    await runSearch(nextFilters);
  }

  async function handleSortChange(e) {
    const nextFilters = { ...filters, sort: e.target.value };
    setFilters(nextFilters);
    await runSearch(nextFilters);
  }

  async function handleReset() {
    setFilters(INITIAL_FILTERS);
    await loadUpcoming();
  }

  function handleBooked(eventId, ticketCount, booking, passId = null) {
    const bookedEvent = events.find((ev) => ev.id === eventId) || heroEvents.find((ev) => ev.id === eventId);
    const applySeatUpdate = (list) =>
      list.map((ev) => {
        if (ev.id !== eventId) return ev;
        const updatedPasses = Array.isArray(ev.passes) && passId
          ? ev.passes.map((p) =>
              p.id === passId
                ? { ...p, seats_available: Math.max(0, p.seats_available - ticketCount) }
                : p
            )
          : ev.passes;
        return {
          ...ev,
          seats_available: Math.max(0, ev.seats_available - ticketCount),
          passes: updatedPasses,
        };
      });

    setEvents(applySeatUpdate);
    setHeroEvents(applySeatUpdate);
    setSelectedEvent(null);
    if (booking) {
      setLatestBookingPass({
        ...booking,
        event_details: booking.event_details || bookedEvent || null,
      });
    }
  }

  return (
    <section aria-labelledby="events-heading" className="space-y-6">
      <UpcomingHero events={heroEvents} onBook={setSelectedEvent} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            id="events-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            Upcoming Events
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover concerts, conferences, sports, and theatre and book tickets instantly.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="sort-events" className="sr-only">
            Sort events
          </label>
          <select
            id="sort-events"
            value={filters.sort}
            onChange={handleSortChange}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sort: {opt.label}
              </option>
            ))}
          </select>
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            {events.length} event{events.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {/* Quick Category Pills */}
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
        {[{ value: "", label: "All Categories" }, ...CATEGORY_OPTIONS].map((cat) => {
          const active = filters.category === cat.value;
          return (
            <button
              key={cat.value || "all"}
              type="button"
              onClick={() => handleCategoryQuickPick(cat.value)}
              aria-pressed={active}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                active
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Search & Filter Panel */}
      <form
        onSubmit={handleSearch}
        aria-label="Search and filter events"
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="block text-xs font-semibold text-slate-600 mb-1">
              Event name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name}
              onChange={handleFilterChange("name")}
              placeholder="e.g. Jazz, PyCon..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="block text-xs font-semibold text-slate-600 mb-1">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue}
              onChange={handleFilterChange("venue")}
              placeholder="e.g. Arena, Stadium..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="block text-xs font-semibold text-slate-600 mb-1">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={handleFilterChange("category")}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            >
              <option value="">All categories</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-min-price" className="block text-xs font-semibold text-slate-600 mb-1">
                Min price (₹)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.min_price}
                onChange={handleFilterChange("min_price")}
                placeholder="0"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              />
            </div>
            <div>
              <label htmlFor="filter-max-price" className="block text-xs font-semibold text-slate-600 mb-1">
                Max price (₹)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.max_price}
                onChange={handleFilterChange("max_price")}
                placeholder="500"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-md w-full">
            <div>
              <label htmlFor="filter-date-from" className="block text-xs font-semibold text-slate-600 mb-1">
                From date
              </label>
              <input
                id="filter-date-from"
                type="date"
                value={filters.date_from}
                onChange={handleFilterChange("date_from")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              />
            </div>
            <div>
              <label htmlFor="filter-date-to" className="block text-xs font-semibold text-slate-600 mb-1">
                To date
              </label>
              <input
                id="filter-date-to"
                type="date"
                value={filters.date_to}
                onChange={handleFilterChange("date_to")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              disabled={isLoading || isSearching}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={isLoading || isSearching}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
            >
              {isSearching && (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {isSearching ? "Searching..." : "Apply Filters"}
            </button>
          </div>
        </div>
      </form>

      <AlertBanner variant="error" message={error} />

      {isLoading || isSearching ? (
        <EventGridSkeleton />
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No matching events found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your filters or check back soon for newly listed events.
          </p>
        </div>
      ) : (
        <div
          data-testid="events-grid"
          className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
        >
          {events.map((event) => {
            const isSoldOut = event.seats_available <= 0;
            const hasStarted = isPastDateTime(event.date_time);
            const isBookDisabled = isSoldOut || hasStarted;
            const isSellingFast = !isBookDisabled && event.seats_available <= 10;
            const badgeStyle =
              CATEGORY_BADGE_STYLES[event.category] || "bg-slate-100 text-slate-800";

            return (
              <article
                key={event.id}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <div>
                  <Link to={`/events/${event.id}`} className="relative block h-44 w-full overflow-hidden bg-slate-100">
                    <EventPoster
                      event={event}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize shadow-xs ${badgeStyle}`}
                      >
                        {event.category}
                      </span>
                      {isSellingFast && (
                        <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 shadow-xs">
                          Selling fast
                        </span>
                      )}
                    </div>
                    <span className="absolute bottom-2.5 right-3 rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] font-mono text-white backdrop-blur-xs">
                      {event.code}
                    </span>
                  </Link>

                  <div className="p-5 pb-0">
                    <h2 className="text-lg font-bold text-slate-900 line-clamp-2">
                      <Link
                        to={`/events/${event.id}`}
                        className="rounded hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
                      >
                        {event.name}
                      </Link>
                    </h2>
                    <p className="mt-1 text-sm font-medium text-slate-600">{event.venue}</p>

                    <div className="mt-3 space-y-1 text-xs text-slate-500">
                      <p>{formatDateTime(event.date_time)}</p>
                      <p
                        className={`font-semibold ${
                          isSoldOut ? "text-rose-600" : "text-emerald-700"
                        }`}
                      >
                        {isSoldOut
                          ? "Sold out"
                          : `${event.seats_available} seat${event.seats_available === 1 ? "" : "s"} available`}
                      </p>
                      {Array.isArray(event.passes) && event.passes.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {event.passes.map((tier) => (
                            <span
                              key={tier.id}
                              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                            >
                              {tier.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-5 mx-5 mb-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <div>
                    <span className="text-xs text-slate-500 block">
                      {Array.isArray(event.passes) && event.passes.length > 1
                        ? "Starting from"
                        : "Ticket price"}
                    </span>
                    <span className="text-lg font-bold text-slate-900">
                      {formatCurrency(event.price)}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isBookDisabled}
                    onClick={() => setSelectedEvent(event)}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 transition-colors"
                  >
                    {hasStarted ? "Event Started" : isSoldOut ? "Sold Out" : "Book"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedEvent && (
        <BookTicketsModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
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
