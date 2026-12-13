import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as authApi from "../api/auth";
import * as bookingsApi from "../api/bookings";
import * as eventsApi from "../api/events";
import { ToastProvider } from "../context/ToastContext";
import AdminPage from "./AdminPage";

vi.mock("../api/events", () => ({
  searchEvents: vi.fn(),
  fetchAdminSummary: vi.fn(),
  addEventSeats: vi.fn(),
  deleteEvent: vi.fn(),
}));

vi.mock("../api/bookings", () => ({
  fetchAllBookings: vi.fn(),
  fetchTicketAttendance: vi.fn(),
}));

vi.mock("../api/auth", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchScannerAccounts: vi.fn(),
    createScannerAccount: vi.fn(),
  };
});

describe("AdminPage Ticket Buyers & Orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows buyer name, mobile, booking timestamp, pass details, and QR pass modal", async () => {
    const user = userEvent.setup();
    eventsApi.searchEvents.mockResolvedValue([]);
    authApi.fetchScannerAccounts.mockResolvedValue([]);
    eventsApi.fetchAdminSummary.mockResolvedValue({
      upcoming_events: 1,
      sold_out_events: 0,
      total_events: 1,
      total_seats_available: 10,
      confirmed_bookings: 1,
      tickets_sold: 2,
      total_revenue: "6998.00",
    });
    bookingsApi.fetchTicketAttendance.mockResolvedValue({
      tickets_sold: 2,
      tickets_entered: 1,
      tickets_pending: 1,
      by_event: [
        {
          event_id: 1,
          event_code: "EVT-1",
          event_name: "Arijit Live",
          date_time: "2099-06-01T18:00:00Z",
          sold: 2,
          entered: 1,
          pending: 1,
        },
      ],
      recent_scans: [
        {
          ticket_code: "SP-00042-01-ABC111",
          ticket_number: 1,
          total_tickets: 2,
          event_code: "EVT-1",
          event_name: "Arijit Live",
          pass_name: "Diamond",
          seating_location: "VIP Front Row",
          buyer_username: "jay_buyer",
          mobile_number: "+919876543210",
          scanned_by_username: "gate_staff_1",
          scanned_at: "2026-12-11T18:10:00Z",
        },
      ],
    });
    bookingsApi.fetchAllBookings.mockResolvedValue([
      {
        id: 42,
        user: 7,
        buyer: { id: 7, username: "jay_buyer", email: "jay@example.com" },
        event: 1,
        pass_name: "Diamond",
        seating_location: "VIP Front Row",
        tickets: 2,
        mobile_number: "+919876543210",
        total_price: "6998.00",
        booked_at: "2026-12-11T17:45:00Z",
        status: "confirmed",
        event_details: {
          id: 1,
          code: "EVT-1",
          name: "Arijit Live",
          venue: "Ahmedabad Stadium",
          category: "concert",
          date_time: "2099-06-01T18:00:00Z",
          price: "3499.00",
        },
        issued_tickets: [
          { id: 1, ticket_number: 1, ticket_code: "SP-00042-01-ABC111" },
          { id: 2, ticket_number: 2, ticket_code: "SP-00042-02-DEF222" },
        ],
      },
    ]);

    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminPage />
        </ToastProvider>
      </MemoryRouter>
    );

    const ordersTab = await screen.findByRole("tab", { name: /ticket buyers & orders/i });
    await user.click(ordersTab);

    expect(await screen.findByText("jay_buyer")).toBeInTheDocument();
    expect(screen.getByText(/mobile: \+919876543210/i)).toBeInTheDocument();
    expect(screen.getByText(/bought on/i)).toBeInTheDocument();
    expect(screen.getByText(/diamond/i)).toBeInTheDocument();
    expect(screen.getByText(/SP-00042-01-ABC111/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view pass \/ qr/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("SP-00042-02-DEF222")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close e-ticket/i }));

    // Check Sold vs Entered & Gate Scan Audit tab
    const auditTab = screen.getByRole("tab", { name: /entry & scan audit/i });
    await user.click(auditTab);
    expect(await screen.findByText(/sold vs entered by event/i)).toBeInTheDocument();
    expect(screen.getByText("gate_staff_1")).toBeInTheDocument();
    expect(screen.getByText("SP-00042-01-ABC111")).toBeInTheDocument();
  });

  it("allows admins to add seats, open edit/create event modal, and delete an event", async () => {
    const user = userEvent.setup();
    const adminEvent = {
      id: 9,
      code: "EVT-ADM",
      name: "Admin Test Gala",
      venue: "Grand Palace",
      category: "theatre",
      date_time: "2099-09-15T18:00:00Z",
      price: "800.00",
      seats_available: 10,
      passes: [],
    };
    eventsApi.searchEvents.mockResolvedValue([adminEvent]);
    authApi.fetchScannerAccounts.mockResolvedValue([]);
    eventsApi.fetchAdminSummary.mockResolvedValue({
      upcoming_events: 1,
      sold_out_events: 0,
      total_events: 1,
      total_seats_available: 10,
      confirmed_bookings: 0,
      tickets_sold: 0,
      total_revenue: "0.00",
    });
    bookingsApi.fetchTicketAttendance.mockResolvedValue({
      tickets_sold: 0,
      tickets_entered: 0,
      tickets_pending: 0,
      by_event: [],
      recent_scans: [],
    });
    bookingsApi.fetchAllBookings.mockResolvedValue([]);
    eventsApi.addEventSeats.mockResolvedValue({ ...adminEvent, seats_available: 60 });
    eventsApi.deleteEvent.mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminPage />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText("Admin Test Gala")).toBeInTheDocument();

    // Add 50 seats
    await user.type(screen.getByLabelText(/add seats to admin test gala/i), "50");
    await user.click(screen.getByRole("button", { name: /^add$/i }));
    expect(eventsApi.addEventSeats).toHaveBeenCalledWith(9, 50, null);
    expect(await screen.findByText("60")).toBeInTheDocument();

    // Open Add Event modal
    await user.click(screen.getByRole("button", { name: /\+ add event/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    // Delete event with confirmation
    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    await user.click(screen.getByRole("button", { name: /^confirm$/i }));
    expect(eventsApi.deleteEvent).toHaveBeenCalledWith(9);
  });
});
