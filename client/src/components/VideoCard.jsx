import { Link } from "react-router-dom";
import { PlayIcon, PlusIcon, StarIcon, CheckIcon } from "./Icons";
import { posterFor } from "../lib/media";
import { formatDuration } from "../lib/format";

function VideoCard({
  video,
  index,
  progress = 0,
  inList = false,
  showRank = false,
  onToggleList,
}) {
  if (!video) return null;
  const href = `/title/${video.slug || video._id}`;

  return (
    <article className="video-card">
      <div className="video-card__poster">
        <Link
          to={href}
          className="video-card__poster-link"
          aria-label={`${video.title} details`}
        >
          {posterFor(video) ? (
            <img src={posterFor(video)} alt="" loading="lazy" decoding="async" />
          ) : (
            <div className="video-card__placeholder">{video.title?.slice(0, 1) || "S"}</div>
          )}
        </Link>

        <div className="video-card__shade" />

        {showRank && index !== undefined && (
          <span className="video-card__rank">{String(index + 1).padStart(2, "0")}</span>
        )}

        {video.featured && !showRank && <span className="badge badge--featured">Featured</span>}

        <div className="video-card__hover">
          <Link to={`/watch/${video._id}`} className="icon-button icon-button--solid" aria-label={`Play ${video.title}`}>
            <PlayIcon width={18} height={18} />
          </Link>
          {onToggleList ? (
            <button
              type="button"
              className={`icon-button icon-button--ghost ${inList ? "is-active" : ""}`}
              onClick={() => onToggleList(video)}
              aria-label={inList ? `Remove ${video.title} from My List` : `Add ${video.title} to My List`}
              title={inList ? "In My List" : "Add to My List"}
            >
              {inList ? <CheckIcon width={16} height={16} /> : <PlusIcon width={16} height={16} />}
            </button>
          ) : null}
        </div>

        {progress > 0 && (
          <div className="video-card__progress" aria-label={`${Math.round(progress)}% watched`}>
            <span style={{ width: `${Math.min(100, progress)}%` }} />
          </div>
        )}
      </div>

      <div className="video-card__info">
        <Link to={href} className="video-card__title">
          {video.title}
        </Link>
        <div className="video-card__meta">
          {video.releaseYear && <span>{video.releaseYear}</span>}
          <span className="dot" />
          <span>{video.genre}</span>
          {video.duration > 0 && (
            <>
              <span className="dot" />
              <span>{formatDuration(video.duration)}</span>
            </>
          )}
          {video.rating ? (
            <>
              <span className="dot" />
              <span className="video-card__rating">
                <StarIcon width={12} height={12} /> {Number(video.rating).toFixed(1)}
              </span>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default VideoCard;
