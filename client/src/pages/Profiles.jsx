import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useProfiles } from "../context/ProfileContext";
import { useToast } from "../context/ToastContext";
import { PageLoader } from "../components/Loader";
import ProfileAvatar from "../components/ProfileAvatar";
import { AlertIcon, CheckIcon, PlusIcon, ShieldIcon } from "../components/Icons";
import { getErrorMessage } from "../lib/api";

const AVATAR_COLORS = [
  "#22d3ee",
  "#38bdf8",
  "#818cf8",
  "#c084fc",
  "#f472b6",
  "#fb7185",
  "#fbbf24",
  "#34d399",
];

const MATURITY_LIMITS = [
  { value: "G", label: "G — all ages" },
  { value: "PG", label: "PG — mild themes" },
  { value: "PG-13", label: "PG-13 — teen themes" },
  { value: "TV-14", label: "TV-14 — mature themes" },
  { value: "R", label: "R — restricted" },
  { value: "TV-MA", label: "TV-MA — adults only" },
  { value: "all", label: "All — unrestricted" },
];

const QUALITY_OPTIONS = [
  { value: "auto", label: "Auto (adaptive)" },
  { value: "720p", label: "720p" },
  { value: "480p", label: "480p" },
  { value: "360p", label: "360p" },
];

const EMPTY_FORM = {
  name: "",
  avatarColor: AVATAR_COLORS[0],
  isKids: false,
  maturityLimit: "all",
  pin: "",
  preferredQuality: "auto",
  autoplayNext: true,
};

