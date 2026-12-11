import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bookingsApi from "../api/bookings";
import { ToastProvider } from "../context/ToastContext";
import ScannerPage from "./ScannerPage";

vi.mock("../api/bookings", () => ({
  verifyTicketQr: vi.fn(),
}));

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    user: { id: 9, username: "gate_staff_1", is_scanner: true, is_staff: false },
    isAuthenticated: true,
    isAdmin: false,
    isScanner: true,
  }),
}));

describe("ScannerPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("admits a valid QR ticket once and denies repeat or cancelled scans", async () => {
    const user = userEvent.setup();
    bookingsApi.verifyTicketQr
      .mockResolvedValueOnce({
        valid: true,
        status: "admitted",
        ticket_code: "SP-00010-01-AAA111",
        ticket_number: 1,
        total_tickets: 2,
        booking_id: 10,
        buyer_username: "jay_buyer",
        mobile_number: "+919876543210",
        event_code: "EVT-1",
        event_name: "Arijit Live",
        venue: "Ahmedabad Stadium",
        date_time: "2099-06-01T18:00:00Z",
        pass_name: "Diamond",
        seating_location: "VIP Front Row",
        scanned_at: "2026-12-12T01:05:00Z",
        scanned_by_username: "gate_staff_1",
      })
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: {
            error:
              "Ticket SP-00010-01-AAA111 was already scanned earlier by gate_staff_1. Duplicate entry is not allowed.",
          },
        },
      });

    render(
      <MemoryRouter>
        <ToastProvider>
          <ScannerPage />
        </ToastProvider>
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/ticket code or qr payload/i);
    await user.type(input, "SP-00010-01-AAA111");
    await user.click(screen.getByRole("button", { name: /verify & admit entry/i }));

    const card = await screen.findByTestId("scan-decision-card");
    expect(within(card).getByText(/entry granted/i)).toBeInTheDocument();
    expect(within(card).getByText(/jay_buyer/i)).toBeInTheDocument();
    expect(within(card).getByText(/diamond/i)).toBeInTheDocument();

    // Re-scan same ticket -> Entry Denied
    await user.type(input, "SP-00010-01-AAA111");
    await user.click(screen.getByRole("button", { name: /verify & admit entry/i }));

    expect(await within(card).findByText(/entry denied/i)).toBeInTheDocument();
    expect(within(card).getByText(/already scanned/i)).toBeInTheDocument();
  });
});
