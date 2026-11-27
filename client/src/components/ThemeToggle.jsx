import { useTheme } from "../context/ThemeContext";
import { MoonIcon, SunIcon } from "./Icons";

/**
 * Navbar theme switch. One click flips between the full Night and Day
 * themes; the stored preference (including "system") is managed from
 * the Appearance panel on the Profile page.
 */
export default function ThemeToggle({ className = "" }) {
  const { resolved, toggle } = useTheme();
  const nextLabel = resolved === "night" ? "day" : "night";

  return (
    <button
      type="button"
      className={`icon-button theme-toggle ${className}`.trim()}
      onClick={toggle}
      aria-label={`Switch to ${nextLabel} theme`}
      title={`Switch to ${nextLabel} theme`}
      data-theme={resolved}
    >
      {resolved === "night" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
