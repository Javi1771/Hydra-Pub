'use client';

import 'sileo/styles.css';
import { Toaster } from 'sileo';
import { useEffect, useState } from 'react';

/**
 * Envuelve el <Toaster> de Sileo y sincroniza:
 * - Tema (clase `.dark` en <html>) en tiempo real via MutationObserver
 * - Posición responsiva: top-center en móvil/tablet (<1024px), top-right en desktop
 *
 * Convención de Sileo (INVERTIDA respecto a lo intuitivo):
 *   theme="light" → fill oscuro (#1a1a1a) + texto blanco → para apps en MODO CLARO
 *   theme="dark"  → fill claro (#f2f2f2) + texto negro  → para apps en MODO OSCURO
 *
 * NO se pasa `fill` en options para que Sileo use THEME_FILLS[resolvedTheme]
 * directamente. Esto garantiza que el fondo se actualice en tiempo real incluso
 * en notificaciones ya visibles cuando el usuario cambia el tema.
 */
export function SileoProvider() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);

  // Sincroniza tema con la clase .dark del <html> en tiempo real
  useEffect(() => {
    const apply = () =>
      setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // Detecta breakpoint desktop (≥1024px); móvil y tablet usan top-center
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsMobileOrTablet(!mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return (
    <Toaster
      position={isMobileOrTablet ? 'top-center' : 'top-right'}
      theme={theme}
      offset={
        isMobileOrTablet
          ? { top: 16 }
          : { top: 24, right: 24 }
      }
      options={{
        roundness: 18,
      }}
    />
  );
}
