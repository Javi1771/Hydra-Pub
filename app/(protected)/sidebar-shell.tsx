'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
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
  // collapsed solo aplica en desktop (≥ 1024px); en tablet se comporta como móvil (overlay)
  // Iniciar siempre en false (SSR-safe) y ajustar tras hidratación con useEffect
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Ajustar collapsed tras hidratación (evita mismatch SSR/client)
  useEffect(() => {
    setCollapsed(window.innerWidth >= 1024 && window.innerWidth < 1280);
  }, []);

  // Cerrar sidebar en mobile/tablet al navegar
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMobileOpen(false);
  }, [pathname]);

  // Cerrar overlay al redimensionar a desktop
  useEffect(() => {
    function handleResize() {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const initials =
    usuario.nombre.charAt(0).toUpperCase() +
    usuario.apellidos.charAt(0).toUpperCase();

  return (
    <>
      {/* ── Backdrop — visible en mobile y tablet (< 1024px) ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ── Botón hamburguesa (< 1024px: mobile y tablet) ── */}
      <button
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir menú"
        className={`
          fixed top-3 left-3 z-50 w-10 h-10 flex items-center justify-center rounded-xl
          bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm
          border border-slate-200 dark:border-slate-700
          shadow-sm hover:shadow-md
          lg:hidden transition-all duration-200
          ${mobileOpen ? 'opacity-0 pointer-events-none scale-90' : 'opacity-100 scale-100'}
        `}
      >
        <span className="material-symbols-outlined text-[20px] text-slate-600 dark:text-slate-300">
          menu
        </span>
      </button>

      {/* ── Sidebar ── */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40
          lg:relative lg:z-20 lg:h-screen
          flex flex-col glass-sidebar shrink-0
          transition-transform lg:transition-[width] duration-300 ease-in-out
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
          ${collapsed ? 'lg:w-[68px] w-72' : 'w-72'}
        `}
      >
        {/* ── Barra de acento superior ── */}
        <div className="absolute top-0 left-0 right-0 h-[3px] z-10"
          style={{ background: 'linear-gradient(90deg, #1337ec 0%, #38bdf8 60%, #4cc9f0 100%)' }}
        />

        {/* ── Botón cerrar (< 1024px, dentro del sidebar) ── */}
        <button
          onClick={() => setMobileOpen(false)}
          aria-label="Cerrar menú"
          className="absolute top-3 right-3 z-30 p-1.5 rounded-lg
            text-slate-400 hover:text-slate-600 dark:hover:text-slate-200
            hover:bg-slate-100 dark:hover:bg-white/10
            transition-colors lg:hidden"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>

        {/* ── Toggle colapsar (solo desktop ≥ 1024px) ── */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? 'Expandir sidebar' : 'Contraer sidebar'}
          className="hidden lg:flex absolute -right-3 top-[72px] z-30 w-6 h-6 rounded-full
            bg-white dark:bg-slate-800
            border border-slate-200 dark:border-slate-700
            items-center justify-center shadow-md
            hover:scale-110 transition-transform duration-200"
        >
          <span
            className={`material-symbols-outlined text-[15px] text-slate-500 dark:text-slate-400
              transition-transform duration-300 ${collapsed ? 'rotate-180' : 'rotate-0'}`}
          >
            chevron_left
          </span>
        </button>

        {/* ── Logo + Identidad ── */}
        <div className={`shrink-0 flex flex-col items-center pt-7 pb-4 transition-all duration-300 ${collapsed ? 'lg:px-2 px-6' : 'px-6'}`}>

          {/* Icono mini — solo cuando collapsed en desktop */}
          <div className={`hidden lg:flex justify-center w-full
            overflow-hidden transition-all duration-300 ease-in-out
            ${collapsed ? 'max-h-[52px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'}`}
          >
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
          </div>

          {/* Badge logo + nombre — siempre en mobile/tablet, animado en desktop */}
          <div className={`flex flex-col items-center gap-2 w-full
            overflow-hidden transition-all duration-300 ease-in-out
            ${collapsed ? 'lg:max-h-0 lg:opacity-0 lg:pointer-events-none' : 'max-h-[220px] opacity-100'}`}
          >
            <Link href="/dashboard" className="block group w-full">
              <div
                className="p-[1.5px] rounded-2xl overflow-hidden will-change-transform
                  shadow-sm dark:shadow-black/40
                  transition-shadow duration-300 group-hover:shadow-md group-hover:shadow-sky-400/20"
                style={{ background: 'linear-gradient(135deg,rgba(56,189,248,.60) 0%,rgba(12,109,140,.80) 50%,rgba(10,79,111,.90) 100%)' }}
              >
                <div className="rounded-[14px] px-3 py-2 backdrop-blur-md bg-[#071530]/85">
                  <Image
                    src="/logos/logo_hydra_modo_oscuro.png"
                    alt="Hydra"
                    width={220}
                    height={93}
                    priority
                    className="h-auto w-full mix-blend-screen"
                  />
                </div>
              </div>
            </Link>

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
        </div>

        {/* ── Divisor ── */}
        <div className={`shrink-0 ${collapsed ? 'lg:mx-3 px-5' : 'px-5'} pb-2`}>
          {collapsed ? (
            <>
              <div className="hidden lg:block h-px bg-slate-200 dark:bg-white/[0.06] mb-2" />
              <div className="lg:hidden flex items-center gap-2">
                <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-600 tracking-[0.12em] uppercase">Menú</span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-600 tracking-[0.12em] uppercase">
                Menú
              </span>
              <div className="flex-1 h-px bg-slate-200 dark:bg-white/[0.06]" />
            </div>
          )}
        </div>

        {/* ── Navigation ── */}
        <div
          className={`flex-1 overflow-y-auto pb-4 transition-all duration-300 ${collapsed ? 'lg:px-2 px-4' : 'px-4'}`}
          style={{ scrollbarWidth: 'none' }}
        >
          <SidebarNav collapsed={collapsed} />
        </div>

        {/* ── Footer ── */}
        <div className={`border-t border-[var(--glass-panel-border)] transition-all duration-300 ${collapsed ? 'lg:p-3 p-4' : 'p-4'}`}>
          {collapsed ? (
            /* Modo compacto — solo desktop colapsado */
            <div className="hidden lg:flex flex-col items-center gap-3">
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
                    bg-red-50 hover:bg-red-100
                    border border-red-200
                    dark:text-red-400 dark:hover:text-red-300
                    dark:bg-red-950/30 dark:hover:bg-red-900/40
                    dark:border-red-800/60 dark:hover:border-red-700
                    transition-colors duration-200"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                </button>
              </form>
            </div>
          ) : null}

          {/* Card expandida (siempre en mobile/tablet, en desktop cuando no colapsado) */}
          <div className={`rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/60 ${collapsed ? 'lg:hidden' : ''}`}>
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[12px] text-[var(--color-primary)] dark:text-sky-400">
                  water_drop
                </span>
                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tracking-wider uppercase">
                  Hydra
                </span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] text-slate-400 dark:text-slate-500">En línea</span>
              </div>
            </div>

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
        </div>
      </aside>
    </>
  );
}
