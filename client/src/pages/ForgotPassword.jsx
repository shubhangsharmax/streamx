import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import AuthLayout from "../components/AuthLayout";
import { AlertIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`, {
        state: { requested: true },
      });
    } catch (err) {
      setError(getErrorMessage(err, "Could not start the reset"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="ACCOUNT RECOVERY"
      title="Forgot your password?"
      subtitle="We'll email a 6 digit reset code if an account exists for that address."
      footer={
        <p>
          Remembered it? <Link to="/login" className="text-link">Back to sign in</Link>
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
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            placeholder="you@example.com"
            autoFocus
          />
        </label>

        <button type="submit" className="button button--primary button--block" disabled={submitting}>
          {submitting ? <Spinner size={18} label="Sending" /> : "Send reset code"}
        </button>
      </form>

      <p className="auth-legal">
        For privacy we return the same response whether or not the address is registered. In local
        development the code appears in the server console.
      </p>
    </AuthLayout>
  );
}
