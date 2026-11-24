import { AlertIcon, RefreshIcon } from "./Icons";

export function Spinner({ size = 22, label = "Loading" }) {
  return (
    <span className="spinner" style={{ width: size, height: size }} role="status" aria-label={label} />
  );
}

export function PageLoader({ label = "Loading StreamX…" }) {
  return (
    <div className="page-loader">
      <div className="brand-spinner">
        <span>S</span>
        <span>X</span>
      </div>
      <p>{label}</p>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="skeleton-card" aria-hidden="true">
      <div className="skeleton skeleton--poster" />
      <div className="skeleton skeleton--line" />
      <div className="skeleton skeleton--line skeleton--short" />
    </div>
  );
}

export function CardGridSkeleton({ count = 8 }) {
  return (
    <div className="video-grid" aria-label="Loading content">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export function RowSkeleton({ count = 6 }) {
  return (
    <div className="video-row-skeleton">
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry, title = "We hit a snag" }) {
  return (
    <div className="state-panel state-panel--error">
      <span className="state-panel__icon">
        <AlertIcon width={26} height={26} />
      </span>
      <h3>{title}</h3>
      <p>{message || "Something went wrong while loading this content."}</p>
      {onRetry && (
        <button
          type="button"
          className="button button--primary"
          // The retry handler may return a rejected promise (for example when
          // the API still answers 409); swallow it so the console stays clean.
          onClick={() => {
            try {
              const result = onRetry();
              if (result && typeof result.catch === "function") result.catch(() => {});
            } catch {
              // Ignore synchronous retry failures.
            }
          }}
        >
          <RefreshIcon width={17} height={17} /> Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, message, action }) {
  return (
    <div className="state-panel">
      <h3>{title}</h3>
      {message && <p>{message}</p>}
      {action}
    </div>
  );
}
