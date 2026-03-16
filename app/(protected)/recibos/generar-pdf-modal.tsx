"use client";

import { useTransition, useState } from "react";
import { Button }     from "@/components/ui/button";
import { Input }      from "@/components/ui/input";
import { Select }     from "@/components/ui/select";
import { Alert }      from "@/components/ui/alert";
import { DatePicker } from "@/components/ui/date-picker";
import { cn }         from "@/lib/utils";
import {
  ModalBackdrop,
  ModalPanel,
  ModalAccentBar,
  ModalHeader,
  ModalFooter,
} from "@/components/ui/modal";
import { obtenerDatosParaPDF, generarRecibosDelPeriodo } from "./actions";
import { generarRecibosPDF }   from "@/lib/pdf/generar-recibos";
import type { ConfigPagoPDF }  from "@/types/finance";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function periodoActual(): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function periodoOptions(): { value: string; label: string }[] {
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
}

/** "2025-05-31" → "31-may-2025" */
function formatoPeriodo(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const day = String(date.getDate()).padStart(2, "0");
  const mes = date.toLocaleDateString("es-MX", { month: "short" });
  return `${day}-${mes}-${y}`;
}

/** "2025-07-26" → "SÁBADO 26/JULIO/2025" */
function formatoFechaPago(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const diaSemana = date.toLocaleDateString("es-MX", { weekday: "long" }).toUpperCase();
  const dia = String(date.getDate()).padStart(2, "0");
  const mes = date.toLocaleDateString("es-MX", { month: "long" }).toUpperCase();
  return `${diaSemana} ${dia}/${mes}/${y}`;
}

// ─── TimeBlockPicker ───────────────────────────────────────────────────────────

const HORARIO_PRESETS = [
  "9:00-12:00 HRS",
  "10:00-13:00 HRS",
  "15:00-18:00 HRS",
  "10:30-13:00 Y 15:00-18:00 HRS",
];

function TimeBlockPicker({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}) {
  const isPreset = HORARIO_PRESETS.includes(value);
  const [showManual, setShowManual] = useState(!isPreset && value !== "");

  return (
    <div className="space-y-2">
      {label && (
        <span className="block text-xs text-slate-500 dark:text-slate-400">{label}</span>
      )}
      <div className="flex flex-wrap gap-1.5">
        {HORARIO_PRESETS.map((h) => (
          <button
            key={h}
            type="button"
            onClick={() => { onChange(h); setShowManual(false); }}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors",
              value === h && !showManual
                ? "bg-cyan-500 text-white border-cyan-500"
                : "bg-white dark:bg-[var(--panel-bg)] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-white/25",
            )}
          >
            {h}
          </button>
        ))}
        <button
          type="button"
          onClick={() => { setShowManual(true); onChange(""); }}
          className={cn(
            "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors",
            showManual
              ? "bg-slate-100 dark:bg-white/10 border-slate-400 dark:border-white/25 text-slate-700 dark:text-slate-200"
              : "bg-white dark:bg-[var(--panel-bg)] border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:border-slate-400",
          )}
        >
          Otro...
        </button>
      </div>
      {showManual && (
        <Input
          placeholder="ej. 16:00-20:00 HRS"
          value={showManual ? value : ""}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          autoFocus
        />
      )}
    </div>
  );
}

// ─── Componente principal ─────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess?: (creados: number) => void;
}

