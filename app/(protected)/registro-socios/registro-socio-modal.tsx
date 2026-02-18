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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 dark:bg-zinc-900">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">
            Registrar Socio
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Form */}
        {ready ? (
          <RegistroForm
            folioInicial={folio}
            isModal
            onSuccess={handleSuccess}
          />
        ) : (
          <div className="flex items-center justify-center py-12">
            <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
            <span className="ml-3 text-sm text-zinc-500">Cargando formulario...</span>
          </div>
        )}
      </div>
    </div>
  );
}
