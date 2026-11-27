import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProfiles } from "../context/ProfileContext";
import { useToast } from "../context/ToastContext";
import ProfileAvatar from "./ProfileAvatar";
import { AlertIcon, CheckIcon, ShieldIcon } from "./Icons";
import { getErrorMessage } from "../lib/api";

/**
 * "Who is watching?" sheet.
 *
 * Switching to a profile protected by a PIN asks for the PIN first; the
 * verification happens on the server, so an incorrect PIN never unlocks the
 * profile.
 */
export default function ProfileSwitcher({ onClose }) {
  const { profiles, activeProfile, selectProfile, verifyPin } = useProfiles();
  const toast = useToast();
  const [pinFor, setPinFor] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Focus the PIN input when the form appears
  useEffect(() => {
    if (pinFor && formRef.current) {
      const input = formRef.current.querySelector("input");
      if (input) input.focus();
    }
  }, [pinFor]);

  const choose = async (profile) => {
    if (!profile.hasPin) {
      selectProfile(profile.id);
      toast.success(`Watching as ${profile.name}`);
      onClose();
      return;
    }
    setPinFor(profile.id);
    setPin("");
    setError("");
  };

  const unlock = async (event) => {
    event.preventDefault();
    event.stopPropagation(); // Prevent modal backdrop click
    setBusy(true);
    setError("");
    try {
      await verifyPin(pinFor, pin);
      selectProfile(pinFor);
      const profile = profiles.find((item) => item.id === pinFor);
      toast.success(`Watching as ${profile?.name || "profile"}`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, "That PIN is not correct"));
    } finally {
      setBusy(false);
    }
  };

  const handlePinChange = (event) => {
    const value = event.target.value.replace(/\D/g, "");
    setPin(value);
    // Clear error when user types
    if (error) setError("");
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={formRef}
        className="modal modal--profiles"
        role="dialog"
        aria-modal="true"
        aria-label="Choose a profile"
        onClick={(event) => event.stopPropagation()}
      >
        <h3>Who is watching?</h3>
        <p className="modal__lead">Each profile has its own limits and preferences.</p>

        <ul className="switch-list">
          {profiles.map((profile) => {
            const isActive = activeProfile?.id === profile.id;
            return (
              <li key={profile.id}>
                <button
                  type="button"
                  className={`switch-list__item ${isActive ? "is-active" : ""}`}
                  onClick={() => choose(profile)}
                >
                  <ProfileAvatar profile={profile} size="md" />
                  <span className="switch-list__copy">
                    <strong>{profile.name}</strong>
                    <small>
                      {profile.isKids ? "Kids · " : ""}
                      {profile.maturityLimit === "all" ? "All content" : `Up to ${profile.maturityLimit}`}
                    </small>
                  </span>
                  {profile.hasPin && <ShieldIcon width={16} height={16} className="switch-list__pin" />}
                  {isActive && <CheckIcon width={16} height={16} className="switch-list__check" />}
                </button>
              </li>
            );
          })}
        </ul>

        {pinFor && (
          <form className="form switch-pin" onSubmit={unlock} ref={formRef}>
            {error && (
              <div className="form-alert" role="alert">
                <AlertIcon width={18} height={18} />
                <span>{error}</span>
              </div>
            )}
            <label className="field">
              <span>Enter the profile PIN</span>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={12}
                value={pin}
                onChange={handlePinChange}
                placeholder="4–12 digits"
                disabled={busy}
              />
            </label>
            <div className="button-row">
              <button type="submit" className="button button--primary" disabled={busy || pin.length < 4}>
                {busy ? "Checking…" : "Unlock"}
              </button>
              <button type="button" className="button button--glass" onClick={() => setPinFor(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}

        <Link to="/profiles" className="button button--glass button--block" onClick={onClose}>
          Manage profiles
        </Link>
      </div>
    </div>
  );
}
