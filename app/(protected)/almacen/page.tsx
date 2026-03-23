"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useData } from "@/lib/use-data";
import {
  obtenerEstadisticasAlmacen,
  obtenerMateriales,
  obtenerSalidas,
  obtenerEntradas,
} from "./actions";
import {
  CATEGORIAS_MATERIAL,
  CATEGORIA_LABELS,
  CATEGORIA_COLORS,
  MOTIVOS_SALIDA,
  MOTIVO_LABELS,
  MOTIVO_COLORS,
  UNIDAD_ABREV,
  ESTADO_STOCK_LABELS,
  ESTADO_STOCK_COLORS,
  getEstadoStock,
  type Material,
  type SalidaMaterial,
  type EntradaMaterial,
  type EstadisticasAlmacen,
} from "@/types/almacen";
import NuevoMaterialModal from "./nuevo-material-modal";
import RegistrarSalidaModal from "./registrar-salida-modal";
import RegistrarEntradaModal from "./registrar-entrada-modal";
import { Pagination } from "./pagination";
import KardexTab from "./kardex-tab";

// ─── Constantes ───────────────────────────────────────────────────────────────

const PAGE_SIZE = 5;

// ─── Página principal ─────────────────────────────────────────────────────────

export default function AlmacenPage() {
  // ── Datos ──────────────────────────────────────────────────────────────────
  const { data: { stats, materiales, salidas, entradas }, loading, reload } = useData(
    async () => {
      const [s, m, sl, en] = await Promise.all([
        obtenerEstadisticasAlmacen(),
        obtenerMateriales(),
        obtenerSalidas(),
        obtenerEntradas(),
      ]);
      return { stats: s, materiales: m, salidas: sl, entradas: en };
    },
    {
      stats:      { total: 0, optimo: 0, minimo: 0, critico: 0 } as EstadisticasAlmacen,
      materiales: [] as Material[],
      salidas:    [] as SalidaMaterial[],
      entradas:   [] as EntradaMaterial[],
    }
  );

  // ── UI state ───────────────────────────────────────────────────────────────
  const [tab, setTab]                 = useState<"inventario" | "entradas" | "historial" | "kardex">("inventario");
  const [nuevoOpen, setNuevoOpen]     = useState(false);
  const [salidaOpen, setSalidaOpen]   = useState(false);
  const [entradaOpen, setEntradaOpen] = useState(false);

  // Inventario
  const [busqueda, setBusqueda]           = useState("");
  const [categoriaFiltro, setCatFiltro]   = useState("");
  const [pageInv, setPageInv]             = useState(1);

  // Historial
  const [busquedaSal, setBusquedaSal]     = useState("");
  const [motivoFiltro, setMotivoFiltro]   = useState("");
  const [pageSal, setPageSal]             = useState(1);

  // Entradas
  const [busquedaEnt, setBusquedaEnt]     = useState("");
  const [pageEnt, setPageEnt]             = useState(1);

  // ── Filtros inventario ─────────────────────────────────────────────────────
  const materialesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return materiales.filter((m) => {
      const matchQ =
        !q ||
        m.nombre.toLowerCase().includes(q) ||
        m.codigo.toLowerCase().includes(q);
      const matchC = !categoriaFiltro || m.categoria === categoriaFiltro;
      return matchQ && matchC;
    });
  }, [materiales, busqueda, categoriaFiltro]);

  const totalPagesInv        = Math.max(1, Math.ceil(materialesFiltrados.length / PAGE_SIZE));
  const materialesPaginados  = materialesFiltrados.slice((pageInv - 1) * PAGE_SIZE, pageInv * PAGE_SIZE);

  function setPageInvSafe(p: number) {
    setPageInv(Math.min(Math.max(1, p), totalPagesInv));
  }

  // ── Filtros historial ──────────────────────────────────────────────────────
  const salidasFiltradas = useMemo(() => {
    const q = busquedaSal.trim().toLowerCase();
    return salidas.filter((s) => {
      const matchQ =
        !q ||
        s.nombre_material.toLowerCase().includes(q) ||
        s.codigo_material.toLowerCase().includes(q) ||
        s.solicitante.toLowerCase().includes(q) ||
        s.orden_trabajo.toLowerCase().includes(q);
      const matchM = !motivoFiltro || s.motivo === motivoFiltro;
      return matchQ && matchM;
    });
  }, [salidas, busquedaSal, motivoFiltro]);

  const totalPagesSal    = Math.max(1, Math.ceil(salidasFiltradas.length / PAGE_SIZE));
  const salidasPaginadas = salidasFiltradas.slice((pageSal - 1) * PAGE_SIZE, pageSal * PAGE_SIZE);

  function setPageSalSafe(p: number) {
    setPageSal(Math.min(Math.max(1, p), totalPagesSal));
  }

  // ── Filtros entradas ───────────────────────────────────────────────────────
  const entradasFiltradas = useMemo(() => {
    const q = busquedaEnt.trim().toLowerCase();
    return entradas.filter((e) =>
      !q ||
      e.nombre_material.toLowerCase().includes(q) ||
      e.codigo_material.toLowerCase().includes(q) ||
      (e.proveedor ?? "").toLowerCase().includes(q)
    );
  }, [entradas, busquedaEnt]);

  const totalPagesEnt     = Math.max(1, Math.ceil(entradasFiltradas.length / PAGE_SIZE));
  const entradasPaginadas = entradasFiltradas.slice((pageEnt - 1) * PAGE_SIZE, pageEnt * PAGE_SIZE);

  function setPageEntSafe(p: number) {
    setPageEnt(Math.min(Math.max(1, p), totalPagesEnt));
  }

  // ── Proveedores por material (stock restante real, por FIFO) ───────────────
  const proveedoresPorMaterial = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const e of entradas) {
      const prov = e.proveedor?.trim();
      if (!prov) continue;
      const restante = e.cantidad_restante ?? e.cantidad;
      if (restante <= 0) continue;
      if (!map.has(e.material_id)) map.set(e.material_id, new Map());
      const pm = map.get(e.material_id)!;
      pm.set(prov, (pm.get(prov) ?? 0) + restante);
    }
    return map;
  }, [entradas]);

  function handleTabChange(t: "inventario" | "entradas" | "historial" | "kardex") {
    setTab(t);
    setPageInv(1);
    setPageSal(1);
    setPageEnt(1);
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* ── Header sticky ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">inventory_2</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Almacén</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Inventario de Materiales
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Entrada — icono sólo en móvil, texto en sm+ */}
          <Button variant="outline" onClick={() => setEntradaOpen(true)}
            className="h-9 w-9 p-0 sm:h-10 sm:w-auto sm:px-4 sm:py-2
              text-emerald-600 border-emerald-300 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-700 hover:border-emerald-400
              dark:text-emerald-400 dark:border-emerald-700 dark:bg-emerald-950/30 dark:hover:bg-emerald-900/40 dark:hover:text-emerald-300 dark:hover:border-emerald-600"
            title="Registrar Entrada">
            <span className="material-symbols-outlined text-[18px] sm:mr-1.5">move_to_inbox</span>
            <span className="hidden sm:inline">Entrada</span>
          </Button>
          {/* Salida — icono sólo en móvil, texto en sm+ */}
          <Button variant="outline" onClick={() => setSalidaOpen(true)}
            className="h-9 w-9 p-0 sm:h-10 sm:w-auto sm:px-4 sm:py-2
              text-amber-600 border-amber-300 bg-amber-50 hover:bg-amber-100 hover:text-amber-700 hover:border-amber-400
              dark:text-amber-400 dark:border-amber-700 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 dark:hover:text-amber-300 dark:hover:border-amber-600"
            title="Registrar Salida">
            <span className="material-symbols-outlined text-[18px] sm:mr-1.5">outbox</span>
            <span className="hidden sm:inline">Salida</span>
          </Button>
          <Button onClick={() => setNuevoOpen(true)}>
            <svg className="mr-0 sm:mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span className="hidden sm:inline">Registrar Material</span>
          </Button>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* ── Stats cards ── */}
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          {/* Total */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-lg hover:shadow-blue-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-blue-400 to-sky-400 rounded-t-2xl" />
            <div className="absolute -right-5 -top-5 w-24 h-24 bg-blue-500/15 dark:bg-blue-500/20 rounded-full blur-[35px] group-hover:bg-blue-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-2.5">
              <div className="inline-flex p-2 bg-blue-50 dark:bg-blue-500/15 rounded-lg border border-blue-200/60 dark:border-blue-500/25">
                <span className="material-symbols-outlined text-[18px] text-blue-600 dark:text-blue-400">inventory_2</span>
              </div>
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 relative z-10">Total</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white relative z-10">{stats.total}</p>
            <p className="text-[11px] text-slate-400 relative z-10">materiales</p>
          </div>

          {/* Óptimo */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-lg hover:shadow-emerald-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-emerald-400 to-green-500 rounded-t-2xl" />
            <div className="absolute -right-5 -top-5 w-24 h-24 bg-emerald-500/15 dark:bg-emerald-500/20 rounded-full blur-[35px] group-hover:bg-emerald-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-2.5">
              <div className="inline-flex p-2 bg-emerald-50 dark:bg-emerald-500/15 rounded-lg border border-emerald-200/60 dark:border-emerald-500/25">
                <span className="material-symbols-outlined text-[18px] text-emerald-600 dark:text-emerald-400">check_circle</span>
              </div>
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 relative z-10">Óptimo</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 relative z-10">{stats.optimo}</p>
            <p className="text-[11px] text-slate-400 relative z-10">sobre mínimo</p>
          </div>

          {/* Mínimo */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-lg hover:shadow-amber-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-amber-400 to-orange-400 rounded-t-2xl" />
            <div className="absolute -right-5 -top-5 w-24 h-24 bg-amber-500/15 dark:bg-amber-500/20 rounded-full blur-[35px] group-hover:bg-amber-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-2.5">
              <div className="inline-flex p-2 bg-amber-50 dark:bg-amber-500/15 rounded-lg border border-amber-200/60 dark:border-amber-500/25">
                <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400">warning</span>
              </div>
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 relative z-10">Mínimo</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 relative z-10">{stats.minimo}</p>
            <p className="text-[11px] text-slate-400 relative z-10">en límite</p>
          </div>

          {/* Crítico */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden group
            hover:scale-[1.02] hover:shadow-lg hover:shadow-red-500/12 transition-all duration-300">
            <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-red-400 to-rose-500 rounded-t-2xl" />
            <div className="absolute -right-5 -top-5 w-24 h-24 bg-red-500/15 dark:bg-red-500/20 rounded-full blur-[35px] group-hover:bg-red-500/25 transition-all duration-500" />
            <div className="relative z-10 mb-2.5">
              <div className="inline-flex p-2 bg-red-50 dark:bg-red-500/15 rounded-lg border border-red-200/60 dark:border-red-500/25">
                <span className="material-symbols-outlined text-[18px] text-red-600 dark:text-red-400">error</span>
              </div>
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 relative z-10">Crítico</p>
            <p className="text-2xl font-bold text-red-600 dark:text-red-400 relative z-10">{stats.critico}</p>
            <p className="text-[11px] text-slate-400 relative z-10">sin stock</p>
          </div>
        </div>

        {/* ── Tabs — segmented control ── */}
        <div className="flex gap-0.5 p-1 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl">
          {([
            { key: "inventario", label: "Inventario", icon: "inventory_2",      count: materiales.length,              activeText: "text-blue-600 dark:text-blue-300"   },
            { key: "entradas",   label: "Entradas",   icon: "move_to_inbox",    count: entradas.length,                activeText: "text-emerald-600 dark:text-emerald-300" },
            { key: "historial",  label: "Salidas",    icon: "outbox",           count: salidas.length,                 activeText: "text-amber-600 dark:text-amber-300"  },
            { key: "kardex",     label: "Kardex",     icon: "receipt_long",     count: entradas.length + salidas.length, activeText: "text-violet-600 dark:text-violet-300" },
          ] as { key: "inventario"|"entradas"|"historial"|"kardex"; label: string; icon: string; count: number; activeText: string }[]).map((t) => (
            <button
              key={t.key}
              onClick={() => handleTabChange(t.key)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-2 rounded-[10px] text-xs font-semibold
                transition-all duration-150
                ${tab === t.key
                  ? `bg-white dark:bg-white/[0.14] shadow-sm ring-1 ring-slate-200/80 dark:ring-white/[0.10] ${t.activeText}`
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
            >
              <span className="material-symbols-outlined text-[14px]">{t.icon}</span>
              <span className="hidden min-[400px]:inline">{t.label}</span>
              <span className={`rounded-full px-1.5 py-px text-[10px] font-bold leading-none transition-colors
                ${tab === t.key
                  ? "bg-current/10 text-current opacity-80"
                  : "bg-slate-200/70 dark:bg-white/[0.08] text-slate-500 dark:text-slate-400"
                }`}>
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {/* ── Tab: Inventario ── */}
        {tab === "inventario" && (
          <>
            {/* Filtros */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <Input
                  value={busqueda}
                  onChange={(e) => { setBusqueda(e.target.value); setPageInv(1); }}
                  placeholder="Buscar por nombre o código..."
                  className="pl-9"
                />
              </div>
              <select
                value={categoriaFiltro}
                onChange={(e) => { setCatFiltro(e.target.value); setPageInv(1); }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800
                  focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30
                  dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200
                  transition-colors sm:w-48"
              >
                <option value="">Todas las categorías</option>
                {CATEGORIAS_MATERIAL.map((c) => (
                  <option key={c} value={c}>{CATEGORIA_LABELS[c]}</option>
                ))}
              </select>
              {(busqueda || categoriaFiltro) && (
                <button
                  type="button"
                  onClick={() => { setBusqueda(""); setCatFiltro(""); setPageInv(1); }}
                  className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Tabla inventario */}
            <div className="glass-panel overflow-hidden rounded-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[560px]">
                  <thead>
                    <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Código</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Nombre</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Categoría</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Existencias</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Mín / Máx</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Ubicación</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Stock</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materialesPaginados.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          {loading
                            ? "Cargando materiales..."
                            : busqueda || categoriaFiltro
                            ? "Sin resultados para los filtros aplicados."
                            : "No hay materiales registrados. Agrega el primero."}
                        </td>
                      </tr>
                    ) : (
                      materialesPaginados.map((m) => {
                        const estado = getEstadoStock(m.existencias, m.stock_minimo);
                        return (
                          <tr
                            key={m.id}
                            className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                          >
                            {/* Código */}
                            <td className="px-4 py-3">
                              <span className="rounded-md bg-slate-100 dark:bg-white/8 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {m.codigo}
                              </span>
                            </td>

                            {/* Nombre */}
                            <td className="px-4 py-3">
                              <p className="max-w-[180px] truncate font-medium text-slate-900 dark:text-white" title={m.nombre}>
                                {m.nombre}
                              </p>
                              {(() => {
                                const pm = proveedoresPorMaterial.get(m.id);
                                if (pm && pm.size > 0) {
                                  return (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {Array.from(pm.entries()).map(([prov, qty]) => (
                                        <span key={prov} className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-white/8 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400" title={prov}>
                                          <span className="max-w-[80px] truncate">{prov}</span>
                                          <span className="font-semibold text-slate-700 dark:text-slate-200">{qty}</span>
                                        </span>
                                      ))}
                                    </div>
                                  );
                                }
                                if (m.proveedor) {
                                  return <p className="text-xs text-slate-400 truncate">{m.proveedor}</p>;
                                }
                                return null;
                              })()}
                            </td>

                            {/* Categoría */}
                            <td className="px-4 py-3">
                              <span className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${CATEGORIA_COLORS[m.categoria]}`}>
                                {CATEGORIA_LABELS[m.categoria]} 
                              </span>
                            </td>

                            {/* Existencias */}
                            <td className="px-4 py-3 text-center">
                              <p className="text-base font-bold text-slate-900 dark:text-white">{m.existencias}</p>
                              <p className="text-[10px] text-slate-400">{UNIDAD_ABREV[m.unidad_medida]}</p>
                            </td>

                            {/* Min / Max */}
                            <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                              {m.stock_minimo} / {m.stock_maximo}
                            </td>

                            {/* Ubicación */}
                            <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                              {m.ubicacion || "—"}
                            </td>

                            {/* Estado stock */}
                            <td className="px-4 py-3">
                              <span className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${ESTADO_STOCK_COLORS[estado]}`}>
                                {ESTADO_STOCK_LABELS[estado]}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer + paginación inventario */}
              {materialesFiltrados.length > 0 && (
                <div className="border-t border-[var(--panel-border)] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
                    <span>
                      {materialesFiltrados.length === materiales.length
                        ? `${materiales.length} material${materiales.length !== 1 ? "es" : ""} en total`
                        : `${materialesFiltrados.length} de ${materiales.length} materiales`}
                    </span>
                    <span>Página {pageInv} de {totalPagesInv}</span>
                  </div>
                  <Pagination page={pageInv} total={totalPagesInv} onChange={setPageInvSafe} />
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Tab: Entradas (Abastecimiento) ── */}
        {tab === "entradas" && (
          <>
            {/* Filtro */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <Input
                  value={busquedaEnt}
                  onChange={(e) => { setBusquedaEnt(e.target.value); setPageEnt(1); }}
                  placeholder="Buscar por material, código o proveedor..."
                  className="pl-9"
                />
              </div>
              {busquedaEnt && (
                <button
                  type="button"
                  onClick={() => { setBusquedaEnt(""); setPageEnt(1); }}
                  className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Tabla entradas */}
            <div className="glass-panel overflow-hidden rounded-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[520px]">
                  <thead>
                    <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Material</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Cantidad</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Proveedor</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-right">Costo total</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Existencias</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entradasPaginadas.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                          {loading
                            ? "Cargando entradas..."
                            : busquedaEnt
                            ? "Sin resultados para los filtros aplicados."
                            : "No hay entradas registradas aún."}
                        </td>
                      </tr>
                    ) : (
                      entradasPaginadas.map((e) => (
                        <tr
                          key={e.id}
                          className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                        >
                          {/* Material */}
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">{e.nombre_material}</p>
                            <p className="text-xs text-slate-400 font-mono">{e.codigo_material}</p>
                          </td>

                          {/* Cantidad */}
                          <td className="px-4 py-3 text-center">
                            <p className="font-bold text-emerald-600 dark:text-emerald-400">+{e.cantidad}</p>
                            <p className="text-[10px] text-slate-400">{UNIDAD_ABREV[e.unidad_medida]}</p>
                          </td>

                          {/* Proveedor */}
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                            {e.proveedor || <span className="text-slate-400">—</span>}
                          </td>

                          {/* Costo */}
                          <td className="px-4 py-3 text-right">
                            {e.costo_total != null ? (
                              <>
                                <p className="font-medium text-slate-900 dark:text-white">
                                  ${Number(e.costo_total).toFixed(2)}
                                </p>
                                {e.costo_unitario != null && (
                                  <p className="text-[10px] text-slate-400">
                                    ${Number(e.costo_unitario).toFixed(2)}/u
                                  </p>
                                )}
                              </>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* Existencias antes → después */}
                          <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                            <span className="text-slate-600 dark:text-slate-300">{e.existencias_antes}</span>
                            <span className="mx-1 text-emerald-500">→</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              {e.existencias_despues}
                            </span>
                          </td>

                          {/* Fecha */}
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400 dark:text-slate-500">
                            {new Date(e.created_at).toLocaleDateString("es-MX", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                            <br />
                            <span className="text-[10px]">
                              {new Date(e.created_at).toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer + paginación entradas */}
              {entradasFiltradas.length > 0 && (
                <div className="border-t border-[var(--panel-border)] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
                    <span>
                      {entradasFiltradas.length === entradas.length
                        ? `${entradas.length} entrada${entradas.length !== 1 ? "s" : ""} en total`
                        : `${entradasFiltradas.length} de ${entradas.length} entradas`}
                    </span>
                    <span>Página {pageEnt} de {totalPagesEnt}</span>
                  </div>
                  <Pagination page={pageEnt} total={totalPagesEnt} onChange={setPageEntSafe} />
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Tab: Historial de salidas ── */}
        {tab === "historial" && (
          <>
            {/* Filtros historial */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
                <Input
                  value={busquedaSal}
                  onChange={(e) => { setBusquedaSal(e.target.value); setPageSal(1); }}
                  placeholder="Buscar por material, código, solicitante u orden..."
                  className="pl-9"
                />
              </div>
              <select
                value={motivoFiltro}
                onChange={(e) => { setMotivoFiltro(e.target.value); setPageSal(1); }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800
                  focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30
                  dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200
                  transition-colors sm:w-52"
              >
                <option value="">Todos los motivos</option>
                {MOTIVOS_SALIDA.map((m) => (
                  <option key={m} value={m}>{MOTIVO_LABELS[m]}</option>
                ))}
              </select>
              {(busquedaSal || motivoFiltro) && (
                <button
                  type="button"
                  onClick={() => { setBusquedaSal(""); setMotivoFiltro(""); setPageSal(1); }}
                  className="text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Tabla historial */}
            <div className="glass-panel overflow-hidden rounded-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[620px]">
                  <thead>
                    <tr className="border-b border-[var(--panel-border)] bg-slate-50 dark:bg-white/[0.03]">
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Material</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Cantidad</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Motivo</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Solicitante</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Orden / Folio</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">Existencias</th>
                      <th className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salidasPaginadas.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                          {loading
                            ? "Cargando historial..."
                            : busquedaSal || motivoFiltro
                            ? "Sin resultados para los filtros aplicados."
                            : "No hay salidas registradas aún."}
                        </td>
                      </tr>
                    ) : (
                      salidasPaginadas.map((s) => (
                        <tr
                          key={s.id}
                          className="border-b border-[var(--panel-border)] last:border-0 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                        >
                          {/* Material */}
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">{s.nombre_material}</p>
                            <p className="text-xs text-slate-400 font-mono">{s.codigo_material}</p>
                          </td>

                          {/* Cantidad */}
                          <td className="px-4 py-3 text-center">
                            <p className="font-bold text-slate-900 dark:text-white">{s.cantidad}</p>
                            <p className="text-[10px] text-slate-400">{UNIDAD_ABREV[s.unidad_medida]}</p>
                          </td>

                          {/* Motivo */}
                          <td className="px-4 py-3">
                            <span className={`inline-block rounded-lg px-2.5 py-0.5 text-xs font-medium ${MOTIVO_COLORS[s.motivo]}`}>
                              {MOTIVO_LABELS[s.motivo]}
                            </span>
                          </td>

                          {/* Solicitante */}
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-200 max-w-[140px] truncate">
                            {s.solicitante}
                          </td>

                          {/* Orden */}
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                              {s.orden_trabajo}
                            </span>
                          </td>

                          {/* Existencias antes → después */}
                          <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                            <span className="text-slate-600 dark:text-slate-300">{s.existencias_antes}</span>
                            <span className="mx-1 text-red-400">→</span>
                            <span className={s.existencias_despues <= 0 ? "text-red-500 font-semibold" : "text-slate-600 dark:text-slate-300"}>
                              {s.existencias_despues}
                            </span>
                          </td>

                          {/* Fecha */}
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400 dark:text-slate-500">
                            {new Date(s.created_at).toLocaleDateString("es-MX", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                            <br />
                            <span className="text-[10px]">
                              {new Date(s.created_at).toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer + paginación historial */}
              {salidasFiltradas.length > 0 && (
                <div className="border-t border-[var(--panel-border)] px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
                    <span>
                      {salidasFiltradas.length === salidas.length
                        ? `${salidas.length} salida${salidas.length !== 1 ? "s" : ""} en total`
                        : `${salidasFiltradas.length} de ${salidas.length} salidas`}
                    </span>
                    <span>Página {pageSal} de {totalPagesSal}</span>
                  </div>
                  <Pagination page={pageSal} total={totalPagesSal} onChange={setPageSalSafe} />
                </div>
              )}
            </div>
          </>
        )}
        {/* ── Tab: Kardex ── */}
        {tab === "kardex" && (
          <KardexTab
            entradas={entradas}
            salidas={salidas}
            materiales={materiales}
            loading={loading}
          />
        )}
      </div>

      {/* ── Modales ── */}
      <NuevoMaterialModal
        open={nuevoOpen}
        onClose={() => setNuevoOpen(false)}
        onSuccess={reload}
      />

      <RegistrarEntradaModal
        open={entradaOpen}
        onClose={() => setEntradaOpen(false)}
        onSuccess={reload}
        materiales={materiales}
      />

      <RegistrarSalidaModal
        open={salidaOpen}
        onClose={() => setSalidaOpen(false)}
        onSuccess={reload}
        materiales={materiales}
      />
    </>
  );
}
