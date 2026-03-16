'use client';

import 'sileo/styles.css';
import { Toaster } from 'sileo';
import { useEffect, useState } from 'react';

/**
 * Envuelve el <Toaster> de Sileo y sincroniza su tema
 * con el modo oscuro/claro de la app (clase `.dark` en <html>).
 */
export function SileoProvider() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const apply = () =>
      setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');

    apply(); // estado inicial

    // Observa cambios de clase en <html> para sincronizar con el toggle de tema
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  return (
    <Toaster
      position="bottom-right"
      theme={theme}
      offset={{ bottom: 24, right: 24 }}
      options={{ roundness: 14 }}
    />
  );
}
