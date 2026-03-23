"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  obtenerEstadisticasSocios,
  listarSocios,
  obtenerSocioDetalle,
  type SocioListItem,
  type FiltroDocumentos,
  type FiltroTomas,
  type SocioDetalle,
} from "./actions";
import RegistroSocioModal from "./registro-socio-modal";
import VerSocioModal from "./ver-socio-modal";

const FILTROS: { key: FiltroDocumentos; label: string; icon: string; activeClass: string }[] = [
  {
    key: "todos",
    label: "Todos",
    icon: "group",
    activeClass: "bg-[var(--color-primary)] text-white ring-1 ring-[var(--color-primary)]/40",
  },
  {
    key: "completos",
    label: "Completos",
    icon: "check_circle",
    activeClass: "bg-emerald-500 dark:bg-emerald-600 text-white ring-1 ring-emerald-400/40",
  },
  {
    key: "incompletos",
    label: "Incompletos",
    icon: "warning",
    activeClass: "bg-amber-500 dark:bg-amber-600 text-white ring-1 ring-amber-400/40",
  },
];

export default function RegistroSociosPage() {
  // Stats
  const [stats, setStats] = useState({ totalHydra: 0, totalExcel: 0, esteMes: 0 });

  // Lista + paginación
  const [socios, setSocios]   = useState<SocioListItem[]>([]);
  const [pagina, setPagina]   = useState(1);
  const [totalPags, setTotal] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [filtro, setFiltro]         = useState<FiltroDocumentos>("todos");
  const [filtroTomas, setFiltroTomas] = useState<FiltroTomas>("todos");
  const [query, setQuery]     = useState("");
  const [loading, setLoading] = useState(true);

  // Modales
  const [modalRegistro, setModalRegistro] = useState(false);
  const [socioDetalle, setSocioDetalle]   = useState<SocioDetalle | null>(null);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cargarSocios = useCallback(
    async (p: number, q: string, f: FiltroDocumentos, ft: FiltroTomas = "todos") => {
      setLoading(true);
      try {
        const [listado, estadisticas] = await Promise.all([
          listarSocios(p, q, f, ft),
          obtenerEstadisticasSocios(),
        ]);
        setSocios(listado.socios);
        setTotalItems(listado.paginacion.total);
        setTotal(listado.paginacion.totalPaginas);
        setStats(estadisticas);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Carga inicial
  useEffect(() => {
    cargarSocios(1, "", "todos");
  }, [cargarSocios]);

  function handleQueryChange(value: string) {
    setQuery(value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setPagina(1);
      cargarSocios(1, value, filtro, filtroTomas);
    }, 300);
  }

  function handleFiltro(f: FiltroDocumentos) {
    setFiltro(f);
    setPagina(1);
    cargarSocios(1, query, f, filtroTomas);
  }

  function handleFiltroTomas(ft: FiltroTomas) {
    setFiltroTomas(ft);
    setPagina(1);
    cargarSocios(1, query, filtro, ft);
  }

  function handlePagina(p: number) {
    setPagina(p);
    cargarSocios(p, query, filtro, filtroTomas);
  }

  async function handleVerSocio(id: string) {
    const detalle = await obtenerSocioDetalle(id);
    setSocioDetalle(detalle);
  }

  return (
    <>
      {/* ── Header ── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">group</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Registro</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Registro de Socios
          </h2>
        </div>

        <div className="shrink-0">
          <Button onClick={() => setModalRegistro(true)}>
            Registrar socio
          </Button>
        </div>
      </header>

      {/* ── Contenido ── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-5">

        {/* Stats */}
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            icon="group"
            label="Total socios HYDRA"
            value={stats.totalHydra}
            color="blue"
          />
          <StatCard
            icon="upload_file"
            label="Importados (Excel)"
            value={stats.totalExcel}
            color="emerald"
          />
          <StatCard
            icon="person_add"
            label="HYDRA este mes"
            value={stats.esteMes}
            color="cyan"
          />
        </div>

        {/* Controles: filtros + búsqueda */}
        <div className="glass-panel rounded-2xl overflow-hidden">

          {/* ── Filtros ── */}
          <div className="px-4 pt-4 pb-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Documentos — segmented control */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  <span className="material-symbols-outlined text-[12px]">folder_open</span>
                  Documentos
                </p>
                <div className="flex gap-0.5 p-1 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl">
                  {FILTROS.map((f) => (
                    <button
                      key={f.key}
                      onClick={() => handleFiltro(f.key)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-[10px] text-xs font-semibold
                        transition-all duration-150
                        ${filtro === f.key
                          ? f.key === "todos"
                            ? "bg-white dark:bg-white/[0.14] shadow-sm text-[var(--color-primary)] dark:text-cyan-300 ring-1 ring-slate-200/80 dark:ring-white/[0.10]"
                            : f.key === "completos"
                            ? "bg-white dark:bg-white/[0.14] shadow-sm text-emerald-600 dark:text-emerald-400 ring-1 ring-slate-200/80 dark:ring-white/[0.10]"
                            : "bg-white dark:bg-white/[0.14] shadow-sm text-amber-600 dark:text-amber-400 ring-1 ring-slate-200/80 dark:ring-white/[0.10]"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">{f.icon}</span>
                      <span className="hidden min-[400px]:inline">{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tomas — segmented control */}
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                  <span className="material-symbols-outlined text-[12px]">water_drop</span>
                  Tomas de agua
                </p>
                <div className="flex gap-0.5 p-1 bg-slate-100/80 dark:bg-white/[0.05] rounded-xl">
                  {([
                    { key: "todos",     label: "Todas",   icon: "format_list_bulleted", activeText: "text-slate-700 dark:text-slate-200" },
                    { key: "sin_tomas", label: "Ninguna", icon: "block",                activeText: "text-rose-600 dark:text-rose-400" },
                    { key: "una",       label: "Toma",       icon: "looks_one",            activeText: "text-cyan-600 dark:text-cyan-300" },
                    { key: "dos",       label: "Tomas",       icon: "looks_two",            activeText: "text-blue-600 dark:text-blue-300" },
                    { key: "tres_mas",  label: "Tomas",      icon: "filter_3",           activeText: "text-violet-600 dark:text-violet-300" },
                  ] as { key: FiltroTomas; label: string; icon: string; activeText: string }[]).map((f) => (
                    <button
                      key={f.key}
                      onClick={() => handleFiltroTomas(f.key)}
                      className={`flex-1 inline-flex items-center justify-center gap-1 h-8 px-1.5 rounded-[10px] text-xs font-semibold
                        transition-all duration-150
                        ${filtroTomas === f.key
                          ? `bg-white dark:bg-white/[0.14] shadow-sm ring-1 ring-slate-200/80 dark:ring-white/[0.10] ${f.activeText}`
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">{f.icon}</span>
                      <span className="hidden min-[480px]:inline">{f.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* ── Búsqueda ── */}
          <div className="px-4 py-3 border-t border-[var(--panel-border)]">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[18px] text-slate-400">
                search
              </span>
              <input
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Buscar por nombre, CURP o folio..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/[0.09]
                  bg-white dark:bg-white/[0.04]
                  pl-9 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-200
                  placeholder:text-slate-400
                  focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400
                  transition-all"
              />
              {query && (
                <button
                  onClick={() => handleQueryChange("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center
                    rounded-full bg-slate-200 dark:bg-white/[0.12] text-slate-500 hover:bg-slate-300 dark:hover:bg-white/[0.20] transition-colors"
                >
                  <span className="material-symbols-outlined text-[12px]">close</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tabla */}
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--panel-border)]">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? "Cargando..." : `${totalItems} ${totalItems === 1 ? "socio encontrado" : "socios encontrados"}`}
            </p>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              {/* Animated water drop SVG */}
              <svg width="40" height="40" viewBox="0 0 40 40" className="animate-bounce text-[var(--color-primary)]">
                <path d="M20 4 C20 4 8 17 8 25 C8 32.18 13.37 38 20 38 C26.63 38 32 32.18 32 25 C32 17 20 4 20 4Z"
                  fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
              </svg>
              <p className="text-sm text-slate-400 dark:text-slate-500">Cargando socios...</p>
            </div>
          ) : socios.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <svg width="52" height="52" viewBox="0 0 52 52" className="text-slate-300 dark:text-slate-600">
                <circle cx="26" cy="26" r="25" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
                <path d="M26 12 C26 12 16 22 16 29 C16 34.52 20.48 39 26 39 C31.52 39 36 34.52 36 29 C36 22 26 12 26 12Z"
                  fill="currentColor" fillOpacity="0.3"/>
                <line x1="18" y1="18" x2="34" y2="34" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
              </svg>
              <div className="text-center">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {query ? "Sin resultados" : "Sin socios registrados"}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {query ? `No se encontró "${query}"` : "Registra el primer socio con el botón de arriba"}
                </p>
              </div>
              {query && (
                <button className="text-xs text-[var(--color-primary)] hover:underline font-medium"
                  onClick={() => handleQueryChange("")}>
                  Limpiar búsqueda
                </button>
              )}
            </div>
          ) : (
            <>
              {/* ── Mobile card list (< sm) ── */}
              <div className="sm:hidden divide-y divide-[var(--panel-border)]">
                {socios.map((s) => {
                  const ini = `${s.nombre?.[0] ?? ""}${s.apellidos?.[0] ?? ""}`.toUpperCase() || "?";
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-4 py-3.5
                      hover:bg-slate-50 dark:hover:bg-white/[0.025] transition-colors">
                      {/* Avatar */}
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-black text-sm text-white
                        ${s.fuente === "HYDRA"
                          ? "bg-gradient-to-br from-[#0A4F6F] to-[#1592AB]"
                          : "bg-gradient-to-br from-emerald-600 to-emerald-400"
                        }`}>
                        {ini}
                      </div>
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 break-words leading-snug">
                          {s.nombre} {s.apellidos}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="font-mono text-[10px] text-slate-400">{s.folio}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className={`text-[10px] font-bold
                            ${s.fuente === "HYDRA" ? "text-cyan-600 dark:text-cyan-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                            {s.fuente}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="material-symbols-outlined text-[11px] text-cyan-500">water_drop</span>
                            {s.tomas_count === 0 ? "Sin toma" : s.tomas_count === 1 ? "1 toma" : `${s.tomas_count} tomas`}
                          </span>
                        </div>
                      </div>
                      {/* Right: doc status + action */}
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold
                          ${s.documentos_completos
                            ? "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                          }`}>
                          <span className="material-symbols-outlined text-[11px]">
                            {s.documentos_completos ? "check_circle" : "warning"}
                          </span>
                          {s.documentos_completos ? "Completo" : "Pendiente"}
                        </span>
                        <button onClick={() => handleVerSocio(s.id)}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium
                            bg-[var(--color-primary)]/10 text-[var(--color-primary)] dark:text-cyan-400
                            hover:bg-[var(--color-primary)]/20 transition-colors">
                          <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                          Ver
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* ── Desktop table (>= sm) ── */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 dark:bg-white/[0.025]">
                      {["Socio", "CURP", "Teléfono", "Tomas", "Estado", ""].map((h) => (
                        <th key={h}
                          className="px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {socios.map((s) => {
                      const ini = `${s.nombre?.[0] ?? ""}${s.apellidos?.[0] ?? ""}`.toUpperCase() || "?";
                      return (
                        <tr key={s.id}
                          className="border-t border-[var(--panel-border)] hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors group">
                          {/* Avatar + nombre */}
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-black text-sm text-white
                                ${s.fuente === "HYDRA"
                                  ? "bg-gradient-to-br from-[#0A4F6F] to-[#1592AB] shadow-sm shadow-cyan-500/20"
                                  : "bg-gradient-to-br from-emerald-600 to-emerald-400 shadow-sm shadow-emerald-500/20"
                                }`}>
                                {ini}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 break-words leading-snug">
                                  {s.nombre} {s.apellidos}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="font-mono text-[10px] text-slate-400">{s.folio}</span>
                                  <span className={`inline-flex items-center gap-0.5 px-1.5 py-px rounded-full text-[9px] font-bold
                                    ${s.fuente === "HYDRA"
                                      ? "bg-cyan-100 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400"
                                      : "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                    }`}>
                                    <span className="material-symbols-outlined text-[9px]">
                                      {s.fuente === "HYDRA" ? "water_drop" : "upload_file"}
                                    </span>
                                    {s.fuente}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {s.curp || <span className="italic text-slate-300 dark:text-slate-600">—</span>}
                          </td>
                          <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                            {s.telefono || <span className="italic text-slate-300 dark:text-slate-600">—</span>}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold
                              ${s.tomas_count === 0
                                ? "bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400"
                                : "bg-cyan-100 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-400"
                              }`}>
                              <span className="material-symbols-outlined text-[11px]">water_drop</span>
                              {s.tomas_count === 0 ? "Sin toma" : s.tomas_count === 1 ? "1 toma" : `${s.tomas_count} tomas`}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold
                              ${s.documentos_completos
                                ? "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                : "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400"
                              }`}>
                              <span className="material-symbols-outlined text-[11px]">
                                {s.documentos_completos ? "check_circle" : "warning"}
                              </span>
                              {s.documentos_completos ? "Completo" : "Incompleto"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button onClick={() => handleVerSocio(s.id)}
                              className="inline-flex items-center gap-1 h-7 px-3 rounded-lg text-xs font-medium
                                bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-slate-300
                                hover:bg-[var(--color-primary)]/10 hover:text-[var(--color-primary)] dark:hover:text-cyan-400
                                transition-all duration-150">
                              <span className="material-symbols-outlined text-[13px]">open_in_new</span>
                              Ver
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Paginación */}
          {!loading && totalPags > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-3 border-t border-[var(--panel-border)]">
              <p className="text-xs text-slate-400 order-2 sm:order-1">
                <span className="font-semibold text-slate-600 dark:text-slate-300">{totalItems}</span>
                {" "}{totalItems === 1 ? "socio" : "socios"} &nbsp;·&nbsp; página{" "}
                <span className="font-semibold text-slate-600 dark:text-slate-300">{pagina}</span>
                {" "}de{" "}
                <span className="font-semibold text-slate-600 dark:text-slate-300">{totalPags}</span>
              </p>
              <div className="flex items-center gap-1 order-1 sm:order-2">
                {/* Anterior */}
                <PagButton
                  onClick={() => handlePagina(pagina - 1)}
                  disabled={pagina <= 1}
                  icon="chevron_left"
                  title="Página anterior"
                />
                {/* Ventana de páginas con ellipsis */}
                {buildPageRange(pagina, totalPags).map((item, idx) =>
                  item === "…" ? (
                    <span
                      key={`ellipsis-${idx}`}
                      className="flex h-8 w-6 items-center justify-center text-xs text-slate-400 select-none"
                    >
                      …
                    </span>
                  ) : (
                    <PagButton
                      key={item}
                      onClick={() => handlePagina(item as number)}
                      active={(item as number) === pagina}
                      label={String(item)}
                    />
                  )
                )}
                {/* Siguiente */}
                <PagButton
                  onClick={() => handlePagina(pagina + 1)}
                  disabled={pagina >= totalPags}
                  icon="chevron_right"
                  title="Página siguiente"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal registro */}
      <RegistroSocioModal
        open={modalRegistro}
        onClose={() => setModalRegistro(false)}
        onSuccess={() => cargarSocios(pagina, query, filtro)}
      />

      {/* Modal ver socio */}
      {socioDetalle && (
        <VerSocioModal
          socio={socioDetalle}
          onClose={() => setSocioDetalle(null)}
          onDocumentoActualizado={() => cargarSocios(pagina, query, filtro)}
        />
      )}
    </>
  );
}

// ── Stat Card ────────────────────────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: string;
  label: string;
  value: number;
  color: "blue" | "cyan" | "emerald";
}) {
  const palettes = {
    blue:   { gradient: "from-blue-400 to-sky-400",     glow: "bg-blue-500/15 dark:bg-blue-500/20",   hoverGlow: "group-hover:bg-blue-500/25",   iconBg: "bg-blue-50 dark:bg-blue-500/15 border-blue-200/60 dark:border-blue-500/25",     iconText: "text-blue-600 dark:text-blue-400",   hover: "hover:shadow-blue-500/12"   },
    cyan:   { gradient: "from-cyan-400 to-sky-400",     glow: "bg-cyan-500/15 dark:bg-cyan-500/20",   hoverGlow: "group-hover:bg-cyan-500/25",   iconBg: "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200/60 dark:border-cyan-500/25",     iconText: "text-cyan-600 dark:text-cyan-400",   hover: "hover:shadow-cyan-500/12"   },
    emerald: { gradient: "from-emerald-400 to-green-400",glow: "bg-emerald-500/15 dark:bg-emerald-500/20",hoverGlow: "group-hover:bg-emerald-500/25",iconBg: "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/60 dark:border-emerald-500/25",iconText: "text-emerald-600 dark:text-emerald-400",hover: "hover:shadow-emerald-500/12"},
  };
  const c = palettes[color];

  return (
    <div className={`glass-panel rounded-2xl p-5 relative overflow-hidden group hover:scale-[1.02] hover:shadow-xl ${c.hover} transition-all duration-300`}>
      <div className={`absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r ${c.gradient} rounded-t-2xl`} />
      <div className={`absolute -right-8 -top-8 w-32 h-32 ${c.glow} rounded-full blur-[40px] ${c.hoverGlow} transition-all duration-500`} />
      <div className="relative z-10 mb-3">
        <div className={`inline-flex p-2.5 rounded-xl border ${c.iconBg}`}>
          <span className={`material-symbols-outlined text-[20px] ${c.iconText}`}>{icon}</span>
        </div>
      </div>
      <div className="relative z-10">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">{label}</p>
        <p className="text-3xl font-bold text-slate-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

// ── Build page range with ellipsis ───────────────────────────────────────────
// Returns an array like: [1, "…", 4, 5, 6, "…", 12]

function buildPageRange(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages: (number | "…")[] = [];
  const delta = 2; // pages on each side of current

  const rangeStart = Math.max(2, current - delta);
  const rangeEnd   = Math.min(total - 1, current + delta);

  pages.push(1);
  if (rangeStart > 2) pages.push("…");
  for (let p = rangeStart; p <= rangeEnd; p++) pages.push(p);
  if (rangeEnd < total - 1) pages.push("…");
  pages.push(total);

  return pages;
}

// ── Pagination Button ─────────────────────────────────────────────────────────

function PagButton({
  onClick,
  disabled,
  active,
  icon,
  label,
  title,
}: {
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  icon?: string;
  label?: string;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-semibold transition-all duration-150
        ${active
          ? "bg-[var(--color-primary)] text-white shadow-sm shadow-[var(--color-primary)]/30 scale-105"
          : disabled
          ? "opacity-30 cursor-default bg-slate-100 dark:bg-white/[0.04] text-slate-400"
          : "bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/[0.12] hover:text-slate-900 dark:hover:text-white"
        }`}
    >
      {icon ? (
        <span className="material-symbols-outlined text-[15px]">{icon}</span>
      ) : (
        label
      )}
    </button>
  );
}
