"use client";

import { Fragment, useCallback, useState } from "react";
import { useData } from "@/lib/use-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  obtenerCooperacionesMayores,
  obtenerSociosPorCooperacion,
  obtenerHistorialPagos,
  obtenerDatosTicketCooperacion,
  obtenerDesglosePendiente,
  type CooperacionMayor,
  type CooperacionSocioDetalle,
  type DesgloseCooperacion,
} from "./actions";
import { formatMXN, formatFecha, COOPERACION_ESTADO_COLORS } from "@/types/finance";
import type { EstadoCooperacion } from "@/types/finance";
import RegistrarPagoModal from "./registrar-pago-modal";
import { generarTicketCooperacion } from "@/lib/pdf/generar-ticket-cooperacion";
import { generarAvisoVencimiento } from "@/lib/pdf/generar-aviso-vencimiento";
import type { DatosAvisoVencimiento } from "@/types/finance";
import { notify } from "@/lib/notify";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ESTADO_LABELS: Record<EstadoCooperacion, string> = {
  pendiente:  "Pendiente",
  parcial:    "Parcial",
  completado: "Completado",
  vencido:    "Vencido",
};

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function Porcentaje({ value, total }: { value: string; total: string }) {
  const pct = total === "0" ? 0 : Math.min(100, (Number(value) / Number(total)) * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-slate-200 dark:bg-slate-700 rounded-full h-1.5 min-w-[60px]">
        <div
          className="bg-[var(--color-neon-cyan)] h-1.5 rounded-full transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
        {pct.toFixed(0)}%
      </span>
    </div>
  );
}

// ─── Contadores de estado por cooperación ────────────────────────────────────

type FiltroEstado = EstadoCooperacion | "todos";

const FILTROS: { key: FiltroEstado; label: string; icon: string; color: string; active: string }[] = [
  {
    key:    "todos",
    label:  "Todos",
    icon:   "group",
    color:  "text-slate-500 dark:text-slate-400",
    active: "bg-slate-800 dark:bg-white/10 text-white dark:text-white border-transparent",
  },
  {
    key:    "pendiente",
    label:  "Pendiente",
    icon:   "schedule",
    color:  "text-amber-600 dark:text-amber-400",
    active: "bg-amber-700 text-white border-transparent",
  },
  {
    key:    "parcial",
    label:  "Parcial",
    icon:   "pie_chart",
    color:  "text-blue-600 dark:text-blue-400",
    active: "bg-blue-800 text-white border-transparent",
  },
  {
    key:    "completado",
    label:  "Completado",
    icon:   "check_circle",
    color:  "text-green-600 dark:text-green-400",
    active: "bg-green-700 text-white border-transparent",
  },
  {
    key:    "vencido",
    label:  "Vencido",
    icon:   "warning",
    color:  "text-red-500 dark:text-red-400",
    active: "bg-red-700 text-white border-transparent",
  },
];

// ─── Panel de socios por cooperación ─────────────────────────────────────────

const PAGE_SIZE = 5;

function mesesDeRetraso(fechaFin: string | null): number {
  if (!fechaFin) return 0;
  const fin = new Date(fechaFin);
  const hoy = new Date();
  return Math.max(0, Math.floor(
    (hoy.getFullYear() - fin.getFullYear()) * 12 +
    (hoy.getMonth() - fin.getMonth())
  ));
}

const TIPO_CONCEPTO_COLOR: Record<string, string> = {
  cooperacion: "text-teal-600 dark:text-teal-400",
  multa:       "text-red-500 dark:text-red-400",
  servicio:    "text-purple-500 dark:text-purple-400",
  cuota:       "text-amber-500 dark:text-amber-400",
  consumo:     "text-blue-500 dark:text-blue-400",
};

