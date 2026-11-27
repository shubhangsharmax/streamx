import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import VideoCard from "../components/VideoCard";
import { CardGridSkeleton, EmptyState, ErrorState } from "../components/Loader";
import { SearchIcon, CloseIcon } from "../components/Icons";
import { useAuth } from "../context/AuthContext";
import useWatchlistToggle from "../hooks/useWatchlistToggle";

const SORT_OPTIONS = [
  { value: "trending", label: "Trending" },
  { value: "views", label: "Most watched" },
  { value: "rating", label: "Top rated" },
  { value: "year", label: "Newest release" },
  { value: "title", label: "A–Z" },
];

const TYPE_OPTIONS = [
  { value: "", label: "All titles" },
  { value: "movie", label: "Movies" },
  { value: "series", label: "Series" },
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toggleList = useWatchlistToggle();

  const query = (searchParams.get("q") || "").trim();
  const type = searchParams.get("type") || "";
  const genre = searchParams.get("genre") || "";
  const year = searchParams.get("year") || "";
  const sort = searchParams.get("sort") || "trending";

  const [term, setTerm] = useState(query);
  const [lastInitial, setLastInitial] = useState(query);
  const [results, setResults] = useState([]);
  const [years, setYears] = useState([]);
  const [genres, setGenres] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const suggestBoxRef = useRef(null);

  // Keep the input in sync with the URL. Adjusting state while rendering is
  // the documented React pattern for "derived state from props" and avoids
  // an extra render pass.
  if (query !== lastInitial) {
    setLastInitial(query);
    setTerm(query);
  }

  const updateParams = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    setSearchParams(next);
  };

  // The catalogue endpoint already understands q + genre + type + year + sort,
  // so the filters below stay entirely server-side.
  useEffect(() => {
    let active = true;

    if (!query) {
      setResults([]);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError("");

    const params = new URLSearchParams({ q: query, sort, limit: "24" });
    if (type) params.set("type", type);
    if (genre) params.set("genre", genre);
    if (year) params.set("year", year);

    api
      .get(`/videos?${params.toString()}`)
      .then(({ data }) => {
        if (active) setResults(data.data || []);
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
  }, [query, type, genre, year, sort]);

  // Years and genres come from the live catalogue, never from a hardcoded list.
  useEffect(() => {
    let active = true;

    api
      .get("/videos", { params: { q: query || undefined, limit: "60", sort: "year" } })
      .then(({ data }) => {
        if (!active) return;
        const found = new Set();
        (data.data || []).forEach((item) => {
          if (item.releaseYear) found.add(String(item.releaseYear));
        });
        setYears([...found].sort((a, b) => Number(b) - Number(a)));
      })
      .catch(() => {
        if (active) setYears([]);
      });

    api
      .get("/videos/genres")
      .then(({ data }) => {
        if (active) setGenres(data.data || []);
      })
      .catch(() => {
        if (active) setGenres([]);
      });

    return () => {
      active = false;
    };
  }, [query]);

  // Type-ahead suggestions (real titles from the catalogue).
  useEffect(() => {
    const value = term.trim();
    if (value.length < 2) {
      setSuggestions([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(() => {
      api
        .get("/videos", { params: { q: value, limit: "6" } })
        .then(({ data }) => {
          if (active) setSuggestions(data.data || []);
        })
        .catch(() => {
          if (active) setSuggestions([]);
        });
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term]);

  useEffect(() => {
    const onClick = (event) => {
      if (suggestBoxRef.current && !suggestBoxRef.current.contains(event.target)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submit = (event) => {
    event.preventDefault();
    setSuggestOpen(false);
    const value = term.trim();
    if (!value) {
      setSearchParams({});
      return;
    }
    updateParams({ q: value });
  };

  const filtersActive = Boolean(type || genre || year);
  const hasFilters = useMemo(
    () => ({ type, genre, year }),
    [type, genre, year]
  );

  return (
    <div className="page container page--search">
      <header className="page-head page-head--search">
        <div>
          <p className="eyebrow">SEARCH</p>
          <h1>Find your next story</h1>
          <p className="page-head__subtitle">
            Search every published title, then narrow it down by format, genre and year.
          </p>
        </div>
      </header>

      <form className="search-hero" onSubmit={submit} role="search" ref={suggestBoxRef}>
        <SearchIcon width={22} height={22} />
        <input
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setSuggestOpen(true);
          }}
          onFocus={() => setSuggestOpen(true)}
          placeholder="Search titles, genres…"
          aria-label="Search the StreamX catalogue"
          autoFocus
        />
        {term && (
          <button
            type="button"
            className="icon-button"
            aria-label="Clear search"
            onClick={() => {
              setTerm("");
              setSuggestions([]);
              setSearchParams({});
            }}
          >
            <CloseIcon />
          </button>
        )}
        <button type="submit" className="button button--primary">
          Search
        </button>

        {suggestOpen && suggestions.length > 0 && (
          <ul className="search-suggestions" role="listbox" aria-label="Search suggestions">
            {suggestions.map((item) => (
              <li key={item._id}>
                <button
                  type="button"
                  className="search-suggestion"
                  onClick={() => {
                    setSuggestOpen(false);
                    navigate(`/title/${item.slug || item._id}`);
                  }}
                >
                  <span className="search-suggestion__title">{item.title}</span>
                  <span className="search-suggestion__meta">
                    {[item.releaseYear, item.genre, item.contentType].filter(Boolean).join(" · ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>

      {query && (
        <div className="filter-bar filter-bar--search">
          <label className="select-field">
            <span>Type</span>
            <select value={type} onChange={(event) => updateParams({ type: event.target.value })}>
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <label className="select-field">
            <span>Genre</span>
            <select value={genre} onChange={(event) => updateParams({ genre: event.target.value })}>
              <option value="">All genres</option>
              {genres.map((item) => (
                <option key={item.genre} value={item.genre}>
                  {item.genre} ({item.count})
                </option>
              ))}
            </select>
          </label>

          <label className="select-field">
            <span>Year</span>
            <select value={year} onChange={(event) => updateParams({ year: event.target.value })}>
              <option value="">All years</option>
              {years.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className="select-field">
            <span>Sort</span>
            <select value={sort} onChange={(event) => updateParams({ sort: event.target.value })}>
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {filtersActive && (
            <button
              type="button"
              className="text-link filter-bar__clear"
              onClick={() => updateParams({ type: "", genre: "", year: "" })}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {query && !loading && !error && (
        <p className="search-summary">
          {results.length} result{results.length === 1 ? "" : "s"} for <strong>“{query}”</strong>
          {filtersActive ? " with the selected filters" : ""}
        </p>
      )}

      {loading ? (
        <CardGridSkeleton count={8} />
      ) : error ? (
        <ErrorState message={error} />
      ) : !query ? (
        <EmptyState
          title="Search the whole catalogue"
          message="Try a title like “The Dark Horizon”, or a genre like Sci-Fi."
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No matches found"
          message={
            filtersActive
              ? "No titles match those filters. Try clearing one of them."
              : "Check the spelling, try a shorter phrase, or browse by genre instead."
          }
          action={
            filtersActive ? (
              <button
                type="button"
                className="button button--primary"
                onClick={() => updateParams(hasFilters)}
              >
                Clear filters
              </button>
            ) : (
              <Link to="/genres" className="button button--primary">
                Browse genres
              </Link>
            )
          }
        />
      ) : (
        <div className="video-grid video-grid--catalogue">
          {results.map((video) => (
            <VideoCard
              key={video._id}
              video={video}
              inList={(user?.watchlist || []).includes(video._id)}
              onToggleList={toggleList}
            />
          ))}
        </div>
      )}
    </div>
  );
}
