'use client';

import { useRef, useState, useTransition, useEffect } from 'react';
import { editarAsamblea } from './actions';
import type { Asamblea } from '@/types/asambleas';

interface Props {
  asamblea: Asamblea | null;
  onClose: () => void;
  onSuccess: () => void;
}

function FormField({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
        {label}{required && <span className="text-sky-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500 flex items-center gap-1">
        <svg className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        {error}
      </p>}
    </div>
  );
}

const inputCls = `w-full rounded-xl border border-gray-200 dark:border-slate-600
  bg-white dark:bg-slate-800 px-4 py-2.5 text-sm
  text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500
  focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20
  transition-all`;

export function EditarAsambleaModal({ asamblea, onClose, onSuccess }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError]           = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const fechaLocal = asamblea
    ? new Date(asamblea.fecha_hora).toLocaleString('sv-SE', { timeZone: 'America/Mazatlan' }).slice(0, 16)
    : '';

  useEffect(() => {
    if (!asamblea) { setError(null); setFieldErrors({}); }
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
      style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)' }}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg
        border border-gray-100 dark:border-slate-700 flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5
          border-b border-gray-100 dark:border-slate-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center shrink-0">
              <svg className="w-5 h-5 text-amber-500 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Editar Asamblea</h2>
              <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">
                Solo disponible en estado &ldquo;Programada&rdquo;
              </p>
            </div>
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
          className="flex flex-col flex-1 overflow-y-auto px-6 py-5 gap-5">

          {error && (
            <div className="flex items-start gap-3 bg-red-50 dark:bg-red-900/20 border border-red-200
              dark:border-red-800 rounded-xl px-4 py-3">
              <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
            </div>
          )}

          <FormField label="Título" required error={fieldErrors.titulo?.[0]}>
            <input name="titulo" type="text" defaultValue={asamblea.titulo} className={inputCls} />
          </FormField>

          <FormField label="Descripción / Orden del día" error={fieldErrors.descripcion?.[0]}>
            <textarea name="descripcion" rows={3} defaultValue={asamblea.descripcion ?? ''}
              className={`${inputCls} resize-none`} />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <FormField label="Fecha y Hora" required error={fieldErrors.fecha_hora?.[0]}>
              <input name="fecha_hora" type="datetime-local" defaultValue={fechaLocal} className={inputCls} />
            </FormField>

            <FormField label="Lugar" required error={fieldErrors.lugar?.[0]}>
              <input name="lugar" type="text" defaultValue={asamblea.lugar} className={inputCls} />
            </FormField>
          </div>

          {/* Nota multa */}
          <div className="flex items-start gap-3 bg-sky-50 dark:bg-sky-900/10 rounded-xl
            px-4 py-3 border border-sky-100 dark:border-sky-900/30">
            <svg className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-xs text-sky-700 dark:text-sky-400 leading-relaxed">
              La multa por inasistencia se configura en{' '}
              <strong className="font-semibold">Conceptos de Cargo → MULTA-ASAMBLEA</strong>.
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="flex gap-2.5 px-6 py-4 border-t border-gray-100 dark:border-slate-700 shrink-0">
          <button type="button" onClick={handleClose}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium
              text-gray-600 dark:text-slate-300 border border-gray-200 dark:border-slate-600
              hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors">
            Cancelar
          </button>
          <button onClick={() => formRef.current?.requestSubmit()} disabled={isPending}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white
              disabled:opacity-60 shadow-sm hover:shadow-md hover:-translate-y-px active:translate-y-0
              transition-all"
            style={{ background: 'linear-gradient(135deg,#0A4F6F,#0EA5E9)' }}>
            {isPending
              ? <span className="flex items-center justify-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Guardando...
                </span>
              : 'Guardar cambios'
            }
          </button>
        </div>
      </div>
    </div>
  );
}
