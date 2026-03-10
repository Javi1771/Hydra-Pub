'use client';

import { useCallback, useTransition, useState } from 'react';
import { useData } from '@/lib/use-data';
import { obtenerEstadisticasAsambleas, obtenerAsambleas, eliminarAsamblea } from './actions';
import { NuevaAsambleaModal } from './nueva-asamblea-modal';
import { EditarAsambleaModal } from './editar-asamblea-modal';
import { DetalleAsambleaModal } from './detalle-asamblea-modal';
import { ESTADO_ASAMBLEA_COLORS, ESTADO_ASAMBLEA_LABELS } from '@/types/asambleas';
import type { Asamblea } from '@/types/asambleas';

type AsambleaItem = Awaited<ReturnType<typeof obtenerAsambleas>>[number];

export default function AsambleasPage() {
  const [nuevaOpen, setNuevaOpen]     = useState(false);
  const [editarItem, setEditarItem]   = useState<Asamblea | null>(null);
  const [detalleId, setDetalleId]     = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AsambleaItem | null>(null);
  const [isPending, startTransition]  = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
      if (!result.success) {
        setDeleteError(result.error ?? 'Error al eliminar');
        return;
      }
      setConfirmDelete(null);
      reload();
    });
  }

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* ── Header ── */}
      <header className="flex items-center justify-between px-6 py-4
        border-b border-gray-100 dark:border-slate-700 shrink-0 bg-white dark:bg-slate-900">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white">Asambleas</h1>
          <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">
            Gestión de juntas comunitarias y control de asistencia
          </p>
        </div>
        <button
          onClick={() => setNuevaOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white
            shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all"
          style={{ background: 'linear-gradient(135deg,#0A4F6F,#1592AB)' }}>
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          Nueva Asamblea
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">

        {/* ── Stats ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: 'Total',       value: stats.total,       icon: '📋', color: 'text-gray-800 dark:text-white' },
            { label: 'Programadas', value: stats.programadas, icon: '📅', color: 'text-blue-600 dark:text-blue-400' },
            { label: 'En Curso',    value: stats.en_curso,    icon: '▶',  color: 'text-amber-600 dark:text-amber-400' },
            { label: 'Cerradas',    value: stats.cerradas,    icon: '✓',  color: 'text-green-600 dark:text-green-400' },
          ].map(s => (
            <div key={s.label}
              className="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100
                dark:border-slate-700 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-lg">{s.icon}</span>
                <span className="text-xs text-gray-400 font-medium">{s.label}</span>
              </div>
              <p className={`text-3xl font-bold ${s.color}`}>
                {loading ? <span className="animate-pulse text-gray-300">—</span> : s.value}
              </p>
            </div>
          ))}
        </div>

        {/* ── Tabla ── */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-gray-100
          dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-slate-700">
                  {['Asamblea', 'Fecha', 'Lugar', 'Asistencia', 'Estado', 'Acciones'].map(h => (
                    <th key={h}
                      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide
                        text-gray-400 dark:text-slate-500 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <tr key={i} className="border-b border-gray-50 dark:border-slate-700/50">
                      {Array.from({ length: 6 }).map((_, j) => (
                        <td key={j} className="px-4 py-3">
                          <div className="h-4 bg-gray-100 dark:bg-slate-700 rounded animate-pulse"
                            style={{ width: `${60 + j * 12}%` }} />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : asambleas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-16 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <span className="text-4xl">🏛️</span>
                        <p className="text-gray-500 dark:text-slate-400 font-medium">
                          No hay asambleas registradas
                        </p>
                        <p className="text-sm text-gray-400 dark:text-slate-500">
                          Crea la primera asamblea para empezar
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  asambleas.map((a: AsambleaItem) => {
                    const esProgramada = a.estado === 'programada';
                    return (
                      <tr key={a.id}
                        className="border-b border-gray-50 dark:border-slate-700/50
                          hover:bg-gray-50 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="px-4 py-3">
                          <p className="text-sm font-semibold text-gray-800 dark:text-white line-clamp-1">
                            {a.titulo}
                          </p>
                          {a.descripcion && (
                            <p className="text-xs text-gray-400 line-clamp-1">{a.descripcion}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="text-sm text-gray-700 dark:text-slate-300">
                            {new Date(a.fecha_hora).toLocaleDateString('es-MX', {
                              day: 'numeric', month: 'short', year: 'numeric'
                            })}
                          </p>
                          <p className="text-xs text-gray-400">
                            {new Date(a.fecha_hora).toLocaleTimeString('es-MX', {
                              hour: '2-digit', minute: '2-digit'
                            })}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-sm text-gray-700 dark:text-slate-300 max-w-[140px] truncate">
                            {a.lugar}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="text-sm font-bold text-gray-800 dark:text-white">{a.presentes}</span>
                          <span className="text-xs text-gray-400"> / {a.total}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`text-xs font-semibold px-2 py-1 rounded-full whitespace-nowrap
                            ${ESTADO_ASAMBLEA_COLORS[a.estado as keyof typeof ESTADO_ASAMBLEA_COLORS] ?? ''}`}>
                            {ESTADO_ASAMBLEA_LABELS[a.estado as keyof typeof ESTADO_ASAMBLEA_LABELS] ?? a.estado}
                          </span>
                        </td>

                        {/* Acciones */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            {/* Ver detalle — siempre visible */}
                            <button onClick={() => handleDetalle(a.id)}
                              title="Ver detalle"
                              className="text-xs font-semibold text-cyan-600 dark:text-cyan-400
                                hover:underline whitespace-nowrap">
                              Ver →
                            </button>

                            {/* Editar — solo programadas */}
                            {esProgramada && (
                              <button
                                onClick={() => setEditarItem(a as unknown as Asamblea)}
                                title="Editar"
                                className="w-7 h-7 flex items-center justify-center rounded-lg
                                  text-gray-400 hover:text-amber-500 hover:bg-amber-50
                                  dark:hover:text-amber-400 dark:hover:bg-amber-900/20 transition-colors">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                              </button>
                            )}

                            {/* Eliminar — solo programadas */}
                            {esProgramada && (
                              <button
                                onClick={() => { setDeleteError(null); setConfirmDelete(a); }}
                                title="Eliminar"
                                className="w-7 h-7 flex items-center justify-center rounded-lg
                                  text-gray-400 hover:text-red-500 hover:bg-red-50
                                  dark:hover:text-red-400 dark:hover:bg-red-900/20 transition-colors">
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ── Modal confirmación eliminar ── */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-sm p-6
            border border-gray-100 dark:border-slate-700">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full
              flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-600 dark:text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white text-center mb-1">
              ¿Eliminar asamblea?
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 text-center mb-1">
              <span className="font-medium text-gray-800 dark:text-white">{confirmDelete.titulo}</span>
            </p>
            <p className="text-xs text-gray-400 text-center mb-4">
              Se eliminará junto con la lista de convocados. Esta acción no se puede deshacer.
            </p>
            {deleteError && (
              <p className="text-xs text-red-500 text-center mb-3">{deleteError}</p>
            )}
            <div className="flex gap-3">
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
      <NuevaAsambleaModal
        open={nuevaOpen}
        onClose={() => setNuevaOpen(false)}
        onSuccess={reload}
      />
      <EditarAsambleaModal
        asamblea={editarItem}
        onClose={() => setEditarItem(null)}
        onSuccess={reload}
      />
      <DetalleAsambleaModal
        asambleaId={detalleId}
        onClose={() => setDetalleId(null)}
        onSuccess={reload}
      />
    </div>
  );
}
