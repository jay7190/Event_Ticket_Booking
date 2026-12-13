import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as authApi from "../api/auth";
import { ToastProvider } from "../context/ToastContext";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

const mockLoginFn = vi.fn();

vi.mock("../api/auth", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    loginRequest: vi.fn(),
    registerRequest: vi.fn(),
  };
});

vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({
    isAuthenticated: false,
    isAdmin: false,
    isScanner: false,
    login: mockLoginFn,
  }),
}));

describe("LoginPage & RegisterPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates login inputs, shows server errors, and signs in on valid credentials", async () => {
    const user = userEvent.setup();
    authApi.loginRequest
      .mockRejectedValueOnce({
        response: { status: 401, data: { error: "Invalid username or password." } },
      })
      .mockResolvedValueOnce({ access: "jwt.access.token", refresh: "jwt.refresh.token" });

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Events Home</div>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );

    // Empty submit triggers inline validation errors
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(screen.getByText(/username is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();

    // Failed login displays inline server error
    await user.type(screen.getByLabelText(/username/i), "alice");
    await user.type(screen.getByLabelText(/^password$/i), "WrongPass123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    const alerts = await screen.findAllByRole("alert");
    expect(alerts[0]).toHaveTextContent(/invalid username or password/i);

    // Valid login succeeds and redirects
    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123!");
    mockLoginFn.mockReturnValue({ username: "alice", is_staff: false, is_scanner: false });
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(authApi.loginRequest).toHaveBeenLastCalledWith({
        username: "alice",
        password: "StrongPass123!",
      });
    });
    expect(await screen.findByText("Events Home")).toBeInTheDocument();
  });

  it("validates registration fields and registers a new user account", async () => {
    const user = userEvent.setup();
    authApi.registerRequest.mockResolvedValueOnce({
      id: 10,
      username: "newuser",
      email: "newuser@example.com",
    });

    render(
      <MemoryRouter initialEntries={["/register"]}>
        <ToastProvider>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<div>Login Screen</div>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/username/i), "ab");
    await user.type(screen.getByLabelText(/^email$/i), "bad-email");
    await user.type(screen.getByLabelText(/^password$/i), "short");
    await user.type(screen.getByLabelText(/confirm password/i), "mismatch");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/username/i));
    await user.type(screen.getByLabelText(/username/i), "newuser");
    await user.clear(screen.getByLabelText(/^email$/i));
    await user.type(screen.getByLabelText(/^email$/i), "newuser@example.com");
    await user.clear(screen.getByLabelText(/^password$/i));
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass123!");
    await user.clear(screen.getByLabelText(/confirm password/i));
    await user.type(screen.getByLabelText(/confirm password/i), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(authApi.registerRequest).toHaveBeenCalledWith({
        username: "newuser",
        email: "newuser@example.com",
        password: "StrongPass123!",
      });
    });
    expect(await screen.findByText("Login Screen")).toBeInTheDocument();
  });
});
