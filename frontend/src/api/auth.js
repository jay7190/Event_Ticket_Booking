import apiClient from "./client";

export async function loginRequest({ username, password }) {
  const { data } = await apiClient.post("/auth/login", { username, password });
  return data;
}

export async function registerRequest({ username, email, password }) {
  const { data } = await apiClient.post("/auth/register", { username, email, password });
  return data;
}

export async function fetchScannerAccounts() {
  const { data } = await apiClient.get("/auth/scanners");
  return data;
}

export async function createScannerAccount({ username, email, password }) {
  const { data } = await apiClient.post("/auth/scanners", { username, email, password });
  return data;
}

export function extractApiError(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (typeof data?.error === "string" && data.error.trim()) {
    return data.error;
  }
  if (typeof data?.detail === "string" && data.detail.trim()) {
    return data.detail;
  }
  if (!error?.response) {
    return "Unable to reach the server. Please check your connection.";
  }
  return fallback;
}
