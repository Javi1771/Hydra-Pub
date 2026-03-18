'use client';

import { useCallback, useTransition, useState } from 'react';
import { useData } from '@/lib/use-data';
import { obtenerEstadisticasAsambleas, obtenerAsambleas, eliminarAsamblea } from './actions';
import { NuevaAsambleaModal } from './nueva-asamblea-modal';
import { EditarAsambleaModal } from './editar-asamblea-modal';
import { DetalleAsambleaModal } from './detalle-asamblea-modal';
import { ESTADO_ASAMBLEA_LABELS } from '@/types/asambleas';
import type { Asamblea } from '@/types/asambleas';

type AsambleaItem = Awaited<ReturnType<typeof obtenerAsambleas>>[number];

const ESTADO_META: Record<string, { dot: string; badge: string; stripe: string }> = {
  programada: {
    dot:    'bg-sky-400',
    badge:  'bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-900/30 dark:text-sky-300 dark:ring-sky-800',
    stripe: 'bg-sky-400',
  },
  en_curso: {
    dot:    'bg-amber-400',
    badge:  'bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-800',
    stripe: 'bg-amber-400',
  },
  cerrada: {
    dot:    'bg-slate-400',
    badge:  'bg-slate-100 text-slate-600 ring-1 ring-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:ring-slate-600',
    stripe: 'bg-slate-300 dark:bg-slate-600',
  },
  cancelada: {
    dot:    'bg-red-400',
    badge:  'bg-red-50 text-red-600 ring-1 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800',
    stripe: 'bg-red-400',
  },
};

