"use client";

import { useRef, useCallback } from "react";
import SignatureCanvas from "react-signature-canvas";

interface FirmaDigitalProps {
  onFirmaChange: (dataUrl: string | null) => void;
}

export default function FirmaDigital({ onFirmaChange }: FirmaDigitalProps) {
  const sigRef = useRef<SignatureCanvas | null>(null);

  const handleEnd = useCallback(() => {
    if (!sigRef.current || sigRef.current.isEmpty()) {
      onFirmaChange(null);
      return;
    }
    const dataUrl = sigRef.current.toDataURL("image/png");
    onFirmaChange(dataUrl);
  }, [onFirmaChange]);

  const handleClear = useCallback(() => {
    sigRef.current?.clear();
    onFirmaChange(null);
  }, [onFirmaChange]);

  return (
    <div className="space-y-2">
      <label className="mb-1.5 block text-sm font-medium text-zinc-700 dark:text-zinc-300">
        Firma autógrafa digital
      </label>
      <div className="overflow-hidden rounded-lg border border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-800">
        <SignatureCanvas
          ref={sigRef}
          penColor="black"
          canvasProps={{
            className: "w-full",
            style: { width: "100%", height: "200px" },
          }}
          onEnd={handleEnd}
        />
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-zinc-400 dark:text-zinc-500">
          Firme con el dedo o mouse dentro del recuadro
        </p>
        <button
          type="button"
          onClick={handleClear}
          className="text-xs font-medium text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300"
        >
          Limpiar firma
        </button>
      </div>
    </div>
  );
}
