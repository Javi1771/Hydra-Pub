'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { LogoutButton } from '@/components/auth/logout-button';

// ─── Navegación ───────────────────────────────────────────────────────────────

const NAV = [
  { label: 'Dashboard',          href: '/dashboard',             icon: 'dashboard'                   },
  { label: 'Asambleas',          href: '/asambleas',             icon: 'groups',       isNew: true   },
  { label: 'Análisis de Datos',  href: '/analisis-datos',        icon: 'bar_chart',    isNew: true   },
  { label: 'Registro de Socios', href: '/registro-socios',       icon: 'group'                       },
  { label: 'Contratos',          href: '/contratos',             icon: 'description',  isNew: true   },
  { label: 'Conceptos de Cargo', href: '/conceptos-cargo',       icon: 'receipt_long'                },
  { label: 'Lecturas',           href: '/lecturas',              icon: 'speed'                       },
  { label: 'Recibos',            href: '/recibos',               icon: 'receipt_long'                },
  { label: 'Corte de Caja',      href: '/caja',                  icon: 'point_of_sale'               },
  { label: 'Cooperaciones',      href: '/cooperaciones-mayores', icon: 'handshake',    isNew: true   },
  { label: 'Almacén',            href: '/almacen',               icon: 'inventory_2',  isNew: true   },
  { label: 'API Tester',         href: '/api-tester',            icon: 'api'                         },
];

// ─── Constantes ───────────────────────────────────────────────────────────────

const W_OPEN     = 240;   // sidebar expandido
const W_CLOSED   = 64;    // sidebar contraído
const ICON_LEFT  = 21;    // margen izquierdo del ícono (centra 22px en 64px → (64-22)/2=21)
const EASING     = 'cubic-bezier(0.4, 0, 0.2, 1)';
const DUR_W      = '260ms';
const DUR_FADE   = '180ms';

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  usuario: { nombre: string; apellidos: string; role: string };
}

// ─── Componente ───────────────────────────────────────────────────────────────

