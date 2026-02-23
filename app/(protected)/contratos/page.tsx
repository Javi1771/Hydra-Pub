"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  obtenerSiguienteContrato,
  obtenerEstadisticasContratos,
  obtenerContratos,
  type EstadisticasContratos,
  type ContratoListItem,
} from "./actions";
import RegistroContratoModal from "./registro-contrato-modal";

export default function ContratosPage() {
  const [stats, setStats] = useState<EstadisticasContratos>({ total: 0, activos: 0, esteMes: 0 });
  const [contratos, setContratos] = useState<ContratoListItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [nextContrato, setNextContrato] = useState("");
  const [isLoading, startTransition] = useTransition();

  const loadData = useCallback(() => {
    startTransition(async () => {
      const [s, c] = await Promise.all([
        obtenerEstadisticasContratos(),
        obtenerContratos(),
      ]);
      setStats(s);
      setContratos(c);
    });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenModal = useCallback(() => {
    startTransition(async () => {
      const num = await obtenerSiguienteContrato();
      setNextContrato(num);
      setModalOpen(true);
    });
  }, []);

  const handleSuccess = useCallback(() => {
    loadData();
  }, [loadData]);

  const estadoColor: Record<string, string> = {
    activo:     "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
    suspendido: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
    cancelado:  "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20",
  };

  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">description</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Contratos</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Gestión de Contratos
          </h2>
        </div>

        <Button onClick={handleOpenModal} isLoading={isLoading}>
          Nuevo contrato
        </Button>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-8 space-y-6">

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-blue-500/8 dark:bg-blue-500/12 rounded-full blur-[40px] group-hover:bg-blue-500/15 transition-all duration-500" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 relative z-10">
              Total contratos
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white relative z-10">
              {stats.total}
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-emerald-500/8 dark:bg-emerald-500/12 rounded-full blur-[40px] group-hover:bg-emerald-500/15 transition-all duration-500" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 relative z-10">
              Activos
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 relative z-10">
              {stats.activos}
            </p>
          </div>

          <div className="glass-panel rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute -right-6 -top-6 w-24 h-24 bg-cyan-500/8 dark:bg-cyan-500/12 rounded-full blur-[40px] group-hover:bg-cyan-500/15 transition-all duration-500" />
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 relative z-10">
              Registrados este mes
            </p>
            <p className="mt-1 text-2xl font-bold text-[var(--color-primary)] dark:text-blue-400 relative z-10">
              {stats.esteMes}
            </p>
          </div>
        </div>

        {/* Tabla de contratos */}
        <div className="glass-panel overflow-hidden rounded-xl">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Contrato</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Socio</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Dirección</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Estado</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {contratos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    {isLoading ? "Cargando..." : "No hay contratos registrados"}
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
                    <td className="max-w-[200px] truncate px-4 py-3 text-slate-600 dark:text-slate-300">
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
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                      {new Date(c.created_at).toLocaleDateString("es-MX", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <RegistroContratoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        numeroContrato={nextContrato}
        onSuccess={handleSuccess}
      />
    </>
  );
}
