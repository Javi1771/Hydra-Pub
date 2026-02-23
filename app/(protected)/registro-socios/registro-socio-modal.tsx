"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { RegistroForm } from "./registro-form";
import { obtenerSiguienteFolio } from "./actions";

interface RegistroSocioModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function RegistroSocioModal({
  open,
  onClose,
  onSuccess,
}: RegistroSocioModalProps) {
  const [folio, setFolio] = useState("");
  const [ready, setReady] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (open) {
      setReady(false);
      startTransition(async () => {
        const f = await obtenerSiguienteFolio();
        setFolio(f);
        setReady(true);
      });
    }
  }, [open]);

  const handleSuccess = useCallback(() => {
    onSuccess();
    onClose();
  }, [onSuccess, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#131c2e] border border-slate-200 dark:border-white/[0.06] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
              <span className="material-symbols-outlined text-[18px] text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]">
                group
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Registrar Socio
              </h2>
              <p className="text-xs text-slate-400">Completa los datos del nuevo socio</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/8 dark:hover:text-white transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <div className="px-6 py-5">
          {ready ? (
            <RegistroForm
              folioInicial={folio}
              isModal
              onSuccess={handleSuccess}
            />
          ) : (
            <div className="flex items-center justify-center py-12">
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-[var(--color-primary)] border-t-transparent" />
              <span className="ml-3 text-sm text-slate-400">Cargando formulario...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
