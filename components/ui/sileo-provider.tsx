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

  // Detecta breakpoint mobile para posicionar el Toaster
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // theme="light" → description text es blanco → fill oscuro para legibilidad
  // theme="dark"  → description text es negro → fill claro para legibilidad
  const fill = theme === 'light' ? '#1e293b' : '#f8fafc';

  return (
    <Toaster
      position={isMobile ? 'bottom-center' : 'bottom-right'}
      theme={theme}
      offset={
        isMobile
          ? { bottom: 16 }
          : { bottom: 24, right: 24 }
      }
      options={{
        roundness: 18,
        fill,
      }}
    />
  );
}
