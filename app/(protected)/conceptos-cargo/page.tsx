"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  obtenerConceptos,
  obtenerEstadisticasConceptos,
  desactivarConcepto,
  activarConcepto,
  type EstadisticasConceptos,
} from "./actions";
import {
  TIPOS_CONCEPTO_PREDEFINIDOS,
  TIPO_LABELS,
  getTipoLabel,
  getTipoColor,
  formatMXN,
  formatFecha,
  type ConceptoCargo,
} from "@/types/finance";
import NuevoConceptoModal from "./nuevo-concepto-modal";
import EditarConceptoModal from "./editar-concepto-modal";

export default function ConceptosCargoPage() {
  const [stats, setStats] = useState<EstadisticasConceptos>({
    total: 0,
    activos: 0,
    inactivos: 0,
  });
  const [conceptos, setConceptos] = useState<ConceptoCargo[]>([]);
  const [nuevoOpen, setNuevoOpen] = useState(false);
  const [editando, setEditando] = useState<ConceptoCargo | null>(null);
  const [isLoading, startTransition] = useTransition();
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // ─── Filtros (HYD-17) ────────────────────────────────────────────────────
  const [busqueda, setBusqueda] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState("");

  const loadData = useCallback(() => {
    startTransition(async () => {
      const [s, c] = await Promise.all([
        obtenerEstadisticasConceptos(),
        obtenerConceptos(),
      ]);
      setStats(s);
      setConceptos(c);
    });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ─── Filtrado en cliente ──────────────────────────────────────────────────
  const conceptosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return conceptos.filter((c) => {
      const coincideBusqueda =
        !q ||
        c.clave.toLowerCase().includes(q) ||
        c.descripcion.toLowerCase().includes(q);
      const coincideTipo = !tipoFiltro || c.tipo === tipoFiltro;
      return coincideBusqueda && coincideTipo;
    });
  }, [conceptos, busqueda, tipoFiltro]);

  const handleToggleActivo = useCallback(
    (concepto: ConceptoCargo) => {
      setTogglingId(concepto.id);
      startTransition(async () => {
        if (concepto.activo) {
          await desactivarConcepto(concepto.id);
        } else {
          await activarConcepto(concepto.id);
        }
        setTogglingId(null);
        loadData();
      });
    },
    [loadData]
  );

  const handleSuccess = useCallback(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
            Conceptos de Cargo
          </h1>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            Catálogo de tarifas, multas y derechos aplicables a los socios
          </p>
        </div>
        <Button onClick={() => setNuevoOpen(true)} isLoading={isLoading}>
          Nuevo Concepto
        </Button>
      </div>

      {/* Stats */}
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Total conceptos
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
            Inactivos
          </p>
          <p className="mt-1 text-2xl font-bold text-zinc-400 dark:text-zinc-500">
            {stats.inactivos}
          </p>
        </div>
      </div>

      {/* Filtros (HYD-17) */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <Input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por clave o descripción..."
            className="pl-9"
          />
        </div>
        <select
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value)}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50 sm:w-48"
        >
          <option value="">Todos los tipos</option>
          {TIPOS_CONCEPTO_PREDEFINIDOS.map((t) => (
            <option key={t} value={t}>
              {TIPO_LABELS[t]}
            </option>
          ))}
        </select>
        {(busqueda || tipoFiltro) && (
          <button
            type="button"
            onClick={() => { setBusqueda(""); setTipoFiltro(""); }}
            className="text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
          >
            Limpiar
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50">
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Clave</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Descripción</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Tipo</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Precio</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Estado</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Agregado</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Última edición</th>
              <th className="px-4 py-3 font-medium text-zinc-500 dark:text-zinc-400">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {conceptosFiltrados.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-zinc-400">
                  {isLoading
                    ? "Cargando..."
                    : busqueda || tipoFiltro
                    ? "Sin resultados para los filtros aplicados."
                    : "No hay conceptos registrados. Crea el primero."}
                </td>
              </tr>
            ) : (
              conceptosFiltrados.map((c) => (
                <tr
                  key={c.id}
                  className={`border-b border-zinc-100 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50 ${
                    !c.activo ? "opacity-60" : ""
                  }`}
                >
                  {/* Clave */}
                  <td className="px-4 py-3">
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {c.clave}
                    </span>
                  </td>

                  {/* Descripción */}
                  <td className="max-w-[220px] truncate px-4 py-3 text-zinc-700 dark:text-zinc-200">
                    {c.descripcion}
                  </td>

                  {/* Tipo */}
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${getTipoColor(c.tipo)}`}
                    >
                      {getTipoLabel(c.tipo)}
                    </span>
                  </td>

                  {/* Precio */}
                  <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">
                    {formatMXN(c.precio)}
                  </td>

                  {/* Estado */}
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        c.activo
                          ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                          : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {c.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>

                  {/* Agregado */}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-400 dark:text-zinc-500">
                    {formatFecha(c.created_at)}
                  </td>

                  {/* Última edición */}
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-400 dark:text-zinc-500">
                    {formatFecha(c.updated_at)}
                  </td>

                  {/* Acciones */}
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {/* Editar */}
                      <button
                        type="button"
                        onClick={() => setEditando(c)}
                        className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-blue-600 dark:hover:bg-zinc-800 dark:hover:text-blue-400"
                        title="Editar concepto"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                        </svg>
                      </button>

                      {/* Activar / Desactivar */}
                      <button
                        type="button"
                        onClick={() => handleToggleActivo(c)}
                        disabled={togglingId === c.id}
                        className={`rounded-lg p-1.5 transition-colors ${
                          c.activo
                            ? "text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20"
                            : "text-zinc-400 hover:bg-green-50 hover:text-green-600 dark:hover:bg-green-900/20"
                        } disabled:opacity-50`}
                        title={c.activo ? "Desactivar concepto" : "Activar concepto"}
                      >
                        {togglingId === c.id ? (
                          <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : c.activo ? (
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                          </svg>
                        ) : (
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Footer con contador de resultados */}
        {conceptosFiltrados.length > 0 && (
          <div className="border-t border-zinc-100 px-4 py-2.5 text-xs text-zinc-400 dark:border-zinc-800">
            {conceptosFiltrados.length === conceptos.length
              ? `${conceptos.length} concepto${conceptos.length !== 1 ? "s" : ""} en total`
              : `${conceptosFiltrados.length} de ${conceptos.length} conceptos`}
          </div>
        )}
      </div>

      {/* Modales */}
      <NuevoConceptoModal
        open={nuevoOpen}
        onClose={() => setNuevoOpen(false)}
        onSuccess={handleSuccess}
      />

      <EditarConceptoModal
        concepto={editando}
        onClose={() => setEditando(null)}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
