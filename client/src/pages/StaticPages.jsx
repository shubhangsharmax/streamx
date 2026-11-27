import { Link } from "react-router-dom";

export function Forbidden() {
  return (
    <div className="fullscreen-message">
      <p className="eyebrow">403</p>
      <h1>Administrators only.</h1>
      <p>Your account does not have access to this area of StreamX.</p>
      <div className="button-row">
        <Link to="/" className="button button--primary">
          Back to home
        </Link>
        <Link to="/profile" className="button button--glass">
          View profile
        </Link>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="fullscreen-message">
      <p className="eyebrow">404</p>
      <h1>This scene doesn't exist.</h1>
      <p>The page you're looking for may have been moved, or the link might be mistyped.</p>
      <div className="button-row">
        <Link to="/" className="button button--primary">
          Back to StreamX
        </Link>
        <Link to="/movies" className="button button--glass">
          Browse movies
        </Link>
      </div>
    </div>
  );
}

export function Changelog() {
  return (
    <div className="page container">
      <header className="page-head">
        <p className="eyebrow">RELEASE NOTES</p>
        <h1>StreamX v2.0</h1>
        <p className="page-head__subtitle">
          Part 1: a new identity, Day and Night themes, and a rebuilt interface on top of the
          v1.0 streaming platform.
        </p>
      </header>

      <div className="changelog">
        <section>
          <h2>v2.0 — Part 1: identity &amp; interface</h2>
          <ul>
            <li>Original StreamX logo, wordmark and favicon, built from the new design language.</li>
            <li>Day, Night and System themes with instant switching and a stored preference.</li>
            <li>Redesigned navigation, hero, content cards, details, search and authentication screens.</li>
            <li>New Genres index built from live catalogue counts.</li>
            <li>Search suggestions plus server-side type, genre, year and sort filters.</li>
            <li>One-tap My List actions on every card and in the hero.</li>
            <li>Responsive layouts for desktop, tablet and mobile, with reduced-motion support.</li>
          </ul>
        </section>
        <section>
          <h2>v1.0 — streaming platform</h2>
          <ul>
            <li>FFmpeg transcoding to adaptive 360p / 480p / 720p HLS renditions.</li>
            <li>Custom HLS.js player with quality selection, speed, volume, fullscreen and resume.</li>
            <li>Signed-in download support for titles that allow it.</li>
            <li>Email + password accounts with OTP verification and password reset.</li>
            <li>Rotating refresh tokens in httpOnly cookies and protected routes.</li>
            <li>MongoDB-backed catalogue with search, genre filters, sorting and pagination.</li>
            <li>Watchlist, watch history and resume playback.</li>
            <li>Admin dashboard with uploads, publishing, transcoding status and QoE analytics.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

export default NotFound;
