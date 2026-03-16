'use client';

import { useEffect, useState } from 'react';

export function HeaderDate() {
  const [label, setLabel] = useState('');

  useEffect(() => {
    const now = new Date();
    const fecha = now.toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    // Capitalizar primera letra
    setLabel(fecha.charAt(0).toUpperCase() + fecha.slice(1));
  }, []);

  if (!label) return null;

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg
      bg-slate-100 dark:bg-white/5
      border border-slate-200 dark:border-white/8
      text-slate-500 dark:text-slate-400">
      <span className="material-symbols-outlined text-[16px]">calendar_today</span>
      <span className="text-[13px] font-medium">{label}</span>
    </div>
  );
}