export default function GenerarPDFModal({ open, onClose, onSuccess }: Props) {
  const [periodo, setPeriodo]                 = useState(periodoActual);
  const [periodoInicioISO, setPeriodoInicioISO] = useState("");
  const [periodoFinISO, setPeriodoFinISO]       = useState("");
  const [fechaPago1ISO, setFechaPago1ISO]       = useState("");
  const [horarios1, setHorarios1]               = useState("");
  const [fechaPago2ISO, setFechaPago2ISO]       = useState("");
  const [horarios2, setHorarios2]               = useState("");
  const [error, setError]                     = useState<string | null>(null);
  const [infoMsg, setInfoMsg]                 = useState<string | null>(null);
  const [isPending, startTransition]          = useTransition();

  if (!open) return null;

  const hoyISO = new Date().toISOString().slice(0, 10);

  /** Día siguiente a una fecha ISO */
  function diaSiguiente(iso: string): string {
    if (!iso) return hoyISO;
    const [y, m, d] = iso.split("-").map(Number);
    const next = new Date(y, m - 1, d + 1);
    return next.toISOString().slice(0, 10);
  }

  function handleGenerar() {
    if (!periodoInicioISO || !periodoFinISO || !fechaPago1ISO || !horarios1 || !fechaPago2ISO || !horarios2) {
      setError("Completa todos los campos antes de generar.");
      return;
    }
    if (periodoInicioISO < hoyISO) {
      setError("La fecha de inicio de pago no puede ser anterior a hoy.");
      return;
    }
    if (periodoFinISO <= periodoInicioISO) {
      setError("La fecha límite de pago debe ser posterior a la fecha de inicio.");
      return;
    }
    setError(null);
    setInfoMsg(null);

    const config: ConfigPagoPDF = {
      periodoInicio: formatoPeriodo(periodoInicioISO),
      periodoFin:    formatoPeriodo(periodoFinISO),
      fechaPago1:    formatoFechaPago(fechaPago1ISO),
      horarios1,
      fechaPago2:    formatoFechaPago(fechaPago2ISO),
      horarios2,
    };

    startTransition(async () => {
      try {
        // Paso 1: Crear registros en BD para contratos sin recibo en el periodo
        const genResult = await generarRecibosDelPeriodo(periodo, periodoInicioISO, periodoFinISO);

        // Paso 2: Generar PDF masivo con TODOS los recibos del periodo
        const recibos = await obtenerDatosParaPDF(periodo);
        if (!recibos.length) {
          setError("No se encontraron recibos para el periodo seleccionado.");
          return;
        }
        await generarRecibosPDF(recibos, config);
        onSuccess?.(genResult.creados);
        onClose();
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Error al generar el PDF.");
      }
    });
  }

  const opts = periodoOptions();

  return (
    <ModalBackdrop>
      <ModalPanel size="xl">
        <ModalAccentBar variant="primary" />

        <ModalHeader
          icon="picture_as_pdf"
          title="Generar Recibos del Mes"
          subtitle="Crea registros de recibos para todos los socios y genera el PDF para imprimir."
          onClose={onClose}
          variant="primary"
        />

        <div className="px-6 py-5 space-y-5 max-h-[70vh] overflow-y-auto">

          {/* Periodo de facturación */}
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Periodo de facturación
            </label>
            <Select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              className="w-full"
            >
              {opts.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-slate-400">
              Se crearán recibos en BD para todos los contratos activos que aún no tengan recibo en este periodo.
            </p>
          </div>

          {/* Ventana de pago */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Inicio del periodo de pago
              </label>
              <DatePicker
                value={periodoInicioISO}
                onChange={(v) => {
                  setPeriodoInicioISO(v);
                  // Si el límite ya elegido queda inválido, limpiarlo
                  if (periodoFinISO && periodoFinISO <= v) setPeriodoFinISO("");
                }}
                placeholder="Fecha inicio"
                minDate={hoyISO}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Límite de pago
              </label>
              <DatePicker
                value={periodoFinISO}
                onChange={setPeriodoFinISO}
                placeholder="Fecha límite"
                minDate={periodoInicioISO ? diaSiguiente(periodoInicioISO) : hoyISO}
              />
            </div>
          </div>

          {/* 1ª fecha de cobro presencial */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              1ª fecha de cobro presencial
            </p>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">Fecha</label>
              <DatePicker
                value={fechaPago1ISO}
                onChange={setFechaPago1ISO}
                placeholder="Selecciona fecha"
              />
            </div>
            <TimeBlockPicker
              value={horarios1}
              onChange={setHorarios1}
              label="Horarios"
            />
          </div>

          {/* 2ª fecha de cobro presencial */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              2ª fecha de cobro presencial
            </p>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">Fecha</label>
              <DatePicker
                value={fechaPago2ISO}
                onChange={setFechaPago2ISO}
                placeholder="Selecciona fecha"
              />
            </div>
            <TimeBlockPicker
              value={horarios2}
              onChange={setHorarios2}
              label="Horarios"
            />
          </div>

          {infoMsg && <Alert variant="info">{infoMsg}</Alert>}
          {error && <Alert variant="error">{error}</Alert>}
        </div>

        <ModalFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button onClick={handleGenerar} disabled={isPending}>
            {isPending ? (
              <>
                <span className="material-symbols-outlined text-[16px] mr-2 animate-spin">sync</span>
                Generando…
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px] mr-2">picture_as_pdf</span>
                Crear recibos y generar PDF
              </>
            )}
          </Button>
        </ModalFooter>
      </ModalPanel>
    </ModalBackdrop>
  );
}
