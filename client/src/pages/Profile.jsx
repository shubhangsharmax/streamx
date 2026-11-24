import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { PageLoader } from "../components/Loader";
import { fieldErrors, getErrorMessage } from "../lib/api";
import { AlertIcon, ClockIcon, HeartIcon, ShieldIcon, UserIcon } from "../components/Icons";
import { Spinner } from "../components/Loader";

export default function Profile() {
  const { user, refreshProfile, updateProfile, isAdmin } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ name: "", profileImage: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});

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
        </section>
      </div>
    </div>
  );
}
