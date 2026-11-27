import { Link } from "react-router-dom";
import api from "../lib/api";
import { useApi } from "../hooks/useApi";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { CardGridSkeleton, EmptyState, ErrorState } from "../components/Loader";
import VideoCard from "../components/VideoCard";
import useWatchlistToggle from "../hooks/useWatchlistToggle";
import { useState } from "react";

export default function MyList() {
  const { user, toggleWatchlist } = useAuth();
  const toast = useToast();
  const toggleList = useWatchlistToggle();
  const [removing, setRemoving] = useState("");

  const { data, loading, error, refetch } = useApi(
    () => api.get("/watchlist?limit=60").then((response) => response.data.data),
    []
  );

  const remove = async (videoId) => {
    setRemoving(videoId);
    try {
      await toggleWatchlist(videoId);
      toast.success("Removed from My List");
      refetch().catch(() => {});
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRemoving("");
    }
  };

  const videos = data || [];

  return (
    <div className="page container">
      <header className="page-head">
        <div>
          <p className="eyebrow">SAVED FOR LATER</p>
          <h1>My List</h1>
          <p className="page-head__subtitle">
            {videos.length > 0 ? `${videos.length} title${videos.length === 1 ? "" : "s"} saved to your profile.` : "Everything you save appears here."}
          </p>
        </div>
      </header>

      {loading ? (
        <CardGridSkeleton count={8} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : videos.length === 0 ? (
        <EmptyState
          title="Your list is empty"
          message="Tap the + button on any title to keep it here for later."
          action={
            <Link to="/movies" className="button button--primary">
              Browse movies
            </Link>
          }
        />
      ) : (
        <div className="video-grid video-grid--catalogue">
          {videos.map((video) => (
            <div key={video._id} className="list-item">
              <VideoCard
                video={video}
                inList={(user?.watchlist || []).includes(video._id)}
                onToggleList={toggleList}
              />
              <button
                type="button"
                className="list-item__remove"
                onClick={() => remove(video._id)}
                disabled={removing === video._id}
              >
                {removing === video._id ? "Removing…" : "Remove"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
