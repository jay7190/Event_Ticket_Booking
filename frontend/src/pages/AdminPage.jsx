import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createScannerAccount,
  extractApiError,
  fetchScannerAccounts,
} from "../api/auth";
import { fetchAllBookings, fetchTicketAttendance } from "../api/bookings";
import {
  addEventSeats,
  deleteEvent,
  fetchAdminSummary,
  searchEvents,
} from "../api/events";
import { AlertBanner } from "../components/AuthLayout";
import EventFormModal from "../components/EventFormModal";
import EventPoster from "../components/EventPoster";
import { AdminTableSkeleton } from "../components/Skeleton";
import TicketPassModal from "../components/TicketPassModal";
import { useToast } from "../context/ToastContext";
import { formatCurrency, formatDateTime, isPastDateTime } from "../utils/formatters";

export default function AdminPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("events");
  const [events, setEvents] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [bookingSearch, setBookingSearch] = useState("");
  const [bookingStatusFilter, setBookingStatusFilter] = useState("all");
  const [attendance, setAttendance] = useState(null);
  const [scanners, setScanners] = useState([]);
  const [scannerForm, setScannerForm] = useState({ username: "", email: "", password: "" });
  const [isCreatingScanner, setIsCreatingScanner] = useState(false);
  const [selectedPass, setSelectedPass] = useState(null);
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingEvent, setEditingEvent] = useState(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [seatInputs, setSeatInputs] = useState({});
  const [seatPassIds, setSeatPassIds] = useState({});
  const [busyEventId, setBusyEventId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const [eventsData, summaryData, bookingsData, attendanceData, scannersData] =
        await Promise.all([
          searchEvents({}),
          fetchAdminSummary(),
          fetchAllBookings(),
          Promise.resolve(fetchTicketAttendance()).catch(() => null),
          Promise.resolve(fetchScannerAccounts()).catch(() => []),
        ]);
      setEvents(eventsData);
      setSummary(summaryData);
      setBookings(bookingsData);
      setAttendance(attendanceData);
      setScanners(Array.isArray(scannersData) ? scannersData : []);
    } catch (err) {
      const msg = extractApiError(err, "Failed to load admin dashboard.");
      setError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const refreshSummary = useCallback(async () => {
    try {
      const data = await fetchAdminSummary();
      setSummary(data);
    } catch {
      // Non-blocking summary refresh
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function handleSaved(savedEvent, isEdit) {
    setEvents((prev) =>
      isEdit
        ? prev.map((ev) => (ev.id === savedEvent.id ? savedEvent : ev))
        : [...prev, savedEvent]
    );
    setEditingEvent(null);
    setIsCreateOpen(false);
    refreshSummary();
  }

  async function handleAddSeats(e, eventObj) {
    e.preventDefault();
    const raw = seatInputs[eventObj.id];
    const seats = Number(raw);
    if (!Number.isInteger(seats) || seats < 1) {
      toast.error("Enter a whole number of at least 1 seat.");
      return;
    }

    const passes = Array.isArray(eventObj.passes) ? eventObj.passes : [];
    const targetPassId =
      passes.length > 0 ? Number(seatPassIds[eventObj.id] || passes[0].id) : null;

    setBusyEventId(eventObj.id);
    try {
      const updated = await addEventSeats(eventObj.id, seats, targetPassId);
      setEvents((prev) => prev.map((ev) => (ev.id === eventObj.id ? updated : ev)));
      setSeatInputs((prev) => ({ ...prev, [eventObj.id]: "" }));
      toast.success(`Added ${seats} seat(s) to ${updated.name}.`);
      refreshSummary();
    } catch (err) {
      toast.error(extractApiError(err, "Failed to add seats."));
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleDelete(eventId) {
    setBusyEventId(eventId);
    try {
      await deleteEvent(eventId);
      setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      setConfirmDeleteId(null);
      toast.success("Event deleted.");
      refreshSummary();
    } catch (err) {
      toast.error(extractApiError(err, "Failed to delete event."));
    } finally {
      setBusyEventId(null);
    }
  }

  async function handleCreateScanner(e) {
    e.preventDefault();
    if (!scannerForm.username.trim() || !scannerForm.email.trim() || !scannerForm.password) {
      toast.error("Username, email, and password are required.");
      return;
    }
    setIsCreatingScanner(true);
    try {
      const created = await createScannerAccount({
        username: scannerForm.username.trim(),
        email: scannerForm.email.trim(),
        password: scannerForm.password,
      });
      setScanners((prev) => [...prev, created]);
      setScannerForm({ username: "", email: "", password: "" });
      toast.success(`Gate scanner account "${created.username}" created.`);
    } catch (err) {
      toast.error(extractApiError(err, "Unable to create gate scanner account."));
    } finally {
      setIsCreatingScanner(false);
    }
  }

  return (
    <section aria-labelledby="admin-heading" className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1
            id="admin-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          >
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, update, delete events, monitor ticket sales, and allocate seats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/scanner"
            className="inline-flex items-center justify-center rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-colors"
          >
            Open Gate Scanner
          </Link>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
          >
            + Add Event
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Upcoming Events</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">{summary.upcoming_events}</p>
            <span className="text-xs text-slate-500">
              {summary.sold_out_events} sold out · {summary.total_events} total
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Seats Available</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {summary.total_seats_available}
            </p>
            <span className="text-xs text-slate-500">Across upcoming events</span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Tickets Sold</span>
            <p className="mt-1 text-2xl font-bold text-slate-900">{summary.tickets_sold}</p>
            <span className="text-xs text-slate-500">
              {summary.confirmed_bookings} confirmed bookings
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Tickets Entered</span>
            <p className="mt-1 text-2xl font-bold text-indigo-700">
              {attendance ? attendance.tickets_entered : 0}
            </p>
            <span className="text-xs text-slate-500">
              {attendance ? `${attendance.tickets_pending} pending entry` : "Gate check-ins"}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500">Confirmed Revenue</span>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {formatCurrency(summary.total_revenue)}
            </p>
            <span className="text-xs text-slate-500">Excludes cancelled orders</span>
          </div>
        </div>
      )}

      <AlertBanner variant="error" message={error} />

      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "events"}
            onClick={() => setActiveTab("events")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "events"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Events ({events.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "bookings"}
            onClick={() => setActiveTab("bookings")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "bookings"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Ticket Buyers &amp; Orders ({bookings.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "attendance"}
            onClick={() => setActiveTab("attendance")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "attendance"
                ? "bg-indigo-600 text-white shadow-xs"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Entry &amp; Scan Audit ({attendance?.tickets_entered ?? 0}/{attendance?.tickets_sold ?? 0})
          </button>
        </div>

        <button
          type="button"
          onClick={loadDashboard}
          disabled={isLoading}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Refresh Data
        </button>
      </div>

      {isLoading ? (
        <AdminTableSkeleton />
      ) : activeTab === "attendance" ? (
        <div className="space-y-6">
          {/* Sold vs Entered per Event */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Sold vs Entered by Event
            </h2>
            {!attendance || attendance.by_event.length === 0 ? (
              <p className="text-sm text-slate-500">No active ticket sales recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Event</th>
                      <th className="py-2 pr-4">Sold</th>
                      <th className="py-2 pr-4">Entered</th>
                      <th className="py-2 pr-4">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendance.by_event.map((row) => (
                      <tr key={row.event_id}>
                        <td className="py-2.5 pr-4">
                          <span className="font-semibold text-slate-900">{row.event_name}</span>{" "}
                          <span className="font-mono text-xs text-slate-500">({row.event_code})</span>
                        </td>
                        <td className="py-2.5 pr-4 font-semibold text-slate-800">{row.sold}</td>
                        <td className="py-2.5 pr-4 font-bold text-emerald-700">{row.entered}</td>
                        <td className="py-2.5 pr-4 font-semibold text-amber-700">{row.pending}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Scan Audit Trail (Who scanned & When) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Gate Entry Scan Log ({attendance?.recent_scans?.length ?? 0})
            </h2>
            {!attendance || attendance.recent_scans.length === 0 ? (
              <p className="text-sm text-slate-500">No tickets have been scanned at the gate yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {attendance.recent_scans.map((scan) => (
                  <div
                    key={scan.ticket_code}
                    className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono font-bold text-emerald-800">
                          {scan.ticket_code}
                        </span>
                        <span className="font-semibold text-slate-900">{scan.event_name}</span>
                        <span className="text-slate-600">
                          {scan.pass_name}
                          {scan.seating_location ? ` (${scan.seating_location})` : ""}
                        </span>
                      </div>
                      <p className="text-slate-600">
                        Guest: <strong>{scan.buyer_username}</strong>
                        {scan.mobile_number ? ` · ${scan.mobile_number}` : ""}
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-slate-600">
                      <p>
                        Scanned by{" "}
                        <strong className="text-indigo-700">
                          {scan.scanned_by_username || "Staff"}
                        </strong>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDateTime(scan.scanned_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gate Scanner Staff Management */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Gate Scanner Staff Accounts ({scanners.length})
              </h2>
              <p className="text-xs text-slate-500">
                Gate staff sign in on the same <code>/login</code> page and go directly to the dedicated QR Scanner without access to Admin controls.
              </p>
            </div>

            {scanners.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {scanners.map((sc) => (
                  <span
                    key={sc.id}
                    className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
                  >
                    {sc.username} ({sc.email})
                  </span>
                ))}
              </div>
            )}

            <form
              onSubmit={handleCreateScanner}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 sm:items-end"
            >
              <div>
                <label htmlFor="scanner-username" className="block text-xs font-medium text-slate-600 mb-1">
                  Scanner Username
                </label>
                <input
                  id="scanner-username"
                  type="text"
                  value={scannerForm.username}
                  onChange={(e) => setScannerForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="gate_staff_1"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="scanner-email" className="block text-xs font-medium text-slate-600 mb-1">
                  Email
                </label>
                <input
                  id="scanner-email"
                  type="email"
                  value={scannerForm.email}
                  onChange={(e) => setScannerForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="gate1@stagepass.local"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="scanner-password" className="block text-xs font-medium text-slate-600 mb-1">
                  Password
                </label>
                <input
                  id="scanner-password"
                  type="password"
                  value={scannerForm.password}
                  onChange={(e) => setScannerForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Strong password"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={isCreatingScanner}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                {isCreatingScanner ? "Adding..." : "+ Create Gate Scanner"}
              </button>
            </form>
          </div>
        </div>
      ) : activeTab === "bookings" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              aria-label="Search ticket buyers"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="Search buyer, email, mobile, event, or ticket code..."
              className="w-full sm:max-w-md rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
            />
            <div className="flex items-center gap-1.5">
              {[
                { value: "all", label: "All" },
                { value: "confirmed", label: "Confirmed" },
                { value: "cancelled", label: "Cancelled" },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBookingStatusFilter(opt.value)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    bookingStatusFilter === opt.value
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const q = bookingSearch.trim().toLowerCase();
            const filteredBookings = bookings.filter((b) => {
              if (bookingStatusFilter !== "all" && b.status !== bookingStatusFilter) {
                return false;
              }
              if (!q) return true;
              const ticketCodes = (b.issued_tickets || [])
                .map((t) => t.ticket_code)
                .join(" ");
              const haystack = [
                b.buyer?.username,
                b.buyer?.email,
                b.mobile_number,
                b.event_details?.name,
                b.event_details?.code,
                b.pass_name,
                b.seating_location,
                ticketCodes,
                String(b.id),
              ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
              return haystack.includes(q);
            });

            if (filteredBookings.length === 0) {
              return (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                  <p className="text-base font-semibold text-slate-800">No ticket orders found</p>
                  <p className="mt-1 text-sm text-slate-500">
                    Purchases made by users or admins will appear here with buyer and ticket details.
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-4">
                {filteredBookings.map((booking) => {
                  const details = booking.event_details;
                  const isConfirmed = booking.status === "confirmed";
                  return (
                    <article
                      key={booking.id}
                      className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                        {details && (
                          <div className="h-28 w-full sm:h-20 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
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
                              Order #{booking.id}
                            </span>
                            <span className="text-xs font-medium text-indigo-700">
                              Bought on {formatDateTime(booking.booked_at)}
                            </span>
                          </div>

                          <h2 className="text-base font-bold text-slate-900">
                            {details?.name || `Event #${booking.event}`}{" "}
                            {details?.code && (
                              <span className="text-xs font-mono font-normal text-slate-500">
                                ({details.code})
                              </span>
                            )}
                          </h2>

                          <p className="text-sm text-slate-700">
                            Buyer:{" "}
                            <strong className="text-slate-900">
                              {booking.buyer?.username || `User #${booking.user}`}
                            </strong>
                            {booking.buyer?.email ? ` (${booking.buyer.email})` : ""}
                            {booking.mobile_number ? ` · Mobile: ${booking.mobile_number}` : ""}
                          </p>

                          <p className="text-xs text-slate-600">
                            {booking.tickets} ticket{booking.tickets === 1 ? "" : "s"}
                            {booking.pass_name ? ` · ${booking.pass_name}` : ""}
                            {booking.seating_location ? ` (${booking.seating_location})` : ""}
                            {details?.venue ? ` · ${details.venue}` : ""}
                          </p>

                          {Array.isArray(booking.issued_tickets) &&
                            booking.issued_tickets.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1">
                                {booking.issued_tickets.map((t) => (
                                  <span
                                    key={t.ticket_code}
                                    className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                      t.is_active === false || booking.status === "cancelled"
                                        ? "border-rose-200 bg-rose-50 text-rose-700"
                                        : t.is_checked_in
                                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                          : "border-slate-200 bg-slate-50 text-slate-700"
                                    }`}
                                  >
                                    #{t.ticket_number}: {t.ticket_code}
                                    {t.is_active === false || booking.status === "cancelled"
                                      ? " (Deactivated)"
                                      : t.is_checked_in
                                        ? ` (Entered · ${t.scanned_by_username || "Staff"})`
                                        : " (Pending)"}
                                  </span>
                                ))}
                              </div>
                            )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0 lg:justify-end">
                        <div className="text-left lg:text-right">
                          <span className="block text-xs text-slate-500">Amount</span>
                          <span className="text-lg font-bold text-slate-900">
                            {formatCurrency(booking.total_price)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPass(booking)}
                          className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          View Pass / QR
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-semibold text-slate-800">No events yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Click &ldquo;+ Add Event&rdquo; to publish your first event.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => {
            const isBusy = busyEventId === ev.id;
            const hasStarted = isPastDateTime(ev.date_time);
            return (
              <article
                key={ev.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                  <div className="h-32 w-full sm:h-20 sm:w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <EventPoster event={ev} className="h-full w-full" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                        {ev.category}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{ev.code}</span>
                      {hasStarted && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          Past / Started
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{ev.name}</h2>
                    <p className="text-sm text-slate-600">
                      {ev.venue} · {formatDateTime(ev.date_time)}
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                      Price: <strong className="text-slate-900">{formatCurrency(ev.price)}</strong> ·
                      Seats available:{" "}
                      <strong className="text-slate-900">{ev.seats_available}</strong>
                    </p>
                    {Array.isArray(ev.passes) && ev.passes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ev.passes.map((tier) => (
                          <span
                            key={tier.id}
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {tier.name}: {formatCurrency(tier.price)} ({tier.seats_available})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                  <form
                    onSubmit={(e) => handleAddSeats(e, ev)}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {Array.isArray(ev.passes) && ev.passes.length > 0 && (
                      <select
                        aria-label={`Pass tier for ${ev.name}`}
                        value={seatPassIds[ev.id] || ev.passes[0].id}
                        onChange={(e) =>
                          setSeatPassIds((prev) => ({ ...prev, [ev.id]: e.target.value }))
                        }
                        disabled={isBusy}
                        className="rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                      >
                        {ev.passes.map((tier) => (
                          <option key={tier.id} value={tier.id}>
                            {tier.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <label htmlFor={`seats-${ev.id}`} className="sr-only">
                      Add seats to {ev.name}
                    </label>
                    <input
                      id={`seats-${ev.id}`}
                      type="number"
                      min={1}
                      step={1}
                      value={seatInputs[ev.id] ?? ""}
                      onChange={(e) =>
                        setSeatInputs((prev) => ({ ...prev, [ev.id]: e.target.value }))
                      }
                      placeholder="+ Seats"
                      disabled={isBusy}
                      className="w-24 rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:border-indigo-500 focus-visible:ring-indigo-200"
                    />
                    <button
                      type="submit"
                      disabled={isBusy}
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
                    >
                      Add
                    </button>
                  </form>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setEditingEvent(ev)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
                  >
                    Edit
                  </button>

                  {confirmDeleteId === ev.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(ev.id)}
                        className="rounded-xl bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(ev.id)}
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {(isCreateOpen || editingEvent) && (
        <EventFormModal
          event={editingEvent}
          onClose={() => {
            setIsCreateOpen(false);
            setEditingEvent(null);
          }}
          onSaved={handleSaved}
        />
      )}

      {selectedPass && (
        <TicketPassModal booking={selectedPass} onClose={() => setSelectedPass(null)} />
      )}
    </section>
  );
}
