import { Link } from "react-router-dom";
import { useMemo } from "react";
import api from "../lib/api";
import Hero from "../components/Hero";
import VideoRow from "../components/VideoRow";
import { CardGridSkeleton, ErrorState } from "../components/Loader";
import { useAuth } from "../context/AuthContext";
import { useApi } from "../hooks/useApi";
import useGenreRows from "../hooks/useGenreRows";
import useWatchlistToggle from "../hooks/useWatchlistToggle";
import { PlayIcon, StarIcon } from "../components/Icons";
import { backdropFor, imageSrc } from "../lib/media";
import { formatDuration, truncate } from "../lib/format";

const list = (url) => api.get(url).then((response) => response.data.data || []);

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const toggleList = useWatchlistToggle();

  const featured = useApi(() => list("/videos/featured"), []);
  const trending = useApi(() => list("/videos/trending?limit=12"), []);
  const popular = useApi(() => list("/videos?sort=views&limit=12"), []);
  const popularSeries = useApi(() => list("/videos?type=series&sort=views&limit=12"), []);
  const recent = useApi(() => list("/videos/recent?limit=12"), []);
  const topRated = useApi(() => list("/videos?sort=rating&limit=12"), []);
  const recommended = useApi(
    () => (isAuthenticated ? api.get("/videos/recommended?limit=12").then((r) => r) : Promise.resolve(null)),
    [isAuthenticated]
  );
  const genreRows = useGenreRows(2, 12);

  const history = useApi(
    () => (isAuthenticated ? api.get("/history?limit=24").then((r) => r.data.data) : Promise.resolve([])),
    [isAuthenticated]
  );

  const progressById = useMemo(() => {
    const map = {};
    (history.data || []).forEach((entry) => {
      if (entry.video?._id && entry.duration > 0) {
        map[entry.video._id] = Math.min(100, Math.round((entry.progress / entry.duration) * 100));
      }
    });
    return map;
  }, [history.data]);

  const heroVideo = featured.data?.[0] || trending.data?.[0] || null;

  const loadingMain = featured.loading && trending.loading;
  const mainError = featured.error && trending.error ? featured.error : "";

  return (
    <div className="home">
      {mainError ? (
        <div className="container page-section">
          <ErrorState
            message={mainError}
            onRetry={() => {
              featured.refetch().catch(() => {});
              trending.refetch().catch(() => {});
              popular.refetch().catch(() => {});
              recent.refetch().catch(() => {});
            }}
          />
        </div>
      ) : (
        <Hero
          video={heroVideo}
          loading={loadingMain}
          inList={(user?.watchlist || []).includes(heroVideo?._id)}
          onToggleList={heroVideo ? () => toggleList(heroVideo) : undefined}
        />
      )}

      <div className="container home__rows">
        {isAuthenticated && (recommended.data?.data?.length > 0) && (
          <VideoRow
            title="Recommended for you"
            subtitle={
              recommended.data?.meta?.basis === "activity"
                ? `Based on your recent viewing${recommended.data?.meta?.genres?.length ? ` · ${recommended.data.meta.genres.join(", ")}` : ""}`
                : "Popular with StreamX members right now"
            }
            videos={recommended.data.data}
            loading={recommended.loading}
            viewAllTo="/movies"
            progressById={progressById}
            watchlist={user?.watchlist || []}
            onToggleList={toggleList}
          />
        )}

        <VideoRow
          title="Trending Now"
          subtitle="What everyone is watching"
          videos={trending.data || []}
          loading={trending.loading}
          viewAllTo="/movies?sort=trending"
          progressById={progressById}
          watchlist={user?.watchlist || []}
          onToggleList={toggleList}
        />

        <VideoRow
          title="Popular Movies"
          subtitle="Most watched on StreamX"
          videos={popular.data || []}
          loading={popular.loading}
          viewAllTo="/movies?sort=views"
          progressById={progressById}
          watchlist={user?.watchlist || []}
          onToggleList={toggleList}
        />

        <VideoRow
          title="Popular Series"
          subtitle="The shows people keep coming back to"
          videos={popularSeries.data || []}
          loading={popularSeries.loading}
          viewAllTo="/series?sort=views"
          progressById={progressById}
          watchlist={user?.watchlist || []}
          onToggleList={toggleList}
        />

        <VideoRow
          title="Recently Added"
          subtitle="Fresh on the platform"
          videos={recent.data || []}
          loading={recent.loading}
          viewAllTo="/movies?sort=newest"
          progressById={progressById}
          watchlist={user?.watchlist || []}
          onToggleList={toggleList}
        />

        <VideoRow
          title="Top Rated"
          subtitle="The highest-rated titles in the catalogue"
          videos={topRated.data || []}
          loading={topRated.loading}
          viewAllTo="/movies?sort=rating"
          progressById={progressById}
          watchlist={user?.watchlist || []}
          onToggleList={toggleList}
        />

        {isAuthenticated && (history.data || []).length > 0 && (
          <VideoRow
            title="Continue Watching"
            subtitle="Pick up where you left off"
            videos={(history.data || [])
              .filter((entry) => entry.video && !entry.completed)
              .map((entry) => entry.video)}
            progressById={progressById}
            viewAllTo="/history"
            watchlist={user?.watchlist || []}
            onToggleList={toggleList}
          />
        )}

        {genreRows.rows.map((row) => (
          <VideoRow
            key={row.genre}
            title={row.genre}
            subtitle={`${row.count} title${row.count === 1 ? "" : "s"} in this genre`}
            videos={row.videos}
            viewAllTo={`/movies?genre=${encodeURIComponent(row.genre)}`}
            progressById={progressById}
            watchlist={user?.watchlist || []}
            onToggleList={toggleList}
          />
        ))}

        {!loadingMain && (trending.data || []).length === 0 && !mainError && (
          <div className="catalogue-banner">
            <div>
              <p className="eyebrow">CATALOGUE EMPTY</p>
              <h2>The screen is waiting for its first story.</h2>
              <p>Seed the database or upload a title from the admin dashboard to populate StreamX.</p>
            </div>
            <Link to="/admin" className="button button--primary">
              Open admin dashboard
            </Link>
          </div>
        )}

        <section className="experience-banner">
          <div className="experience-banner__copy">
            <p className="eyebrow">THE STREAMX EXPERIENCE</p>
            <h2>
              Every frame.
              <br />
              Every detail.
            </h2>
            <p>
              Adaptive HLS streaming switches quality as your connection changes — so the story never
              stops. Built with a 360p / 480p / 720p ladder and real playback telemetry.
            </p>
            <div className="experience-banner__stats">
              <div>
                <strong>3</strong>
                <span>quality tiers</span>
              </div>
              <div>
                <strong>HLS</strong>
                <span>adaptive delivery</span>
              </div>
              <div>
                <strong>QoE</strong>
                <span>live analytics</span>
              </div>
            </div>
          </div>

          <div className="experience-banner__art" aria-hidden="true">
            <span>SX.</span>
          </div>
        </section>

        {!mainError && <CardGridSkeleton count={0} />}
      </div>
    </div>
  );
}

export function HomeHighlightCard({ video }) {
  return (
    <Link to={`/title/${video.slug || video._id}`} className="highlight-card">
      <img src={imageSrc(backdropFor(video))} alt="" loading="lazy" />
      <div className="highlight-card__content">
        <span className="meta-pill">
          <StarIcon width={12} height={12} /> {video.rating?.toFixed?.(1) || "NR"}
        </span>
        <h3>{video.title}</h3>
        <p>{truncate(video.description, 110)}</p>
        <span className="text-link">
          <PlayIcon width={13} height={13} /> {formatDuration(video.duration)}
        </span>
      </div>
    </Link>
  );
}
