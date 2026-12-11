import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { extractApiError, loginRequest } from "../api/auth";
import AuthLayout, { AlertBanner, FormField } from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

function validateLoginForm(values) {
  const errors = {};
  if (!values.username.trim()) {
    errors.username = "Username is required.";
  }
  if (!values.password) {
    errors.password = "Password is required.";
  }
  return errors;
}

export default function LoginPage() {
  const { isAuthenticated, isAdmin, isScanner, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ username: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const successBanner = location.state?.registeredMessage || "";
  const fromPath = location.state?.from?.pathname;

  if (isAuthenticated) {
    const defaultRoute = isAdmin ? "/admin" : isScanner ? "/scanner" : "/";
    return <Navigate to={fromPath || defaultRoute} replace />;
  }

  function handleChange(field) {
    return (event) => {
      const nextValue = event.target.value;
      setValues((prev) => ({ ...prev, [field]: nextValue }));
      if (fieldErrors[field]) {
        setFieldErrors((prev) => ({ ...prev, [field]: "" }));
      }
      if (serverError) {
        setServerError("");
      }
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = validateLoginForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setServerError("");

    try {
      const data = await loginRequest({
        username: values.username.trim(),
        password: values.password,
      });
      const loggedInUser = login(data);
      const isAdminUser = Boolean(
        loggedInUser?.is_staff || loggedInUser?.is_superuser || loggedInUser?.is_admin
      );
      const isScannerUser = Boolean(loggedInUser?.is_scanner || isAdminUser);
      const defaultRoute = isAdminUser ? "/admin" : isScannerUser ? "/scanner" : "/";
      toast.success("Signed in successfully.");
      navigate(fromPath || defaultRoute, { replace: true });
    } catch (error) {
      const message = extractApiError(error, "Invalid username or password.");
      setServerError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in with your account to browse events and manage bookings."
      footerText="Don't have an account?"
      footerLinkLabel="Create one"
      footerLinkTo="/register"
    >
      <AlertBanner variant="success" message={successBanner} />
      <AlertBanner variant="error" message={serverError} />

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <FormField
          id="username"
          label="Username"
          value={values.username}
          onChange={handleChange("username")}
          placeholder="e.g. alice"
          autoComplete="username"
          disabled={isSubmitting}
          error={fieldErrors.username}
        />

        <FormField
          id="password"
          label="Password"
          type={showPassword ? "text" : "password"}
          value={values.password}
          onChange={handleChange("password")}
          placeholder="Enter your password"
          autoComplete="current-password"
          disabled={isSubmitting}
          error={fieldErrors.password}
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          }
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
        >
          {isSubmitting && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
          {isSubmitting ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </AuthLayout>
  );
}
