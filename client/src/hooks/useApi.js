import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../lib/api";

/**
 * Fetches data with loading/error/refetch states and protects against
 * state updates after unmount or after a newer request superseded this one.
 */
export function useApi(request, deps = [], { immediate = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(immediate);
  const [error, setError] = useState("");
  const requestRef = useRef(request);
  const sequence = useRef(0);

  requestRef.current = request;

  const run = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await requestRef.current();
      if (id === sequence.current) setData(result);
      return result;
    } catch (err) {
      if (id === sequence.current) {
        setError(getErrorMessage(err));
        setData(null);
      }
      throw err;
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!immediate) return;
    run().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, refetch: run, setData };
}

export default useApi;
