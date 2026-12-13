import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as bookingsApi from "../api/bookings";
import * as eventsApi from "../api/events";
import { ToastProvider } from "../context/ToastContext";
import EventsPage from "./EventsPage";

vi.mock("../api/events", () => ({
  fetchUpcomingEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

vi.mock("../api/bookings", () => ({
  bookTickets: vi.fn(),
}));

function renderEventsPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <EventsPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

describe("EventsPage & BookTicketsModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("disables the Book button when an event is sold out or has already started", async () => {
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 1,
        code: "EVT-OPEN",
        name: "Open Jazz Night",
        venue: "Blue Hall",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "50.00",
        seats_available: 3,
      },
      {
        id: 2,
        code: "EVT-SOLD",
        name: "Sold Out Festival",
        venue: "Pulse Arena",
        category: "concert",
        date_time: "2099-06-05T18:00:00Z",
        price: "75.00",
        seats_available: 0,
      },
      {
        id: 3,
        code: "EVT-PAST",
        name: "Already Started Show",
        venue: "Old Theatre",
        category: "theatre",
        date_time: "2020-01-01T18:00:00Z",
        price: "40.00",
        seats_available: 10,
      },
    ]);

    renderEventsPage();

    const grid = await screen.findByTestId("events-grid");
    const openCard = within(grid).getByText("Open Jazz Night").closest("article");
    const soldCard = within(grid).getByText("Sold Out Festival").closest("article");
    const pastCard = within(grid).getByText("Already Started Show").closest("article");

    const openBookBtn = within(openCard).getByRole("button", { name: /^book$/i });
    const soldOutBtn = within(soldCard).getByRole("button", { name: /sold out/i });
    const startedBtn = within(pastCard).getByRole("button", { name: /event started/i });

    expect(openBookBtn).toBeEnabled();
    expect(soldOutBtn).toBeDisabled();
    expect(startedBtn).toBeDisabled();
  });

  it.each(["0", "-1", "1.5", "4"])(
    "rejects invalid ticket count %s outside 1 to seats available",
    async (badQuantity) => {
      const user = userEvent.setup();
      eventsApi.fetchUpcomingEvents.mockResolvedValue([
        {
          id: 1,
          code: "EVT-OPEN",
          name: "Open Jazz Night",
          venue: "Blue Hall",
          category: "concert",
          date_time: "2099-06-01T18:00:00Z",
          price: "50.00",
          seats_available: 3,
        },
      ]);

      renderEventsPage();

      const grid = await screen.findByTestId("events-grid");
      const bookBtn = within(grid).getByRole("button", { name: /^book$/i });
      await user.click(bookBtn);

      const dialog = screen.getByRole("dialog");
      const qtyInput = within(dialog).getByLabelText(/number of tickets/i);
      const confirmBtn = within(dialog).getByRole("button", { name: /confirm booking/i });

      await user.clear(qtyInput);
      await user.type(qtyInput, badQuantity);

      expect(confirmBtn).toBeDisabled();

      const form = qtyInput.closest("form");
      fireEvent.submit(form);

      expect(
        await within(dialog).findByText(/choose a whole number between 1 and 3/i)
      ).toBeInTheDocument();
      expect(bookingsApi.bookTickets).not.toHaveBeenCalled();
    }
  );

  it("rejects missing or invalid mobile number when booking", async () => {
    const user = userEvent.setup();
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 1,
        code: "EVT-OPEN",
        name: "Open Jazz Night",
        venue: "Blue Hall",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "50.00",
        seats_available: 3,
      },
    ]);

    renderEventsPage();

    const grid = await screen.findByTestId("events-grid");
    await user.click(within(grid).getByRole("button", { name: /^book$/i }));

    const dialog = screen.getByRole("dialog");
    const mobileInput = within(dialog).getByLabelText(/mobile number/i);
    const confirmBtn = within(dialog).getByRole("button", { name: /confirm booking/i });

    await user.click(confirmBtn);
    expect(
      await within(dialog).findByText(/enter a valid mobile number/i)
    ).toBeInTheDocument();

    await user.type(mobileInput, "123");
    await user.click(confirmBtn);
    expect(
      await within(dialog).findByText(/enter a valid mobile number/i)
    ).toBeInTheDocument();
    expect(bookingsApi.bookTickets).not.toHaveBeenCalled();
  });

  it("submits booking when ticket count and mobile number are valid", async () => {
    const user = userEvent.setup();
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 1,
        code: "EVT-OPEN",
        name: "Open Jazz Night",
        venue: "Blue Hall",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "50.00",
        seats_available: 3,
      },
    ]);
    bookingsApi.bookTickets.mockResolvedValue({
      id: 99,
      tickets: 2,
      mobile_number: "+919876543210",
      total_price: "100.00",
      status: "confirmed",
    });

    renderEventsPage();

    const grid = await screen.findByTestId("events-grid");
    await user.click(within(grid).getByRole("button", { name: /^book$/i }));

    const dialog = screen.getByRole("dialog");
    const qtyInput = within(dialog).getByLabelText(/number of tickets/i);
    const mobileInput = within(dialog).getByLabelText(/mobile number/i);
    const confirmBtn = within(dialog).getByRole("button", { name: /confirm booking/i });

    await user.clear(qtyInput);
    await user.type(qtyInput, "2");
    await user.type(mobileInput, "+91 98765-43210");

    expect(confirmBtn).toBeEnabled();
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(bookingsApi.bookTickets).toHaveBeenCalledWith(1, 2, "+919876543210");
    });
  });

  it("highlights upcoming events in the right-to-left hero with event posters", async () => {
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 1,
        code: "EVT-JAZZ",
        name: "Open Jazz Night",
        poster_url: "https://cdn.example.com/jazz.jpg",
        venue: "Blue Hall",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "50.00",
        seats_available: 12,
      },
      {
        id: 2,
        code: "EVT-SUMMIT",
        name: "Tech Summit",
        poster_url: "",
        venue: "Expo Center",
        category: "conference",
        date_time: "2099-06-05T10:00:00Z",
        price: "120.00",
        seats_available: 40,
      },
      {
        id: 3,
        code: "EVT-PAST",
        name: "Past Encore Show",
        poster_url: "",
        venue: "Old Hall",
        category: "theatre",
        date_time: "2020-01-01T18:00:00Z",
        price: "30.00",
        seats_available: 5,
      },
    ]);

    renderEventsPage();

    const hero = await screen.findByRole("region", { name: /featured upcoming events/i });
    const track = within(hero).getByTestId("hero-marquee-track");

    expect(track).toHaveClass("animate-marquee-rtl");
    expect(within(hero).getAllByText("Open Jazz Night").length).toBeGreaterThan(0);
    expect(within(hero).getAllByText("Tech Summit").length).toBeGreaterThan(0);
    expect(within(hero).queryByText("Past Encore Show")).not.toBeInTheDocument();

    const grid = screen.getByTestId("events-grid");
    const customPoster = within(grid).getByAltText("Open Jazz Night poster");
    const defaultPoster = within(grid).getByAltText("Tech Summit poster");
    expect(customPoster).toHaveAttribute("src", "https://cdn.example.com/jazz.jpg");
    expect(defaultPoster).toHaveAttribute("src", "/posters/conference.jpg");
    expect(within(grid).getByText("₹50.00")).toBeInTheDocument();
  });

  it("lets users select Gold, Platinum, Diamond, or Fan Pit pass tiers with seating locations", async () => {
    const user = userEvent.setup();
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 7,
        code: "EVT-PASS",
        name: "Arena Live",
        venue: "DY Patil Stadium",
        category: "concert",
        date_time: "2099-07-01T18:00:00Z",
        price: "999.00",
        seats_available: 15,
        passes: [
          { id: 11, name: "Gold", seating_location: "Upper Gallery", price: "999.00", seats_available: 8 },
          { id: 12, name: "Platinum", seating_location: "Main Floor", price: "1999.00", seats_available: 4 },
          { id: 13, name: "Diamond", seating_location: "VIP Front Row", price: "3499.00", seats_available: 2 },
          { id: 14, name: "Fan Pit", seating_location: "Front Stage Standing", price: "4999.00", seats_available: 1 },
        ],
      },
    ]);
    bookingsApi.bookTickets.mockResolvedValue({
      id: 55,
      tickets: 2,
      pass_name: "Diamond",
      seating_location: "VIP Front Row",
      mobile_number: "+919876543210",
      total_price: "6998.00",
      status: "confirmed",
    });

    renderEventsPage();

    const grid = await screen.findByTestId("events-grid");
    await user.click(within(grid).getByRole("button", { name: /^book$/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Upper Gallery")).toBeInTheDocument();
    expect(within(dialog).getByText("Front Stage Standing")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /diamond/i }));

    const qtyInput = within(dialog).getByLabelText(/number of tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "2");
    expect(within(dialog).getByText("₹6,998.00")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/mobile number/i), "+919876543210");
    await user.click(within(dialog).getByRole("button", { name: /confirm booking/i }));

    await waitFor(() => {
      expect(bookingsApi.bookTickets).toHaveBeenCalledWith(7, 2, "+919876543210", 13);
    });
  });

  it("searches and filters events by name, venue, category, and price range", async () => {
    const user = userEvent.setup();
    eventsApi.fetchUpcomingEvents.mockResolvedValue([
      {
        id: 1,
        code: "EVT-JAZZ",
        name: "Midnight Jazz",
        venue: "Blue Hall",
        category: "concert",
        date_time: "2099-06-01T18:00:00Z",
        price: "500.00",
        seats_available: 20,
      },
    ]);
    eventsApi.searchEvents.mockResolvedValue([
      {
        id: 2,
        code: "EVT-CONF",
        name: "AI Summit",
        venue: "Tech Dome",
        category: "conference",
        date_time: "2099-08-01T10:00:00Z",
        price: "1500.00",
        seats_available: 40,
      },
    ]);

    renderEventsPage();
    const initialGrid = await screen.findByTestId("events-grid");
    expect(within(initialGrid).getByText("Midnight Jazz")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event name/i), "AI");
    await user.type(screen.getByLabelText(/venue/i), "Tech");
    await user.selectOptions(screen.getByLabelText(/^category$/i), "conference");
    await user.type(screen.getByLabelText(/min price/i), "1000");
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => {
      expect(eventsApi.searchEvents).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "AI",
          venue: "Tech",
          category: "conference",
          min_price: "1000",
        })
      );
    });
    const updatedGrid = await screen.findByTestId("events-grid");
    expect(within(updatedGrid).getByText("AI Summit")).toBeInTheDocument();
  });
});
