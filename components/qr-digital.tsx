"use client";

import { QRCodeSVG } from "qrcode.react";

interface QRDigitalProps {
  citizenId: string;
  citizenName: string;
  folio: string;
  apellidos?: string;
  curp?: string;
  telefono?: string;
  photoUrl?: string;
}

export function QRDigital({
  citizenId,
  citizenName,
  folio,
  apellidos,
  curp,
  telefono,
  photoUrl,
}: QRDigitalProps) {
  const qrPayload = JSON.stringify({
    id: citizenId,
    folio,
    nombre: citizenName,
    apellidos,
    curp,
  });

  return (
    <div className="flex flex-col items-center gap-4 rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
      {/* Header con foto y datos */}
      <div className="flex w-full items-center gap-4">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt={citizenName}
            className="h-16 w-16 rounded-full border-2 border-zinc-200 object-cover dark:border-zinc-700"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
            <span className="text-xl font-semibold text-zinc-400">
              {citizenName.charAt(0).toUpperCase()}
            </span>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            {citizenName} {apellidos}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Folio: <span className="font-mono font-medium">{folio}</span>
          </p>
          {curp && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              CURP: <span className="font-mono">{curp}</span>
            </p>
          )}
          {telefono && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Tel: {telefono}
            </p>
          )}
        </div>
      </div>

      {/* Separador */}
      <div className="w-full border-t border-dashed border-zinc-200 dark:border-zinc-700" />

      {/* QR Code */}
      <div className="rounded-lg bg-white p-3">
        <QRCodeSVG
          value={qrPayload}
          size={180}
          level="M"
          marginSize={2}
        />
      </div>

      <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">
        Credencial digital — Escanea para identificar
      </p>
    </div>
  );
}
