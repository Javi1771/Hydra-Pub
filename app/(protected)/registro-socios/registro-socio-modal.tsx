"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { RegistroForm } from "./registro-form";
import { obtenerSiguienteFolio } from "./actions";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader } from "@/components/ui/modal";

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
    <ModalBackdrop>
      <ModalPanel size="xl">
        <ModalAccentBar />
        <ModalHeader
          icon="group"
          title="Registrar Socio"
          subtitle="Completa los datos del nuevo socio"
          onClose={onClose}
        />

        {/* Form */}
        <div className="px-4 sm:px-6 py-4 sm:py-5">
          {ready ? (
            <RegistroForm
              folioInicial={folio}
              isModal
              onSuccess={handleSuccess}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 py-14">
              <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[#0C6D8C] border-t-transparent" />
              <span className="text-sm text-slate-400">Cargando formulario...</span>
            </div>
          )}
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
