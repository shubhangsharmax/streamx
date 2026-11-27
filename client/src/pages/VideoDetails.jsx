import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import useWatchlistToggle from "../hooks/useWatchlistToggle";
import { PageLoader, ErrorState } from "../components/Loader";
import VideoCard from "../components/VideoCard";
import { backdropFor, imageSrc, posterFor } from "../lib/media";
import { formatDuration, progressPercent, truncate } from "../lib/format";
import {
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  PlayIcon,
  PlusIcon,
  StarIcon,
} from "../components/Icons";

export default function VideoDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, toggleWatchlist } = useAuth();
  const toast = useToast();
  const toggleList = useWatchlistToggle();
  const [listBusy, setListBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const { data, loading, error, refetch } = useApi(
    () => api.get(`/videos/${id}`).then((response) => response.data.data),
    [id]
  );

  if (loading) return <PageLoader label="Loading title…" />;
  if (error) {
    return (
      <div className="container page-section">
        <ErrorState title="Title unavailable" message={error} onRetry={refetch} />
      </div>
    );
  }

  const video = data?.video;
  const related = data?.related || [];
  const resume = data?.resume;
  if (!video) return null;

  const inList = (user?.watchlist || []).includes(video._id);
  const resumePercent = resume ? progressPercent(resume.position, resume.duration) : 0;

  const handleList = async () => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: `/title/${video.slug || video._id}` } });
      return;
    }
    setListBusy(true);
    try {
      const result = await toggleWatchlist(video._id);
      toast.success(result.added ? "Added to My List" : "Removed from My List");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setListBusy(false);
    }
  };

  const handleDownload = async () => {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: `/title/${video.slug || video._id}` } });
      return;
    }
    setDownloading(true);
    try {
      const response = await api.get(`/stream/${video._id}/download`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${video.slug || "streamx-video"}.mp4`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Download started");
    } catch (err) {
      if (err.response?.data instanceof Blob) {
        toast.error("This title is not available for download.");
      } else {
        toast.error(getErrorMessage(err, "Download failed"));
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="details">
      <div className="details__backdrop">
        <img src={imageSrc(backdropFor(video))} alt="" />
        <div className="details__scrim" />
      </div>

      <div className="container details__content">
        <div className="details__poster">
          {posterFor(video) ? <img src={posterFor(video)} alt={`${video.title} poster`} /> : <div className="poster-fallback">{video.title}</div>}
        </div>

        <div className="details__copy">
          <p className="eyebrow">
            {video.contentType === "series" ? "STREAMX SERIES" : "STREAMX FILM"}
            {video.featured ? " · FEATURED" : ""}
          </p>
          <h1>{video.title}</h1>

          <div className="details__meta">
            {video.rating ? (
              <span className="meta-pill meta-pill--rating">
                <StarIcon width={13} height={13} /> {Number(video.rating).toFixed(1)}
              </span>
            ) : null}
            <span>{video.releaseYear}</span>
            <span className="dot" />
            <span>{video.maturityRating || "NR"}</span>
            <span className="dot" />
            <span>{video.genre}</span>
            <span className="dot" />
            <span>
              <ClockIcon width={14} height={14} /> {formatDuration(video.duration)}
            </span>
          </div>

          <p className="details__description">{video.description}</p>

          {Array.isArray(video.cast) && video.cast.length > 0 && (
            <p className="details__cast">
              <strong>Cast</strong> {video.cast.join(" · ")}
            </p>
          )}

          {Array.isArray(video.tags) && video.tags.length > 0 && (
            <div className="tag-row">
              {video.tags.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          )}

          {resume && (
            <div className="resume-banner">
              <div className="resume-banner__bar">
                <span style={{ width: `${resumePercent}%` }} />
              </div>
              <div>
                <strong>Pick up where you left off</strong>
                <span>
                  {formatDuration(resume.position)} of {formatDuration(resume.duration)} watched
                </span>
              </div>
            </div>
          )}

          <div className="details__actions">
            <Link
              to={`/watch/${video._id}${resume ? `?t=${Math.floor(resume.position)}` : ""}`}
              className="button button--primary button--lg"
            >
              <PlayIcon width={18} height={18} />
              {resume ? "Resume" : "Play now"}
            </Link>

            <button
              type="button"
              className={`button button--glass button--lg ${inList ? "is-active" : ""}`}
              onClick={handleList}
              disabled={listBusy}
            >
              {inList ? <CheckIcon width={18} height={18} /> : <PlusIcon width={18} height={18} />}
              {inList ? "In My List" : "Add to My List"}
            </button>

            {video.downloadable && (
              <button
                type="button"
                className="button button--icon button--lg"
                onClick={handleDownload}
                disabled={downloading}
                aria-label="Download this title"
                title="Download"
              >
                <DownloadIcon width={18} height={18} />
              </button>
            )}
          </div>

          <div className="details__tech">
            <span>HLS adaptive streaming</span>
            {video.availableQualities?.length > 0 && (
              <span>
                {video.availableQualities.map((quality) => quality.label).join(" · ")}
              </span>
            )}
            {video.subtitles?.length > 0 && (
              <span>
                Subtitles: {video.subtitles.map((subtitle) => subtitle.label || subtitle.lang).join(" · ")}
              </span>
            )}
            {video.processingStatus && video.processingStatus !== "ready" && (
              <span className="text-warn">Media processing: {video.processingStatus}</span>
            )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="container details__related">
          <div className="section-head">
            <div>
              <p className="eyebrow eyebrow--muted">MORE LIKE THIS</p>
              <h2>Related titles</h2>
            </div>
          </div>
          <div className="video-grid video-grid--related">
            {related.map((item) => (
              <VideoCard
                key={item._id}
                video={item}
                inList={(user?.watchlist || []).includes(item._id)}
                onToggleList={toggleList}
              />
            ))}
          </div>
        </section>
      )}

      <div className="container details__synopsis">
        <h2>About {video.title}</h2>
        <p>{truncate(video.description, 1200)}</p>
      </div>
    </div>
  );
}
