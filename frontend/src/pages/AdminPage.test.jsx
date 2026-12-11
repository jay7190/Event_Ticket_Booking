import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
}));

describe("AdminPage Ticket Buyers & Orders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows buyer name, mobile, booking timestamp, pass details, and QR pass modal", async () => {
    const user = userEvent.setup();
    eventsApi.searchEvents.mockResolvedValue([]);
    eventsApi.fetchAdminSummary.mockResolvedValue({
      upcoming_events: 1,
      sold_out_events: 0,
      total_events: 1,
      total_seats_available: 10,
      confirmed_bookings: 1,
      tickets_sold: 2,
      total_revenue: "6998.00",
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
  });
});
