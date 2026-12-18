import { useCallback, useEffect, useRef, useState } from 'react';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { signal });
  if (!response.ok) {
    let message = 'Something went wrong while loading football data.';
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Keep the default message.
    }
    throw new ApiError(message, response.status);
  }
  return (await response.json()) as T;
}

interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: ApiError | null;
  reload: () => void;
}

export function useApi<T>(path: string | null): ApiState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [error, setError] = useState<ApiError | null>(null);
  const [tick, setTick] = useState(0);
  const cacheRef = useRef<Map<string, unknown>>(new Map());

  useEffect(() => {
    if (!path) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    const cached = cacheRef.current.get(path);
    if (cached !== undefined) {
      setData(cached as T);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    apiGet<T>(path, controller.signal)
      .then((result) => {
        cacheRef.current.set(path, result);
        setData(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const apiError =
          err instanceof ApiError
            ? err
            : new ApiError('The football data source did not answer. Try again shortly.', 0);
        setError(apiError);
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, tick]);

  const reload = useCallback(() => {
    if (path) cacheRef.current.delete(path);
    setTick((value) => value + 1);
  }, [path]);

  return { data, loading, error, reload };
}
