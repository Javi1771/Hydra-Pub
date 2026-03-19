"use client";

import { useEffect, useState } from "react";
import { useData } from "@/lib/use-data";
import { obtenerDatosAnalisis, type DatosAnalisis } from "./actions";
import { formatMXN } from "@/types/finance";
import {
  BarChart, Bar, AreaChart, Area, LineChart, Line,
  PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine,
} from "recharts";

// ─── Detección de tema ────────────────────────────────────────────────────────
// Necesario porque Recharts no lee variables CSS — hay que pasarle colores hex.

function useTheme() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    setDark(root.classList.contains("dark"));
    const obs = new MutationObserver(() =>
      setDark(root.classList.contains("dark"))
    );
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

// ─── Tokens de color del sistema ─────────────────────────────────────────────
//
//  Modo claro:  --color-neon-cyan = #2563eb (azul)
//  Modo oscuro: --color-neon-cyan = #38bdf8 (sky)
//  Primary:     #1337ec
//  Panel bg:    #ffffff  /  #131c2e
//  Background:  #f1f5f9  /  #0d1117

function themeTokens(dark: boolean) {
  return {
    // Colores de datos — mismos en ambos modos (alta saturación, visibles sobre blanco y oscuro)
    blue:    "#1337ec",   // primary brand
    sky:     dark ? "#38bdf8" : "#2563eb",  // neon-cyan del sistema
    emerald: "#10b981",
    violet:  "#8b5cf6",
    amber:   "#f59e0b",
    rose:    "#f43f5e",
    slate:   "#94a3b8",

    // Elementos estructurales del chart
    grid:     dark ? "#1e293b"  : "#e2e8f0",
    tick:     dark ? "#64748b"  : "#94a3b8",
    cursor:   dark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)",

    // Tooltip
    ttBg:     dark ? "#0f172a"  : "#ffffff",
    ttBorder: dark ? "#1e293b"  : "#e2e8f0",
    ttTitle:  dark ? "#94a3b8"  : "#64748b",
    ttText:   dark ? "#f1f5f9"  : "#1e293b",

    // Gradiente área
    areaFrom: dark ? 0.20 : 0.15,
    areaTo:   0.02,
  };
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

const defaultData: DatosAnalisis = {
  kpis: {
    totalSocios: 0, recaudacionMes: 0, recibosPendientes: 0,
    ingresosTotalesAnio: 0, totalContratos: 0, asambleasEsteAnio: 0,
  },
  recaudacion: [], consumo: [], topConsumidores: [],
  distribucionRecibos: [], ingresosPorConcepto: [],
  asistenciaAsambleas: [], stockPorCategoria: [],
  cooperacionesPorEstado: [], cargosPorMes: [],
};

// ─── Tooltip personalizado ────────────────────────────────────────────────────