export function SidebarShell({ usuario }: Props) {
  const [open, setOpen] = useState(true);
  const pathname = usePathname();

  const initials =
    usuario.nombre.charAt(0).toUpperCase() +
    usuario.apellidos.charAt(0).toUpperCase();

  const w = open ? W_OPEN : W_CLOSED;

  // Estilo de transición para elementos que deben fundirse con el sidebar
  const fadeStyle = {
    opacity: open ? 1 : 0,
    transition: `opacity ${open ? DUR_FADE : '120ms'} ${EASING}`,
    // Pequeño delay al abrir para que el fade entre después de que el sidebar se expanda
    transitionDelay: open ? '80ms' : '0ms',
    pointerEvents: (open ? 'auto' : 'none') as React.CSSProperties['pointerEvents'],
  };

  return (
    <>
      {/*
        ── SPACER ──────────────────────────────────────────────────────────────
        Div vacío en el flujo flex. Mueve el main content al animarse.
        Al no tener hijos, el layout reflow que genera es mínimo.
      */}
      <div
        aria-hidden
        style={{
          width: w,
          flexShrink: 0,
          transition: `width ${DUR_W} ${EASING}`,
        }}
      />

      {/*
        ── SIDEBAR ─────────────────────────────────────────────────────────────
        position:fixed → fuera del flujo → no genera layout reflow externo.
        overflow:hidden → recorta el contenido al ancho actual.
        La animación de width solo repinta el sidebar, nunca el main content.
      */}
      <aside
        className="fixed top-0 left-0 h-screen z-[30] flex flex-col glass-sidebar"
        style={{
          width: w,
          overflow: 'hidden',
          transition: `width ${DUR_W} ${EASING}`,
        }}
      >

        {/* ── LOGO ─────────────────────────────────────────────────────────── */}
        <div className="shrink-0 h-[68px] flex items-center justify-center border-b border-[var(--glass-panel-border)]">
          <Link href="/dashboard" title="Dashboard" className="block">
            {/* Colapsado: sólo la H */}
            {!open && (
              <span
                className="w-[26px] h-[26px] rounded-lg flex items-center justify-center
                  bg-[var(--color-primary)]/10 dark:bg-[var(--color-primary)]/20
                  border border-[var(--color-primary)]/20 dark:border-[var(--color-primary)]/30"
              >
                <span className="text-[13px] font-black text-[var(--color-primary)] dark:text-blue-400 leading-none">
                  H
                </span>
              </span>
            )}

            {/* Expandido: logo completo centrado */}
            {open && (
              <>
                <Image
                  src="/logos/logo_hydra_modo_claro.png"
                  alt="Hydra" width={170} height={54} priority
                  className="block dark:hidden"
                  style={{ width: 170, height: 'auto' }}
                />
                <Image
                  src="/logos/logo_hydra_modo_oscuro.png"
                  alt="Hydra" width={170} height={54} priority
                  className="hidden dark:block"
                  style={{ width: 170, height: 'auto' }}
                />
              </>
            )}
          </Link>
        </div>

        {/* ── TOGGLE (arriba del nav) ───────────────────────────────────────── */}
        <div className="px-2 pt-2">
          <button
            onClick={() => setOpen((v) => !v)}
            title={open ? 'Contraer sidebar' : 'Expandir sidebar'}
            className="w-full h-9 flex items-center justify-center rounded-lg
              text-slate-400 dark:text-slate-500
              hover:text-slate-700 dark:hover:text-slate-300
              hover:bg-slate-100 dark:hover:bg-white/5
              transition-colors duration-150"
          >
            <span className="material-symbols-outlined text-[20px]">
              {open ? 'left_panel_close' : 'right_panel_open'}
            </span>
          </button>
        </div>

        {/* ── NAV ──────────────────────────────────────────────────────────── */}
        <div
          className="flex-1 overflow-y-auto py-2"
          style={{ scrollbarWidth: 'none' }}
        >
          <nav className="flex flex-col gap-0.5 px-2">
            {NAV.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={!open ? item.label : undefined}
                  className={`
                    flex items-center rounded-lg py-2.5 whitespace-nowrap
                    transition-colors duration-150
                    ${active
                      ? 'nav-item-active'
                      : 'nav-item-hover text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }
                  `}
                  style={{ paddingLeft: ICON_LEFT, paddingRight: 12 }}
                >
                  {/* Ícono — siempre visible, posición fija */}
                  <span
                    className={`
                      material-symbols-outlined shrink-0 text-[22px]
                      transition-colors duration-150
                      ${active
                        ? 'text-[var(--color-neon-cyan)]'
                        : 'text-slate-400 dark:text-slate-500 group-hover:text-[var(--color-neon-cyan)]'
                      }
                    `}
                  >
                    {item.icon}
                  </span>

                  {/* Label — aparece junto al ícono */}
                  <span
                    className="ml-3 text-[13px] font-medium flex-1"
                    style={fadeStyle}
                  >
                    {item.label}
                  </span>

                  {/* Badge NEW */}
                  {item.isNew && (
                    <span
                      className="shrink-0 ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold
                        bg-blue-100 dark:bg-[var(--color-primary)]/20
                        text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]
                        border border-blue-200 dark:border-[var(--color-primary)]/30"
                      style={fadeStyle}
                    >
                      NEW
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* ── USUARIO ──────────────────────────────────────────────────────── */}
        <div className="border-t border-[var(--glass-panel-border)] p-2">
          {/* Avatar siempre visible */}
          <div className="flex items-center gap-3 whitespace-nowrap" style={{ paddingLeft: ICON_LEFT - 8 }}>
            <div className="relative shrink-0">
              <div
                className="w-9 h-9 rounded-full
                  bg-slate-100 dark:bg-slate-800
                  border border-slate-200 dark:border-slate-700
                  flex items-center justify-center"
              >
                <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  {initials}
                </span>
              </div>
              <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full
                bg-emerald-400 dark:bg-emerald-500
                border-2 border-white dark:border-[var(--sidebar-bg)]" />
            </div>

            {/* Info usuario + logout — aparecen al expandir */}
            <div className="flex flex-col min-w-0 flex-1" style={fadeStyle}>
              <span className="text-slate-800 dark:text-white text-xs font-semibold truncate">
                {usuario.nombre} {usuario.apellidos}
              </span>
              <span className="text-slate-500 dark:text-slate-400 text-[10px] capitalize">
                {usuario.role}
              </span>
            </div>
          </div>

          {/* Logout — solo cuando expandido */}
          <div className="mt-2" style={fadeStyle}>
            <LogoutButton />
          </div>
        </div>

      </aside>
    </>
  );
}
