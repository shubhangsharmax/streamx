import { useCallback, useMemo, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import api from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useAuth } from "../context/AuthContext";
import { useProfiles } from "../context/ProfileContext";
import { useToast } from "../context/ToastContext";
import { PageLoader, ErrorState } from "../components/Loader";
import VideoPlayer from "../components/VideoPlayer";
import VideoCard from "../components/VideoCard";
import { ArrowLeftIcon, CheckIcon, PlusIcon } from "../components/Icons";
import { newSessionId, formatDuration, truncate } from "../lib/format";

export default function Watch() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, toggleWatchlist } = useAuth();
  const { activeProfile } = useProfiles();
  const toast = useToast();
  const sessionId = useRef(newSessionId());
  const lastEventAt = useRef(0);

  const { data, loading, error, refetch } = useApi(
    () => api.get(`/stream/${id}`).then((response) => response.data.data),
    [id]
  );

  const related = useApi(
    () =>
      data
        ? api.get(`/videos/${id}/related`).then((response) => response.data.data || [])
        : Promise.resolve([]),
    [id, Boolean(data)]
  );

  const track = useCallback(
    (type, payload = {}) => {
      const now = Date.now();
      if (type === "progress" && now - lastEventAt.current < 9000) return;
      lastEventAt.current = now;

      api
        .post("/analytics/events", {
          videoId: id,
          sessionId: sessionId.current,
          type,
          position: Math.round(payload.position || 0),
          duration: Math.round(payload.duration || 0),
          quality: payload.quality || "",
          bufferDuration: payload.bufferDuration || 0,
          message: payload.message || "",
        })
        .catch(() => {});
    },
    [id]
  );

  const handleProgress = useCallback(
    (position, duration) => {
      if (!isAuthenticated) return;
      track("progress", { position, duration });
      api
        .post("/history", {
          videoId: id,
          progress: Math.round(position),
          duration: Math.round(duration),
        })
        .catch(() => {});
    },
    [id, isAuthenticated, track]
  );

  const handleEvent = useCallback(
    (type, payload = {}) => {
      if (type === "playback_complete" && isAuthenticated) {
        api
          .post("/history", {
            videoId: id,
            progress: Math.round(payload.duration || 0),
            duration: Math.round(payload.duration || 0),
            completed: true,
          })
          .catch(() => {});
      }
      track(type, payload);
    },
    [id, isAuthenticated, track]
  );

  const resumeAt = useMemo(() => {
    const fromQuery = Number(searchParams.get("t") || 0);
    if (Number.isFinite(fromQuery) && fromQuery > 0) return fromQuery;
    return data?.resume?.position || 0;
  }, [searchParams, data]);

  if (loading) return <PageLoader label="Preparing your stream…" />;

  if (error) {
    const notReady = /prepared for streaming|not ready/i.test(error);
    return (
      <div className="container page-section">
        <ErrorState
          title={notReady ? "This title is still processing" : "Playback unavailable"}
          message={error}
          onRetry={refetch}
        />
        <div className="center-actions">
          <Link to={`/title/${id}`} className="button button--glass">
            Back to title details
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const inList = (user?.watchlist || []).includes(id);

  const handleList = async () => {
    if (!isAuthenticated) {
      toast.info("Sign in to save titles to My List");
      return;
    }
    try {
      const result = await toggleWatchlist(id);
      toast.success(result.added ? "Added to My List" : "Removed from My List");
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="watch-page">
      <div className="watch-page__back container">
        <Link to={`/title/${id}`} className="text-link">
          <ArrowLeftIcon width={16} height={16} /> Back to details
        </Link>
      </div>

      <div className="watch-stage">
        <VideoPlayer
          key={id}
          src={data.masterPlaylist}
          poster={data.poster}
          title={data.title}
          subtitles={data.subtitles || []}
          initialTime={resumeAt}
          preferredQuality={activeProfile?.preferredQuality || "auto"}
          onProgress={handleProgress}
          onEvent={handleEvent}
        />
      </div>

      <div className="container watch-page__meta">
        <div className="watch-page__heading">
          <div>
            <p className="eyebrow">NOW PLAYING</p>
            <h1>{data.title}</h1>
            <p className="watch-page__submeta">
              {formatDuration(data.duration)} · {data.qualities?.map((quality) => quality.label).join(" / ") || "Adaptive"} · HLS · max 720p
            </p>
          </div>
          <div className="watch-page__actions">
            <button
              type="button"
              className={`button button--glass ${inList ? "is-active" : ""}`}
              onClick={handleList}
            >
              {inList ? <CheckIcon width={17} height={17} /> : <PlusIcon width={17} height={17} />}
              {inList ? "In My List" : "My List"}
            </button>
          </div>
        </div>

        {data.resume?.position > 5 && (
          <p className="watch-page__resume-note">
            Resume point: {formatDuration(data.resume.position)} · Your progress is saved automatically.
          </p>
        )}

        <div className="watch-page__info">
          <p>{truncate(data.description || "Streaming in adaptive HLS quality.", 700)}</p>
          <div className="watch-page__quality-list">
            {data.qualities?.map((quality) => (
              <span className="tag" key={quality.label}>
                {quality.label} · {Math.round(quality.bandwidth / 1000)} kbps
              </span>
            ))}
          </div>
        </div>

        {related.data?.length > 0 && (
          <section className="watch-page__related">
            <h2>More like this</h2>
            <div className="video-grid video-grid--related">
              {related.data.slice(0, 4).map((video) => (
                <VideoCard key={video._id} video={video} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
