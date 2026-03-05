'use client';

import { useRef, useState, useTransition } from 'react';
import { crearAsamblea } from './actions';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function NuevaAsambleaModal({ open, onClose, onSuccess }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [resultado, setResultado] = useState<{ id: string; totalSocios: number } | null>(null);

  if (!open) return null;

  function handleClose() {
    formRef.current?.reset();
    setError(null);
    setFieldErrors({});
    setResultado(null);
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await crearAsamblea(data);
      if (!result.success) {
        setError(result.error ?? 'Error al crear la asamblea');
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }
      setResultado({ id: result.id!, totalSocios: result.totalSocios ?? 0 });
    });
  }

  // Vista de éxito
  if (resultado) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(4px)' }}>
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md p-8 text-center">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
            ¡Asamblea creada!
          </h3>
          <p className="text-gray-500 dark:text-slate-400 mb-1">
            Se registraron <strong className="text-gray-800 dark:text-white">{resultado.totalSocios} socios</strong> como convocados.
          </p>
          <p className="text-sm text-gray-400 dark:text-slate-500 mb-6">
            Desde el detalle podrás enviar las notificaciones con credencial QR.
          </p>
          <button
            onClick={() => { onSuccess(); handleClose(); }}
            className="w-full py-3 rounded-xl font-semibold text-white text-sm"
            style={{ background: 'linear-gradient(135deg,#0A4F6F,#1592AB)' }}>
            Ver asamblea
          </button>
        </div>
      </div>
    );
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
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">
              Nueva Asamblea
            </h2>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
              Los socios activos serán convocados automáticamente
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
            <input name="titulo" type="text"
              placeholder="Ej. Asamblea Ordinaria Marzo 2026"
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20
                transition-all" />
            {fieldErrors.titulo && (
              <p className="text-xs text-red-500">{fieldErrors.titulo[0]}</p>
            )}
          </div>

          {/* Descripción */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Descripción / Orden del día
            </label>
            <textarea name="descripcion" rows={3}
              placeholder="Puntos a tratar en la asamblea..."
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400 resize-none
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20
                transition-all" />
          </div>

          {/* Fecha y Hora */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Fecha y Hora *
            </label>
            <input name="fecha_hora" type="datetime-local"
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20
                transition-all" />
            {fieldErrors.fecha_hora && (
              <p className="text-xs text-red-500">{fieldErrors.fecha_hora[0]}</p>
            )}
          </div>

          {/* Lugar */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Lugar *
            </label>
            <input name="lugar" type="text"
              placeholder="Ej. Sala Ejidal de Cazadero"
              className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
                text-gray-900 dark:text-white placeholder-gray-400
                focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20
                transition-all" />
            {fieldErrors.lugar && (
              <p className="text-xs text-red-500">{fieldErrors.lugar[0]}</p>
            )}
          </div>

          {/* Monto Multa */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
              Monto de Multa por Inasistencia
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">
                $
              </span>
              <input name="monto_multa" type="number" min="0" step="0.01"
                defaultValue="0"
                className="w-full rounded-xl border border-gray-200 dark:border-slate-600
                  bg-white dark:bg-slate-800 pl-8 pr-4 py-2.5 text-sm
                  text-gray-900 dark:text-white
                  focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20
                  transition-all" />
            </div>
            <p className="text-xs text-gray-400 dark:text-slate-500">
              Se aplicará como cargo a los socios ausentes al cerrar la asamblea
            </p>
            {fieldErrors.monto_multa && (
              <p className="text-xs text-red-500">{fieldErrors.monto_multa[0]}</p>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-100 dark:border-slate-700 shrink-0">
          <button type="button" onClick={handleClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium
              text-gray-600 dark:text-slate-300
              border border-gray-200 dark:border-slate-600
              hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
            Cancelar
          </button>
          <button
            onClick={() => formRef.current?.requestSubmit()}
            disabled={isPending}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white
              disabled:opacity-60 transition-all"
            style={{ background: 'linear-gradient(135deg,#0A4F6F,#1592AB)' }}>
            {isPending ? 'Creando...' : 'Crear Asamblea'}
          </button>
        </div>
      </div>
    </div>
  );
}
