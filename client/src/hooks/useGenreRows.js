import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../lib/api";

/**
 * Loads the top catalogue genres and the titles inside them.
 *
 * Both calls hit live endpoints (GET /videos/genres and
 * GET /videos/genre/:genre), so a row only appears when the catalogue
 * really contains that genre.
 */
export default function useGenreRows(limit = 2, perGenre = 12) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError("");
      try {
        const genreResponse = await api.get("/videos/genres");
        const genres = (genreResponse.data?.data || []).slice(0, limit);

        const loaded = await Promise.all(
          genres.map(async (item) => {
            const response = await api.get(`/videos/genre/${encodeURIComponent(item.genre)}`, {
              params: { limit: perGenre },
            });
            return {
              genre: item.genre,
              count: item.count,
              videos: response.data?.data || [],
            };
          })
        );

        if (!cancelled) setRows(loaded.filter((row) => row.videos.length > 0));
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [limit, perGenre]);

  return { rows, loading, error };
}
