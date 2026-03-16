'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'theme';

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  // On mount: read stored preference, fall back to OS preference
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    let isDark: boolean;

    if (stored === 'dark') {
      isDark = true;
    } else if (stored === 'light') {
      isDark = false;
    } else {
      // No stored preference → mirror OS setting
      isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    document.documentElement.classList.toggle('dark', isDark);
    setDark(isDark);
  }, []);

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem(STORAGE_KEY, next ? 'dark' : 'light');
    setDark(next);
  }

  return (
    <button
      onClick={toggle}
      aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={dark ? 'Modo claro' : 'Modo oscuro'}
      className="absolute top-5 right-5 z-30 w-9 h-9 rounded-full flex items-center justify-center
        transition-all duration-200
        bg-white/25 dark:bg-white/10
        border border-white/40 dark:border-white/20
        text-slate-700 dark:text-slate-200
        hover:bg-white/40 dark:hover:bg-white/20
        backdrop-blur-md shadow-sm"
    >
      {dark ? (
        /* Sun */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="2"    x2="12" y2="4" />
          <line x1="12" y1="20"   x2="12" y2="22" />
          <line x1="4.22" y1="4.22"   x2="5.64"  y2="5.64" />
          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <line x1="2"  y1="12" x2="4"  y2="12" />
          <line x1="20" y1="12" x2="22" y2="12" />
          <line x1="4.22"  y1="19.78" x2="5.64"  y2="18.36" />
          <line x1="18.36" y1="5.64"  x2="19.78" y2="4.22" />
        </svg>
      ) : (
        /* Moon */
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
          <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" />
        </svg>
      )}
    </button>
  );
}
