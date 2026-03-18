"use client";

import { useState, useEffect, useTransition } from "react";
import { useData } from "@/lib/use-data";
import {
  obtenerResumenPagos,
  obtenerCorteCaja,
  guardarCorteCaja,
} from "./actions";
import type { ResumenPagos, CorteCajaGuardado } from "./actions";
import { formatMXN, formatFechaHora } from "@/types/finance";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Genera los últimos 12 meses como opciones YYYY-MM-DD. */
function generarPeriodos(): { value: string; label: string }[] {
  const periodos: { value: string; label: string }[] = [];
  const hoy = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const value = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
    periodos.push({ value, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return periodos;
}

const PERIODOS = generarPeriodos();

function periodoActual(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

const RESUMEN_DEFAULT: ResumenPagos = {
  efectivo:      { count: 0, total: 0 },
  transferencia: { count: 0, total: 0 },
  tarjeta:       { count: 0, total: 0 },
  externo:       { count: 0, total: 0 },
  multas:        { count: 0, total: 0 },
  total_banco:   0,
  total_general: 0,
};

// ─── StatCard ─────────────────────────────────────────────────────────────────

// colorClass → accent palette lookup
const COLOR_ACCENT: Record<string, { bar: string; orb: string; iconBg: string; shadow: string }> = {
  "text-emerald-600 dark:text-emerald-400": { bar: "from-emerald-400 to-green-500",   orb: "bg-emerald-500/15 dark:bg-emerald-500/20", iconBg: "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200/60 dark:border-emerald-500/25", shadow: "hover:shadow-emerald-500/15" },
  "text-blue-600 dark:text-blue-400":       { bar: "from-blue-400 to-sky-400",         orb: "bg-blue-500/15 dark:bg-blue-500/20",       iconBg: "bg-blue-50 dark:bg-blue-500/15 border-blue-200/60 dark:border-blue-500/25",           shadow: "hover:shadow-blue-500/15" },
  "text-purple-600 dark:text-purple-400":   { bar: "from-violet-400 to-purple-500",    orb: "bg-violet-500/15 dark:bg-violet-500/20",   iconBg: "bg-violet-50 dark:bg-violet-500/15 border-violet-200/60 dark:border-violet-500/25",   shadow: "hover:shadow-violet-500/15" },
  "text-red-600 dark:text-red-400":         { bar: "from-red-400 to-rose-500",         orb: "bg-red-500/15 dark:bg-red-500/20",         iconBg: "bg-red-50 dark:bg-red-500/15 border-red-200/60 dark:border-red-500/25",               shadow: "hover:shadow-red-500/15" },
  "text-[var(--color-primary)]":            { bar: "from-[#0A4F6F] to-[#1592AB] dark:from-sky-300 dark:to-sky-400", orb: "bg-sky-500/15 dark:bg-sky-400/20", iconBg: "bg-sky-50 dark:bg-sky-400/15 border-sky-200/60 dark:border-sky-400/25", shadow: "hover:shadow-sky-500/15" },
};

function StatCard({
  icon,
  label,
  total,
  count,
  colorClass,
  featured,
}: {
  icon: string;
  label: string;
  total: number;
  count: number;
  colorClass: string;
  featured?: boolean;
}) {
  const accent = COLOR_ACCENT[colorClass] ?? COLOR_ACCENT["text-blue-600 dark:text-blue-400"];
  return (
    <div className={`glass-panel rounded-2xl p-5 relative overflow-hidden flex flex-col gap-0 group
      hover:scale-[1.02] hover:shadow-lg ${accent.shadow} transition-all duration-300
      ${featured ? "ring-1 ring-[var(--color-primary)]/40 dark:ring-sky-400/40" : ""}`}>
      <div className={`absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r ${accent.bar} rounded-t-2xl`} />
      <div className={`absolute -right-6 -top-6 w-28 h-28 ${accent.orb} rounded-full blur-[35px] group-hover:opacity-130 transition-all duration-500`} />
      <div className="relative z-10 mb-3">
        <div className={`inline-flex p-2 rounded-xl border ${accent.iconBg}`}>
          <span className={`material-symbols-outlined text-[20px] ${colorClass}`}>{icon}</span>
        </div>
      </div>
      <div className="relative z-10 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-1.5">{label}</p>
        <p className={`font-mono text-xl font-bold leading-tight ${featured ? "text-[var(--color-primary)] dark:text-sky-300" : "text-slate-900 dark:text-white"}`}>
          {formatMXN(total)}
        </p>
        {!featured && (
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
            {count} recibo{count !== 1 ? "s" : ""}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── DiffBadge ────────────────────────────────────────────────────────────────

function DiffBadge({ diff }: { diff: number }) {
  const ok = Math.abs(diff) < 0.01;
  if (ok) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
        <span className="material-symbols-outlined text-[14px]">check_circle</span>
        Cuadra
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
      <span className="material-symbols-outlined text-[14px]">cancel</span>
      Diferencia de {formatMXN(Math.abs(diff))}
    </span>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

export default function CorteDeCajaPage() {
  const [periodo, setPeriodo]           = useState(periodoActual);
  const [corte, setCorte]               = useState<CorteCajaGuardado | null>(null);
  const [efectivoCaja, setEfectivoCaja] = useState("");
  const [saldoBanco, setSaldoBanco]     = useState("");
  const [notas, setNotas]               = useState("");
  const [errorMsg, setErrorMsg]         = useState<string | null>(null);
  const [savedMsg, setSavedMsg]         = useState(false);
  const [isPending, startTransition]    = useTransition();

  const { data: resumen, loading, reload } = useData(
    () => obtenerResumenPagos(periodo),
    RESUMEN_DEFAULT
  );

  // Al cambiar periodo: recargar resumen y pre-llenar corte guardado
  useEffect(() => {
    reload();
    setErrorMsg(null);
    setSavedMsg(false);
    obtenerCorteCaja(periodo).then((c) => {
      setCorte(c);
      setEfectivoCaja(c?.efectivo_caja != null ? String(c.efectivo_caja) : "");
      setSaldoBanco(c?.saldo_banco     != null ? String(c.saldo_banco)   : "");
      setNotas(c?.notas ?? "");
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo]);

  // Estado de bloqueo
  const esPeriodoActual = periodo === periodoActual();
  // Bloqueado si: es periodo pasado/futuro O ya tiene un corte guardado
  const esBloqueado = !esPeriodoActual || corte !== null;

  // Diferencias derivadas
  const difEfectivo = parseFloat(efectivoCaja || "0") - resumen.efectivo.total;
  const difBanco    = parseFloat(saldoBanco   || "0") - resumen.total_banco;
  const hasDiff     = Math.abs(difEfectivo) > 0.01 || Math.abs(difBanco) > 0.01;

  function handleGuardar() {
    setErrorMsg(null);
    setSavedMsg(false);
    startTransition(async () => {
      const result = await guardarCorteCaja({
        periodo,
        efectivoCaja,
        saldoBanco,
        notas,
        hayDiferencia: hasDiff,
      });
      if (!result.success) {
        setErrorMsg(result.error ?? "Error al guardar.");
      } else {
        setSavedMsg(true);
        // Re-fetch para actualizar fecha_corte
        const updated = await obtenerCorteCaja(periodo);
        setCorte(updated);
      }
    });
  }

  return (
    <>
      {/* ── Header sticky ──────────────────────────────────────────────────── */}
      <header className="w-full h-[68px] flex items-center justify-between px-4 sm:px-8
        border-b border-slate-200 dark:border-white/[0.06]
        bg-white dark:bg-[#0d1117]
        sticky top-0 z-30 transition-colors shrink-0">

        <div className="flex flex-col justify-center gap-0.5 pl-10 sm:pl-0 min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[13px] text-slate-400 dark:text-slate-500">
              point_of_sale
            </span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              Administración
            </span>
          </div>
          <h2 className="text-[17px] font-semibold leading-none text-slate-800 dark:text-white">
            Corte de Caja
          </h2>
        </div>
      </header>

      {/* ── Contenido ──────────────────────────────────────────────────────── */}
      <div className="flex-1 p-4 sm:p-6 md:p-8 space-y-6">

        {/* A) Selector de periodo */}
        <div className="glass-panel rounded-2xl p-4 flex items-center gap-4">
          <span className="material-symbols-outlined text-[20px] text-slate-400 shrink-0">
            calendar_month
          </span>
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Periodo
            </label>
            <Select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
            >
              {PERIODOS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </div>
          {loading && (
            <span className="material-symbols-outlined text-[18px] text-slate-400 animate-spin shrink-0">
              progress_activity
            </span>
          )}
        </div>

        {/* B) Stat cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <StatCard
            icon="payments"
            label="Efectivo"
            total={resumen.efectivo.total}
            count={resumen.efectivo.count}
            colorClass="text-emerald-600 dark:text-emerald-400"
          />
          <StatCard
            icon="account_balance"
            label="Transferencias"
            total={resumen.transferencia.total}
            count={resumen.transferencia.count}
            colorClass="text-blue-600 dark:text-blue-400"
          />
          <StatCard
            icon="credit_card"
            label="Tarjeta / Externo"
            total={resumen.tarjeta.total + resumen.externo.total}
            count={resumen.tarjeta.count + resumen.externo.count}
            colorClass="text-purple-600 dark:text-purple-400"
          />
          <StatCard
            icon="gavel"
            label="Multas asamblea"
            total={resumen.multas.total}
            count={resumen.multas.count}
            colorClass="text-red-600 dark:text-red-400"
          />
          <StatCard
            icon="savings"
            label="Total cobrado"
            total={resumen.total_general}
            count={resumen.efectivo.count + resumen.transferencia.count + resumen.tarjeta.count + resumen.externo.count}
            colorClass="text-[var(--color-primary)]"
            featured
          />
        </div>

        {/* C) Banner de estado de bloqueo */}
        {esBloqueado && (
          <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border
            ${corte !== null
              ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-700/40 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-700/40 text-amber-700 dark:text-amber-300"
            }`}>
            <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
              {corte !== null ? "lock" : "history"}
            </span>
            <div>
              <p className="text-sm font-semibold">
                {corte !== null
                  ? "Corte cerrado — solo lectura"
                  : "Periodo anterior — solo lectura"}
              </p>
              <p className="text-xs mt-0.5 opacity-80">
                {corte !== null
                  ? "Este corte ya fue guardado y no puede modificarse."
                  : "Solo puedes consultar cortes de periodos anteriores. Para registrar uno nuevo, selecciona el mes actual."}
              </p>
            </div>
          </div>
        )}

        {/* D) Panel de conciliación */}
        <div className={`glass-panel rounded-2xl p-6 space-y-5 ${esBloqueado ? "opacity-90" : ""}`}>

          {/* Efectivo */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-emerald-500">payments</span>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                Dinero físico (efectivo)
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lo que debe haber según el sistema:{" "}
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {formatMXN(resumen.efectivo.total)}
              </span>
            </p>
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-xs">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                  $
                </span>
                {esBloqueado ? (
                  <div className="w-full rounded-lg border border-slate-200 dark:border-white/[0.06]
                    bg-slate-50 dark:bg-white/[0.02] pl-7 pr-3 py-2 text-sm
                    text-slate-600 dark:text-slate-300 font-mono flex items-center gap-1">
                    {efectivoCaja || <span className="text-slate-400 dark:text-slate-600 text-xs">No registrado</span>}
                    <span className="material-symbols-outlined text-[13px] text-slate-300 dark:text-slate-600 ml-auto">lock</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={efectivoCaja}
                    onChange={(e) => setEfectivoCaja(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.08]
                      bg-white dark:bg-white/[0.03] pl-7 pr-3 py-2 text-sm
                      text-slate-900 dark:text-white font-mono
                      focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                  />
                )}
              </div>
              <DiffBadge diff={difEfectivo} />
            </div>
          </div>

          <hr className="border-slate-100 dark:border-white/[0.05]" />

          {/* Banco */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-blue-500">account_balance</span>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                Saldo en cuenta bancaria
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lo que debe haber según el sistema (transf. + tarjeta + externo):{" "}
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {formatMXN(resumen.total_banco)}
              </span>
            </p>
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-xs">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">
                  $
                </span>
                {esBloqueado ? (
                  <div className="w-full rounded-lg border border-slate-200 dark:border-white/[0.06]
                    bg-slate-50 dark:bg-white/[0.02] pl-7 pr-3 py-2 text-sm
                    text-slate-600 dark:text-slate-300 font-mono flex items-center gap-1">
                    {saldoBanco || <span className="text-slate-400 dark:text-slate-600 text-xs">No registrado</span>}
                    <span className="material-symbols-outlined text-[13px] text-slate-300 dark:text-slate-600 ml-auto">lock</span>
                  </div>
                ) : (
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={saldoBanco}
                    onChange={(e) => setSaldoBanco(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-200 dark:border-white/[0.08]
                      bg-white dark:bg-white/[0.03] pl-7 pr-3 py-2 text-sm
                      text-slate-900 dark:text-white font-mono
                      focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                  />
                )}
              </div>
              <DiffBadge diff={difBanco} />
            </div>
          </div>

          <hr className="border-slate-100 dark:border-white/[0.05]" />

          {/* Notas */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] text-slate-400">edit_note</span>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
                Notas / Observaciones
              </h3>
              {!esBloqueado && hasDiff && (
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400">
                  Requerido
                </span>
              )}
            </div>
            {esBloqueado ? (
              <div className="w-full rounded-lg border border-slate-200 dark:border-white/[0.06]
                bg-slate-50 dark:bg-white/[0.02] px-3 py-2 text-sm
                text-slate-600 dark:text-slate-300 min-h-[72px]">
                {notas || <span className="text-slate-400 dark:text-slate-600 text-xs italic">Sin notas</span>}
              </div>
            ) : (
              <textarea
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder={
                  hasDiff
                    ? "Obligatorio: explica la diferencia encontrada..."
                    : "Opcional: observaciones del corte de caja..."
                }
                rows={3}
                className="w-full rounded-lg border border-slate-200 dark:border-white/[0.08]
                  bg-white dark:bg-white/[0.03] px-3 py-2 text-sm
                  text-slate-900 dark:text-white resize-none
                  focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40
                  placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            )}
          </div>

          {/* Alert de diferencia — solo cuando se puede editar */}
          {!esBloqueado && hasDiff && (
            <Alert variant="warning">
              <span className="font-medium">Hay diferencias en este corte.</span>{" "}
              {Math.abs(difEfectivo) > 0.01 && (
                <span>
                  Efectivo: {difEfectivo > 0 ? "sobrante" : "faltante"} de{" "}
                  <strong>{formatMXN(Math.abs(difEfectivo))}</strong>.{" "}
                </span>
              )}
              {Math.abs(difBanco) > 0.01 && (
                <span>
                  Banco: {difBanco > 0 ? "sobrante" : "faltante"} de{" "}
                  <strong>{formatMXN(Math.abs(difBanco))}</strong>.
                </span>
              )}
            </Alert>
          )}

          {/* Alerts de estado */}
          {savedMsg && (
            <Alert variant="success">
              Corte guardado correctamente.
            </Alert>
          )}
          {errorMsg && (
            <Alert variant="error">
              {errorMsg}
            </Alert>
          )}

          {/* E) Footer del panel */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="text-xs text-slate-400 dark:text-slate-500">
              {corte?.fecha_corte
                ? `Guardado: ${formatFechaHora(corte.fecha_corte)}`
                : "Sin corte guardado para este periodo"}
            </p>
            {esBloqueado ? (
              <div className="flex items-center gap-1.5 px-4 py-2 rounded-lg
                bg-slate-100 dark:bg-white/[0.05]
                text-slate-400 dark:text-slate-500 text-sm font-medium select-none">
                <span className="material-symbols-outlined text-[15px]">lock</span>
                {corte !== null ? "Corte cerrado" : "Solo lectura"}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGuardar}
                disabled={isPending}
                className="flex items-center gap-2 px-5 py-2 rounded-lg
                  bg-[var(--color-primary)] hover:bg-[var(--color-primary)]/90
                  text-white text-sm font-semibold transition-colors
                  disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isPending ? (
                  <span className="material-symbols-outlined text-[16px] animate-spin">
                    progress_activity
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[16px]">save</span>
                )}
                {isPending ? "Guardando..." : "Guardar corte"}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
