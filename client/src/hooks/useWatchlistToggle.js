import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

/**
 * Shared "add / remove from My List" action.
 *
 * Keeps one implementation of the behaviour (auth redirect, optimistic
 * server call, feedback toast) for the hero, the card hover actions and
 * the catalogue grids.
 */
export default function useWatchlistToggle() {
  const { isAuthenticated, toggleWatchlist } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  return useCallback(
    async (video) => {
      if (!video) return;

      if (!isAuthenticated) {
        navigate("/login", { state: { from: `/title/${video.slug || video._id}` } });
        return;
      }

      try {
        const result = await toggleWatchlist(video._id);
        toast.success(result?.added ? "Added to My List" : "Removed from My List");
      } catch (error) {
        toast.error(error?.message || "Could not update My List");
      }
    },
    [isAuthenticated, toggleWatchlist, toast, navigate]
  );
}
