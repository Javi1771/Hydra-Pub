"use client";

import { useState } from "react";
import GenerarPDFModal from "@/app/(protected)/recibos/generar-pdf-modal";

export default function GenerarRecibosWidget() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-4 p-4 rounded-xl
          bg-gradient-to-r from-blue-50 to-indigo-50
          dark:from-blue-500/10 dark:to-indigo-500/10
          border border-blue-200 dark:border-blue-500/20
          hover:from-blue-100 hover:to-indigo-100
          dark:hover:from-blue-500/15 dark:hover:to-indigo-500/15
          transition-all group text-left"
      >
        <div className="p-3 rounded-xl bg-blue-100 dark:bg-blue-500/20 shrink-0
          group-hover:bg-blue-200 dark:group-hover:bg-blue-500/30 transition-colors">
          <span className="material-symbols-outlined text-blue-600 dark:text-blue-400 text-2xl">
            picture_as_pdf
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-900 dark:text-white text-sm">
            Generar Recibos del Mes
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            PDF con todos los recibos de agua para imprimir y distribuir
          </p>
        </div>
        <span className="material-symbols-outlined text-blue-400 shrink-0
          group-hover:translate-x-0.5 transition-transform">
          arrow_forward
        </span>
      </button>

      <GenerarPDFModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
