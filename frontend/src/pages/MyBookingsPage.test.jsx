import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bookingsApi from "../api/bookings";
import { ToastProvider } from "../context/ToastContext";
import MyBookingsPage from "./MyBookingsPage";

vi.mock("../api/bookings", () => ({
  fetchMyBookings: vi.fn(),
  cancelBooking: vi.fn(),
}));

function renderMyBookingsPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <MyBookingsPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("MyBookingsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders Cancel button only on confirmed bookings for events that have not started", async () => {
    bookingsApi.fetchMyBookings.mockResolvedValue([
      {
        id: 101,
        event: 1,
        tickets: 2,
        total_price: "100.00",
        booked_at: "2026-12-01T10:00:00Z",
        status: "confirmed",
        event_details: {
          id: 1,
          code: "EVT-UPCOMING",
          name: "Upcoming Confirmed Concert",
          venue: "City Hall",
          category: "concert",
          date_time: "2099-06-01T18:00:00Z",
          price: "50.00",
        },
      },
      {
        id: 102,
        event: 2,
        tickets: 1,
        total_price: "60.00",
        booked_at: "2026-12-01T09:00:00Z",
        status: "cancelled",
        event_details: {
          id: 2,
          code: "EVT-CANCELLED",
          name: "Already Cancelled Concert",
          venue: "Skyline Hall",
          category: "concert",
          date_time: "2099-06-10T18:00:00Z",
          price: "60.00",
        },
      },
      {
        id: 103,
        event: 3,
        tickets: 1,
        total_price: "40.00",
        booked_at: "2020-01-01T09:00:00Z",
        status: "confirmed",
        event_details: {
          id: 3,
          code: "EVT-STARTED",
          name: "Already Started Concert",
          venue: "Old Venue",
          category: "theatre",
          date_time: "2020-02-01T18:00:00Z",
          price: "40.00",
        },
      },
    ]);

    renderMyBookingsPage();

    const upcomingCard = (await screen.findByText("Upcoming Confirmed Concert")).closest(
      "article"
    );
    const cancelledCard = screen.getByText("Already Cancelled Concert").closest("article");
    const startedCard = screen.getByText("Already Started Concert").closest("article");

    expect(
      within(upcomingCard).getByRole("button", { name: /^cancel$/i })
    ).toBeInTheDocument();
    expect(
      within(cancelledCard).queryByRole("button", { name: /^cancel$/i })
    ).not.toBeInTheDocument();
    expect(
      within(startedCard).queryByRole("button", { name: /^cancel$/i })
    ).not.toBeInTheDocument();
  });
});
