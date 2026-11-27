import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import VideoCard from "../components/VideoCard";
import { CardGridSkeleton, EmptyState, ErrorState } from "../components/Loader";
import { useAuth } from "../context/AuthContext";
import { ChevronRight, SearchIcon } from "../components/Icons";
import useWatchlistToggle from "../hooks/useWatchlistToggle";

const SORT_OPTIONS = [
  { value: "newest", label: "Recently added" },
  { value: "trending", label: "Trending" },
  { value: "views", label: "Most watched" },
  { value: "rating", label: "Top rated" },
  { value: "year", label: "Newest release" },
  { value: "title", label: "A–Z" },
];

export default function Browse({ type = "movie" }) {
  const { user } = useAuth();
  const toggleList = useWatchlistToggle();
  const [searchParams, setSearchParams] = useSearchParams();
  const genre = searchParams.get("genre") || "All";
  const sort = searchParams.get("sort") || "newest";
  const page = Number(searchParams.get("page") || 1);

  const [videos, setVideos] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [genres, setGenres] = useState([]);

  useEffect(() => {
    api
      .get("/videos/genres", { params: { type } })
      .then((response) => setGenres(response.data.data || []))
      .catch(() => setGenres([]));
  }, [type]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ type, sort, page: String(page), limit: "18" });
      if (genre !== "All") params.set("genre", genre);
      const { data } = await api.get(`/videos?${params.toString()}`);
      setVideos((current) => (page === 1 ? data.data : [...current, ...data.data]));
      setPagination(data.pagination);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [type, sort, page, genre]);

  // Fetching remote data is exactly what an effect is for: the catalogue is
  // loaded whenever the filters change.
  useEffect(() => {
    load();
  }, [load]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value && value !== "All") next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setSearchParams(next);
    setVideos([]);
  };

  const loadMore = () => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(page + 1));
    setSearchParams(next);
  };

  const title = type === "series" ? "Series" : "Movies";
  const subtitle =
    type === "series"
      ? "Binge-worthy stories told across episodes and seasons."
      : "Feature films, originals and cinematic favourites.";

  const genreChips = useMemo(
    () => [
      { genre: "All", count: genres.reduce((total, item) => total + item.count, 0) },
      ...genres,
    ],
    [genres]
  );

  return (
    <div className="page page--browse container">
      <header className="page-head">
        <div>
          <p className="eyebrow">EXPLORE</p>
          <h1>{title}</h1>
          <p className="page-head__subtitle">{subtitle}</p>
        </div>
        <div className="page-head__count">
          {pagination ? `${pagination.total} title${pagination.total === 1 ? "" : "s"}` : ""}
        </div>
      </header>

      <div className="filter-bar">
        <div className="chip-row" role="tablist" aria-label="Filter by genre">
          {genreChips.map((item) => (
            <button
              key={item.genre}
              type="button"
              role="tab"
              aria-selected={genre.toLowerCase() === String(item.genre).toLowerCase()}
              className={`chip ${genre.toLowerCase() === String(item.genre).toLowerCase() ? "chip--active" : ""}`}
              onClick={() => updateParam("genre", item.genre)}
            >
              {item.genre}
              <span>{item.count}</span>
            </button>
          ))}
        </div>

        <label className="select-field">
          <span>Sort</span>
          <select value={sort} onChange={(event) => updateParam("sort", event.target.value)}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && page === 1 ? (
        <CardGridSkeleton count={12} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : videos.length === 0 ? (
        <EmptyState
          title="No titles here yet"
          message="Try another genre or sort option, or seed the catalogue from the admin dashboard."
          action={
            <button type="button" className="button button--primary" onClick={() => updateParam("genre", "All")}>
              Clear filters
            </button>
          }
        />
      ) : (
        <>
          <div className="video-grid video-grid--catalogue">
            {videos.map((video) => (
              <VideoCard
                key={video._id}
                video={video}
                inList={(user?.watchlist || []).includes(video._id)}
                onToggleList={toggleList}
              />
            ))}
          </div>

          {pagination?.hasNext && (
            <div className="load-more">
              <button type="button" className="button button--glass" onClick={loadMore} disabled={loading}>
                {loading ? "Loading…" : "Load more"}
                <ChevronRight width={16} height={16} />
              </button>
            </div>
          )}
        </>
      )}

      <div className="browse-note">
        <SearchIcon width={16} height={16} />
        Looking for something specific? Use the search bar in the navigation.
      </div>
    </div>
  );
}
