import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useProfiles } from "../context/ProfileContext";
import { useToast } from "../context/ToastContext";
import { PageLoader } from "../components/Loader";
import { fieldErrors, getErrorMessage } from "../lib/api";
import api from "../lib/api";
import {
  AlertIcon,
  ClockIcon,
  HeartIcon,
  MoonIcon,
  ShieldIcon,
  SunIcon,
  SystemThemeIcon,
  UserIcon,
} from "../components/Icons";
import { Spinner } from "../components/Loader";
import ProfileAvatar from "../components/ProfileAvatar";
import { useTheme } from "../context/ThemeContext";

export default function Profile() {
  const { user, refreshProfile, updateProfile, isAdmin } = useAuth();
  const { profiles, activeProfile, loading: profilesLoading } = useProfiles();
  const { mode, resolved, setMode } = useTheme();
  const toast = useToast();
  const { hash } = useLocation();
  const [form, setForm] = useState({ name: "", profileImage: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});
  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    refreshProfile()
      .then((data) => {
        if (active) {
          setForm({ name: data.user.name, profileImage: data.user.profileImage || "" });
        }
      })
      .catch((err) => active && setError(getErrorMessage(err, "Could not load your profile")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Active sessions give the account owner a way to spot devices they do not
  // recognise and to sign them out.
  useEffect(() => {
    let active = true;
    api
      .get("/auth/sessions")
      .then((response) => {
        if (active) setSessions(response.data.data || []);
      })
      .catch(() => {
        if (active) setSessions([]);
      })
      .finally(() => {
        if (active) setSessionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const revokeOthers = async () => {
    try {
      const { data } = await api.post("/auth/sessions/revoke-others");
      toast.success(
        data.data?.revoked ? `${data.data.revoked} other session(s) signed out` : "No other sessions were active"
      );
      const refreshed = await api.get("/auth/sessions");
      setSessions(refreshed.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not sign out the other sessions"));
    }
  };

  // Deep links such as /profile#appearance (used by the nav menu) should
  // land on the relevant panel once the profile has rendered.
  useEffect(() => {
    if (loading || !hash) return;
    const node = document.querySelector(hash);
    if (node) node.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [loading, hash]);

  if (loading) return <PageLoader label="Loading your profile…" />;

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setErrors({});
    try {
      await updateProfile({ name: form.name.trim(), profileImage: form.profileImage.trim() });
      toast.success("Profile updated");
    } catch (err) {
      setError(getErrorMessage(err, "Could not update your profile"));
      setErrors(fieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page page--profile container">
      <header className="page-head">
        <div>
          <p className="eyebrow">YOUR ACCOUNT</p>
          <h1>Profile</h1>
          <p className="page-head__subtitle">Manage how you appear across StreamX.</p>
        </div>
      </header>

      <div className="profile-layout">
        <aside className="profile-card">
          <span className="avatar avatar--xl">
            {form.profileImage ? <img src={form.profileImage} alt="" /> : (user?.name || "S").slice(0, 1).toUpperCase()}
          </span>
          <h2>{user?.name}</h2>
          <p>{user?.email}</p>
          <div className="profile-card__badges">
            <span className="badge badge--outline">{isAdmin ? "Administrator" : "Viewer"}</span>
            <span className={`badge ${user?.isEmailVerified ? "badge--success" : "badge--warn"}`}>
              {user?.isEmailVerified ? "Email verified" : "Email unverified"}
            </span>
          </div>

          <div className="profile-card__links">
            <Link to="/my-list">
              <HeartIcon width={17} height={17} /> My List
            </Link>
            <Link to="/history">
              <ClockIcon width={17} height={17} /> Watch history
            </Link>
            {isAdmin && (
              <Link to="/admin">
                <ShieldIcon width={17} height={17} /> Admin dashboard
              </Link>
            )}
          </div>
        </aside>

        <section className="profile-main">
          <div className="panel">
            <div className="panel__head">
              <h2>Account details</h2>
              <p>Names and avatars are visible only to you.</p>
            </div>

            {error && (
              <div className="form-alert" role="alert">
                <AlertIcon width={18} height={18} />
                <span>{error}</span>
              </div>
            )}

            <form className="form" onSubmit={submit}>
              <label className="field">
                <span>Display name</span>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name && <small className="field__error">{errors.name}</small>}
              </label>

              <label className="field">
                <span>Profile image URL (optional)</span>
                <input
                  type="url"
                  placeholder="https://…"
                  value={form.profileImage}
                  onChange={(event) => setForm((current) => ({ ...current, profileImage: event.target.value }))}
                  aria-invalid={Boolean(errors.profileImage)}
                />
                {errors.profileImage && <small className="field__error">{errors.profileImage}</small>}
              </label>

              <label className="field">
                <span>Email address</span>
                <input value={user?.email || ""} disabled readOnly />
                <small className="field__hint">Contact support to change your email address.</small>
              </label>

              <button type="submit" className="button button--primary" disabled={saving}>
                {saving ? <Spinner size={17} label="Saving" /> : "Save changes"}
              </button>
            </form>
          </div>

          <div className="panel" id="profiles">
            <div className="panel__head panel__head--row">
              <div>
                <h2>Viewer profile</h2>
                <p>The profile that shapes the catalogue and the parental controls.</p>
              </div>
              <Link to="/profiles" className="button button--ghost button--sm">
                Manage
              </Link>
            </div>

            {profilesLoading ? (
              <p className="field__hint">Loading profiles…</p>
            ) : (
              <div className="active-profile">
                <ProfileAvatar profile={activeProfile} size="md" />
                <div>
                  <strong>{activeProfile?.name || "Primary"}</strong>
                  <span>
                    {activeProfile?.isKids ? "Kids · " : ""}
                    {activeProfile?.maturityLimit === "all"
                      ? "All content"
                      : `Up to ${activeProfile?.maturityLimit}`}
                    {activeProfile?.hasPin ? " · PIN protected" : ""}
                  </span>
                </div>
              </div>
            )}

            <p className="field__hint">
              {profiles.length > 1
                ? `You have ${profiles.length} profiles. Switch between them from the account menu.`
                : "Add a profile for family members or a kids profile with its own limits."}
            </p>
          </div>

          <div className="panel" id="appearance">
            <div className="panel__head">
              <h2>Appearance</h2>
              <p>Choose how StreamX looks. Your choice is saved on this device.</p>
            </div>

            <fieldset className="theme-picker">
              <legend className="sr-only">Colour theme</legend>
              {[
                {
                  value: "night",
                  label: "Night",
                  description: "Midnight navy theatre mode",
                  icon: <MoonIcon width={20} height={20} />,
                },
                {
                  value: "day",
                  label: "Day",
                  description: "Bright, high-contrast reading mode",
                  icon: <SunIcon width={20} height={20} />,
                },
                {
                  value: "system",
                  label: "System",
                  description: "Follow your device setting",
                  icon: <SystemThemeIcon width={20} height={20} />,
                },
              ].map((option) => (
                <label
                  key={option.value}
                  className={`theme-option ${mode === option.value ? "is-active" : ""}`}
                >
                  <input
                    type="radio"
                    name="theme-mode"
                    value={option.value}
                    checked={mode === option.value}
                    onChange={() => setMode(option.value)}
                  />
                  <span className="theme-option__icon">{option.icon}</span>
                  <span className="theme-option__copy">
                    <strong>{option.label}</strong>
                    <small>{option.description}</small>
                  </span>
                  <span className="theme-option__check" aria-hidden="true" />
                </label>
              ))}
            </fieldset>

            <p className="field__hint">
              Currently showing the <strong>{resolved === "day" ? "Day" : "Night"}</strong> theme
              {mode === "system" ? " (from your device setting)" : ""}.
            </p>
          </div>

          <div className="panel">
            <div className="panel__head">
              <h2>Security</h2>
              <p>Session and verification status.</p>
            </div>
            <ul className="security-list">
              <li>
                <UserIcon width={18} height={18} />
                <div>
                  <strong>Email verification</strong>
                  <span>{user?.isEmailVerified ? "Verified" : "Not verified"}</span>
                </div>
              </li>
              <li>
                <ShieldIcon width={18} height={18} />
                <div>
                  <strong>Role</strong>
                  <span>{isAdmin ? "Administrator access" : "Standard viewer"}</span>
                </div>
              </li>
              <li>
                <ClockIcon width={18} height={18} />
                <div>
                  <strong>Member since</strong>
                  <span>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}</span>
                </div>
              </li>
            </ul>
            <Link to="/forgot-password" className="text-link">
              Change password via email reset
            </Link>
          </div>

          <div className="panel" id="sessions">
            <div className="panel__head panel__head--row">
              <div>
                <h2>Active sessions</h2>
                <p>Devices that are signed in to this account.</p>
              </div>
              {sessions.length > 1 && (
                <button type="button" className="button button--ghost button--sm" onClick={revokeOthers}>
                  Sign out other devices
                </button>
              )}
            </div>

            {sessionsLoading ? (
              <p className="field__hint">Loading sessions…</p>
            ) : sessions.length === 0 ? (
              <p className="field__hint">No other device is signed in.</p>
            ) : (
              <ul className="session-list">
                {sessions.map((session) => (
                  <li key={session.id} className={session.current ? "is-current" : ""}>
                    <div>
                      <strong>{session.current ? "This device" : "Signed-in device"}</strong>
                      <span>{session.userAgent}</span>
                    </div>
                    <small>
                      {session.createdAt ? new Date(session.createdAt).toLocaleDateString() : "—"}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