function SociosPanel({
  concepto,
  onPagar,
}: {
  concepto: CooperacionMayor;
  onPagar: (socio: CooperacionSocioDetalle) => void;
}) {
  const [printingId,    setPrintingId]    = useState<string | null>(null);
  const [avisoId,       setAvisoId]       = useState<string | null>(null);
  const [busqueda,      setBusqueda]      = useState("");
  const [filtroEstado,  setFiltroEstado]  = useState<FiltroEstado>("todos");
  const [pagina,        setPagina]        = useState(1);
  const [expandedSocio, setExpandedSocio] = useState<string | null>(null);
  const [desgloses,     setDesgloses]     = useState<Record<string, DesgloseCooperacion | "loading" | null>>({});

  const { data: socios, loading } = useData(
    () => obtenerSociosPorCooperacion(concepto.id),
    [] as CooperacionSocioDetalle[]
  );

  function resetFiltros(nuevoEstado: FiltroEstado, nuevaBusqueda: string) {
    setFiltroEstado(nuevoEstado);
    setBusqueda(nuevaBusqueda);
    setPagina(1);
  }

  const sociosFiltrados = socios.filter((s) => {
    const q     = busqueda.trim().toLowerCase();
    const matchQ = !q || s.socio_nombre.toLowerCase().includes(q);
    const matchE = filtroEstado === "todos" || s.estado === filtroEstado;
    return matchQ && matchE;
  });

  const totalPaginas = Math.max(1, Math.ceil(sociosFiltrados.length / PAGE_SIZE));
  const paginaActual = Math.min(pagina, totalPaginas);
  const sociosPagina = sociosFiltrados.slice(
    (paginaActual - 1) * PAGE_SIZE,
    paginaActual * PAGE_SIZE
  );

  // Conteos por estado para los badges
  const conteos = socios.reduce<Record<string, number>>((acc, s) => {
    acc[s.estado] = (acc[s.estado] ?? 0) + 1;
    return acc;
  }, {});

  async function handleToggleDesglose(socio: CooperacionSocioDetalle) {
    if (expandedSocio === socio.id) {
      setExpandedSocio(null);
      return;
    }
    setExpandedSocio(socio.id);
    if (desgloses[socio.id] !== undefined) return; // ya cargado o cargando
    setDesgloses((prev) => ({ ...prev, [socio.id]: "loading" }));
    const data = await obtenerDesglosePendiente(socio.contrato_id, socio.concepto_id);
    setDesgloses((prev) => ({ ...prev, [socio.id]: data }));
  }

  async function handleReimprimir(socio: CooperacionSocioDetalle) {
    setPrintingId(socio.id);
    try {
      // Obtener el último pago registrado (el que completó la cooperación)
      const historial = await obtenerHistorialPagos(socio.id);
      const ultimo = [...historial].reverse().find((h) => h.recibo_id);
      if (!ultimo?.recibo_id) {
        notify.error("No se encontró ningún comprobante de pago para este socio.");
        return;
      }
      const datos = await obtenerDatosTicketCooperacion(socio.id, ultimo.recibo_id);
      if (!datos) {
        notify.error("No se pudieron cargar los datos del ticket.");
        return;
      }
      await generarTicketCooperacion(datos);
    } catch (err: unknown) {
      notify.error(err instanceof Error ? err.message : "Error al generar el ticket.");
    } finally {
      setPrintingId(null);
    }
  }

  async function handleImprimirAviso(socio: CooperacionSocioDetalle) {
    setAvisoId(socio.id);
    try {
      // Asegurarse de tener el desglose (cargarlo si no está en cache)
      let desglose = desgloses[socio.id];
      if (desglose === undefined || desglose === "loading") {
        setDesgloses((prev) => ({ ...prev, [socio.id]: "loading" }));
        desglose = await obtenerDesglosePendiente(socio.contrato_id, socio.concepto_id);
        setDesgloses((prev) => ({ ...prev, [socio.id]: desglose as DesgloseCooperacion | null }));
      }

      const pendiente = Math.round((Number(socio.monto_total) - Number(socio.monto_pagado)) * 100) / 100;
      const ahora     = new Date();
      const fmtDate   = (d: Date) =>
        `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

      const datos: DatosAvisoVencimiento = {
        socio_nombre:      socio.socio_nombre,
        numero_contrato:   socio.numero_contrato,
        concepto:          concepto.descripcion,
        estado:            socio.estado,
        monto_total:       Number(socio.monto_total),
        monto_pagado:      Number(socio.monto_pagado),
        saldo_pendiente:   pendiente,
        fecha_vencimiento: fmtDate(new Date(socio.fecha_fin + "T00:00:00")),
        fecha_aviso:       fmtDate(ahora),
        lineas_desglose:   (desglose)
          ? desglose.lineas.map((l) => ({
              descripcion: l.concepto_descripcion,
              tipo:        l.tipo_concepto,
              subtotal:    Number(l.subtotal),
            }))
          : undefined,
      };

      await generarAvisoVencimiento(datos);
    } catch (err: unknown) {
      notify.error(err instanceof Error ? err.message : "Error al generar el aviso.");
    } finally {
      setAvisoId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-slate-400">
        <span className="material-symbols-outlined animate-spin mr-2">sync</span>
        Cargando socios...
      </div>
    );
  }

  if (!socios.length) {
    return (
      <p className="text-sm text-slate-400 italic py-4">
        No hay socios asignados a esta cooperación.
      </p>
    );
  }

  const hayFiltros = busqueda.trim() || filtroEstado !== "todos";

  return (
    <div className="space-y-3">

      {/* ── Barra de búsqueda + filtros de estado ── */}
      <div className="space-y-2.5">

        {/* Buscador mejorado */}
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[17px] text-slate-400 pointer-events-none">
            person_search
          </span>
          <input
            type="text"
            placeholder="Buscar socio por nombre o apellidos…"
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
            className={[
              "w-full pl-9 pr-9 h-9 rounded-lg text-sm transition-all outline-none",
              "bg-white dark:bg-slate-800/60",
              "border border-slate-200 dark:border-white/10",
              "text-slate-800 dark:text-slate-100 placeholder:text-slate-400",
              "focus:border-[var(--color-neon-cyan)] focus:ring-2 focus:ring-[var(--color-neon-cyan)]/20",
            ].join(" ")}
          />
          {busqueda ? (
            <button
              type="button"
              onClick={() => { setBusqueda(""); setPagina(1); }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          ) : (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-300 dark:text-slate-600 pointer-events-none select-none">
              {socios.length} socios
            </span>
          )}
        </div>

        {/* Filtros de estado tipo chip */}
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map((f) => {
            const count = f.key === "todos" ? socios.length : (conteos[f.key] ?? 0);
            if (f.key !== "todos" && count === 0) return null;
            const isActive = filtroEstado === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => resetFiltros(f.key, busqueda)}
                className={[
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium",
                  "border transition-all duration-150",
                  isActive
                    ? f.active
                    : "border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800/40 " + f.color + " hover:border-slate-300 dark:hover:border-white/20",
                ].join(" ")}
              >
                <span className={`material-symbols-outlined text-[13px] ${isActive ? "" : f.color}`}>
                  {f.icon}
                </span>
                {f.label}
                <span className={[
                  "inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold",
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300",
                ].join(" ")}>
                  {count}
                </span>
              </button>
            );
          })}

          {/* Limpiar filtros */}
          {hayFiltros && (
            <button
              type="button"
              onClick={() => resetFiltros("todos", "")}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 border border-dashed border-slate-300 dark:border-white/10 hover:border-slate-400 transition-colors"
            >
              <span className="material-symbols-outlined text-[12px]">filter_alt_off</span>
              Limpiar
            </button>
          )}
        </div>

        {/* Contador de resultados cuando hay filtros activos */}
        {hayFiltros && (
          <p className="text-xs text-slate-400 pl-0.5">
            {sociosFiltrados.length === 0
              ? "Sin resultados"
              : `${sociosFiltrados.length} de ${socios.length} socio${socios.length !== 1 ? "s" : ""}`}
          </p>
        )}
      </div>

      {/* ── Tabla ── */}
      {sociosFiltrados.length === 0 ? (
        <div className="text-center py-6 text-slate-400">
          <span className="material-symbols-outlined text-3xl">search_off</span>
          <p className="mt-1 text-sm">
            {busqueda ? `Sin resultados para "${busqueda}"` : `No hay socios con estado "${ESTADO_LABELS[filtroEstado as EstadoCooperacion]}"`}
          </p>
          <button
            type="button"
            className="mt-2 text-xs text-[var(--color-neon-cyan)] hover:underline"
            onClick={() => resetFiltros("todos", "")}
          >
            Limpiar filtros
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                <th className="py-2 pr-4">Socio</th>
                <th className="py-2 pr-4">Dirección</th>
                <th className="py-2 pr-4 text-right">Total</th>
                <th className="py-2 pr-4 text-right">Pagado</th>
                <th className="py-2 pr-4 text-right">Pendiente</th>
                <th className="py-2 pr-4 text-center">Estado</th>
                <th className="py-2 pr-4">Vence</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sociosPagina.map((socio) => {
                const pendiente    = Math.round((Number(socio.monto_total) - Number(socio.monto_pagado)) * 100) / 100;
                const isPagado     = socio.estado === "completado";
                const isPrinting   = printingId === socio.id;
                const meses        = !isPagado ? mesesDeRetraso(socio.fecha_fin) : 0;
                const isExpanded   = expandedSocio === socio.id;
                const desglose     = desgloses[socio.id];
                const tieneMultas  = desglose && desglose !== "loading" &&
                  desglose.lineas.some((l) => l.tipo_concepto === "multa");

                return (
                  <Fragment key={socio.id}>
                    <tr
                      onClick={!isPagado ? () => handleToggleDesglose(socio) : undefined}
                      className={`transition-colors ${!isPagado ? "cursor-pointer" : ""} ${isExpanded ? "bg-slate-50 dark:bg-slate-800/60" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}`}
                    >
                      {/* Nombre + botón desglose */}
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-1.5">
                          {!isPagado && (
                            <button
                              type="button"
                              onClick={() => handleToggleDesglose(socio)}
                              title={isExpanded ? "Ocultar desglose" : "Ver desglose del recibo"}
                              className="shrink-0 flex items-center justify-center h-5 w-5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {isExpanded ? "expand_less" : "expand_more"}
                              </span>
                            </button>
                          )}
                          <div>
                            <span className="block font-medium text-slate-900 dark:text-white">
                              {socio.socio_nombre}
                            </span>
                            {tieneMultas && !isExpanded && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-red-500 dark:text-red-400 font-medium">
                                <span className="material-symbols-outlined text-[11px]">warning</span>
                                Incluye multas
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-slate-500 dark:text-slate-400 max-w-[160px] truncate text-xs">
                        {socio.direccion_suministro || "—"}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-slate-700 dark:text-slate-300">
                        {formatMXN(socio.monto_total)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-green-600 dark:text-green-400">
                        {formatMXN(socio.monto_pagado)}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-medium text-amber-600 dark:text-amber-400">
                        {isPagado ? "—" : formatMXN(pendiente)}
                      </td>
                      <td className="py-2.5 pr-4 text-center">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${COOPERACION_ESTADO_COLORS[socio.estado]}`}>
                          {ESTADO_LABELS[socio.estado]}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-xs">
                        <span className="block text-slate-500 dark:text-slate-400">
                          {formatFecha(socio.fecha_fin)}
                        </span>
                        {!isPagado && meses > 0 && (
                          <span className="flex items-center gap-0.5 text-[10px] font-medium text-red-500 dark:text-red-400 mt-0.5">
                            <span className="material-symbols-outlined text-[11px]">timer</span>
                            {meses === 1 ? "1 mes de retraso" : `${meses} meses de retraso`}
                          </span>
                        )}
                        {!isPagado && meses === 0 && socio.fecha_fin && new Date(socio.fecha_fin) > new Date() && (
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                            Al corriente
                          </span>
                        )}
                      </td>
                      <td className="py-2.5" onClick={(e) => e.stopPropagation()}>
                        {isPagado ? (
                          <Button
                            variant="outline"
                            className="h-8 px-3 text-xs gap-1"
                            onClick={() => handleReimprimir(socio)}
                            disabled={isPrinting}
                            title="Reimprimir ticket de pago"
                          >
                            {isPrinting ? (
                              <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                            ) : (
                              <span className="material-symbols-outlined text-[14px]">print</span>
                            )}
                            Ticket
                          </Button>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              className="h-8 px-3 text-xs"
                              onClick={() => onPagar(socio)}
                            >
                              <span className="material-symbols-outlined text-[14px] mr-1">payments</span>
                              Pagar
                            </Button>
                            <Button
                              variant="outline"
                              className={`h-8 px-3 text-xs gap-1 ${
                                socio.estado === "vencido"
                                  ? "border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                                  : socio.estado === "parcial"
                                  ? "border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                                  : "border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400"
                              }`}
                              onClick={() => handleImprimirAviso(socio)}
                              disabled={avisoId === socio.id}
                              title="Imprimir aviso de pago"
                            >
                              {avisoId === socio.id ? (
                                <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                              ) : (
                                <span className="material-symbols-outlined text-[14px]">notification_important</span>
                              )}
                              Aviso
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>

                    {/* ── Fila de desglose expandible ── */}
                    {isExpanded && (
                      <tr key={`${socio.id}-desglose`} className="bg-slate-50 dark:bg-slate-800/40">
                        <td colSpan={8} className="px-4 pb-3 pt-0">
                          <div className="ml-6 border-l-2 border-slate-200 dark:border-slate-700 pl-4">
                            {desglose === "loading" ? (
                              <div className="flex items-center gap-2 py-2 text-xs text-slate-400">
                                <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                                Cargando desglose...
                              </div>
                            ) : desglose === null ? (
                              <p className="py-2 text-xs text-slate-400 italic">
                                Sin recibo pendiente registrado para esta cooperación.
                              </p>
                            ) : (
                              <div className="space-y-1 py-1.5">
                                <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2">
                                  Desglose del recibo pendiente
                                  {desglose.fecha_vencimiento && (
                                    <span className="ml-2 normal-case font-normal">
                                      · vence {formatFecha(desglose.fecha_vencimiento)}
                                    </span>
                                  )}
                                </p>
                                {desglose.lineas.map((linea, i) => (
                                  <div key={i} className="flex items-center justify-between gap-4">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className={`material-symbols-outlined text-[13px] shrink-0 ${TIPO_CONCEPTO_COLOR[linea.tipo_concepto] ?? "text-slate-400"}`}>
                                        {linea.tipo_concepto === "multa" ? "gavel" :
                                         linea.tipo_concepto === "cooperacion" ? "handshake" : "receipt"}
                                      </span>
                                      <span className="text-xs text-slate-700 dark:text-slate-300 truncate">
                                        {linea.concepto_descripcion}
                                      </span>
                                      <span className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                                        linea.tipo_concepto === "multa"
                                          ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"
                                          : "bg-teal-100 text-teal-600 dark:bg-teal-900/30 dark:text-teal-400"
                                      }`}>
                                        {linea.tipo_concepto}
                                      </span>
                                    </div>
                                    <span className={`shrink-0 text-xs font-mono font-semibold ${
                                      linea.tipo_concepto === "multa"
                                        ? "text-red-600 dark:text-red-400"
                                        : "text-slate-700 dark:text-slate-200"
                                    }`}>
                                      {formatMXN(linea.subtotal)}
                                    </span>
                                  </div>
                                ))}
                                <div className="flex items-center justify-between gap-4 pt-2 mt-1 border-t border-slate-200 dark:border-slate-700">
                                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Total a cobrar</span>
                                  <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                                    {formatMXN(desglose.total)}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Paginación ── */}
      {totalPaginas > 1 && (
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-slate-400">
            Página {paginaActual} de {totalPaginas}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={paginaActual === 1}
              onClick={() => setPagina(1)}
              className="h-7 w-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Primera página"
            >
              <span className="material-symbols-outlined text-[16px]">first_page</span>
            </button>
            <button
              type="button"
              disabled={paginaActual === 1}
              onClick={() => setPagina((p) => p - 1)}
              className="h-7 w-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Anterior"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>

            {/* Números de página */}
            {Array.from({ length: totalPaginas }, (_, i) => i + 1)
              .filter((n) => Math.abs(n - paginaActual) <= 2)
              .map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPagina(n)}
                  className={`h-7 w-7 flex items-center justify-center rounded text-xs font-medium transition-colors ${
                    n === paginaActual
                      ? "bg-[var(--color-neon-cyan)]/20 text-[var(--color-neon-cyan)] font-bold"
                      : "text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  {n}
                </button>
              ))}

            <button
              type="button"
              disabled={paginaActual === totalPaginas}
              onClick={() => setPagina((p) => p + 1)}
              className="h-7 w-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Siguiente"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
            <button
              type="button"
              disabled={paginaActual === totalPaginas}
              onClick={() => setPagina(totalPaginas)}
              className="h-7 w-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
              title="Última página"
            >
              <span className="material-symbols-outlined text-[16px]">last_page</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function CooperacionesMayoresPage() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pagoSocio, setPagoSocio] = useState<CooperacionSocioDetalle | null>(null);
  const [pagoConceptoDesc, setPagoConceptoDesc] = useState("");

  // ── Filtros ──────────────────────────────────────────────────────────────
  const [busqueda, setBusqueda] = useState("");
  const [anioFiltro, setAnioFiltro] = useState("");
  const [mesFiltro, setMesFiltro] = useState("");

  const { data: cooperaciones, loading, reload } = useData(
    obtenerCooperacionesMayores,
    [] as CooperacionMayor[]
  );

  const handlePagar = useCallback((socio: CooperacionSocioDetalle, descripcion: string) => {
    setPagoSocio(socio);
    setPagoConceptoDesc(descripcion);
  }, []);

  const handlePagoSuccess = useCallback(() => {
    reload();
    setPagoSocio(null);
  }, [reload]);

  // ── Filtrado ─────────────────────────────────────────────────────────────
  const cooperacionesFiltradas = cooperaciones.filter((coop) => {
    const q = busqueda.trim().toLowerCase();
    const matchQ =
      !q ||
      coop.descripcion.toLowerCase().includes(q) ||
      coop.clave.toLowerCase().includes(q);

    let matchFecha = true;
    if ((anioFiltro || mesFiltro) && coop.fecha_inicio_cobro) {
      const d = new Date(coop.fecha_inicio_cobro + "T00:00:00");
      if (anioFiltro) matchFecha = matchFecha && String(d.getFullYear()) === anioFiltro;
      if (mesFiltro)  matchFecha = matchFecha && String(d.getMonth() + 1) === mesFiltro;
    } else if ((anioFiltro || mesFiltro) && !coop.fecha_inicio_cobro) {
      matchFecha = false;
    }

    return matchQ && matchFecha;
  });

  // Años disponibles para el filtro (basados en los datos)
  const aniosDisponibles = Array.from(
    new Set(
      cooperaciones
        .filter((c) => c.fecha_inicio_cobro)
        .map((c) => String(new Date(c.fecha_inicio_cobro! + "T00:00:00").getFullYear()))
    )
  ).sort((a, b) => Number(b) - Number(a));

  const hayFiltrosActivos = busqueda.trim() || anioFiltro || mesFiltro;

  return (
    <>
      {/* ── Header sticky ─────────────────────────────────────────────────── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">handshake</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Cooperaciones</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Cooperaciones Mayores
          </h2>
        </div>
      </header>

      {/* ── Content ────────────────────────────────────────────────────────── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        <Alert variant="info">
          Los pagos se registran aquí de forma manual. Las cooperaciones menores (&lt;$1,000) se
          incluyen automáticamente en los recibos de agua mensuales.
        </Alert>

        {/* ── Filtros ─────────────────────────────────────────────────────── */}
        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex flex-wrap gap-3 items-center">
            {/* Búsqueda por nombre */}
            <div className="relative flex-1 min-w-[180px]">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-[16px] text-slate-400">
                search
              </span>
              <Input
                placeholder="Buscar cooperación..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            {/* Filtro por año */}
            <Select
              value={anioFiltro}
              onChange={(e) => setAnioFiltro(e.target.value)}
              className="h-9 text-sm w-auto min-w-[110px]"
            >
              <option value="">Todos los años</option>
              {aniosDisponibles.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </Select>

            {/* Filtro por mes */}
            <Select
              value={mesFiltro}
              onChange={(e) => setMesFiltro(e.target.value)}
              className="h-9 text-sm w-auto min-w-[140px]"
            >
              <option value="">Todos los meses</option>
              {MESES.map((m, i) => (
                <option key={i + 1} value={String(i + 1)}>{m}</option>
              ))}
            </Select>

            {/* Limpiar filtros */}
            {hayFiltrosActivos && (
              <Button
                variant="outline"
                className="h-9 px-3 text-xs gap-1.5"
                onClick={() => { setBusqueda(""); setAnioFiltro(""); setMesFiltro(""); }}
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
                Limpiar
              </Button>
            )}
          </div>
        </div>

        {/* Lista de cooperaciones */}
        {loading ? (
          <div className="text-center py-12 text-slate-400">
            <span className="material-symbols-outlined text-4xl animate-spin">sync</span>
            <p className="mt-2 text-sm">Cargando cooperaciones...</p>
          </div>
        ) : cooperaciones.length === 0 ? (
          <div className="glass-panel rounded-2xl text-center py-16 text-slate-400">
            <span className="material-symbols-outlined text-5xl">handshake</span>
            <p className="mt-2 text-sm">No hay cooperaciones mayores activas.</p>
            <p className="text-xs mt-1">
              Crea conceptos de tipo &quot;Cooperación&quot; con precio ≥ $1,000 en el módulo de Conceptos de Cargo.
            </p>
          </div>
        ) : cooperacionesFiltradas.length === 0 ? (
          <div className="glass-panel rounded-2xl text-center py-12 text-slate-400">
            <span className="material-symbols-outlined text-4xl">search_off</span>
            <p className="mt-2 text-sm">Sin resultados para los filtros aplicados.</p>
            <button
              className="mt-2 text-xs text-[var(--color-neon-cyan)] hover:underline"
              onClick={() => { setBusqueda(""); setAnioFiltro(""); setMesFiltro(""); }}
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {hayFiltrosActivos && (
              <p className="text-xs text-slate-400 pl-1">
                {cooperacionesFiltradas.length} de {cooperaciones.length} cooperación{cooperaciones.length !== 1 ? "es" : ""}
              </p>
            )}
            {cooperacionesFiltradas.map((coop) => (
              <div
                key={coop.id}
                className="glass-panel rounded-2xl overflow-hidden"
              >
                {/* Cabecera del concepto */}
                <button
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/50 dark:hover:bg-white/5 transition-colors text-left"
                  onClick={() => setExpandedId(expandedId === coop.id ? null : coop.id)}
                >
                  <span className="material-symbols-outlined text-[var(--color-neon-cyan)] shrink-0">handshake</span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-slate-400">{coop.clave}</span>
                      <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                        {coop.descripcion}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-sm">
                      <span className="text-slate-500">
                        {formatMXN(coop.precio)}/cuota
                        {coop.duracion_meses ? ` · ${coop.duracion_meses} meses` : ""}
                      </span>
                      {coop.fecha_inicio_cobro && (
                        <span className="text-slate-400 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">calendar_month</span>
                          {formatFecha(coop.fecha_inicio_cobro)}
                        </span>
                      )}
                      <span className="text-slate-400">
                        {coop.total_socios} socios · {coop.socios_completados} completados
                      </span>
                    </div>
                  </div>

                  {/* Progreso global */}
                  <div className="hidden sm:flex flex-col items-end gap-1 shrink-0 min-w-[160px]">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formatMXN(coop.monto_pagado_global)} / {formatMXN(coop.monto_total_global)}
                    </div>
                    <Porcentaje value={coop.monto_pagado_global} total={coop.monto_total_global} />
                  </div>

                  <span className="material-symbols-outlined text-slate-400 shrink-0">
                    {expandedId === coop.id ? "expand_less" : "expand_more"}
                  </span>
                </button>

                {/* Panel de socios expandido */}
                {expandedId === coop.id && (
                  <div className="border-t border-slate-100 dark:border-white/5 px-5 py-4 bg-slate-50/50 dark:bg-white/[0.02]">
                    <SociosPanel
                      concepto={coop}
                      onPagar={(socio) => handlePagar(socio, coop.descripcion)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Modal de pago ──────────────────────────────────────────────── */}
      <RegistrarPagoModal
        socio={pagoSocio}
        concepto_descripcion={pagoConceptoDesc}
        onClose={() => setPagoSocio(null)}
        onSuccess={handlePagoSuccess}
      />
    </>
  );
}
