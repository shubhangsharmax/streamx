import { Link } from "react-router-dom";
import api from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useToast } from "../context/ToastContext";
import { EmptyState, ErrorState, PageLoader } from "../components/Loader";
import { PlayIcon, TrashIcon } from "../components/Icons";
import { imageSrc, thumbnailFor } from "../lib/media";
import { formatDuration, progressPercent } from "../lib/format";

export default function History() {
  const toast = useToast();
  const { data, loading, error, refetch } = useApi(
    () => api.get("/history?limit=60").then((response) => response.data.data),
    []
  );

  const remove = async (videoId) => {
    try {
      await api.delete(`/history/${videoId}`);
      toast.success("Removed from history");
      refetch().catch(() => {});
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not remove that entry");
    }
  };

  const clearAll = async () => {
    if (!window.confirm("Clear your entire watch history? This cannot be undone.")) return;
    try {
      await api.delete("/history");
      toast.success("Watch history cleared");
      refetch().catch(() => {});
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not clear history");
    }
  };

  if (loading) return <PageLoader label="Loading your history…" />;

  const entries = data || [];

  return (
    <div className="page container">
      <header className="page-head">
        <div>
          <p className="eyebrow">YOUR VIEWING</p>
          <h1>Watch history</h1>
          <p className="page-head__subtitle">Resume where you left off on any device.</p>
        </div>
        {entries.length > 0 && (
          <button type="button" className="button button--glass button--sm" onClick={clearAll}>
            <TrashIcon width={16} height={16} /> Clear all
          </button>
        )}
      </header>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : entries.length === 0 ? (
        <EmptyState
          title="Nothing watched yet"
          message="Titles you start watching will appear here with your progress."
          action={
            <Link to="/" className="button button--primary">
              Find something to watch
            </Link>
          }
        />
      ) : (
        <div className="history-list">
          {entries.map((entry) => {
            const percent = progressPercent(entry.progress, entry.duration);
            return (
              <article className="history-row" key={entry._id}>
                <Link to={`/title/${entry.video.slug || entry.video._id}`} className="history-row__thumb">
                  <img src={imageSrc(thumbnailFor(entry.video))} alt="" loading="lazy" />
                  <span className="history-row__play">
                    <PlayIcon width={16} height={16} />
                  </span>
                  <span className="history-row__progress">
                    <span style={{ width: `${percent}%` }} />
                  </span>
                </Link>

                <div className="history-row__copy">
                  <Link to={`/title/${entry.video.slug || entry.video._id}`}>
                    <h3>{entry.video.title}</h3>
                  </Link>
                  <p>
                    {entry.video.genre} · {entry.video.releaseYear} · {formatDuration(entry.video.duration)}
                  </p>
                  <div className="history-row__status">
                    <span>{percent}% watched</span>
                    <span className="dot" />
                    <span>{new Date(entry.lastWatchedAt).toLocaleString()}</span>
                    {entry.completed && <span className="badge badge--success">Completed</span>}
                  </div>
                </div>

                <div className="history-row__actions">
                  <Link
                    to={`/watch/${entry.video._id}${entry.completed ? "" : `?t=${Math.max(0, Math.floor(entry.progress))}`}`}
                    className="button button--primary button--sm"
                  >
                    <PlayIcon width={15} height={15} /> {entry.completed ? "Watch again" : "Resume"}
                  </Link>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => remove(entry.video._id)}
                    aria-label={`Remove ${entry.video.title} from history`}
                  >
                    <TrashIcon width={17} height={17} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
