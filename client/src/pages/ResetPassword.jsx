import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api, { fieldErrors, getErrorMessage } from "../lib/api";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/AuthLayout";
import { AlertIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const token = searchParams.get("token") || "";
  const [form, setForm] = useState({
    email: searchParams.get("email") || "",
    otp: "",
    password: "",
    confirm: "",
  });
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    const nextErrors = {};

    if (!token && !/^\d{6}$/.test(form.otp)) nextErrors.otp = "Enter the 6 digit reset code";
    if (form.password.length < 8) nextErrors.password = "Use at least 8 characters";
    else if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      nextErrors.password = "Include at least one letter and one number";
    }
    if (form.password !== form.confirm) nextErrors.confirm = "Passwords do not match";
    if (!token && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) nextErrors.email = "Enter your email";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await api.post("/auth/reset-password", {
        ...(token ? { resetToken: token } : { email: form.email.trim(), otp: form.otp }),
        password: form.password,
      });
      toast.success("Password updated. Sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Could not reset the password"));
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="NEW PASSWORD"
      title="Choose a new password"
      subtitle={
        token
          ? "Your code is verified. Set a new password to secure your account."
          : location.state?.requested
            ? "Enter the code from your email and choose a new password."
            : "Enter your reset code and choose a new password."
      }
      footer={
        <p>
          Need a code? <Link to="/forgot-password" className="text-link">Request another</Link>
        </p>
      }
    >
      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}

      <form className="form" onSubmit={submit}>
        {!token && (
          <>
            <label className="field">
              <span>Email address</span>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
              />
              {errors.email && <small className="field__error">{errors.email}</small>}
            </label>

            <label className="field">
              <span>Reset code</span>
              <input
                className="otp-input"
                inputMode="numeric"
                maxLength={6}
                value={form.otp}
                onChange={(event) =>
                  setForm((current) => ({ ...current, otp: event.target.value.replace(/\D/g, "").slice(0, 6) }))
                }
                placeholder="000000"
                aria-invalid={Boolean(errors.otp)}
              />
              {errors.otp && <small className="field__error">{errors.otp}</small>}
            </label>
          </>
        )}

        <label className="field">
          <span>New password</span>
          <input
            type="password"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
          />
          {errors.password && <small className="field__error">{errors.password}</small>}
        </label>

        <label className="field">
          <span>Confirm new password</span>
          <input
            type="password"
            value={form.confirm}
            onChange={(event) => setForm((current) => ({ ...current, confirm: event.target.value }))}
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirm)}
          />
          {errors.confirm && <small className="field__error">{errors.confirm}</small>}
        </label>

        <button type="submit" className="button button--primary button--block" disabled={submitting}>
          {submitting ? <Spinner size={18} label="Updating password" /> : "Update password"}
        </button>
      </form>

      <p className="auth-legal">
        All other sessions are signed out after a password reset. Reset codes expire after 10
        minutes.
      </p>
    </AuthLayout>
  );
}
