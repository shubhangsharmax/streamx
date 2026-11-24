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
        <h1>StreamX v1.0</h1>
        <p className="page-head__subtitle">The first production-ready release of the platform.</p>
      </header>

      <div className="changelog">
        <section>
          <h2>Streaming</h2>
          <ul>
            <li>FFmpeg transcoding to adaptive 360p / 480p / 720p HLS renditions.</li>
            <li>Custom HLS.js player with quality selection, speed, volume, fullscreen and resume.</li>
            <li>Signed-in download support for titles that allow it.</li>
          </ul>
        </section>
        <section>
          <h2>Accounts</h2>
          <ul>
            <li>Email + password accounts with OTP verification and password reset.</li>
            <li>Azure Communication Services email delivery with a local development fallback.</li>
            <li>Rotating refresh tokens in httpOnly cookies and protected routes.</li>
          </ul>
        </section>
        <section>
          <h2>Catalogue &amp; admin</h2>
          <ul>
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