export default function Profiles() {
  const { profiles, activeProfile, loading, refreshProfiles, createProfile, updateProfile, deleteProfile } =
    useProfiles();
  const toast = useToast();

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [currentPin, setCurrentPin] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);

  useEffect(() => {
    refreshProfiles().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCreate = () => {
    setEditing({ id: null });
    setForm(EMPTY_FORM);
    setCurrentPin("");
    setError("");
  };

  const startEdit = (profile) => {
    setEditing(profile);
    setForm({
      name: profile.name,
      avatarColor: profile.avatarColor,
      isKids: Boolean(profile.isKids),
      maturityLimit: profile.maturityLimit || "all",
      pin: "",
      preferredQuality: profile.preferredQuality || "auto",
      autoplayNext: profile.autoplayNext !== false,
    });
    setCurrentPin("");
    setError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      name: form.name.trim(),
      avatarColor: form.avatarColor,
      isKids: form.isKids,
      maturityLimit: form.isKids && form.maturityLimit === "all" ? "PG" : form.maturityLimit,
      preferredQuality: form.preferredQuality,
      autoplayNext: form.autoplayNext,
    };
    if (form.pin.trim()) payload.pin = form.pin.trim();
    if (currentPin.trim()) payload.currentPin = currentPin.trim();

    try {
      if (editing?.id) {
        await updateProfile(editing.id, payload);
        toast.success("Profile updated");
      } else {
        await createProfile(payload);
        toast.success("Profile created");
      }
      setEditing(null);
      setForm(EMPTY_FORM);
      setCurrentPin("");
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the profile"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (profile) => {
    setSaving(true);
    setError("");
    try {
      await deleteProfile(profile.id, confirmDelete.hasPin ? { currentPin: currentPin.trim() } : {});
      toast.success(`${profile.name} was removed`);
      setConfirmDelete(null);
      setCurrentPin("");
      if (editing?.id === profile.id) setEditing(null);
    } catch (err) {
      setError(getErrorMessage(err, "Could not remove the profile"));
      setConfirmDelete(null);
    } finally {
      setSaving(false);
    }
  };

  if (loading && profiles.length === 0) return <PageLoader label="Loading profiles…" />;

  return (
    <div className="page container page--profiles">
      <header className="page-head">
        <div>
          <p className="eyebrow">WHO IS WATCHING</p>
          <h1>Viewer profiles</h1>
          <p className="page-head__subtitle">
            Each profile carries its own maturity limit, PIN and playback preferences. The
            active profile is remembered on this device.
          </p>
        </div>
        <button type="button" className="button button--primary" onClick={startCreate}>
          <PlusIcon width={17} height={17} /> Add profile
        </button>
      </header>

      {error && !editing && (
        <div className="form-alert" role="alert">
          <AlertIcon width={18} height={18} />
          <span>{error}</span>
        </div>
      )}

      <ul className="profile-grid">
        {profiles.map((profile) => {
          const isActive = activeProfile?.id === profile.id;
          return (
            <li key={profile.id} className={`profile-tile ${isActive ? "is-active" : ""}`}>
              <ProfileAvatar profile={profile} size="lg" />
              <div className="profile-tile__body">
                <h2>{profile.name}</h2>
                <div className="profile-tile__badges">
                  {profile.isKids && <span className="badge badge--info">Kids</span>}
                  <span className="badge badge--outline">
                    {profile.maturityLimit === "all" ? "All content" : `Up to ${profile.maturityLimit}`}
                  </span>
                  {profile.hasPin && (
                    <span className="badge badge--outline">
                      <ShieldIcon width={13} height={13} /> PIN
                    </span>
                  )}
                </div>
                {isActive && (
                  <p className="profile-tile__active">
                    <CheckIcon width={14} height={14} /> Active on this device
                  </p>
                )}
              </div>
              <div className="profile-tile__actions">
                <button type="button" className="button button--ghost button--sm" onClick={() => startEdit(profile)}>
                  Edit
                </button>
                {profiles.length > 1 && (
                  <button
                    type="button"
                    className="button button--ghost button--sm"
                    onClick={() => setConfirmDelete(profile)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          );
        })}

        {profiles.length < 5 && (
          <li className="profile-tile profile-tile--add">
            <button type="button" className="profile-tile__add-button" onClick={startCreate}>
              <PlusIcon width={22} height={22} />
              <span>Add another profile</span>
            </button>
          </li>
        )}
      </ul>

      {editing && (
        <div className="panel profile-editor">
          <div className="panel__head panel__head--row">
            <div>
              <h2>{editing.id ? `Edit ${editing.name}` : "New profile"}</h2>
              <p>Parental controls apply as soon as this profile becomes active.</p>
            </div>
            <button type="button" className="button button--ghost button--sm" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>

          {error && (
            <div className="form-alert" role="alert">
              <AlertIcon width={18} height={18} />
              <span>{error}</span>
            </div>
          )}

          <form className="form" onSubmit={submit}>
            <label className="field">
              <span>Profile name</span>
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Family, Kids, Late night"
                required
                maxLength={40}
              />
            </label>

            <fieldset className="profile-editor__colors">
              <legend>Avatar colour</legend>
              <div className="color-row">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`color-dot ${form.avatarColor === color ? "is-active" : ""}`}
                    style={{ "--profile-color": color }}
                    onClick={() => setForm((current) => ({ ...current, avatarColor: color }))}
                    aria-label={`Avatar colour ${color}`}
                    aria-pressed={form.avatarColor === color}
                  />
                ))}
              </div>
            </fieldset>

            <label className="field">
              <span>Maturity limit</span>
              <select
                value={form.maturityLimit}
                onChange={(event) => setForm((current) => ({ ...current, maturityLimit: event.target.value }))}
              >
                {MATURITY_LIMITS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <small className="field__hint">
                Titles above this rating are hidden from the catalogue and cannot be played.
              </small>
            </label>

            <label className="field field--checkbox">
              <input
                type="checkbox"
                checked={form.isKids}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    isKids: event.target.checked,
                    maturityLimit: event.target.checked && current.maturityLimit === "all" ? "PG" : current.maturityLimit,
                  }))
                }
              />
              <span>Kids profile</span>
            </label>

            <label className="field">
              <span>PIN (optional)</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d*"
                maxLength={12}
                value={form.pin}
                onChange={(event) => setForm((current) => ({ ...current, pin: event.target.value.replace(/\D/g, "") }))}
                placeholder={editing.id?.hasPin ? "Leave blank to keep the current PIN" : "4–12 digits"}
              />
              <small className="field__hint">A PIN is required to switch to this profile.</small>
            </label>

            {editing.id?.hasPin && (
              <label className="field">
                <span>Current PIN</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={12}
                  value={currentPin}
                  onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, ""))}
                  placeholder="Required to change the PIN or the limits"
                />
              </label>
            )}

            <label className="field">
              <span>Preferred quality</span>
              <select
                value={form.preferredQuality}
                onChange={(event) =>
                  setForm((current) => ({ ...current, preferredQuality: event.target.value }))
                }
              >
                {QUALITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <small className="field__hint">StreamX never exceeds 720p.</small>
            </label>

            <label className="field field--checkbox">
              <input
                type="checkbox"
                checked={form.autoplayNext}
                onChange={(event) =>
                  setForm((current) => ({ ...current, autoplayNext: event.target.checked }))
                }
              />
              <span>Autoplay the next title</span>
            </label>

            <div className="button-row">
              <button type="submit" className="button button--primary" disabled={saving}>
                {saving ? "Saving…" : editing.id ? "Save profile" : "Create profile"}
              </button>
              <button type="button" className="button button--glass" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmDelete(null)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Remove profile"
            onClick={(event) => event.stopPropagation()}
          >
            <h3>Remove {confirmDelete.name}?</h3>
            <p>
              The profile and its preferences are removed from this account. Watch history stays on
              your account.
            </p>
            {confirmDelete.hasPin && (
              <label className="field">
                <span>Profile PIN</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={12}
                  value={currentPin}
                  onChange={(event) => setCurrentPin(event.target.value.replace(/\D/g, ""))}
                  placeholder="Enter the PIN to continue"
                />
              </label>
            )}
            <div className="button-row">
              <button
                type="button"
                className="button button--primary"
                disabled={saving}
                onClick={() => remove(confirmDelete)}
              >
                Remove profile
              </button>
              <button type="button" className="button button--glass" onClick={() => setConfirmDelete(null)}>
                Keep it
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="profiles-footnote">
        Need the account itself? <Link to="/profile">Open account settings</Link>.
      </p>
    </div>
  );
}
