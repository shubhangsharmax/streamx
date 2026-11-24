import { Link } from "react-router-dom";
import { InfoIcon, PlayIcon, PlusIcon, CheckIcon, StarIcon } from "./Icons";
import { backdropFor } from "../lib/media";
import { formatDuration, truncate } from "../lib/format";

function Hero({ video, loading = false, inList = false, onToggleList }) {
  if (loading) {
    return (
      <section className="hero hero--loading" aria-busy="true">
        <div className="hero__backdrop skeleton" />
        <div className="hero__content">
          <div className="skeleton skeleton--line skeleton--short" />
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line skeleton--short" />
        </div>
      </section>
    );
  }

  if (!video) {
    return (
      <section className="hero hero--empty">
        <div className="hero__content">
          <p className="eyebrow">WELCOME TO STREAMX</p>
          <h1>Stories without limits.</h1>
          <p className="hero__description">
            The catalogue is empty right now. Add titles from the admin dashboard to light up the screen.
          </p>
        </div>
      </section>
    );
  }

  const backdrop = backdropFor(video);

  return (
    <section className="hero">
      {backdrop && (
        <div
          className="hero__backdrop"
          style={{ backgroundImage: `url("${backdrop}")` }}
          role="img"
          aria-label={`${video.title} backdrop`}
        />
      )}
      <div className="hero__vignette" />
      <div className="hero__content">
        <p className="eyebrow">
          <span className="eyebrow__mark">SX</span> StreamX Original
        </p>

        <h1 className="hero__title">{video.title}</h1>

        <div className="hero__meta">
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
          <span>{formatDuration(video.duration)}</span>
          {video.contentType === "series" && <span className="badge badge--outline">Series</span>}
        </div>

        <p className="hero__description">{truncate(video.description, 260)}</p>

        {Array.isArray(video.cast) && video.cast.length > 0 && (
          <p className="hero__cast">
            <strong>Starring</strong> {video.cast.slice(0, 4).join(" · ")}
          </p>
        )}

        <div className="hero__actions">
          <Link to={`/watch/${video._id}`} className="button button--primary button--lg">
            <PlayIcon width={18} height={18} /> Play now
          </Link>
          <Link to={`/title/${video.slug || video._id}`} className="button button--glass button--lg">
            <InfoIcon width={18} height={18} /> More info
          </Link>
          {onToggleList && (
            <button
              type="button"
              className={`button button--icon button--lg ${inList ? "is-active" : ""}`}
              onClick={onToggleList}
              aria-label={inList ? "Remove from My List" : "Add to My List"}
              title={inList ? "In My List" : "Add to My List"}
            >
              {inList ? <CheckIcon width={18} height={18} /> : <PlusIcon width={18} height={18} />}
            </button>
          )}
        </div>
      </div>

      <div className="hero__fade" />
      <div className="hero__index" aria-hidden="true">
        FEATURED <span>01</span>
      </div>
    </section>
  );
}

export default Hero;
