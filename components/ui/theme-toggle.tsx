'use client';

import { useEffect, useState } from 'react';

/**
 * Botón flotante para alternar entre modo claro y oscuro.
 * - Se posiciona fijo en la esquina superior derecha (top-4 right-4).
 * - Lee la preferencia del dispositivo en el primer render (el script
 *   inline en app/layout.tsx ya aplicó la clase .dark antes de pintar).
 * - Persiste la preferencia del usuario en localStorage['theme'].
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    // El inline script en layout.tsx ya aplicó .dark según OS/localStorage.
    setDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    setDark(next);
  }

  return (
    <button
      onClick={toggle}
      aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={dark ? 'Modo claro' : 'Modo oscuro'}
      className="
        fixed bottom-6 right-6 z-40
        w-8 h-8 rounded-full
        flex items-center justify-center
        bg-white/30 dark:bg-black/25
        border border-white/50 dark:border-white/15
        text-slate-600 dark:text-slate-300
        backdrop-blur-sm shadow-md
        hover:bg-white/50 dark:hover:bg-white/10
        hover:scale-110 active:scale-95
        transition-all duration-200
      "
    >
      {dark ? (
        /* Sol — modo oscuro activo → mostrar sol para ir a claro */
        <svg
          viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="w-[14px] h-[14px]"
        >
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2"    x2="12" y2="4"    />
          <line x1="12" y1="20"   x2="12" y2="22"   />
          <line x1="4.22" y1="4.22"   x2="5.64"  y2="5.64"  />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="2"  y1="12" x2="4"  y2="12" />
          <line x1="20" y1="12" x2="22" y2="12" />
          <line x1="4.22"  y1="19.78" x2="5.64"  y2="18.36" />
          <line x1="18.36" y1="5.64"  x2="19.78" y2="4.22"  />
        </svg>
      ) : (
        /* Luna — modo claro activo → mostrar luna para ir a oscuro */
        <svg
          viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="w-[14px] h-[14px]"
        >
          <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" />
        </svg>
      )}
    </button>
  );
}
