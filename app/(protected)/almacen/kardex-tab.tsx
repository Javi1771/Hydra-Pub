"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Pagination } from "./pagination";
import {
  CATEGORIA_LABELS,
  CATEGORIA_COLORS,
  MOTIVO_LABELS,
  MOTIVO_COLORS,
  UNIDAD_LABELS,
  UNIDAD_ABREV,
  ESTADO_STOCK_LABELS,
  ESTADO_STOCK_COLORS,
  CATEGORIAS_MATERIAL,
  getEstadoStock,
  type Material,
  type EntradaMaterial,
  type SalidaMaterial,
  type MovimientoKardex,
  type EstadoStock,
  type MotivoSalida,
} from "@/types/almacen";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Props {
  entradas: EntradaMaterial[];
  salidas: SalidaMaterial[];
  materiales: Material[];
  loading: boolean;
}

interface Filtros {
  busqueda: string;
  tipo: "" | "entrada" | "salida";
  fechaDesde: string;
  fechaHasta: string;
  materialId: string;
  estadoStock: "" | EstadoStock;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PAGE_SIZE = 10;

const EMPTY_FILTROS: Filtros = {
  busqueda: "",
  tipo: "",
  fechaDesde: "",
  fechaHasta: "",
  materialId: "",
  estadoStock: "",
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const selectClass =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 transition-colors";

// ─── Component ────────────────────────────────────────────────────────────────

export default function KardexTab({ entradas, salidas, materiales, loading }: Props) {
  const [filtros, setFiltros] = useState<Filtros>(EMPTY_FILTROS);
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);

  // ── Combinar movimientos ──────────────────────────────────────────────────
  const movimientos = useMemo<MovimientoKardex[]>(() => {
    const ents = entradas.map((e) => ({
      tipo: "entrada" as const,
      id: e.id,
      material_id: e.material_id,
      codigo_material: e.codigo_material,
      nombre_material: e.nombre_material,
      unidad_medida: e.unidad_medida,
      categoria: e.categoria,
      cantidad: e.cantidad,
      existencias_antes: e.existencias_antes,
      existencias_despues: e.existencias_despues,
      created_at: e.created_at,
      proveedor: e.proveedor,
      costo_unitario: e.costo_unitario,
      costo_total: e.costo_total,
      observaciones: e.observaciones,
    }));
    const sals = salidas.map((s) => ({
      tipo: "salida" as const,
      id: s.id,
      material_id: s.material_id,
      codigo_material: s.codigo_material,
      nombre_material: s.nombre_material,
      unidad_medida: s.unidad_medida,
      categoria: s.categoria,
      cantidad: s.cantidad,
      existencias_antes: s.existencias_antes,
      existencias_despues: s.existencias_despues,
      created_at: s.created_at,
      motivo: s.motivo,
      solicitante: s.solicitante,
      orden_trabajo: s.orden_trabajo,
      observaciones: s.observaciones,
    }));
    return [...ents, ...sals].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [entradas, salidas]);

  // ── Estado de stock por material ─────────────────────────────────────────
  const estadoMaterial = useMemo(() => {
    const map = new Map<string, EstadoStock>();
    for (const m of materiales) map.set(m.id, getEstadoStock(m.existencias, m.stock_minimo));
    return map;
  }, [materiales]);

  // ── Listado de materiales únicos para el filtro ───────────────────────────
  const materialesUnicos = useMemo(() => {
    const seen = new Set<string>();
    return movimientos
      .filter((m) => {
        if (seen.has(m.material_id)) return false;
        seen.add(m.material_id);
        return true;
      })
      .map((m) => ({ id: m.material_id, nombre: m.nombre_material, codigo: m.codigo_material }));
  }, [movimientos]);

  // ── Filtrar ───────────────────────────────────────────────────────────────
  const filtrados = useMemo(() => {
    const q = filtros.busqueda.trim().toLowerCase();
    const desde = filtros.fechaDesde ? new Date(filtros.fechaDesde).getTime() : null;
    const hasta = filtros.fechaHasta ? new Date(filtros.fechaHasta + "T23:59:59").getTime() : null;

    return movimientos.filter((m) => {
      if (q && !m.nombre_material.toLowerCase().includes(q) && !m.codigo_material.toLowerCase().includes(q)) return false;
      if (filtros.tipo && m.tipo !== filtros.tipo) return false;
      if (filtros.materialId && m.material_id !== filtros.materialId) return false;
      if (filtros.estadoStock && estadoMaterial.get(m.material_id) !== filtros.estadoStock) return false;
      const ts = new Date(m.created_at).getTime();
      if (desde && ts < desde) return false;
      if (hasta && ts > hasta) return false;
      return true;
    });
  }, [movimientos, filtros, estadoMaterial]);

  const totalPages = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginados = filtrados.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function setFiltro<K extends keyof Filtros>(key: K, value: Filtros[K]) {
    setFiltros((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }

  function limpiarFiltros() {
    setFiltros(EMPTY_FILTROS);
    setPage(1);
  }

  const hayFiltros = Object.values(filtros).some((v) => v !== "");

  // ── Stats ─────────────────────────────────────────────────────────────────
  const numEntradas = filtrados.filter((m) => m.tipo === "entrada").length;
  const numSalidas = filtrados.filter((m) => m.tipo === "salida").length;

  // ── Export Excel ──────────────────────────────────────────────────────────
  async function handleExport() {
    setIsExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = filtrados.map((m) => ({
        Fecha: new Date(m.created_at).toLocaleString("es-MX"),
        Tipo: m.tipo === "entrada" ? "Entrada" : "Salida",
        Código: m.codigo_material,
        Material: m.nombre_material,
        Categoría: CATEGORIA_LABELS[m.categoria],
        Cantidad: m.tipo === "entrada" ? m.cantidad : -m.cantidad,
        Unidad: UNIDAD_LABELS[m.unidad_medida],
        "Exist. Antes": m.existencias_antes,
        "Exist. Después": m.existencias_despues,
        Proveedor: m.proveedor ?? "",
        "Costo Unitario": m.costo_unitario ?? "",
        "Costo Total": m.costo_total ?? "",
        Motivo: m.motivo ? MOTIVO_LABELS[m.motivo as MotivoSalida] : "",
        Solicitante: m.solicitante ?? "",
        "Orden de Trabajo": m.orden_trabajo ?? "",
        Observaciones: m.observaciones ?? "",
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Kardex");
      XLSX.writeFile(wb, `kardex-almacen-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch {
      // silently fail — no toast available here, could add if needed
    } finally {
      setIsExporting(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Barra de filtros — fila 1 ── */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap">
          {/* Búsqueda */}
          <div className="relative flex-1 min-w-[180px]">
            <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <Input
              value={filtros.busqueda}
              onChange={(e) => setFiltro("busqueda", e.target.value)}
              placeholder="Buscar material o código..."
              className="pl-9"
            />
          </div>

          {/* Tipo */}
          <select
            value={filtros.tipo}
            onChange={(e) => setFiltro("tipo", e.target.value as Filtros["tipo"])}
            className={`${selectClass} w-40`}
          >
            <option value="">Todos los tipos</option>
            <option value="entrada">Entradas</option>
            <option value="salida">Salidas</option>
          </select>

          {/* Material */}
          <select
            value={filtros.materialId}
            onChange={(e) => setFiltro("materialId", e.target.value)}
            className={`${selectClass} w-52`}
          >
            <option value="">Todos los materiales</option>
            {materialesUnicos.map((m) => (
              <option key={m.id} value={m.id}>{m.codigo} — {m.nombre}</option>
            ))}
          </select>

          {/* Estado de stock */}
          <select
            value={filtros.estadoStock}
            onChange={(e) => setFiltro("estadoStock", e.target.value as Filtros["estadoStock"])}
            className={`${selectClass} w-44`}
          >
            <option value="">Todos los estados</option>
            <option value="optimo">Óptimo</option>
            <option value="minimo">Mínimo</option>
            <option value="critico">Crítico</option>
          </select>

          {/* Exportar */}
          <Button
            variant="outline"
            onClick={handleExport}
            disabled={isExporting || filtrados.length === 0}
          >
            {isExporting ? (
              <>
                <svg className="mr-2 h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Exportando...
              </>
            ) : (
              <>
                <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Exportar Excel
              </>
            )}
          </Button>
        </div>

        {/* ── Fila 2: Fechas + Limpiar + stats ── */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap">
          <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            Desde:
            <input
              type="date"
              value={filtros.fechaDesde}
              onChange={(e) => setFiltro("fechaDesde", e.target.value)}
              className={`${selectClass} w-40`}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            Hasta:
            <input
              type="date"
              value={filtros.fechaHasta}
              onChange={(e) => setFiltro("fechaHasta", e.target.value)}
              className={`${selectClass} w-40`}
            />
          </label>

          {hayFiltros && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              Limpiar filtros
            </button>
          )}

          <span className="ml-auto text-xs text-slate-400 dark:text-slate-500">
            <span className="font-medium text-slate-600 dark:text-slate-300">{filtrados.length}</span> movimientos
            {" · "}
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">{numEntradas}</span> entradas
            {" · "}
            <span className="text-red-500 dark:text-red-400 font-medium">{numSalidas}</span> salidas
          </span>
        </div>
      </div>

      {/* ── Tabla Kardex ── */}
      <div className="glass-panel overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Tipo</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Material</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Movimiento</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Existencias</th>
                <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Detalles</th>
              </tr>
            </thead>
            <tbody>
              {paginados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                    {loading
                      ? "Cargando kardex..."
                      : hayFiltros
                      ? "Sin resultados para los filtros aplicados."
                      : "No hay movimientos registrados aún."}
                  </td>
                </tr>
              ) : (
                paginados.map((m) => (
                  <tr
                    key={`${m.tipo}-${m.id}`}
                    className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    {/* Fecha */}
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400 dark:text-slate-500">
                      {new Date(m.created_at).toLocaleDateString("es-MX", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      <br />
                      <span className="text-[10px]">
                        {new Date(m.created_at).toLocaleTimeString("es-MX", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </td>

                    {/* Tipo */}
                    <td className="px-4 py-3">
                      {m.tipo === "entrada" ? (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                          </svg>
                          Entrada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-medium bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20">
                          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 12h-15" />
                          </svg>
                          Salida
                        </span>
                      )}
                    </td>

                    {/* Material */}
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 dark:bg-white/8 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300 mr-1.5">
                        {m.codigo_material}
                      </span>
                      <p className="mt-0.5 font-medium text-slate-900 dark:text-white text-xs max-w-[160px] truncate" title={m.nombre_material}>
                        {m.nombre_material}
                      </p>
                      <span className={`mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-medium ${CATEGORIA_COLORS[m.categoria]}`}>
                        {CATEGORIA_LABELS[m.categoria]}
                      </span>
                    </td>

                    {/* Movimiento */}
                    <td className="px-4 py-3 text-center">
                      {m.tipo === "entrada" ? (
                        <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                          +{m.cantidad}
                        </p>
                      ) : (
                        <p className="text-base font-bold text-red-500 dark:text-red-400">
                          −{m.cantidad}
                        </p>
                      )}
                      <p className="text-[10px] text-slate-400">{UNIDAD_ABREV[m.unidad_medida]}</p>
                    </td>

                    {/* Existencias antes → después */}
                    <td className="px-4 py-3 text-center text-xs">
                      <span className="text-slate-600 dark:text-slate-300">{m.existencias_antes}</span>
                      {m.tipo === "entrada" ? (
                        <span className="mx-1.5 text-emerald-500">→</span>
                      ) : (
                        <span className="mx-1.5 text-red-400">→</span>
                      )}
                      <span className={
                        m.tipo === "entrada"
                          ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                          : m.existencias_despues <= 0
                          ? "text-red-500 font-semibold"
                          : "text-slate-600 dark:text-slate-300"
                      }>
                        {m.existencias_despues}
                      </span>
                    </td>

                    {/* Detalles */}
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 max-w-[200px]">
                      {m.tipo === "entrada" ? (
                        <div className="space-y-0.5">
                          {m.proveedor && (
                            <p className="truncate">
                              <span className="text-slate-400">Proveedor: </span>
                              <span className="text-slate-700 dark:text-slate-200">{m.proveedor}</span>
                            </p>
                          )}
                          {m.costo_total != null && (
                            <p>
                              <span className="text-slate-400">Costo: </span>
                              <span className="text-slate-700 dark:text-slate-200 font-medium">
                                ${Number(m.costo_total).toFixed(2)}
                              </span>
                              {m.costo_unitario != null && (
                                <span className="text-slate-400"> (${Number(m.costo_unitario).toFixed(2)}/u)</span>
                              )}
                            </p>
                          )}
                          {m.observaciones && (
                            <p className="truncate text-slate-400">{m.observaciones}</p>
                          )}
                          {!m.proveedor && m.costo_total == null && !m.observaciones && (
                            <span className="text-slate-300 dark:text-slate-600">—</span>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.motivo && (
                            <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-medium ${MOTIVO_COLORS[m.motivo as MotivoSalida]}`}>
                              {MOTIVO_LABELS[m.motivo as MotivoSalida]}
                            </span>
                          )}
                          {m.solicitante && (
                            <p className="truncate">
                              <span className="text-slate-400">Por: </span>
                              <span className="text-slate-700 dark:text-slate-200">{m.solicitante}</span>
                            </p>
                          )}
                          {m.orden_trabajo && (
                            <p>
                              <span className="text-slate-400">OT: </span>
                              <span className="font-mono text-slate-600 dark:text-slate-300">{m.orden_trabajo}</span>
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Footer + paginación */}
        {filtrados.length > 0 && (
          <div className="border-t border-[var(--panel-border)] px-4 py-3">
            <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
              <span>
                {filtrados.length === movimientos.length
                  ? `${movimientos.length} movimiento${movimientos.length !== 1 ? "s" : ""} en total`
                  : `${filtrados.length} de ${movimientos.length} movimientos`}
              </span>
              <span>Página {page} de {totalPages}</span>
            </div>
            <Pagination page={page} total={totalPages} onChange={setPage} />
          </div>
        )}
      </div>
    </>
  );
}
