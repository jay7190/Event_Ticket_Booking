import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { extractApiError, registerRequest } from "../api/auth";
import AuthLayout, { AlertBanner, FormField } from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterForm(values) {
  const errors = {};
  const trimmedUsername = values.username.trim();
  const trimmedEmail = values.email.trim();

  if (!trimmedUsername) {
    errors.username = "Username is required.";
  } else if (trimmedUsername.length < 3) {
    errors.username = "Username must be at least 3 characters.";
  } else if (/\s/.test(trimmedUsername)) {
    errors.username = "Username cannot contain spaces.";
  }

  if (!trimmedEmail) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = "Enter a valid email address.";
  }

  if (!values.password) {
    errors.password = "Password is required.";
  } else if (values.password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  } else if (/^\d+$/.test(values.password)) {
    errors.password = "Password cannot be entirely numeric.";
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your password.";
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export default function RegisterPage() {
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [values, setValues] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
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
    const errors = validateRegisterForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setServerError("");

    try {
      await registerRequest({
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      toast.success("Account created! You can now sign in.");
      navigate("/login", {
        replace: true,
        state: {
          registeredMessage: "Account created successfully! Please sign in.",
        },
      });
    } catch (error) {
      const message = extractApiError(
        error,
        "Unable to create account. Please check your details."
      );
      setServerError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join StagePass to book upcoming concerts, sports, conferences, and theatre."
      footerText="Already have an account?"
      footerLinkLabel="Sign in"
      footerLinkTo="/login"
    >
      <AlertBanner variant="error" message={serverError} />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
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
          id="email"
          label="Email"
          type="email"
          value={values.email}
          onChange={handleChange("email")}
          placeholder="alice@example.com"
          autoComplete="email"
          disabled={isSubmitting}
          error={fieldErrors.email}
        />

        <FormField
          id="password"
          label="Password"
          type={showPassword ? "text" : "password"}
          value={values.password}
          onChange={handleChange("password")}
          placeholder="At least 8 characters"
          autoComplete="new-password"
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

        <FormField
          id="confirmPassword"
          label="Confirm password"
          type={showPassword ? "text" : "password"}
          value={values.confirmPassword}
          onChange={handleChange("confirmPassword")}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          disabled={isSubmitting}
          error={fieldErrors.confirmPassword}
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-2 w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
        >
          {isSubmitting && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
          {isSubmitting ? "Creating account..." : "Create account"}
        </button>
      </form>
    </AuthLayout>
  );
}
