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
          dark:bg-white/5 dark:hover:bg-white/10 dark:border-white/10
          transition-all duration-300 py-2 flex items-center justify-center gap-2"
      >
        <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-in-out"></span>
        <span className="material-symbols-outlined text-[18px] text-red-500 group-hover:text-red-600 dark:text-slate-300 dark:group-hover:text-white transition-colors">logout</span>
        <span className="text-xs font-bold text-red-500 group-hover:text-red-600 dark:text-slate-300 dark:group-hover:text-white uppercase tracking-wider transition-colors">Log Out</span>
      </button>
    </form>
  );
}
