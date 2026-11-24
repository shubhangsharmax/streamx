import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/AuthLayout";
import { AlertIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

export default function VerifyOtp() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyOtp } = useAuth();
  const toast = useToast();

  const purpose = searchParams.get("purpose") === "password_reset" ? "password_reset" : "verify_email";
  const email = searchParams.get("email") || "";
  const delivery = location.state?.delivery;
  const devOtpFromState = delivery?.devOtp;
  const justRegistered = Boolean(location.state?.justRegistered);

  const [otp, setOtp] = useState(devOtpFromState || "");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(delivery?.cooldownSeconds || 0);
  const [resending, setResending] = useState(false);
  const [devOtp, setDevOtp] = useState(devOtpFromState || "");
  const [deliveryInfo, setDeliveryInfo] = useState(delivery || null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const title = useMemo(
    () => (purpose === "password_reset" ? "Reset your password" : "Verify your email"),
    [purpose]
  );

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6 digit code from your email.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await verifyOtp({ email, otp, purpose });
      if (purpose === "password_reset") {
        const token = response.data?.resetToken;
        navigate(`/reset-password?token=${encodeURIComponent(token || "")}`, {
          state: { verified: true },
        });
        return;
      }
      toast.success("Email verified. Welcome to StreamX!");
      navigate("/", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Verification failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    setError("");
    setResending(true);
    try {
      const { data } = await api.post("/auth/send-otp", { email, purpose });
      const info = data.data?.emailDelivery || {};
      setCooldown(info.cooldownSeconds || 60);
      setDeliveryInfo(info);
      if (info.devOtp) setDevOtp(info.devOtp);
      toast.success(
        info.provider === "azure" && info.delivered
          ? "A new code is on its way."
          : "New code generated. Check the server console (development mode)."
      );
    } catch (err) {
      setError(getErrorMessage(err, "Could not resend the code"));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="ONE MORE STEP"
      title={title}
      subtitle={
        email
          ? `We sent a 6 digit code to ${email}. It expires in 10 minutes.`
          : "Enter the 6 digit code sent to your email."
      }
      footer={
        <p>
          Wrong email? <Link to="/login" className="text-link">Back to sign in</Link>
        </p>
      }
    >
      {justRegistered && deliveryInfo?.provider !== "azure" && (
        <div className="form-alert form-alert--info">
          <AlertIcon width={18} height={18} />
          <span>
            Email delivery is not configured in this environment. The code was written to the server
            console and <code>server/tmp/dev-emails.log</code>.
          </span>
        </div>
      )}

      {devOtp && (
        <div className="dev-otp">
          <span>Development code</span>
          <strong>{devOtp}</strong>
          <small>Shown only because EXPOSE_DEV_OTP / dev fallback is active.</small>
        </div>
      )}

      {error && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}

      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>Verification code</span>
          <input
            className="otp-input"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            value={otp}
            onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            autoFocus
            aria-label="Six digit verification code"
          />
        </label>

        <button type="submit" className="button button--primary button--block" disabled={submitting}>
          {submitting ? <Spinner size={18} label="Verifying" /> : "Verify code"}
        </button>
      </form>

      <div className="form__row form__row--center">
        <span className="form__hint">Didn't receive it?</span>
        <button
          type="button"
          className="text-link text-link--button"
          onClick={resend}
          disabled={cooldown > 0 || resending}
        >
          {resending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </div>

      <p className="auth-legal">
        Codes are single use and locked after five incorrect attempts. Delivery status:{" "}
        {deliveryInfo?.provider === "azure" && deliveryInfo?.delivered
          ? "Azure Communication Services"
          : "development console fallback"}
        .
      </p>
    </AuthLayout>
  );
}
