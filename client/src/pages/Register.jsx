import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { fieldErrors, getErrorMessage } from "../lib/api";
import AuthLayout from "../components/AuthLayout";
import { AlertIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

const STRENGTH_LABELS = ["Very weak", "Weak", "Fair", "Strong", "Very strong", "Excellent"];

function scorePassword(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => scorePassword(form.password), [form.password]);

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = "Enter your name (at least 2 characters)";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = "Enter a valid email address";
    if (form.password.length < 8) next.password = "Use at least 8 characters";
    else if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      next.password = "Include at least one letter and one number";
    }
    if (form.password !== form.confirm) next.confirm = "Passwords do not match";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      const response = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate(`/verify-otp?email=${encodeURIComponent(form.email.trim())}`, {
        state: { delivery: response.data?.emailDelivery, justRegistered: true },
      });
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="JOIN STREAMX"
      title="Create your account"
      subtitle="Free to join. Verify your email and start streaming in minutes."
      footer={
        <p>
          Already have an account? <Link to="/login" className="text-link">Sign in</Link>
        </p>
      }
    >
      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}

      <form className="form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Full name</span>
          <input
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            autoComplete="name"
            placeholder="Your name"
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name && <small className="field__error">{errors.name}</small>}
        </label>

        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={Boolean(errors.email)}
          />
          {errors.email && <small className="field__error">{errors.email}</small>}
        </label>

        <div className="form__grid">
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              aria-invalid={Boolean(errors.password)}
            />
            {errors.password && <small className="field__error">{errors.password}</small>}
          </label>

          <label className="field">
            <span>Confirm password</span>
            <input
              type="password"
              value={form.confirm}
              onChange={(event) => setForm((current) => ({ ...current, confirm: event.target.value }))}
              autoComplete="new-password"
              placeholder="Repeat password"
              aria-invalid={Boolean(errors.confirm)}
            />
            {errors.confirm && <small className="field__error">{errors.confirm}</small>}
          </label>
        </div>

        <ul className="password-hints">
          <li className={form.password.length >= 8 ? "is-met" : ""}>At least 8 characters</li>
          <li className={/[A-Za-z]/.test(form.password) && /[0-9]/.test(form.password) ? "is-met" : ""}>
            A letter and a number
          </li>
        </ul>

        {form.password && (
          <div className="password-strength" aria-live="polite">
            <div className="password-strength__track">
              <span
                className="password-strength__fill"
                data-level={strength}
                style={{ width: `${(strength / 5) * 100}%` }}
              />
            </div>
            <small>Password strength: {STRENGTH_LABELS[strength]}</small>
          </div>
        )}

        <button type="submit" className="button button--primary button--block" disabled={submitting}>
          {submitting ? <Spinner size={18} label="Creating account" /> : "Create account"}
        </button>
      </form>

      <p className="auth-legal">
        By joining you agree to stream responsibly. We store only the account details needed to run
        your profile, watchlist and playback progress.
      </p>
    </AuthLayout>
  );
}
