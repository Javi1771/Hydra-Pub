"use client";

import { useCallback, useState, useTransition } from "react";
import { useData } from "@/lib/use-data";
import { Button } from "@/components/ui/button";
import {
  obtenerSiguienteContrato,
  obtenerEstadisticasContratos,
  obtenerContratos,
  obtenerContratoDetalle,
  type EstadisticasContratos,
  type ContratoListItem,
  type ContratoDetalle,
} from "./actions";
import RegistroContratoModal from "./registro-contrato-modal";
import VerContratoModal from "./ver-contrato-modal";

export default function ContratosPage() {
  const { data: { stats, contratos }, loading, reload } = useData(
    async () => {
      const [s, c] = await Promise.all([
        obtenerEstadisticasContratos(),
        obtenerContratos(),
      ]);
      return { stats: s, contratos: c };
    },
    {
      stats: { total: 0, activos: 0, esteMes: 0 } as EstadisticasContratos,
      contratos: [] as ContratoListItem[],
    },
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [nextContrato, setNextContrato] = useState("");
  const [actionPending, startAction] = useTransition();

  // ── Ver contrato / PDF ──
  const [verModalContrato, setVerModalContrato] = useState<ContratoDetalle | null>(null);
  const [loadingDetalle, setLoadingDetalle] = useState<string | null>(null);

  const handleOpenModal = useCallback(() => {
    startAction(async () => {
      const num = await obtenerSiguienteContrato();
      setNextContrato(num);
      setModalOpen(true);
    });
  }, []);

  const handleVerContrato = useCallback(async (id: string) => {
    setLoadingDetalle(id);
    const detalle = await obtenerContratoDetalle(id);
    setLoadingDetalle(null);
    if (detalle) setVerModalContrato(detalle);
  }, []);

  const estadoColor: Record<string, string> = {
    activo:     "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
    suspendido: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
    cancelado:  "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20",
  };

  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">description</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Contratos</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Gestión de Contratos
          </h2>
        </div>

        <div className="shrink-0">
          <Button onClick={handleOpenModal} isLoading={actionPending}>
            Nuevo contrato
          </Button>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-blue-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-blue-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-blue-500/15 dark:bg-blue-500/20 rounded-full blur-[40px] group-hover:bg-blue-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-blue-50 dark:bg-blue-500/15 rounded-xl border border-blue-200/60 dark:border-blue-500/25">
                <span className="material-symbols-outlined text-[20px] text-blue-600 dark:text-blue-400">description</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Total</p>
              <p className="text-3xl font-bold text-slate-900 dark:text-white">{stats.total}</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-emerald-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-emerald-400 to-green-500 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-emerald-500/15 dark:bg-emerald-500/20 rounded-full blur-[40px] group-hover:bg-emerald-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-emerald-50 dark:bg-emerald-500/15 rounded-xl border border-emerald-200/60 dark:border-emerald-500/25">
                <span className="material-symbols-outlined text-[20px] text-emerald-600 dark:text-emerald-400">check_circle</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Activos</p>
              <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400">{stats.activos}</p>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-xl hover:shadow-cyan-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-cyan-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-cyan-500/15 dark:bg-cyan-500/20 rounded-full blur-[40px] group-hover:bg-cyan-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-3">
              <div className="inline-flex p-2.5 bg-cyan-50 dark:bg-cyan-500/15 rounded-xl border border-cyan-200/60 dark:border-cyan-500/25">
                <span className="material-symbols-outlined text-[20px] text-cyan-600 dark:text-cyan-400">calendar_add_on</span>
              </div>
            </div>
            <div className="relative z-10">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">Este mes</p>
              <p className="text-3xl font-bold text-[var(--color-primary)] dark:text-blue-400">{stats.esteMes}</p>
            </div>
          </div>
        </div>

        {/* Tabla de contratos */}
        <div className="glass-panel overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm min-w-[700px]">
            <thead>
              <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Contrato</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Socio</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Dirección</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">PDF</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400"></th>
              </tr>
            </thead>
            <tbody>
              {contratos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    {loading ? "Cargando..." : "No hay contratos registrados"}
                  </td>
                </tr>
              ) : (
                contratos.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {c.numero_contrato}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {c.citizen ? `${c.citizen.nombre} ${c.citizen.apellidos}` : "—"}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-slate-600 dark:text-slate-300">
                      {c.direccion_suministro}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${
                          estadoColor[c.estado] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {c.estado}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {c.contrato_pdf_url ? (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4" />
                          </svg>
                          Firmado
                        </span>
                      ) : (
                        <span className="inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-slate-400 border border-slate-200 dark:border-white/10">
                          Pendiente
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(c.created_at).toLocaleDateString("es-MX", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleVerContrato(c.id)}
                        disabled={loadingDetalle === c.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        {loadingDetalle === c.id ? (
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
                        ) : (
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                          </svg>
                        )}
                        Ver / PDF
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      </div>

      {/* ── Modales ── */}
      <RegistroContratoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        numeroContrato={nextContrato}
        onSuccess={reload}
      />

      {verModalContrato && (
        <VerContratoModal
          contrato={verModalContrato}
          onClose={() => setVerModalContrato(null)}
          onSuccess={() => {
            setVerModalContrato(null);
            reload();
          }}
        />
      )}
    </>
  );
}
