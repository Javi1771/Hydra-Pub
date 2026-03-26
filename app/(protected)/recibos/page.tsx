"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useData } from "@/lib/use-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  obtenerRecibos,
  obtenerEstadisticasRecibos,
  type ReciboConSocio,
  type EstadisticasRecibos,
} from "./actions";
import { formatMXN, formatFechaHora } from "@/types/finance";
import type { EstadoRecibo } from "@/types/finance";
import CobrarReciboModal      from "./cobrar-recibo-modal";
import GenerarPDFModal        from "./generar-pdf-modal";
import ReimprimirReciboModal  from "./reimprimir-recibo-modal";
import dynamic from "next/dynamic";

// Dynamic import — html5-qrcode accede a window/navigator, no es compatible con SSR
const QrCameraScanner = dynamic(() => import("./qr-camera-scanner"), { ssr: false });


// ─── Helpers ──────────────────────────────────────────────────────────────────

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ESTADO_COLORS: Record<EstadoRecibo, string> = {
  pendiente: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  pagado:    "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  vencido:   "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  cancelado: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

const ESTADO_LABELS: Record<EstadoRecibo, string> = {
  pendiente: "Pendiente",
  pagado:    "Pagado",
  vencido:   "Vencido",
  cancelado: "Cancelado",
};

function getPeriodoLabel(periodo: string): string {
  const d = new Date(periodo + "T00:00:00");
  return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
}

function periodoActual(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

// ─── Componente ───────────────────────────────────────────────────────────────

export default function RecibosPage() {
  const [periodo, setPeriodo] = useState(periodoActual);
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoRecibo | "">("");
  const [busqueda, setBusqueda] = useState("");
  const [qrMode, setQrMode]           = useState(false);
  const [qrScannedId, setQrScannedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cobrando, setCobrando]           = useState<ReciboConSocio | null>(null);
  const [generandoPDF, setGenerandoPDF]   = useState(false);
  const [reimprimiendo, setReimprimiendo] = useState<ReciboConSocio | null>(null);

  // Ref to access busqueda inside the stable useData fetcher
  const busquedaRef = useRef(busqueda);
  busquedaRef.current = busqueda;

  const { data: { recibos, stats }, loading, reload } = useData(
    async () => {
      const b = busquedaRef.current.trim();
      const esUUID = UUID_REGEX.test(b);
      const [r, s] = await Promise.all([
        obtenerRecibos({
          periodo,
          estado: estadoFiltro || undefined,
          busqueda: esUUID ? b : undefined, // UUID bypasses period/estado on server
        }),
        obtenerEstadisticasRecibos(periodo),
      ]);
      return { recibos: r, stats: s };
    },
    {
      recibos: [] as ReciboConSocio[],
      stats: { pendientes: 0, pagados: 0, total_mes: "0" } as EstadisticasRecibos,
    },
  );

  // Re-fetch cuando cambian los filtros de servidor
  useEffect(() => {
    reload();
    // reload is stable; periodo and estadoFiltro are the actual deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, estadoFiltro]);

  // Re-fetch solo cuando busqueda es un UUID (escaneo QR)
  useEffect(() => {
    if (UUID_REGEX.test(busqueda.trim())) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busqueda]);

  const recibosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q || UUID_REGEX.test(busqueda.trim())) return recibos; // UUID ya filtrado en servidor
    return recibos.filter((r) =>
      r.socio_nombre.toLowerCase().includes(q) ||
      (r.socio_curp     ?? "").toLowerCase().includes(q) ||
      (r.numero_medidor ?? "").toLowerCase().includes(q)
    );
  }, [recibos, busqueda]);

  // Al entrar en qrMode, limpiar cualquier búsqueda anterior
  useEffect(() => {
    if (qrMode) {
      setBusqueda("");
      setQrScannedId(null);
    }
  }, [qrMode]);

  // Cuando el QR escaneado encuentra un recibo pendiente → abrir cobrar modal
  useEffect(() => {
    if (!qrMode || !qrScannedId || loading || cobrando) return;
    const found = recibosFiltrados.find((r) => r.id === qrScannedId);
    if (found?.estado === "pendiente" || found?.estado === "vencido") setCobrando(found);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrMode, qrScannedId, recibosFiltrados, loading]);

  function handleQrScan(uuid: string) {
    setQrScannedId(uuid);
    setBusqueda(uuid); // dispara reload via useEffect
  }

  function handleQrClose() {
    setQrMode(false);
    setQrScannedId(null);
    setBusqueda("");
  }

  function handleQrRescan() {
    setQrScannedId(null);
    setBusqueda("");
  }

  const handlePagoSuccess = useCallback(() => {
    reload();
  }, [reload]);


  // ── Opciones de periodo (últimos 12 meses) ────────────────────────────────
  const periodoOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    const hoy = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      opts.push({
        value: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString("es-MX", { month: "long", year: "numeric" }),
      });
    }
    return opts;
  }, []);

  return (
    <>
      {/* ── Header sticky ─────────────────────────────────────────────────── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">receipt_long</span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">Recibos</span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            <span className="hidden sm:inline">Consulta y gestiona los recibos</span>
            <span className="sm:hidden">Recibos</span>
          </h2>
        </div>

        <div className="shrink-0">
          <Button onClick={() => setGenerandoPDF(true)}>
            <span className="material-symbols-outlined text-[16px] mr-0 sm:mr-2">picture_as_pdf</span>
            <span className="hidden sm:inline">Generar PDFs</span>
          </Button>
        </div>
      </header>

      {/* ── Content ────────────────────────────────────────────────────────── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            icon="pending_actions"
            label="Pendientes"
            value={String(stats.pendientes)}
            color="text-amber-600 dark:text-amber-400"
            bg="bg-amber-50 dark:bg-amber-900/20"
          />
          <StatCard
            icon="check_circle"
            label="Pagados"
            value={String(stats.pagados)}
            color="text-green-600 dark:text-green-400"
            bg="bg-green-50 dark:bg-green-900/20"
          />
          <StatCard
            icon="payments"
            label={`Total ${getPeriodoLabel(periodo)}`}
            value={formatMXN(stats.total_mes)}
            color="text-blue-600 dark:text-blue-400"
            bg="bg-blue-50 dark:bg-blue-900/20"
          />
        </div>

        {/* Filtros / QR Mode */}
        {qrMode ? (
          /* ── Panel QR ───────────────────────────────────────────────────── */
          <div className="space-y-3">
            {qrScannedId === null ? (
              /* Cámara activa */
              <QrCameraScanner
                onScanSuccess={handleQrScan}
                onClose={handleQrClose}
              />
            ) : (
              /* Resultado del escaneo */
              <div className="rounded-2xl border-2 border-cyan-400 dark:border-cyan-500 bg-cyan-50 dark:bg-cyan-950/20 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[20px] text-cyan-600 dark:text-cyan-400">
                      qr_code_scanner
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-cyan-700 dark:text-cyan-300">QR escaneado</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate max-w-[260px]">
                        {qrScannedId}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleQrRescan}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium
                        border border-cyan-300 dark:border-cyan-600 text-cyan-700 dark:text-cyan-300
                        hover:bg-cyan-100 dark:hover:bg-cyan-900/30 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                      Escanear otro
                    </button>
                    <button
                      type="button"
                      onClick={handleQrClose}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200
                        hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                      aria-label="Salir del modo QR"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                </div>

                {/* Estado del recibo encontrado */}
                {loading ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                    <span className="material-symbols-outlined text-[14px] animate-spin">sync</span>
                    Buscando recibo…
                  </p>
                ) : recibosFiltrados.length === 0 ? (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400 font-medium">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    No se encontró ningún recibo con este código QR.
                  </p>
                ) : (() => {
                  const r = recibosFiltrados[0];
                  return (
                    <div className="mt-3 flex items-center justify-between rounded-lg bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 px-4 py-3 text-sm">
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-white">{r.socio_nombre}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{r.direccion_suministro || "—"}</p>
                      </div>
                      <div className="text-right space-y-1">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">{formatMXN(r.total)}</p>
                        {r.estado === "pendiente" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                            <span className="material-symbols-outlined text-[12px]">pending</span>
                            Pendiente — abriendo cobro…
                          </span>
                        ) : r.estado === "pagado" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 dark:text-green-400">
                            <span className="material-symbols-outlined text-[12px]">check_circle</span>
                            Ya pagado
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 capitalize">{r.estado}</span>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        ) : (
          /* ── Filtros normales ────────────────────────────────────────────── */
          <div className="glass-panel rounded-2xl p-4">
            <div className="flex flex-wrap gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Periodo</label>
                <Select
                  value={periodo}
                  onChange={(e) => setPeriodo(e.target.value)}
                  className="w-full"
                >
                  {periodoOptions.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              </div>

              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Estado</label>
                <Select
                  value={estadoFiltro}
                  onChange={(e) => setEstadoFiltro(e.target.value as EstadoRecibo | "")}
                  className="w-full"
                >
                  <option value="">Todos</option>
                  <option value="pendiente">Pendiente</option>
                  <option value="pagado">Pagado</option>
                  <option value="vencido">Vencido</option>
                  <option value="cancelado">Cancelado</option>
                </Select>
              </div>

              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Buscar socio</label>
                <Input
                  placeholder="Nombre, CURP o número de medidor..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setQrMode(true)}
                  title="Buscar por código QR"
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-white/[0.08]
                    bg-white dark:bg-white/[0.03] text-slate-600 dark:text-slate-300
                    hover:border-cyan-400 hover:text-cyan-600 dark:hover:border-cyan-500 dark:hover:text-cyan-400
                    text-sm font-medium transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">qr_code_scanner</span>
                  Escanear QR
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tabla */}
        {loading ? (
          <div className="text-center py-12 text-slate-400">
            <span className="material-symbols-outlined text-4xl animate-spin">sync</span>
            <p className="mt-2 text-sm">Cargando recibos...</p>
          </div>
        ) : recibosFiltrados.length === 0 ? (
          <div className="text-center py-16 text-slate-400">
            <span className="material-symbols-outlined text-5xl">receipt_long</span>
            <p className="mt-2 text-sm">No hay recibos para el periodo seleccionado.</p>
          </div>
        ) : (
          <div className="glass-panel overflow-hidden rounded-2xl">
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-white/5">
                    <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Socio</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Dirección</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Periodo</th>
                    <th className="text-right px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total</th>
                    <th className="text-center px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Estado</th>
                    <th className="text-left px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Emisión</th>
                    <th className="text-right px-6 py-3 text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                  {recibosFiltrados.map((recibo) => {
                    const esVencido = recibo.estado === "vencido";
                    return (
                    <Fragment key={recibo.id}>
                      <tr
                        onClick={() => setExpandedId(expandedId === recibo.id ? null : recibo.id)}
                        className={`transition-colors cursor-pointer ${
                          esVencido
                            ? "bg-red-50/60 dark:bg-red-950/20 hover:bg-red-50 dark:hover:bg-red-950/30"
                            : "hover:bg-slate-50 dark:hover:bg-white/5"
                        }`}
                      >
                        <td className="px-6 py-3.5 font-medium">
                          <div className="flex items-center gap-2">
                            {esVencido && (
                              <span className="material-symbols-outlined text-[15px] text-red-500 dark:text-red-400 shrink-0" title="Recibo vencido">
                                warning
                              </span>
                            )}
                            <span className={esVencido ? "text-red-700 dark:text-red-300" : "text-slate-900 dark:text-white"}>
                              {recibo.socio_nombre}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400 max-w-[180px] truncate">
                          {recibo.direccion_suministro || "—"}
                        </td>
                        <td className="px-6 py-3.5 text-slate-600 dark:text-slate-300 capitalize">
                          {getPeriodoLabel(recibo.periodo)}
                        </td>
                        <td className={`px-6 py-3.5 text-right font-mono font-medium ${esVencido ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white"}`}>
                          {formatMXN(recibo.total)}
                        </td>
                        <td className="px-6 py-3.5 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${ESTADO_COLORS[recibo.estado]}`}>
                            {ESTADO_LABELS[recibo.estado]}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-slate-500 dark:text-slate-400 text-xs">
                          {formatFechaHora(recibo.fecha_emision)}
                        </td>
                        <td className="px-6 py-3.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setExpandedId(expandedId === recibo.id ? null : recibo.id)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                              title="Ver detalle"
                            >
                              <span className="material-symbols-outlined text-[18px]">
                                {expandedId === recibo.id ? "expand_less" : "expand_more"}
                              </span>
                            </button>

                            {(recibo.estado === "pendiente" || recibo.estado === "vencido") && (
                              <Button
                                variant="outline"
                                className={`h-8 px-3 text-xs ${
                                  esVencido
                                    ? "border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    : ""
                                }`}
                                onClick={() => setCobrando(recibo)}
                              >
                                <span className="material-symbols-outlined text-[16px] mr-1">payments</span>
                                {esVencido ? "Cobrar (Vencido)" : "Cobrar"}
                              </Button>
                            )}

                            {recibo.estado === "pagado" && (
                              <Button
                                variant="outline"
                                className="h-8 px-3 text-xs"
                                onClick={() => setReimprimiendo(recibo)}
                              >
                                <span className="material-symbols-outlined text-[16px] mr-1">picture_as_pdf</span>
                                Reimprimir
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {expandedId === recibo.id && (
                        <tr className={`${esVencido ? "bg-red-50/30 dark:bg-red-950/10" : "bg-slate-50/50 dark:bg-white/[0.02]"}`}>
                          <td colSpan={7} className="px-8 py-4">
                            <DetalleReciboTable lineas={recibo.detalle_recibo} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ── Modal cobro ───────────────────────────────────────────────── */}
      <CobrarReciboModal
        recibo={cobrando}
        onClose={() => setCobrando(null)}
        onSuccess={handlePagoSuccess}
      />

      {/* ── Modal generar PDF ──────────────────────────────────────────── */}
      <GenerarPDFModal
        open={generandoPDF}
        onClose={() => setGenerandoPDF(false)}
        onSuccess={() => reload()}
      />

      {/* ── Modal reimprimir recibo individual ─────────────────────────── */}
      <ReimprimirReciboModal
        recibo={reimprimiendo}
        onClose={() => setReimprimiendo(null)}
      />
    </>
  );
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function StatCard({
  icon, label, value, color, bg,
}: {
  icon: string; label: string; value: string; color: string; bg: string;
}) {
  // Derive accent bar gradient and glow from bg class
  const accentMap: Record<string, { bar: string; orb: string; shadow: string }> = {
    'bg-amber-50 dark:bg-amber-900/20':  { bar: 'from-amber-400 to-orange-400',   orb: 'bg-amber-500/15 dark:bg-amber-500/20',   shadow: 'hover:shadow-amber-500/15' },
    'bg-green-50 dark:bg-green-900/20':  { bar: 'from-emerald-400 to-green-500',  orb: 'bg-emerald-500/15 dark:bg-emerald-500/20', shadow: 'hover:shadow-emerald-500/15' },
    'bg-blue-50 dark:bg-blue-900/20':    { bar: 'from-blue-400 to-sky-400',       orb: 'bg-blue-500/15 dark:bg-blue-500/20',     shadow: 'hover:shadow-blue-500/15' },
  };
  const accent = accentMap[bg] ?? { bar: 'from-slate-400 to-slate-500', orb: 'bg-slate-500/15', shadow: '' };
  return (
    <div className={`glass-panel relative overflow-hidden rounded-2xl p-5 group
      hover:scale-[1.02] hover:shadow-lg ${accent.shadow} transition-all duration-300`}>
      <div className={`absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r ${accent.bar} rounded-t-2xl`} />
      <div className={`absolute -right-6 -top-6 w-28 h-28 ${accent.orb} rounded-full blur-[35px] group-hover:opacity-150 transition-all duration-500`} />
      <div className="relative z-10 mb-3">
        <div className={`inline-flex p-2.5 ${bg} rounded-xl border border-slate-200/60 dark:border-slate-600/40`}>
          <span className={`material-symbols-outlined text-[22px] ${color}`}>{icon}</span>
        </div>
      </div>
      <div className="relative z-10">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1">{label}</p>
        <p className={`text-2xl font-bold ${color}`}>{value}</p>
      </div>
    </div>
  );
}

function DetalleReciboTable({ lineas }: { lineas: ReciboConSocio["detalle_recibo"] }) {
  if (!lineas?.length) {
    return <p className="text-sm text-slate-400 italic">Sin líneas de detalle.</p>;
  }

  const total = lineas.reduce((sum, l) => sum + Number(l.subtotal), 0);
  const tieneMultas = lineas.some((l) => l.tipo_concepto === "multa");

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
          Detalle del recibo
        </p>
        {tieneMultas && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">
            <span className="material-symbols-outlined text-[13px]">warning</span>
            Incluye multa por inasistencia a asamblea
          </span>
        )}
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-slate-400">
            <th className="text-left py-1 pr-4 font-medium">Clave</th>
            <th className="text-left py-1 pr-4 font-medium">Concepto</th>
            <th className="text-right py-1 pr-4 font-medium">Precio unit.</th>
            <th className="text-right py-1 pr-4 font-medium">Cantidad</th>
            <th className="text-right py-1 font-medium">Subtotal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {lineas.map((l) => {
            const esMulta = l.tipo_concepto === "multa";
            return (
              <tr
                key={l.id}
                className={esMulta
                  ? "bg-red-50 dark:bg-red-900/10 text-red-800 dark:text-red-300"
                  : "text-slate-700 dark:text-slate-300"}
              >
                <td className={`py-1.5 pr-4 font-mono ${esMulta ? "text-red-600 dark:text-red-400" : "text-slate-500"}`}>
                  {l.concepto_clave}
                </td>
                <td className="py-1.5 pr-4 flex items-center gap-1.5">
                  {esMulta && <span className="material-symbols-outlined text-[13px] text-red-500">gavel</span>}
                  {l.concepto_descripcion}
                </td>
                <td className="py-1.5 pr-4 text-right font-mono">{formatMXN(l.precio_unitario_aplicado)}</td>
                <td className="py-1.5 pr-4 text-right font-mono">{Number(l.cantidad).toFixed(2)}</td>
                <td className={`py-1.5 text-right font-mono font-medium ${esMulta ? "text-red-700 dark:text-red-300" : ""}`}>
                  {formatMXN(l.subtotal)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-200 dark:border-slate-700">
            <td colSpan={4} className="pt-2 pr-4 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">
              Total
            </td>
            <td className="pt-2 text-right font-mono font-bold text-slate-900 dark:text-white text-sm">
              {formatMXN(String(total))}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
