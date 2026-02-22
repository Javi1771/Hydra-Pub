'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { SidebarNav } from './sidebar-nav';
import { LogoutButton } from '@/components/auth/logout-button';
import { logout } from '@/app/(auth)/login/actions';

interface SidebarShellProps {
  usuario: {
    nombre: string;
    apellidos: string;
    role: string;
  };
}

export function SidebarShell({ usuario }: SidebarShellProps) {
  const [collapsed, setCollapsed] = useState(false);

  const initials =
    usuario.nombre.charAt(0).toUpperCase() +
    usuario.apellidos.charAt(0).toUpperCase();

  return (
    <aside
      className={`relative z-20 h-screen flex flex-col justify-between glass-sidebar shrink-0 transition-[width] duration-300 ease-in-out ${
        collapsed ? 'w-[68px]' : 'w-72'
      }`}
    >
      {/* ── Toggle button — en el borde derecho ── */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? 'Expandir sidebar' : 'Contraer sidebar'}
        className="absolute -right-3 top-[72px] z-30 w-6 h-6 rounded-full
          bg-white dark:bg-slate-800
          border border-slate-200 dark:border-slate-700
          flex items-center justify-center shadow-md
          hover:scale-110 transition-transform duration-200"
      >
        <span
          className={`material-symbols-outlined text-[15px] text-slate-500 dark:text-slate-400
            transition-transform duration-300 ${collapsed ? 'rotate-180' : 'rotate-0'}`}
        >
          chevron_left
        </span>
      </button>

      {/* ── Header — logo + nav ── */}
      <div className="flex flex-col overflow-hidden py-6 flex-1">

        {/* Logo */}
        <div className={`flex justify-center mb-8 transition-all duration-300 ${collapsed ? 'px-2' : 'px-6'}`}>
          {collapsed ? (
            <Link
              href="/dashboard"
              title="Ir al dashboard"
              className="w-9 h-9 rounded-xl flex items-center justify-center
                bg-[var(--color-primary)]/10 dark:bg-[var(--color-primary)]/20
                border border-[var(--color-primary)]/20 dark:border-[var(--color-primary)]/30"
            >
              <span className="text-sm font-black text-[var(--color-primary)] dark:text-blue-400 tracking-widest">H</span>
            </Link>
          ) : (
            <Link href="/dashboard" className="block">
              <Image
                src="/logos/logo_hydra_modo_claro.png"
                alt="Hydra"
                width={220}
                height={93}
                priority
                className="block dark:hidden h-auto w-[200px]"
              />
              <Image
                src="/logos/logo_hydra_modo_oscuro.png"
                alt="Hydra"
                width={220}
                height={93}
                priority
                className="hidden dark:block h-auto w-[200px]"
              />
            </Link>
          )}
        </div>

        {/* Navigation */}
        <div className={`transition-all duration-300 ${collapsed ? 'px-2' : 'px-4'}`}>
          <SidebarNav collapsed={collapsed} />
        </div>
      </div>

      {/* ── Footer — usuario + logout ── */}
      <div className={`border-t border-[var(--glass-panel-border)] transition-all duration-300 ${collapsed ? 'p-3' : 'p-4'}`}>
        {collapsed ? (
          /* Modo compacto: avatar + icono logout */
          <div className="flex flex-col items-center gap-3">
            <div
              title={`${usuario.nombre} ${usuario.apellidos}`}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center"
            >
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                {initials}
              </span>
            </div>
            <form action={logout} className="w-full flex justify-center">
              <button
                type="submit"
                title="Cerrar sesión"
                className="w-9 h-9 rounded-lg flex items-center justify-center
                  text-red-500 hover:text-red-600
                  bg-red-50 hover:bg-red-100 dark:bg-white/5 dark:hover:bg-white/10
                  border border-red-200 dark:border-white/10
                  transition-colors duration-200"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>
              </button>
            </form>
          </div>
        ) : (
          /* Modo expandido: card completa */
          <div className="rounded-xl p-4 flex flex-col gap-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <span className="text-sm font-semibold text-slate-700 dark:text-zinc-300">
                    {initials}
                  </span>
                </div>
                <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 dark:bg-emerald-500 border border-white dark:border-black"></div>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-slate-800 dark:text-white text-sm font-semibold tracking-wide truncate">
                  {usuario.nombre} {usuario.apellidos}
                </span>
                <span className="text-slate-500 dark:text-slate-400 text-xs truncate">
                  {usuario.role}
                </span>
              </div>
            </div>
            <LogoutButton />
          </div>
        )}
      </div>
    </aside>
  );
}
