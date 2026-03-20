'use client';

import { logout } from '@/app/(auth)/login/actions';
import { Button } from '@/components/ui/button';

export function LogoutButton() {
  return (
    <form action={logout} className="w-full">
      <button
        type="submit"
        className="w-full group relative overflow-hidden rounded-lg
          bg-red-50 hover:bg-red-100 border border-red-200
          dark:bg-red-950/30 dark:hover:bg-red-900/40 dark:border-red-800/60 dark:hover:border-red-700
          transition-all duration-300 py-2 flex items-center justify-center gap-2"
      >
        <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out"></span>
        <span className="material-symbols-outlined text-[18px] text-red-500 group-hover:text-red-600 dark:text-red-400 dark:group-hover:text-red-300 transition-colors">logout</span>
        <span className="text-xs font-bold text-red-500 group-hover:text-red-600 dark:text-red-400 dark:group-hover:text-red-300 uppercase tracking-wider transition-colors">Log Out</span>
      </button>
    </form>
  );
}
