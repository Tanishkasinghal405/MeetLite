import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data and ignores out-of-date responses (for example while typing in a search box). */
export function useAsync(loader, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    latest.current += 1;
    const ticket = latest.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await loader();
      if (ticket === latest.current) setState({ data, error: '', loading: false });
    } catch (error) {
      if (ticket === latest.current) setState({ data: null, error: error.message, loading: false });
    }
    // The caller decides when the loader changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  return { ...state, reload };
}
