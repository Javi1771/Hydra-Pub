'use client';

import 'sileo/styles.css';
import { Toaster } from 'sileo';
import { useEffect, useState } from 'react';

/**
 * Envuelve el <Toaster> de Sileo y sincroniza:
 * - Tema (clase `.dark` en <html>)
 * - Posición responsiva (bottom-right en desktop, bottom-center en mobile)
 * - Fill correcto según tema para garantizar legibilidad del texto
 */
export function SileoProvider() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isMobile, setIsMobile] = useState(false);

  // Sincroniza tema con la clase .dark del <html>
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

  // Detecta breakpoint desktop (≥1024px); mobile y tablet usan top-center
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsMobile(!mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // theme="light" → description text es blanco → fill oscuro para legibilidad
  // theme="dark"  → description text es negro → fill claro para legibilidad
  const fill = theme === 'light' ? '#1e293b' : '#f8fafc';

  return (
    <Toaster
      position={isMobile ? 'top-center' : 'top-right'}
      theme={theme}
      offset={
        isMobile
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
