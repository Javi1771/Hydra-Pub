'use client';

import { useRef, useState, useTransition, useEffect } from 'react';
import { editarAsamblea } from './actions';
import type { Asamblea } from '@/types/asambleas';

interface Props {
  asamblea: Asamblea | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditarAsambleaModal({ asamblea, onClose, onSuccess }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Formatear fecha ISO a formato datetime-local (YYYY-MM-DDTHH:mm)
  const fechaLocal = asamblea
    ? new Date(asamblea.fecha_hora).toLocaleString('sv-SE', { timeZone: 'America/Mazatlan' }).slice(0, 16)
    : '';

  useEffect(() => {
    if (!asamblea) {
      setError(null);
      setFieldErrors({});
    }
  }, [asamblea]);

  if (!asamblea) return null;

  function handleClose() {
    setError(null);
    setFieldErrors({});
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await editarAsamblea(asamblea!.id, data);
      if (!result.success) {
        setError(result.error ?? 'Error al editar');
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      onSuccess();
      handleClose();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg
        border border-gray-100 dark:border-slate-700 flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5
          border-b border-gray-100 dark:border-slate-700 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Editar Asamblea</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
              Solo disponible en estado "Programada"
            </p>
          </div>
          <button onClick={handleClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg
              text-gray-400 hover:text-gray-600 hover:bg-gray-100
              dark:hover:text-white dark:hover:bg-slate-700 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <form ref={formRef} onSubmit={handleSubmit}
          className="flex flex-col flex-1 overflow-y-auto px-6 py-5 gap-4">

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800
              rounded-xl px-4 py-3 text-sm text-red-700 dark:text-red-400">
              {error}
            </div>
          )}

          {/* Título */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Título *
            </label>
            <input name="titulo" type="text" defaultValue={asamblea.titulo}
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
            {fieldErrors.titulo && <p className="text-xs text-red-500">{fieldErrors.titulo[0]}</p>}
          </div>

          {/* Descripción */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Descripción / Orden del día
            </label>
            <textarea name="descripcion" rows={3} defaultValue={asamblea.descripcion ?? ''}
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400 resize-none
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
          </div>

          {/* Fecha y Hora */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Fecha y Hora *
            </label>
            <input name="fecha_hora" type="datetime-local" defaultValue={fechaLocal}
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm text-gray-900 dark:text-white
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
            {fieldErrors.fecha_hora && <p className="text-xs text-red-500">{fieldErrors.fecha_hora[0]}</p>}
          </div>

          {/* Lugar */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Lugar *
            </label>
            <input name="lugar" type="text" defaultValue={asamblea.lugar}
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-all" />
            {fieldErrors.lugar && <p className="text-xs text-red-500">{fieldErrors.lugar[0]}</p>}
          </div>

          {/* Nota multa */}
          <p className="text-xs text-gray-400 dark:text-slate-500 bg-gray-50 dark:bg-slate-800/50
            rounded-xl px-4 py-3 border border-gray-100 dark:border-slate-700">
            💡 La multa por inasistencia se configura en
            <span className="font-semibold text-gray-600 dark:text-slate-300"> Conceptos de Cargo → MULTA-ASAMBLEA</span>.
          </p>
        </form>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-100 dark:border-slate-700 shrink-0">
          <button type="button" onClick={handleClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium
              text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-600
              hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
            Cancelar
          </button>
          <button onClick={() => formRef.current?.requestSubmit()} disabled={isPending}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-60 transition-all"
            style={{ background: 'linear-gradient(135deg,#0A4F6F,#1592AB)' }}>
            {isPending ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  );
}
