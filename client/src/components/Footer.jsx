import { Link } from "react-router-dom";

// Evaluated once when the module loads so the render stays pure.
const COPYRIGHT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <Link className="brand brand--footer" to="/">
            <span>STREAM</span>
            <span className="brand__x">X</span>
          </Link>
          <p>Adaptive streaming, engineered for the way you watch.</p>
        </div>

        <div className="footer__columns">
          <div>
            <h4>Browse</h4>
            <Link to="/movies">Movies</Link>
            <Link to="/series">Series</Link>
            <Link to="/search">Search</Link>
          </div>
          <div>
            <h4>Account</h4>
            <Link to="/profile">Profile</Link>
            <Link to="/my-list">My List</Link>
            <Link to="/history">Watch history</Link>
          </div>
          <div>
            <h4>Platform</h4>
            <Link to="/admin">Admin</Link>
            <a href="/api/health" target="_blank" rel="noreferrer">API health</a>
            <Link to="/changelog">v1.0 release</Link>
          </div>
        </div>
      </div>

      <div className="footer__bottom">
        <p>© {COPYRIGHT_YEAR} StreamX. Built for the love of streaming.</p>
        <p className="footer__note">HLS · Adaptive bitrate · 360p / 480p / 720p</p>
      </div>
    </footer>
  );
}
