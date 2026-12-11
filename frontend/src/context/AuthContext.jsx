import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ACCESS_TOKEN_KEY,
  AUTH_USER_KEY,
  REFRESH_TOKEN_KEY,
  clearStoredAuth,
} from "../api/client";

const AuthContext = createContext(null);

function parseJwtPayload(token) {
  try {
    const [, payloadSegment] = token.split(".");
    if (!payloadSegment) return null;
    const base64 = payloadSegment.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(
      atob(base64)
        .split("")
        .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join("")
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function isTokenExpired(payload) {
  return typeof payload?.exp === "number" && payload.exp * 1000 <= Date.now();
}

function loadInitialUser() {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) {
    return null;
  }

  const payload = parseJwtPayload(token);
  if (isTokenExpired(payload)) {
    clearStoredAuth();
    return null;
  }

  const storedUser = localStorage.getItem(AUTH_USER_KEY);
  if (storedUser) {
    try {
      return JSON.parse(storedUser);
    } catch {
      // Fall back to JWT claims if stored user JSON is corrupted.
    }
  }

  return payload
    ? {
        id: payload.user_id ?? payload.sub ?? null,
        username: payload.username ?? "",
        is_staff: Boolean(payload.is_staff || payload.is_admin),
        is_scanner: Boolean(payload.is_scanner || payload.is_staff || payload.is_admin),
      }
    : null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadInitialUser);

  const logout = useCallback(() => {
    clearStoredAuth();
    setUser(null);
  }, []);

  const login = useCallback((authData) => {
    const { access, refresh, user: explicitUser } = authData || {};
    if (!access) {
      throw new Error("Missing access token in login payload.");
    }

    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    if (refresh) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
    }

    const payload = parseJwtPayload(access);
    const resolvedUser = explicitUser || {
      id: payload?.user_id ?? payload?.sub ?? null,
      username: payload?.username ?? "",
      is_staff: Boolean(payload?.is_staff || payload?.is_admin),
      is_scanner: Boolean(payload?.is_scanner || payload?.is_staff || payload?.is_admin),
    };

    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(resolvedUser));
    setUser(resolvedUser);
    return resolvedUser;
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    const handleStorageChange = (event) => {
      if (event.key === ACCESS_TOKEN_KEY || event.key === AUTH_USER_KEY) {
        setUser(loadInitialUser());
      }
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isAdmin: Boolean(user?.is_staff || user?.is_superuser || user?.is_admin),
      isScanner: Boolean(
        user?.is_scanner || user?.is_staff || user?.is_superuser || user?.is_admin
      ),
      login,
      logout,
    }),
    [user, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
