import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { fieldErrors, getErrorMessage } from "../lib/api";
import AuthLayout from "../components/AuthLayout";
import { AlertIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";

  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [unverified, setUnverified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setErrors({});
    setUnverified(false);

    if (!form.email.trim()) return setErrors({ email: "Email is required" });
    if (!form.password) return setErrors({ password: "Password is required" });

    setSubmitting(true);
    try {
      await login(form.email.trim(), form.password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const code = err.response?.data?.code;
      if (code === "EMAIL_NOT_VERIFIED") {
        setUnverified(true);
        setError(getErrorMessage(err));
      } else {
        setError(getErrorMessage(err, "Unable to sign in"));
      }
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="Sign in to StreamX"
      subtitle="Your watchlist, your progress and your next favourite story."
      footer={
        <p>
          New to StreamX? <Link to="/register" className="text-link">Create a free account</Link>
        </p>
      }
    >
      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <div>
            <span>{error}</span>
            {unverified && (
              <>
                {" "}
                <Link
                  to={`/verify-otp?email=${encodeURIComponent(form.email.trim())}`}
                  className="text-link"
                >
                  Verify now
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && <small className="field__error">{errors.email}</small>}
        </label>

        <label className="field">
          <span>Password</span>
          <div className="field__password">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              placeholder="Your password"
              aria-invalid={Boolean(errors.password)}
            />
            <button type="button" className="field__reveal" onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          {errors.password && <small className="field__error">{errors.password}</small>}
        </label>

        <div className="form__row">
          <span className="form__hint">Sessions are secured with short-lived tokens.</span>
          <Link to="/forgot-password" className="text-link">Forgot password?</Link>
        </div>

        <button type="submit" className="button button--primary button--block" disabled={submitting}>
          {submitting ? <Spinner size={18} label="Signing in" /> : "Sign in"}
        </button>
      </form>

      <div className="demo-hint">
        <strong>Local demo account</strong>
        <span>demo@streamx.dev · Demo@2026 (after running <code>npm run seed</code>)</span>
      </div>
    </AuthLayout>
  );
}
