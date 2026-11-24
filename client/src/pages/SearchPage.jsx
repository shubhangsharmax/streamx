import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import VideoCard from "../components/VideoCard";
import { CardGridSkeleton, EmptyState, ErrorState } from "../components/Loader";
import { SearchIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = searchParams.get("q") || "";
  const query = initial.trim();

  const [term, setTerm] = useState(initial);
  const [lastInitial, setLastInitial] = useState(initial);
  const [rawResults, setRawResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { user } = useAuth();

  // Keep the input in sync with the URL. Adjusting state while rendering is
  // the documented React pattern for "derived state from props" and avoids
  // an extra render pass.
  if (initial !== lastInitial) {
    setLastInitial(initial);
    setTerm(initial);
  }

  const results = query ? rawResults : [];
  const searched = Boolean(query);

  useEffect(() => {
    if (!query) return undefined;

    let active = true;
    setLoading(true);
    setError("");

    api
      .get(`/videos/search?q=${encodeURIComponent(query)}&limit=48`)
      .then(({ data }) => {
        if (active) setRawResults(data.data || []);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [query]);

  const submit = (event) => {
    event.preventDefault();
    const query = term.trim();
    if (!query) {
      setSearchParams({});
      return;
    }
    setSearchParams({ q: query });
  };

  return (
    <div className="page container">
      <header className="page-head page-head--search">
        <div>
          <p className="eyebrow">SEARCH</p>
          <h1>Find your next story</h1>
        </div>
      </header>

      <form className="search-hero" onSubmit={submit} role="search">
        <SearchIcon width={22} height={22} />
        <input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search titles, genres…"
          aria-label="Search the StreamX catalogue"
          autoFocus
        />
        <button type="submit" className="button button--primary">
          Search
        </button>
      </form>

      {searched && !loading && !error && (
        <p className="search-summary">
          {results.length} result{results.length === 1 ? "" : "s"} for <strong>“{initial}”</strong>
        </p>
      )}

      {loading ? (
        <CardGridSkeleton count={8} />
      ) : error ? (
        <ErrorState message={error} />
      ) : !searched ? (
        <EmptyState
          title="Search the whole catalogue"
          message="Try a title like “The Dark Horizon”, or a genre like Sci-Fi."
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No matches found"
          message="Check the spelling, try a shorter phrase, or browse by genre instead."
        />
      ) : (
        <div className="video-grid video-grid--catalogue">
          {results.map((video) => (
            <VideoCard key={video._id} video={video} inList={(user?.watchlist || []).includes(video._id)} />
          ))}
        </div>
      )}
    </div>
  );
}