const STATS_CONFIG = [
  {
    key: 'total',
    label: 'Total',
    color: 'text-slate-700 dark:text-slate-200',
    iconBg: 'bg-slate-100 dark:bg-slate-700',
    icon: (
      <svg className="w-4 h-4 text-slate-500 dark:text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
  },
  {
    key: 'programadas',
    label: 'Programadas',
    color: 'text-sky-600 dark:text-sky-400',
    iconBg: 'bg-sky-50 dark:bg-sky-900/30',
    icon: (
      <svg className="w-4 h-4 text-sky-500 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
  {
    key: 'en_curso',
    label: 'En Curso',
    color: 'text-amber-600 dark:text-amber-400',
    iconBg: 'bg-amber-50 dark:bg-amber-900/30',
    icon: (
      <svg className="w-4 h-4 text-amber-500 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    key: 'cerradas',
    label: 'Cerradas',
    color: 'text-green-600 dark:text-green-400',
    iconBg: 'bg-green-50 dark:bg-green-900/30',
    icon: (
      <svg className="w-4 h-4 text-green-500 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
];

export default function AsambleasPage() {
  const [nuevaOpen, setNuevaOpen]         = useState(false);
  const [editarItem, setEditarItem]       = useState<Asamblea | null>(null);
  const [detalleId, setDetalleId]         = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AsambleaItem | null>(null);
  const [isPending, startTransition]      = useTransition();
  const [deleteError, setDeleteError]     = useState<string | null>(null);

  const { data, loading, reload } = useData(
    async () => {
      const [stats, asambleas] = await Promise.all([
        obtenerEstadisticasAsambleas(),
        obtenerAsambleas(),
      ]);
      return { stats, asambleas };
    },
    { stats: { total: 0, programadas: 0, en_curso: 0, cerradas: 0 }, asambleas: [] }
  );

  const { stats, asambleas } = data;
  const handleDetalle = useCallback((id: string) => setDetalleId(id), []);

  function handleEliminar() {
    if (!confirmDelete) return;
    setDeleteError(null);
    startTransition(async () => {
      const result = await eliminarAsamblea(confirmDelete.id);
      if (!result.success) { setDeleteError(result.error ?? 'Error al eliminar'); return; }
      setConfirmDelete(null);
      reload();
    });
  }

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* ── Header ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 sm:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">groups</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Asambleas</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Juntas Comunitarias
          </h2>
        </div>

        <div className="shrink-0">
          <button
            onClick={() => setNuevaOpen(true)}
            className="flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl text-sm font-semibold text-white
              shadow-sm hover:shadow-md hover:-translate-y-px active:translate-y-0 transition-all duration-150"
            style={{ background: 'linear-gradient(135deg,#0A4F6F,#0EA5E9)' }}>
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
            </svg>
            <span className="hidden sm:inline">Nueva Asamblea</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">

        {/* ── Stats ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {STATS_CONFIG.map((s, i) => {
            const accents = [
              { bar: 'from-slate-400 to-slate-500', orb: 'bg-slate-500/15 dark:bg-slate-500/20 group-hover:bg-slate-500/25', iconWrap: 'bg-slate-100 dark:bg-slate-500/15 border-slate-200/60 dark:border-slate-500/25', shadow: 'hover:shadow-slate-500/12' },
              { bar: 'from-sky-400 to-blue-500',    orb: 'bg-sky-500/15 dark:bg-sky-500/20 group-hover:bg-sky-500/25',       iconWrap: 'bg-sky-50 dark:bg-sky-500/15 border-sky-200/60 dark:border-sky-500/25',     shadow: 'hover:shadow-sky-500/12' },
              { bar: 'from-amber-400 to-orange-400',orb: 'bg-amber-500/15 dark:bg-amber-500/20 group-hover:bg-amber-500/25', iconWrap: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200/60 dark:border-amber-500/25',shadow: 'hover:shadow-amber-500/12' },
              { bar: 'from-emerald-400 to-green-500',orb: 'bg-emerald-500/15 dark:bg-emerald-500/20 group-hover:bg-emerald-500/25', iconWrap: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/60 dark:border-emerald-500/25', shadow: 'hover:shadow-emerald-500/12' },
            ][i] ?? { bar: 'from-slate-400 to-slate-500', orb: 'bg-slate-500/15', iconWrap: 'bg-slate-100', shadow: '' };
            return (
              <div key={s.key}
                className={`glass-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden group
                  hover:scale-[1.02] hover:shadow-lg ${accents.shadow} transition-all duration-300`}>
                <div className={`absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r ${accents.bar} rounded-t-2xl`} />
                <div className={`absolute -right-5 -top-5 w-24 h-24 ${accents.orb} rounded-full blur-[35px] transition-all duration-500`} />
                <div className="relative z-10 mb-2.5">
                  <div className={`inline-flex p-2 rounded-lg border ${accents.iconWrap}`}>
                    {s.icon}
                  </div>
                </div>
                <div className="relative z-10">
                  <p className={`text-2xl font-bold leading-none ${s.color}`}>
                    {loading
                      ? <span className="inline-block w-6 h-5 bg-slate-100 dark:bg-slate-700 rounded animate-pulse" />
                      : (stats as Record<string, number>)[s.key]}
                  </p>
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mt-1">{s.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Lista de asambleas ── */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100
          dark:border-slate-700/80 shadow-sm overflow-hidden">

          {/* Tabla header */}
          <div className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-x-4
            px-5 py-3 border-b border-gray-50 dark:border-slate-700/60
            text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-slate-500">
            <span className="w-1" />
            <span>Asamblea</span>
            <span className="hidden sm:block min-w-[80px]">Asistencia</span>
            <span className="hidden sm:block min-w-[90px]">Estado</span>
            <span className="min-w-[80px] text-right">Acciones</span>
          </div>

          {loading ? (
            <div className="divide-y divide-gray-50 dark:divide-slate-700/40">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="px-5 py-4 flex gap-4 items-center">
                  <div className="w-1 h-10 rounded-full bg-gray-100 dark:bg-slate-700 animate-pulse" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 bg-gray-100 dark:bg-slate-700 rounded w-2/3 animate-pulse" />
                    <div className="h-3 bg-gray-100 dark:bg-slate-700 rounded w-1/3 animate-pulse" />
                  </div>
                  <div className="w-16 h-6 bg-gray-100 dark:bg-slate-700 rounded-full animate-pulse" />
                </div>
              ))}
            </div>
          ) : asambleas.length === 0 ? (
            <div className="py-20 flex flex-col items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-slate-50 dark:bg-slate-700/50 flex items-center justify-center">
                <svg className="w-8 h-8 text-slate-300 dark:text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div className="text-center">
                <p className="text-sm font-semibold text-gray-600 dark:text-slate-300">No hay asambleas registradas</p>
                <p className="text-xs text-gray-400 dark:text-slate-500 mt-1">Crea la primera asamblea para comenzar</p>
              </div>
              <button onClick={() => setNuevaOpen(true)}
                className="mt-1 px-5 py-2 rounded-xl text-sm font-semibold text-white
                  shadow-sm hover:-translate-y-px transition-all"
                style={{ background: 'linear-gradient(135deg,#0A4F6F,#0EA5E9)' }}>
                Crear asamblea
              </button>
            </div>
          ) : (
            <div className="divide-y divide-gray-50 dark:divide-slate-700/40">
              {asambleas.map((a: AsambleaItem) => {
                const meta   = ESTADO_META[a.estado] ?? ESTADO_META.cancelada;
                const label  = ESTADO_ASAMBLEA_LABELS[a.estado as keyof typeof ESTADO_ASAMBLEA_LABELS] ?? a.estado;
                const esProg = a.estado === 'programada';
                const pct    = a.total > 0 ? Math.round((a.presentes / a.total) * 100) : 0;

                return (
                  <div key={a.id}
                    className="group grid grid-cols-[auto_1fr_auto_auto_auto] gap-x-4 items-center
                      px-5 py-3.5 hover:bg-gray-50/80 dark:hover:bg-slate-700/20 transition-colors">

                    {/* Stripe de estado */}
                    <div className={`w-1 h-9 rounded-full ${meta.stripe} shrink-0`} />

                    {/* Info principal */}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-800 dark:text-white truncate">
                        {a.titulo}
                      </p>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-gray-400 dark:text-slate-500 flex items-center gap-1">
                          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          {new Date(a.fecha_hora).toLocaleDateString('es-MX', {
                            day: 'numeric', month: 'short', year: 'numeric'
                          })}
                          &nbsp;
                          {new Date(a.fecha_hora).toLocaleTimeString('es-MX', {
                            hour: '2-digit', minute: '2-digit'
                          })}
                        </span>
                        <span className="text-xs text-gray-400 dark:text-slate-500 hidden sm:flex items-center gap-1 truncate max-w-[160px]">
                          <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span className="truncate">{a.lugar}</span>
                        </span>
                      </div>
                    </div>

                    {/* Asistencia */}
                    <div className="hidden sm:flex flex-col items-center gap-1 min-w-[80px]">
                      <div className="flex items-baseline gap-0.5">
                        <span className="text-base font-bold text-gray-800 dark:text-white">{a.presentes}</span>
                        <span className="text-xs text-gray-400">/{a.total}</span>
                      </div>
                      <div className="w-full h-1 bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            background: pct >= 50
                              ? 'linear-gradient(90deg,#0A4F6F,#0EA5E9)'
                              : 'linear-gradient(90deg,#f59e0b,#f97316)',
                          }} />
                      </div>
                      <span className="text-[10px] text-gray-400 dark:text-slate-500">{pct}%</span>
                    </div>

                    {/* Estado badge */}
                    <div className="hidden sm:flex items-center min-w-[90px]">
                      <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${meta.badge}`}>
                        {label}
                      </span>
                    </div>

                    {/* Acciones */}
                    <div className="flex items-center gap-1 justify-end min-w-[80px]">
                      <button onClick={() => handleDetalle(a.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold
                          text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-900/20
                          transition-colors whitespace-nowrap">
                        Ver
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </button>

                      {esProg && (
                        <>
                          <button onClick={() => setEditarItem(a as unknown as Asamblea)}
                            title="Editar"
                            className="w-7 h-7 flex items-center justify-center rounded-lg
                              text-gray-300 dark:text-slate-600 hover:text-amber-500 hover:bg-amber-50
                              dark:hover:text-amber-400 dark:hover:bg-amber-900/20 transition-colors">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button onClick={() => { setDeleteError(null); setConfirmDelete(a); }}
                            title="Eliminar"
                            className="w-7 h-7 flex items-center justify-center rounded-lg
                              text-gray-300 dark:text-slate-600 hover:text-red-500 hover:bg-red-50
                              dark:hover:text-red-400 dark:hover:bg-red-900/20 transition-colors">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Modal confirmación eliminar ── */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm p-6
            border border-gray-100 dark:border-slate-700">
            <div className="w-12 h-12 bg-red-50 dark:bg-red-900/20 rounded-2xl
              flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white text-center mb-1">
              ¿Eliminar asamblea?
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 text-center mb-1">
              <span className="font-semibold text-gray-800 dark:text-white">{confirmDelete.titulo}</span>
            </p>
            <p className="text-xs text-gray-400 dark:text-slate-500 text-center mb-5">
              Se eliminará junto con la lista de convocados. Esta acción no se puede deshacer.
            </p>
            {deleteError && (
              <p className="text-xs text-red-500 text-center mb-3">{deleteError}</p>
            )}
            <div className="flex gap-2.5">
              <button onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium
                  text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-600
                  hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
                Cancelar
              </button>
              <button onClick={handleEliminar} disabled={isPending}
                className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white
                  bg-red-500 hover:bg-red-600 disabled:opacity-60 transition-colors">
                {isPending ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modales ── */}
      <NuevaAsambleaModal open={nuevaOpen} onClose={() => setNuevaOpen(false)} onSuccess={reload} />
      <EditarAsambleaModal asamblea={editarItem} onClose={() => setEditarItem(null)} onSuccess={reload} />
      <DetalleAsambleaModal asambleaId={detalleId} onClose={() => setDetalleId(null)} onSuccess={reload} />
    </div>
  );
}
