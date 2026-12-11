import apiClient from "./client";

export async function bookTickets(eventId, tickets, mobileNumber, passId = null) {
  const payload = {
    tickets,
    mobile_number: mobileNumber,
  };
  if (passId) {
    payload.pass_id = passId;
  }
  const { data } = await apiClient.post(`/events/${eventId}/book`, payload);
  return data;
}

export async function fetchMyBookings() {
  const { data } = await apiClient.get("/bookings/me");
  return data;
}

export async function fetchAllBookings(filters = {}) {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== "" && value !== null && value !== undefined)
  );
  const { data } = await apiClient.get("/bookings", { params });
  return data;
}

export async function cancelBooking(bookingId) {
  const { data } = await apiClient.post(`/bookings/${bookingId}/cancel`);
  return data;
}
