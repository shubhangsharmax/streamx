/**
 * A profile avatar. The colour comes from the profile itself, so every viewer
 * gets a distinct tile without storing third-party images.
 */
export default function ProfileAvatar({ profile, size = "md", className = "" }) {
  const name = profile?.name || "Profile";
  const initial = name.trim().slice(0, 1).toUpperCase() || "P";
  const color = profile?.avatarColor || "#22d3ee";

  return (
    <span
      className={`profile-avatar profile-avatar--${size} ${className}`.trim()}
      style={{ "--profile-color": color }}
      aria-hidden="true"
    >
      {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" /> : initial}
    </span>
  );
}