function ChartTooltip({
  active, payload, label, tk, money = false,
}: {
  active?: boolean;
  payload?: any[];
  label?: string;
  tk: ReturnType<typeof themeTokens>;
  money?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: tk.ttBg,
        border: `1px solid ${tk.ttBorder}`,
        borderRadius: 10,
        padding: "8px 12px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
        fontSize: 12,
        minWidth: 140,
      }}
    >
      {label && (
        <p style={{ color: tk.ttTitle, marginBottom: 6, fontWeight: 500 }}>{label}</p>
      )}
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color, fontWeight: 600, marginBottom: 2 }}>
          {p.name}:{" "}
          <span style={{ color: tk.ttText }}>
            {money ? formatMXN(p.value) : p.value?.toLocaleString?.("es-MX") ?? p.value}
          </span>
        </p>
      ))}
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60 ${className}`}
    />
  );
}

// ─── Info badge con tooltip ───────────────────────────────────────────────────

function InfoBadge({ text }: { text: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative inline-flex">
      <button
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        className="w-5 h-5 rounded-full flex items-center justify-center
          bg-slate-100 dark:bg-slate-700/60
          border border-slate-200 dark:border-slate-600
          text-slate-400 dark:text-slate-400
          hover:text-blue-500 dark:hover:text-sky-400
          hover:border-blue-300 dark:hover:border-sky-500/50
          transition-colors duration-150"
        aria-label="Información sobre esta gráfica"
      >
        <span className="material-symbols-outlined" style={{ fontSize: 13 }}>info</span>
      </button>

      {show && (
        <div
          className="absolute right-0 bottom-full mb-2 z-50
            w-64 rounded-xl px-3 py-2.5 text-[11px] leading-relaxed
            bg-white dark:bg-slate-800
            border border-slate-200 dark:border-slate-700
            text-slate-600 dark:text-slate-300
            shadow-xl"
        >
          {/* Flecha alineada a la derecha */}
          <span
            className="absolute right-2 top-full
              border-[5px] border-transparent
              border-t-slate-200 dark:border-t-slate-700"
          />
          <span
            className="absolute right-[9px] top-full mt-[-1px]
              border-[4px] border-transparent
              border-t-white dark:border-t-slate-800"
          />
          {text}
        </div>
      )}
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  title, value, subtitle, icon, accent,
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: string;
  accent: string; // hex color
}) {
  return (
    <div className="glass-panel rounded-2xl p-4 flex items-center gap-3 relative overflow-hidden group">
      {/* Glow ambiental */}
      <div
        className="absolute -right-8 -top-8 w-24 h-24 rounded-full blur-3xl opacity-10
          group-hover:opacity-20 transition-opacity duration-500 pointer-events-none"
        style={{ background: accent }}
      />
      {/* Icono */}
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: `${accent}22`, border: `1px solid ${accent}33` }}
      >
        <span
          className="material-symbols-outlined text-[19px]"
          style={{ color: accent }}
        >
          {icon}
        </span>
      </div>
      {/* Texto */}
      <div className="relative z-10 min-w-0">
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none mb-1 truncate">
          {title}
        </p>
        <p className="text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate">
          {value}
        </p>
        {subtitle && (
          <p className="text-[10px] text-slate-400 mt-0.5 truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// ─── Chart Card ───────────────────────────────────────────────────────────────

function ChartCard({
  title,
  subtitle,
  info,
  children,
}: {
  title: string;
  subtitle?: string;
  info: string;     // texto del tooltip informativo
  children: React.ReactNode;
}) {
  return (
    <div className="glass-panel rounded-2xl p-6 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-slate-800 dark:text-white">
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        <InfoBadge text={info} />
      </div>
      {children}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="h-60 flex flex-col items-center justify-center gap-2 text-slate-300 dark:text-slate-600">
      <span className="material-symbols-outlined text-3xl">{icon}</span>
      <p className="text-xs">{text}</p>
    </div>
  );
}

// ─── Donut con leyenda ────────────────────────────────────────────────────────

function DonutChart({
  data,
  dataKey,
  tk,
  formatValue,
}: {
  data: { label: string; color: string; [key: string]: any }[];
  dataKey: string;
  tk: ReturnType<typeof themeTokens>;
  formatValue: (v: any, item: any) => string;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-center gap-4 min-h-[180px] sm:h-60">
      <div className="w-full sm:w-1/2 h-44 sm:h-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%" cy="50%"
            innerRadius="42%"
            outerRadius="72%"
            dataKey={dataKey}
            paddingAngle={3}
            strokeWidth={0}
          >
            {data.map((e) => (
              <Cell key={e.label} fill={e.color} />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }: any) => {
              if (!active || !payload?.length) return null;
              const d = payload[0]?.payload;
              return (
                <div
                  style={{
                    background: tk.ttBg,
                    border: `1px solid ${tk.ttBorder}`,
                    borderRadius: 10,
                    padding: "8px 12px",
                    boxShadow: "0 8px 24px rgba(0,0,0,0.18)",
                    fontSize: 12,
                  }}
                >
                  <p style={{ color: d.color, fontWeight: 600, marginBottom: 2 }}>
                    {d.label}
                  </p>
                  <p style={{ color: tk.ttText }}>{formatValue(d[dataKey], d)}</p>
                </div>
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      </div>

      {/* Leyenda lateral */}
      <div className="flex sm:flex-col flex-row flex-wrap justify-center gap-x-4 gap-y-2 sm:gap-2.5 sm:min-w-[145px]">
        {data.map((item) => (
          <div key={item.label} className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: item.color }}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-800 dark:text-white leading-tight truncate">
                {item.label}
              </p>
              <p className="text-[10px] text-slate-400 truncate">
                {formatValue(item[dataKey], item)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Exportar a Excel (hoja única con estilos pastel) ────────────────────────

type ColFmt = "text" | "money" | "number" | "percent";

async function exportarExcel(data: DatosAnalisis, anio: number) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Hydra";
  wb.created = new Date();

  const ws = wb.addWorksheet(`Análisis ${anio}`, {
    pageSetup: { fitToPage: true, fitToWidth: 1, orientation: "landscape" },
  });

  // ── Anchos de columna ──
  ws.columns = [
    { width: 30 }, { width: 22 }, { width: 22 },
    { width: 22 }, { width: 22 }, { width: 22 },
  ];

  // ── Paleta pastel profesional (ARGB) ──
  const C = {
    titleBg:     "FF1C3D5A",   // azul oscuro navy
    titleText:   "FFFFFFFF",
    subtitleBg:  "FF253F5E",
    subtitleText:"FFB0C4D8",
    sectionBg:   "FFDBEAFE",   // blue-100 pastel
    sectionText: "FF1E40AF",   // blue-800
    headerBg:    "FFE0F2FE",   // sky-100 pastel
    headerText:  "FF0369A1",   // sky-700
    evenBg:      "FFFFFFFF",
    oddBg:       "FFF8FAFC",   // slate-50
    dataText:    "FF1E293B",   // slate-800
    border:      "FFE2E8F0",   // slate-200
    mutedText:   "FF94A3B8",
  };

  const thin = (argb: string) => ({ style: "thin" as const, color: { argb } });
  const borders = (argb: string) => ({
    top: thin(argb), bottom: thin(argb),
    left: thin(argb), right: thin(argb),
  });

  const NCOLS = 6;
  let r = 1;

  // ── Título principal ──
  ws.mergeCells(r, 1, r, NCOLS);
  const tCell = ws.getCell(r, 1);
  tCell.value = `HYDRA  ·  Análisis de Datos ${anio}`;
  tCell.font  = { bold: true, size: 15, color: { argb: C.titleText }, name: "Calibri" };
  tCell.fill  = { type: "pattern", pattern: "solid", fgColor: { argb: C.titleBg } };
  tCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(r).height = 40;
  r++;

  ws.mergeCells(r, 1, r, NCOLS);
  const stCell = ws.getCell(r, 1);
  stCell.value = `Generado el ${new Date().toLocaleDateString("es-MX", { dateStyle: "full" })}`;
  stCell.font  = { size: 10, italic: true, color: { argb: C.subtitleText } };
  stCell.fill  = { type: "pattern", pattern: "solid", fgColor: { argb: C.subtitleBg } };
  stCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(r).height = 22;
  r++;
  r++; // espacio

  // ── Helper: sección ──
  function section(
    title: string,
    headers: string[],
    rows: (string | number | null)[][],
    fmts: ColFmt[] = [],
  ) {
    const nc = headers.length;

    // Cabecera de sección
    ws.mergeCells(r, 1, r, Math.max(nc, 2));
    const sc = ws.getCell(r, 1);
    sc.value = title.toUpperCase();
    sc.font  = { bold: true, size: 10, color: { argb: C.sectionText }, name: "Calibri" };
    sc.fill  = { type: "pattern", pattern: "solid", fgColor: { argb: C.sectionBg } };
    sc.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
    ws.getRow(r).height = 26;
    r++;

    // Encabezados de columna
    for (let c = 0; c < nc; c++) {
      const cell = ws.getCell(r, c + 1);
      cell.value = headers[c];
      cell.font  = { bold: true, size: 10, color: { argb: C.headerText } };
      cell.fill  = { type: "pattern", pattern: "solid", fgColor: { argb: C.headerBg } };
      cell.border = borders(C.border);
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
    ws.getRow(r).height = 22;
    r++;

    // Filas de datos
    if (!rows.length) {
      ws.mergeCells(r, 1, r, nc);
      const ec = ws.getCell(r, 1);
      ec.value = "Sin datos disponibles";
      ec.font  = { size: 10, italic: true, color: { argb: C.mutedText } };
      ec.alignment = { horizontal: "center", vertical: "middle" };
      ws.getRow(r).height = 20;
      r++;
    } else {
      rows.forEach((row, ri) => {
        const isEven = ri % 2 === 0;
        const bg = isEven ? C.evenBg : C.oddBg;
        row.forEach((val, ci) => {
          const cell = ws.getCell(r, ci + 1);
          const fmt = fmts[ci] ?? "text";
          cell.value = val;
          cell.font  = { size: 10, color: { argb: C.dataText } };
          cell.fill  = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
          cell.border = borders(C.border);
          if (fmt === "money")   { cell.numFmt = '"$"#,##0.00'; cell.alignment = { horizontal: "right" }; }
          else if (fmt === "number")  { cell.numFmt = "#,##0.##"; cell.alignment = { horizontal: "right" }; }
          else if (fmt === "percent") { cell.numFmt = '0.00"%"';  cell.alignment = { horizontal: "right" }; }
          else { cell.alignment = { horizontal: "left", indent: 1 }; }
        });
        ws.getRow(r).height = 20;
        r++;
      });
    }
    r++; // separador
  }

  // ── Secciones ──

  section("Indicadores Clave (KPIs)",
    ["Indicador", "Valor"],
    [
      ["Total Socios",           data.kpis.totalSocios],
      ["Contratos Activos",      data.kpis.totalContratos],
      ["Recaudado Este Mes",     data.kpis.recaudacionMes],
      [`Ingresos ${anio}`,       data.kpis.ingresosTotalesAnio],
      ["Recibos Pendientes",     data.kpis.recibosPendientes],
      [`Asambleas ${anio}`,      data.kpis.asambleasEsteAnio],
    ],
    ["text", "number"],
  );

  section("Recaudación Mensual · Últimos 12 meses",
    ["Mes", "Emitido ($)", "Cobrado ($)", "Tasa Cobranza (%)"],
    data.recaudacion.map((r) => [r.mes, r.emitido, r.cobrado, r.tasaCobranza]),
    ["text", "money", "money", "percent"],
  );

  section("Consumo de Agua · m³ por mes",
    ["Mes", "Consumo (m³)"],
    data.consumo.map((c) => [c.mes, c.consumoM3]),
    ["text", "number"],
  );

  section("Top 10 Consumidores",
    ["Folio", "Nombre", "Consumo Acumulado (m³)"],
    data.topConsumidores.map((t) => [t.folio, t.nombre, t.consumoM3]),
    ["text", "text", "number"],
  );

  section("Estado de Recibos",
    ["Estado", "Cantidad", "Monto Total ($)"],
    data.distribucionRecibos.map((d) => [d.label, d.count, d.monto]),
    ["text", "number", "money"],
  );

  section("Ingresos por Tipo de Concepto",
    ["Concepto", "Monto Cobrado ($)"],
    data.ingresosPorConcepto.map((i) => [i.label, i.monto]),
    ["text", "money"],
  );

  section("Asistencia a Asambleas",
    ["Asamblea", "Presentes", "Ausentes", "Justificados"],
    data.asistenciaAsambleas.map((a) => [a.titulo, a.presentes, a.ausentes, a.justificados]),
    ["text", "number", "number", "number"],
  );

  section("Cooperaciones Mayores por Estado",
    ["Estado", "Planes", "Monto Total ($)"],
    data.cooperacionesPorEstado.map((c) => [c.label, c.count, c.montoTotal]),
    ["text", "number", "money"],
  );

  section("Inventario por Categoría",
    ["Categoría", "Óptimo", "Mínimo", "Crítico"],
    data.stockPorCategoria.map((s) => [s.label, s.optimo, s.minimo, s.critico]),
    ["text", "number", "number", "number"],
  );

  section("Cargos de Asamblea · Generados vs Cobrados",
    ["Mes", "Generados", "Cobrados"],
    data.cargosPorMes.map((c) => [c.mes, c.generados, c.cobrados]),
    ["text", "number", "number"],
  );

  // ── Descargar ──
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hydra-analisis-${anio}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function AnalisisDatosPage() {
  const dark = useTheme();
  const tk   = themeTokens(dark);
  const { data, loading } = useData(obtenerDatosAnalisis, defaultData);
  const [exporting, setExporting] = useState(false);
  const anio = new Date().getFullYear();

  async function handleExport() {
    setExporting(true);
    try { await exportarExcel(data, anio); }
    finally { setExporting(false); }
  }

  const {
    kpis, recaudacion, consumo, topConsumidores,
    distribucionRecibos, ingresosPorConcepto,
    asistenciaAsambleas, stockPorCategoria,
    cooperacionesPorEstado, cargosPorMes,
  } = data;

  // Props comunes para ejes
  const axisProps = {
    tick: { fill: tk.tick, fontSize: 11 },
    axisLine: false as const,
    tickLine: false as const,
  };
  const gridProps = {
    strokeDasharray: "3 3",
    stroke: tk.grid,
    vertical: false as const,
  };

  return (
    <>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <header
        className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
          border-b border-slate-200 dark:border-white/[0.06]
          bg-white dark:bg-[#0d1117]
          sticky top-0 z-30 shrink-0"
      >
        <div className="flex flex-col justify-center gap-0.5 pl-10 lg:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">
              bar_chart
            </span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              Reportes
            </span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Análisis de Datos
          </h2>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className="text-[11px] text-slate-500 border border-slate-200 dark:border-slate-700
              rounded-full px-3 py-1 hidden sm:inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[13px]">calendar_today</span>
            Últimos 12 meses · {anio}
          </span>

          <button
            onClick={handleExport}
            disabled={loading || exporting}
            title="Exportar todos los datos a Excel"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium
              bg-emerald-50 dark:bg-emerald-500/10
              text-emerald-700 dark:text-emerald-400
              border border-emerald-200 dark:border-emerald-500/30
              hover:bg-emerald-100 dark:hover:bg-emerald-500/20
              transition-colors duration-150
              disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[15px]">
              {exporting ? "hourglass_empty" : "download"}
            </span>
            {exporting ? "Generando..." : "Excel"}
          </button>
        </div>
      </header>

      {/* ── Contenido ──────────────────────────────────────────────────────── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-4">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[72px]" />)
            : (
              <>
                <KpiCard title="Total Socios"        value={kpis.totalSocios.toLocaleString("es-MX")}  icon="group"       accent={tk.blue} />
                <KpiCard title="Contratos Activos"   value={kpis.totalContratos.toLocaleString("es-MX")} icon="description" accent={tk.sky} />
                <KpiCard title="Recaudado Este Mes"  value={formatMXN(kpis.recaudacionMes)}            icon="payments"    accent={tk.emerald} />
                <KpiCard title={`Ingresos ${anio}`}  value={formatMXN(kpis.ingresosTotalesAnio)}       icon="trending_up" subtitle="Recibos pagados" accent={tk.violet} />
                <KpiCard title="Recibos Pendientes"  value={kpis.recibosPendientes.toLocaleString("es-MX")} icon="receipt_long" subtitle="Pendiente + vencido" accent={tk.amber} />
                <KpiCard title={`Asambleas ${anio}`} value={kpis.asambleasEsteAnio.toLocaleString("es-MX")} icon="groups"  accent={tk.rose} />
              </>
            )}
        </div>

        {/* ── Fila 1 ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* G1 — Recaudación mensual */}
          <ChartCard
            title="Recaudación Mensual"
            subtitle="Emitido vs cobrado · últimos 12 meses"
            info="Compara el total de recibos emitidos (monto facturado) contra el monto realmente cobrado en cada mes. La diferencia entre ambas barras representa la cartera pendiente de cobro."
          >
            {loading ? <Skeleton className="h-64" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={recaudacion} barGap={4} barCategoryGap="30%">
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="mes" {...axisProps} />
                  <YAxis tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`} {...axisProps} />
                  <Tooltip
                    content={(p: any) => <ChartTooltip {...p} tk={tk} money />}
                    cursor={{ fill: tk.cursor }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8, color: tk.tick }} />
                  <Bar dataKey="emitido" name="Emitido" fill={`${tk.blue}55`} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cobrado" name="Cobrado" fill={tk.sky}          radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* G2 — Tasa de cobranza */}
          <ChartCard
            title="Tasa de Cobranza"
            subtitle="% de recibos cobrados sobre emitidos por mes"
            info="Indica qué porcentaje de los recibos emitidos en cada mes fueron efectivamente pagados. Una tasa cercana al 100% indica una cobranza muy eficiente. Por debajo del 80% es señal de alerta."
          >
            {loading ? <Skeleton className="h-64" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={recaudacion}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="mes" {...axisProps} />
                  <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} {...axisProps} />
                  <ReferenceLine y={80} stroke={tk.amber} strokeDasharray="4 4" label={{ value: "80%", position: "insideTopRight", fill: tk.amber, fontSize: 10 }} />
                  <Tooltip
                    content={({ active, payload, label }: any) => {
                      if (!active || !payload?.length) return null;
                      return (
                        <div style={{ background: tk.ttBg, border: `1px solid ${tk.ttBorder}`, borderRadius: 10, padding: "8px 12px", boxShadow: "0 8px 24px rgba(0,0,0,0.18)", fontSize: 12 }}>
                          <p style={{ color: tk.ttTitle, marginBottom: 4, fontWeight: 500 }}>{label}</p>
                          <p style={{ color: tk.sky, fontWeight: 700 }}>
                            Cobranza: <span style={{ color: tk.ttText }}>{payload[0]?.value}%</span>
                          </p>
                        </div>
                      );
                    }}
                    cursor={{ stroke: tk.grid }}
                  />
                  <Line type="monotone" dataKey="tasaCobranza" name="Cobranza %" stroke={tk.sky} strokeWidth={2.5} dot={{ r: 4, fill: tk.sky, strokeWidth: 0 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>

        {/* ── Fila 2 ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* G3 — Consumo de agua */}
          <ChartCard
            title="Consumo de Agua"
            subtitle="m³ registrados por mes en lecturas sincronizadas"
            info="Muestra el volumen total de agua consumida (en metros cúbicos) registrado cada mes mediante lecturas de medidores sincronizadas. Permite detectar picos de consumo, fugas o temporadas de alta demanda."
          >
            {loading ? <Skeleton className="h-64" /> : (
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={consumo}>
                  <defs>
                    <linearGradient id="gradConsumo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={tk.sky} stopOpacity={tk.areaFrom} />
                      <stop offset="95%" stopColor={tk.sky} stopOpacity={tk.areaTo} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="mes" {...axisProps} />
                  <YAxis tickFormatter={(v) => `${v} m³`} {...axisProps} />
                  <Tooltip content={(p: any) => <ChartTooltip {...p} tk={tk} />} cursor={{ stroke: tk.grid }} />
                  <Area type="monotone" dataKey="consumoM3" name="m³ consumidos" stroke={tk.sky} strokeWidth={2.5} fill="url(#gradConsumo)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* G4 — Top consumidores */}
          <ChartCard
            title="Top 10 Consumidores"
            subtitle="Socios con mayor volumen acumulado de agua"
            info="Ranking de los 10 socios que más agua han consumido en el período, ordenados de mayor a menor. Útil para detectar consumos anómalos o usuarios que podrían necesitar revisión de medidor."
          >
            {loading ? <Skeleton className="h-64" /> :
              topConsumidores.length === 0
                ? <EmptyState icon="water_drop" text="Sin datos de lecturas" />
                : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={topConsumidores} layout="vertical" barSize={13}>
                      <CartesianGrid strokeDasharray="3 3" stroke={tk.grid} horizontal={false} />
                      <XAxis type="number" tick={{ fill: tk.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="folio" width={58} tick={{ fill: tk.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        cursor={{ fill: tk.cursor }}
                        content={({ active, payload }: any) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0]?.payload;
                          return (
                            <div style={{ background: tk.ttBg, border: `1px solid ${tk.ttBorder}`, borderRadius: 10, padding: "8px 12px", boxShadow: "0 8px 24px rgba(0,0,0,0.18)", fontSize: 12 }}>
                              <p style={{ color: tk.ttText, fontWeight: 600 }}>{d?.nombre}</p>
                              <p style={{ color: tk.ttTitle }}>{d?.folio}</p>
                              <p style={{ color: tk.sky, fontWeight: 700, marginTop: 4 }}>{d?.consumoM3} m³</p>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="consumoM3" name="m³" fill={tk.sky} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
          </ChartCard>
        </div>

        {/* ── Fila 3 ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* G5 — Estado de recibos */}
          <ChartCard
            title="Estado de Recibos"
            subtitle="Distribución por estado · últimos 12 meses"
            info="Muestra cuántos recibos hay en cada estado: pagados (cobro exitoso), pendientes (aún en plazo), vencidos (fuera de fecha límite) y cancelados. Permite evaluar la salud de la cartera de cobranza."
          >
            {loading ? <Skeleton className="h-64" /> :
              distribucionRecibos.length === 0
                ? <EmptyState icon="receipt_long" text="Sin recibos en el período" />
                : (
                  <DonutChart
                    data={distribucionRecibos}
                    dataKey="count"
                    tk={tk}
                    formatValue={(v, d) => `${v} recibos · ${formatMXN(d.monto)}`}
                  />
                )}
          </ChartCard>

          {/* G6 — Ingresos por concepto */}
          <ChartCard
            title="Ingresos por Tipo de Concepto"
            subtitle="Desglose de lo cobrado por categoría de cargo"
            info="Desglosa el total de ingresos cobrados según la categoría del concepto: consumo de agua, servicios, multas, cooperaciones, etc. Ayuda a entender qué fuentes generan más ingresos para la cooperativa."
          >
            {loading ? <Skeleton className="h-64" /> :
              ingresosPorConcepto.length === 0
                ? <EmptyState icon="payments" text="Sin recibos pagados registrados" />
                : (
                  <DonutChart
                    data={ingresosPorConcepto}
                    dataKey="monto"
                    tk={tk}
                    formatValue={(v) => formatMXN(v)}
                  />
                )}
          </ChartCard>
        </div>

        {/* ── Fila 4 ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* G7 — Asistencia asambleas */}
          <ChartCard
            title="Asistencia a Asambleas"
            subtitle="Últimas 8 asambleas cerradas"
            info="Muestra la asistencia registrada en cada asamblea comunitaria cerrada, separando socios presentes, ausentes y justificados. Permite evaluar la participación ciudadana y la efectividad de las convocatorias."
          >
            {loading ? <Skeleton className="h-64" /> :
              asistenciaAsambleas.length === 0
                ? <EmptyState icon="groups" text="Sin asambleas cerradas" />
                : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={asistenciaAsambleas} barGap={3} barCategoryGap="32%">
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="titulo" tick={{ fill: tk.tick, fontSize: 9 }} interval={0} axisLine={false} tickLine={false} />
                      <YAxis {...axisProps} />
                      <Tooltip content={(p: any) => <ChartTooltip {...p} tk={tk} />} cursor={{ fill: tk.cursor }} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8, color: tk.tick }} />
                      <Bar dataKey="presentes"    name="Presentes"    fill={tk.emerald} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="ausentes"     name="Ausentes"     fill={tk.rose}    radius={[4, 4, 0, 0]} />
                      <Bar dataKey="justificados" name="Justificados" fill={tk.amber}   radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
          </ChartCard>

          {/* G9 — Cooperaciones por estado */}
          <ChartCard
            title="Cooperaciones Mayores por Estado"
            subtitle="Planes de pago registrados"
            info="Muestra cómo se distribuyen los planes de pago de cooperaciones mayores según su estado: pendientes de iniciar, en curso con pagos parciales, completados exitosamente o vencidos sin liquidar."
          >
            {loading ? <Skeleton className="h-64" /> :
              cooperacionesPorEstado.length === 0
                ? <EmptyState icon="handshake" text="Sin cooperaciones registradas" />
                : (
                  <DonutChart
                    data={cooperacionesPorEstado}
                    dataKey="count"
                    tk={tk}
                    formatValue={(v, d) => `${v} planes · ${formatMXN(d.montoTotal)}`}
                  />
                )}
          </ChartCard>
        </div>

        {/* ── Fila 5 ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* G8 — Inventario por categoría */}
          <ChartCard
            title="Estado del Inventario por Categoría"
            subtitle="Materiales clasificados por nivel de stock"
            info="Clasifica los materiales del almacén según su nivel de existencias: óptimo (entre mínimo y máximo), mínimo (por debajo del mínimo requerido) y crítico (agotado o casi). Permite priorizar reposiciones."
          >
            {loading ? <Skeleton className="h-64" /> :
              stockPorCategoria.length === 0
                ? <EmptyState icon="inventory_2" text="Sin materiales en almacén" />
                : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={stockPorCategoria} barCategoryGap="32%">
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="label" tick={{ fill: tk.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis {...axisProps} />
                      <Tooltip content={(p: any) => <ChartTooltip {...p} tk={tk} />} cursor={{ fill: tk.cursor }} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8, color: tk.tick }} />
                      <Bar dataKey="optimo"  name="Óptimo"  fill={tk.emerald} stackId="a" />
                      <Bar dataKey="minimo"  name="Mínimo"  fill={tk.amber}   stackId="a" />
                      <Bar dataKey="critico" name="Crítico" fill={tk.rose}    stackId="a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
          </ChartCard>

          {/* G10 — Cargos por asamblea */}
          <ChartCard
            title="Cargos de Asamblea: Generados vs Cobrados"
            subtitle="Multas e infracciones · últimos 6 meses"
            info="Compara el número de cargos (multas por inasistencia) generados en cada mes contra los que ya fueron cobrados. La diferencia indica multas pendientes de cobro que pueden incluirse en el próximo recibo."
          >
            {loading ? <Skeleton className="h-64" /> :
              cargosPorMes.length === 0
                ? <EmptyState icon="gavel" text="Sin cargos registrados" />
                : (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={cargosPorMes} barGap={4} barCategoryGap="32%">
                      <CartesianGrid {...gridProps} />
                      <XAxis dataKey="mes" {...axisProps} />
                      <YAxis {...axisProps} />
                      <Tooltip content={(p: any) => <ChartTooltip {...p} tk={tk} />} cursor={{ fill: tk.cursor }} />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8, color: tk.tick }} />
                      <Bar dataKey="generados" name="Generados" fill={`${tk.rose}cc`}    radius={[4, 4, 0, 0]} />
                      <Bar dataKey="cobrados"  name="Cobrados"  fill={tk.emerald}         radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
          </ChartCard>
        </div>

      </div>
    </>
  );
}
