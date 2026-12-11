import apiClient from "./client";

export async function fetchUpcomingEvents() {
  const { data } = await apiClient.get("/events");
  return data;
}

export async function searchEvents(filters) {
  const params = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== "" && value !== null && value !== undefined)
  );
  const { data } = await apiClient.get("/events/search", { params });
  return data;
}

export async function createEvent(payload) {
  const { data } = await apiClient.post("/events", payload);
  return data;
}

export async function updateEvent(eventId, payload) {
  const { data } = await apiClient.put(`/events/${eventId}`, payload);
  return data;
}

export async function deleteEvent(eventId) {
  await apiClient.delete(`/events/${eventId}`);
}

export async function addEventSeats(eventId, seats, passId = null) {
  const payload = passId ? { seats, pass_id: passId } : { seats };
  const { data } = await apiClient.post(`/events/${eventId}/add-seats`, payload);
  return data;
}

export async function fetchEventDetail(eventId) {
  const { data } = await apiClient.get(`/events/${eventId}`);
  return data;
}

export async function fetchAdminSummary() {
  const { data } = await apiClient.get("/events/summary");
  return data;
}
