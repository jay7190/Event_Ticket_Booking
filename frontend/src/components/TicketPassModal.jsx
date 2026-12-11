import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { formatCurrency, formatDateTime } from "../utils/formatters";
import { downloadTicketPdf } from "../utils/ticketDownload";

function resolveIssuedTickets(booking) {
  if (Array.isArray(booking.issued_tickets) && booking.issued_tickets.length > 0) {
    return booking.issued_tickets;
  }
  const count = Math.max(1, Number(booking.tickets) || 1);
  return Array.from({ length: count }, (_, idx) => ({
    id: `${booking.id}-${idx + 1}`,
    ticket_number: idx + 1,
    ticket_code: `SP-${String(booking.id).padStart(5, "0")}-${String(idx + 1).padStart(2, "0")}`,
  }));
}

export default function TicketPassModal({ booking, onClose }) {
  const modalRef = useRef(null);
  const [printTargetTicket, setPrintTargetTicket] = useState(null);
  const [downloadingKey, setDownloadingKey] = useState(null);

  useEffect(() => {
    if (!booking) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    const handleAfterPrint = () => setPrintTargetTicket(null);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [booking, onClose]);

  if (!booking) {
    return null;
  }

  const details = booking.event_details;
  const issuedTickets = resolveIssuedTickets(booking);
  const totalCount = issuedTickets.length;
  const isConfirmed = booking.status === "confirmed";
  const isCancelled = booking.status === "cancelled";
  const perTicketPrice = Number(booking.total_price) / totalCount;

  function handlePrintAll() {
    if (isCancelled) return;
    setPrintTargetTicket(null);
    setTimeout(() => window.print(), 0);
  }

  function handlePrintSingle(ticketNumber) {
    if (isCancelled) return;
    setPrintTargetTicket(ticketNumber);
    setTimeout(() => window.print(), 0);
  }

  async function handleDownloadAll() {
    if (isCancelled) return;
    setDownloadingKey("all");
    const safeCode = (details?.code || `Order-${booking.id}`).replace(/[^a-zA-Z0-9_-]/g, "-");
    try {
      await downloadTicketPdf({
        booking,
        tickets: issuedTickets,
        containerEl: modalRef.current,
        filename: `StagePass-${safeCode}-Order-${booking.id}.pdf`,
      });
    } finally {
      setDownloadingKey(null);
    }
  }

  async function handleDownloadSingle(ticket) {
    if (isCancelled || ticket.is_active === false) return;
    setDownloadingKey(ticket.ticket_number);
    const safeCode = (details?.code || `Order-${booking.id}`).replace(/[^a-zA-Z0-9_-]/g, "-");
    try {
      await downloadTicketPdf({
        booking,
        tickets: [ticket],
        containerEl: modalRef.current,
        filename: `StagePass-${safeCode}-Ticket-${ticket.ticket_number}.pdf`,
      });
    } finally {
      setDownloadingKey(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-pass-title"
      className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 py-8 backdrop-blur-xs"
    >
      <div
        id="printable-tickets"
        ref={modalRef}
        className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-slate-50 p-5 sm:p-6 shadow-2xl space-y-5"
      >
        {/* Modal Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Booking #{booking.id} · {totalCount} Ticket{totalCount === 1 ? "" : "s"}
            </p>
            <h2 id="ticket-pass-title" className="mt-0.5 text-xl font-bold text-slate-900">
              {details?.name || `Event #${booking.event}`}
            </h2>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {!isCancelled && (
              <>
                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={handleDownloadAll}
                  className="rounded-xl border border-emerald-600 bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-60"
                >
                  {downloadingKey === "all"
                    ? "Preparing PDF..."
                    : `Download PDF${totalCount > 1 ? ` (${totalCount})` : ""}`}
                </button>
                <button
                  type="button"
                  onClick={handlePrintAll}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  Print All {totalCount} Ticket{totalCount === 1 ? "" : "s"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close e-ticket"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              ✕
            </button>
          </div>
        </div>

        {isCancelled && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-800"
          >
            This booking was cancelled. All QR passes are deactivated, cannot be scanned, and PDF download is disabled.
          </div>
        )}

        {/* Individual Ticket Passes (1 per ticket purchased, each with its own unique QR code) */}
        <div className="space-y-4">
          {issuedTickets.map((ticket) => {
            const ticketActive = !isCancelled && ticket.is_active !== false;
            const hideInPrint =
              !ticketActive ||
              (printTargetTicket !== null && printTargetTicket !== ticket.ticket_number);

            const qrValue = JSON.stringify({
              ticket_code: ticket.ticket_code,
              booking_id: booking.id,
              ticket_number: ticket.ticket_number,
              total_tickets: totalCount,
              pass_name: booking.pass_name || "Standard",
              seating_location: booking.seating_location || "",
              event_code: details?.code || String(booking.event),
              mobile: booking.mobile_number || "",
            });

            return (
              <article
                key={ticket.ticket_code}
                data-testid={`ticket-pass-${ticket.ticket_number}`}
                className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:break-inside-avoid ${
                  hideInPrint ? "print:hidden" : ""
                }`}
              >
                <div className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 px-5 py-3.5 text-white flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-100">
                      StagePass Admit One · Ticket {ticket.ticket_number} of {totalCount}
                    </span>
                    <h3 className="text-base font-bold">
                      {details?.name || `Event #${booking.event}`}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                      isConfirmed
                        ? "bg-emerald-400/20 text-emerald-100"
                        : "bg-white/20 text-white"
                    }`}
                  >
                    {booking.status}
                  </span>
                </div>

                <div className="p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm flex-1">
                    <div>
                      <span className="block text-xs text-slate-500">Ticket Code</span>
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {ticket.ticket_code}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-slate-500">Venue</span>
                      <span className="font-semibold text-slate-900">
                        {details?.venue || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-slate-500">Event Date</span>
                      <span className="font-medium text-slate-800">
                        {details?.date_time ? formatDateTime(details.date_time) : "—"}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs text-slate-500">Ticket Price</span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(perTicketPrice)}
                      </span>
                    </div>
                    {booking.pass_name && (
                      <div>
                        <span className="block text-xs text-slate-500">Pass Tier</span>
                        <span className="font-semibold text-indigo-700">
                          {booking.pass_name}
                        </span>
                      </div>
                    )}
                    {booking.seating_location && (
                      <div>
                        <span className="block text-xs text-slate-500">Seating Zone</span>
                        <span className="font-medium text-slate-800">
                          {booking.seating_location}
                        </span>
                      </div>
                    )}
                    {booking.mobile_number && (
                      <div className="col-span-2">
                        <span className="block text-xs text-slate-500">Contact Mobile</span>
                        <span className="font-mono text-xs font-medium text-slate-900">
                          {booking.mobile_number}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center gap-2 border-t border-dashed border-slate-200 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-5">
                    {ticketActive ? (
                      <>
                        <div className="rounded-xl border border-slate-200 bg-white p-2">
                          <QRCodeSVG
                            value={qrValue}
                            size={104}
                            level="M"
                            title={`QR code for ${ticket.ticket_code}`}
                          />
                        </div>
                        <div className="no-print flex flex-col items-center gap-1">
                          <button
                            type="button"
                            disabled={downloadingKey !== null}
                            onClick={() => handleDownloadSingle(ticket)}
                            className="text-xs font-semibold text-emerald-700 hover:text-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded px-2 py-0.5 disabled:opacity-60"
                          >
                            {downloadingKey === ticket.ticket_number
                              ? "Saving PDF..."
                              : `Download PDF #${ticket.ticket_number}`}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintSingle(ticket.ticket_number)}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded px-2 py-0.5"
                          >
                            Print Ticket #{ticket.ticket_number}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div
                        data-testid={`deactivated-qr-${ticket.ticket_number}`}
                        className="flex h-28 w-28 flex-col items-center justify-center rounded-xl border-2 border-dashed border-rose-300 bg-rose-50 p-2 text-center"
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                          QR Deactivated
                        </span>
                        <span className="mt-1 text-[10px] font-medium text-rose-600">
                          Cancelled · Cannot scan
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <div className="no-print flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
          <span>
            Total Paid: <strong className="text-slate-900">{formatCurrency(booking.total_price)}</strong>{" "}
            · Booked {formatDateTime(booking.booked_at)}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
