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
      className={`relative z-20 h-screen flex flex-col glass-sidebar shrink-0 transition-[width] duration-300 ease-in-out ${
        collapsed ? 'w-[68px]' : 'w-72'
      }`}
    >
      {/* ── Barra de acento superior (brand gradient) ── */}
      <div className="absolute top-0 left-0 right-0 h-[3px] z-10"
        style={{ background: 'linear-gradient(90deg, #1337ec 0%, #38bdf8 60%, #4cc9f0 100%)' }}
      />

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

      {/* ── Logo + Identidad (fijo, no scrollea) ── */}
      <div className={`shrink-0 flex flex-col items-center pt-7 pb-4 transition-all duration-300 ${collapsed ? 'px-2' : 'px-6'}`}>
        {collapsed ? (
          /* Modo colapsado: icono de marca compacto */
          <Link
            href="/dashboard"
            title="Hydra — Ir al dashboard"
            className="w-10 h-10 rounded-xl flex items-center justify-center
              bg-gradient-to-br from-[var(--color-primary)]/15 to-sky-500/10
              dark:from-[var(--color-primary)]/25 dark:to-sky-400/10
              border border-[var(--color-primary)]/20 dark:border-sky-500/20
              hover:scale-105 transition-transform duration-200 shadow-sm"
          >
            <span className="material-symbols-outlined text-[20px] text-[var(--color-primary)] dark:text-sky-400">
              water_drop
            </span>
          </Link>
        ) : (
          /* Modo expandido: logo completo + nombre organización */
          <div className="flex flex-col items-center gap-2 w-full">
            <Link href="/dashboard" className="block">
              <Image
                src="/logos/logo_hydra_modo_claro.png"
                alt="Hydra"
                width={220}
                height={93}
                priority
                className="block dark:hidden h-auto w-[190px]"
              />
              <Image
                src="/logos/logo_hydra_modo_oscuro.png"
                alt="Hydra"
                width={220}
                height={93}
                priority
                className="hidden dark:block h-auto w-[190px]"
              />
            </Link>

            {/* Nombre de la organización */}
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full
              bg-slate-100 dark:bg-white/5
              border border-slate-200 dark:border-white/8">
              <span className="material-symbols-outlined text-[11px] text-slate-400 dark:text-slate-500">
                location_on
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-wide">
                Pozo de Agua · Cazadero
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ── Divisor con etiqueta de sección ── */}
      {!collapsed && (
        <div className="shrink-0 px-5 pb-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-600 tracking-[0.12em] uppercase">
              Menú
            </span>
            <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
          </div>
        </div>
      )}
      {collapsed && <div className="shrink-0 mx-3 h-px bg-slate-200 dark:bg-white/[0.06] mb-2" />}

      {/* ── Navigation (scrolleable si el contenido no cabe) ── */}
      <div
        className={`flex-1 overflow-y-auto pb-4 transition-all duration-300 ${collapsed ? 'px-2' : 'px-4'}`}
        style={{ scrollbarWidth: 'none' }}
      >
        <SidebarNav collapsed={collapsed} />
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
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/60">
            {/* Encabezado de la card con mini brand */}
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[12px] text-[var(--color-primary)] dark:text-sky-400">
                  water_drop
                </span>
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                  Hydra
                </span>
              </div>
              {/* Indicador online */}
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] text-slate-400 dark:text-slate-500">En línea</span>
              </div>
            </div>

            {/* Info del usuario */}
            <div className="p-3 bg-white dark:bg-slate-800/60 flex flex-col gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                    <span className="text-sm font-semibold text-slate-700 dark:text-zinc-300">
                      {initials}
                    </span>
                  </div>
                  <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 dark:bg-emerald-500 border border-white dark:border-slate-800" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-slate-800 dark:text-white text-sm font-semibold tracking-wide truncate">
                    {usuario.nombre} {usuario.apellidos}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 text-xs capitalize truncate">
                    {usuario.role}
                  </span>
                </div>
              </div>
              <LogoutButton />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
