import { Link } from "react-router-dom";
import { FilmIcon, ShieldIcon, StarIcon } from "./Icons";

export default function AuthLayout({ title, subtitle, children, footer, eyebrow = "WELCOME TO STREAMX" }) {
  return (
    <div className="auth-page">
      <div className="auth-page__art" aria-hidden="true">
        <div className="auth-page__art-glow" />
        <Link to="/" className="brand brand--auth">
          <span>STREAM</span>
          <span className="brand__x">X</span>
        </Link>

        <div className="auth-page__pitch">
          <p className="eyebrow">ADAPTIVE STREAMING · HLS</p>
          <h2>
            Cinema that
            <br />
            adapts to you.
          </h2>
          <p>
            Stream in 360p, 480p or 720p. Your quality follows your connection while your progress
            follows you across devices.
          </p>

          <div className="auth-page__features">
            <span><FilmIcon width={16} height={16} /> StreamX Originals</span>
            <span><StarIcon width={16} height={16} /> Personal watchlist</span>
            <span><ShieldIcon width={16} height={16} /> Verified accounts</span>
          </div>
        </div>

        <div className="auth-page__filmstrip">
          {Array.from({ length: 6 }).map((_, index) => (
            <span key={index} style={{ animationDelay: `${index * 0.4}s` }} />
          ))}
        </div>
      </div>

      <div className="auth-page__panel">
        <div className="auth-card">
          <div className="auth-card__mobile-brand">
            <Link to="/" className="brand">
              <span>STREAM</span>
              <span className="brand__x">X</span>
            </Link>
          </div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          {subtitle && <p className="auth-card__subtitle">{subtitle}</p>}
          {children}
          {footer && <div className="auth-card__footer">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
