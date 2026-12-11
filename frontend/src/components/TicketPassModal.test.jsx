import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import TicketPassModal from "./TicketPassModal";

describe("TicketPassModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders all 2 tickets with unique QR codes and supports printing all or single pass", async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const twoTicketBooking = {
      id: 12,
      event: 5,
      tickets: 2,
      mobile_number: "+919876543210",
      total_price: "100.00",
      booked_at: "2026-12-10T10:00:00Z",
      status: "confirmed",
      event_details: {
        id: 5,
        code: "EVT-DUO",
        name: "Indie Live Night",
        venue: "Skyline Arena",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "50.00",
      },
      issued_tickets: [
        { id: 1, ticket_number: 1, ticket_code: "SP-00012-01-AAA111" },
        { id: 2, ticket_number: 2, ticket_code: "SP-00012-02-BBB222" },
      ],
    };

    render(<TicketPassModal booking={twoTicketBooking} onClose={vi.fn()} />);

    const card1 = screen.getByTestId("ticket-pass-1");
    const card2 = screen.getByTestId("ticket-pass-2");

    expect(within(card1).getByText(/ticket 1 of 2/i)).toBeInTheDocument();
    expect(within(card2).getByText(/ticket 2 of 2/i)).toBeInTheDocument();
    expect(within(card1).getByText("SP-00012-01-AAA111")).toBeInTheDocument();
    expect(within(card2).getByText("SP-00012-02-BBB222")).toBeInTheDocument();

    const qr1 = card1.querySelector("svg");
    const qr2 = card2.querySelector("svg");
    expect(qr1).not.toBeNull();
    expect(qr2).not.toBeNull();
    // Different ticket_code payloads produce distinct QR code SVG path geometry.
    expect(qr1.innerHTML).not.toBe(qr2.innerHTML);

    await user.click(screen.getByRole("button", { name: /print all 2 tickets/i }));
    await vi.waitFor(() => expect(printSpy).toHaveBeenCalledTimes(1));

    await user.click(within(card1).getByRole("button", { name: /print ticket #1/i }));
    await vi.waitFor(() => expect(printSpy).toHaveBeenCalledTimes(2));

    // Verify local PDF download buttons trigger a real application/pdf Blob download.
    const createObjectUrlSpy = vi.fn(() => "blob:ticket-pdf");
    const revokeObjectUrlSpy = vi.fn();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: createObjectUrlSpy,
      revokeObjectURL: revokeObjectUrlSpy,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await user.click(screen.getByRole("button", { name: /download pdf \(2\)/i }));
    await vi.waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(createObjectUrlSpy.mock.calls[0][0].type).toBe("application/pdf");

    await user.click(within(card1).getByRole("button", { name: /download pdf #1/i }));
    await vi.waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(2));
    expect(createObjectUrlSpy.mock.calls[1][0].type).toBe("application/pdf");

    vi.unstubAllGlobals();
  });

  it("deactivates QR codes and hides PDF download and print when booking is cancelled", () => {
    const cancelledBooking = {
      id: 15,
      event: 5,
      tickets: 2,
      mobile_number: "+919876543210",
      total_price: "1000.00",
      booked_at: "2026-12-10T10:00:00Z",
      status: "cancelled",
      event_details: {
        id: 5,
        code: "EVT-CAN",
        name: "Cancelled Live Show",
        venue: "Skyline Arena",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "500.00",
      },
      issued_tickets: [
        { id: 1, ticket_number: 1, ticket_code: "SP-00015-01-AAA111", is_active: false },
        { id: 2, ticket_number: 2, ticket_code: "SP-00015-02-BBB222", is_active: false },
      ],
    };

    render(<TicketPassModal booking={cancelledBooking} onClose={vi.fn()} />);

    expect(screen.getByRole("alert")).toHaveTextContent(/qr passes are deactivated/i);
    expect(screen.queryByRole("button", { name: /download pdf/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /print/i })).not.toBeInTheDocument();

    const card1 = screen.getByTestId("ticket-pass-1");
    const card2 = screen.getByTestId("ticket-pass-2");
    expect(card1.querySelector("svg")).toBeNull();
    expect(card2.querySelector("svg")).toBeNull();
    expect(screen.getByTestId("deactivated-qr-1")).toHaveTextContent(/qr deactivated/i);
    expect(screen.getByTestId("deactivated-qr-2")).toHaveTextContent(/cannot scan/i);
  });
});
