import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "./Icons";
import VideoCard from "./VideoCard";
import { RowSkeleton } from "./Loader";

function VideoRow({
  title,
  subtitle,
  videos = [],
  loading = false,
  viewAllTo,
  progressById = {},
  watchlist = [],
  onToggleList,
}) {
  const scroller = useRef(null);
  const [offset, setOffset] = useState(0);

  const scroll = (direction) => {
    const node = scroller.current;
    if (!node) return;
    const amount = Math.round(node.clientWidth * 0.8) * direction;
    node.scrollBy({ left: amount, behavior: "smooth" });
    setOffset(node.scrollLeft + amount);
  };

  if (!loading && videos.length === 0) return null;

  return (
    <section className="video-row-section">
      <div className="section-head">
        <div>
          {subtitle && <p className="eyebrow eyebrow--muted">{subtitle}</p>}
          <h2>{title}</h2>
        </div>
        <div className="section-head__actions">
          {viewAllTo && (
            <Link className="text-link" to={viewAllTo}>
              View all
            </Link>
          )}
          <div className="row-arrows">
            <button type="button" className="round-button" onClick={() => scroll(-1)} aria-label={`Scroll ${title} left`}>
              <ChevronLeft width={18} height={18} />
            </button>
            <button type="button" className="round-button" onClick={() => scroll(1)} aria-label={`Scroll ${title} right`}>
              <ChevronRight width={18} height={18} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <RowSkeleton />
      ) : (
        <div
          className="video-row"
          ref={scroller}
          data-offset={offset > 0 ? "scrolled" : "start"}
          role="list"
        >
          {videos.map((video, index) => (
            <div className="video-row__item" key={video._id} role="listitem">
              <VideoCard
                video={video}
                index={index}
                progress={progressById[video._id] || 0}
                inList={watchlist.includes(video._id)}
                onToggleList={onToggleList}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default VideoRow;
