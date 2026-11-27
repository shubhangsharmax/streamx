import { useId } from "react";
import { Link } from "react-router-dom";

/**
 * StreamX identity.
 *
 * The mark is an original geometric monogram: two crossing strokes form an
 * "X" aperture and a play triangle is cut out of the centre — the play head
 * IS the aperture. Built from scratch; no third-party logo geometry.
 */

const GRADIENT = [
  { offset: "0%", color: "#00E5FF" },
  { offset: "55%", color: "#35C9FF" },
  { offset: "100%", color: "#7C5CFF" },
];

export function LogoMark({ size = 30, className = "", title }) {
  const rawId = useId();
  const uid = `sx${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const gradientId = `${uid}-g`;
  const maskId = `${uid}-m`;

  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={gradientId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          {GRADIENT.map((stop) => (
            <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
          ))}
        </linearGradient>
        <mask id={maskId} maskUnits="userSpaceOnUse">
          <rect width="32" height="32" fill="black" />
          {/* The X aperture: two crossing strokes */}
          <path
            d="M6.5 6.5 L25.5 25.5 M25.5 6.5 L6.5 25.5"
            stroke="white"
            strokeWidth="5.6"
            strokeLinecap="round"
          />
          {/* The play head cut out of the crossing */}
          <path d="M13.1 11.7 L20.9 16 L13.1 20.3 Z" fill="black" />
        </mask>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${gradientId})`} mask={`url(#${maskId})`} />
    </svg>
  );
}

export default function Logo({
  to = "/",
  size = 30,
  showWord = true,
  className = "",
  ariaLabel = "StreamX home",
}) {
  return (
    <Link to={to} className={`brand ${className}`.trim()} aria-label={ariaLabel}>
      <LogoMark size={size} />
      {showWord && (
        <span className="brand__word">
          STREAM<span className="brand__x">X</span>
        </span>
      )}
    </Link>
  );
}
