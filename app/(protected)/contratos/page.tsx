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
    activo: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
    suspendido: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300",
    cancelado: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  };

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Contratos
          </h1>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            Gestión de contratos y medidores
          </p>
        </div>
        <Button onClick={handleOpenModal} isLoading={isLoading}>
          Nuevo contrato
        </Button>
      </div>

      {/* Stats cards */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Total contratos
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Activos
          </p>
          <p className="mt-1 text-2xl font-bold text-green-600 dark:text-green-400">
            {stats.activos}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Registrados este mes
          </p>
          <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {stats.esteMes}
          </p>
        </div>
      </div>

      {/* Contratos table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Contrato</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Socio</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Dirección</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Estado</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Fecha</th>
            </tr>
          </thead>
          <tbody>
            {contratos.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-zinc-400">
                  {isLoading ? "Cargando..." : "No hay contratos registrados"}
                </td>
              </tr>
            ) : (
              contratos.map((c) => (
                <tr
                  key={c.id}
                  className="border-b border-zinc-100 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50"
                >
                  <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">
                    {c.numero_contrato}
                  </td>
                  <td className="px-4 py-3 text-zinc-600 dark:text-zinc-300">
                    {c.citizen
                      ? `${c.citizen.nombre} ${c.citizen.apellidos}`
                      : "—"}
                  </td>
                  <td className="max-w-[200px] truncate px-4 py-3 text-zinc-600 dark:text-zinc-300">
                    {c.direccion_suministro}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        estadoColor[c.estado] ?? "bg-zinc-100 text-zinc-600"
                      }`}
                    >
                      {c.estado}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">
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

      {/* Modal */}
      <RegistroContratoModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        numeroContrato={nextContrato}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
