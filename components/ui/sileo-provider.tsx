'use client';

import 'sileo/styles.css';
import { Toaster } from 'sileo';
import { useEffect, useState } from 'react';

/**
 * Envuelve el <Toaster> de Sileo y sincroniza:
 * - Tema (clase `.dark` en <html>) en tiempo real via MutationObserver
 * - Posición responsiva: top-center en móvil/tablet (<1024px), top-right en desktop
 * - Fill alineado al design system: --panel-bg blanco en light, #131c2e en dark
 *
 * Nota Sileo: theme="dark" → texto oscuro (ideal para fill claro/light mode)
 *             theme="light" → texto claro (ideal para fill oscuro/dark mode)
 */
export function SileoProvider() {
  const [isDark, setIsDark] = useState(false);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState(false);

  // Sincroniza tema con la clase .dark del <html> en tiempo real
  useEffect(() => {
    const apply = () => setIsDark(document.documentElement.classList.contains('dark'));
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  // Detecta breakpoint desktop (≥1024px); mobile y tablet usan top-center
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsMobileOrTablet(!mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Light mode: panel blanco (#ffffff = --panel-bg) → Sileo theme="dark" (texto oscuro)
  // Dark mode:  panel oscuro (#131c2e = --panel-bg dark) → Sileo theme="light" (texto claro)
  const sileoTheme = isDark ? 'light' : 'dark';
  const fill = isDark ? '#131c2e' : '#ffffff';

  return (
    <Toaster
      position={isMobileOrTablet ? 'top-center' : 'top-right'}
      theme={sileoTheme}
      offset={
        isMobileOrTablet
          ? { top: 16 }
          : { top: 24, right: 24 }
      }
      options={{
        roundness: 18,
        fill,
      }}
    />
  );
}
