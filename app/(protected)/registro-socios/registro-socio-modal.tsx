"use client";

import { useCallback } from "react";
import { RegistroForm } from "./registro-form";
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
          <RegistroForm
            isModal
            onSuccess={handleSuccess}
          />
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
