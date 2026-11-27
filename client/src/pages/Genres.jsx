import { useMemo } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import { useApi } from "../hooks/useApi";
import { CardGridSkeleton, EmptyState, ErrorState } from "../components/Loader";
import { getErrorMessage } from "../lib/api";
import { ChevronRight } from "../components/Icons";

/**
 * Genres index.
 *
 * Every tile is backed by the live catalogue aggregate
 * (GET /api/videos/genres), so the counts shown here are the real
 * number of published titles in each genre — never sample data.
 */
export default function Genres() {
  const genres = useApi(
    () => api.get("/videos/genres").then((response) => response.data.data || []),
    []
  );

  const total = useMemo(
    () => (genres.data || []).reduce((sum, item) => sum + (item.count || 0), 0),
    [genres.data]
  );

  if (genres.loading) {
    return (
      <div className="page container page--genres">
        <header className="page-head">
          <div>
            <p className="eyebrow">BROWSE BY MOOD</p>
            <h1>Genres</h1>
            <p className="page-head__subtitle">Every genre in the current catalogue.</p>
          </div>
        </header>
        <CardGridSkeleton count={10} />
      </div>
    );
  }

  if (genres.error) {
    return (
      <div className="page container page--genres">
        <ErrorState message={getErrorMessage(genres.error)} onRetry={genres.refetch} />
      </div>
    );
  }

  const items = genres.data || [];

  return (
    <div className="page container page--genres">
      <header className="page-head">
        <div>
          <p className="eyebrow">BROWSE BY MOOD</p>
          <h1>Genres</h1>
          <p className="page-head__subtitle">
            {total > 0
              ? `${total} published title${total === 1 ? "" : "s"} across ${items.length} genre${items.length === 1 ? "" : "s"}.`
              : "Every genre in the current catalogue."}
          </p>
        </div>
        <div className="page-head__count">
          <Link to="/movies" className="text-link">
            Browse everything <ChevronRight width={15} height={15} />
          </Link>
        </div>
      </header>

      {items.length === 0 ? (
        <EmptyState
          title="No genres yet"
          message="Genres appear as soon as published titles are added to the catalogue."
          action={
            <Link to="/movies" className="button button--primary">
              Open the catalogue
            </Link>
          }
        />
      ) : (
        <div className="genre-grid">
          {items.map((item, index) => (
            <article className="genre-card" key={item.genre}>
              <span className="genre-card__index" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h2 className="genre-card__title">{item.genre}</h2>
              <p className="genre-card__count">
                {item.count} title{item.count === 1 ? "" : "s"}
              </p>
              <div className="genre-card__actions">
                <Link className="button button--ghost button--sm" to={`/movies?genre=${encodeURIComponent(item.genre)}`}>
                  Movies
                </Link>
                <Link className="button button--ghost button--sm" to={`/series?genre=${encodeURIComponent(item.genre)}`}>
                  Series
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
