'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Hook para carga de datos asíncrona en páginas cliente.
 *
 * Resuelve dos problemas comunes en Next.js + React 18/19:
 *
 * 1. **Doble fetch en StrictMode** — React StrictMode ejecuta los efectos
 *    dos veces en desarrollo. El `pendingRef` garantiza que solo un fetch
 *    corra a la vez, ignorando el segundo disparo.
 *
 * 2. **Estado de carga mezclado** — Usar el mismo `isPending` de
 *    `useTransition` para datos Y para botones de acción deja los botones
 *    deshabilitados durante la carga inicial. Este hook tiene su propio
 *    `loading` independiente de cualquier acción de UI.
 *
 * @example
 * const { data: stats, loading, reload } = useData(
 *   obtenerEstadisticasSocios,
 *   { total: 0, esteMes: 0 }
 * );
 *
 * // Con Promise.all:
 * const { data, reload } = useData(async () => {
 *   const [stats, items] = await Promise.all([getStats(), getItems()]);
 *   return { stats, items };
 * }, { stats: defaultStats, items: [] });
 */
export function useData<T>(
  fetcher: () => Promise<T>,
  initial: T,
): { data: T; loading: boolean; reload: () => void } {
  const [data,    setData]    = useState<T>(initial);
  const [loading, setLoading] = useState(true);

  // Siempre llama la versión más reciente del fetcher sin redeclara reload
  const fetcherRef  = useRef(fetcher);
  // eslint-disable-next-line react-hooks/refs
  fetcherRef.current = fetcher;

  // Evita actualizar estado en un componente desmontado
  const mountedRef = useRef(false);

  // Previene fetches concurrentes (StrictMode, doble efecto, etc.)
  const pendingRef = useRef(false);

  const reload = useCallback(() => {
    if (pendingRef.current) return;   // ya hay un fetch en vuelo → ignorar
    pendingRef.current = true;
    setLoading(true);

    fetcherRef.current()
      .then((result) => {
        if (mountedRef.current) setData(result);
      })
      .catch((err: unknown) => {
        // Logea sin romper la UI; agregar manejo de error si se necesita
        console.error('[useData] fetch error:', err);
      })
      .finally(() => {
        pendingRef.current = false;
        if (mountedRef.current) setLoading(false);
      });
  }, []); // reload es estable — no tiene dependencias reactivas

  useEffect(() => {
    mountedRef.current = true;
    reload();
    return () => {
      mountedRef.current = false;
    };
  }, [reload]);

  return { data, loading, reload };
}
