"use client";

import { useState, useEffect, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  ModalBackdrop,
  ModalPanel,
  ModalAccentBar,
  ModalHeader,
  ModalFooter,
} from "@/components/ui/modal";
import { obtenerDatosPDFPorId, obtenerConfigPeriodo } from "./actions";
import type { ConfigPeriodo }  from "./actions";
import { generarRecibosPDF }   from "@/lib/pdf/generar-recibos";
import type { ConfigPagoPDF }  from "@/types/finance";
import type { ReciboConSocio } from "./actions";

// ─── Helpers de formato (mismos que en generar-pdf-modal) ─────────────────────

function formatoPeriodo(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const day = String(date.getDate()).padStart(2, "0");
  const mes = date.toLocaleDateString("es-MX", { month: "short" });
  return `${day}-${mes}-${y}`;
}

function formatoFechaPago(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const diaSemana = date.toLocaleDateString("es-MX", { weekday: "long" }).toUpperCase();
  const dia = String(date.getDate()).padStart(2, "0");
  const mes = date.toLocaleDateString("es-MX", { month: "long" }).toUpperCase();
  return `${diaSemana} ${dia}/${mes}/${y}`;
}

function configToPayload(cfg: ConfigPeriodo): ConfigPagoPDF {
  return {
    periodoInicio: formatoPeriodo(cfg.periodo_inicio_iso),
    periodoFin:    formatoPeriodo(cfg.periodo_fin_iso),
    fechaPago1:    formatoFechaPago(cfg.fecha_pago_1_iso),
    horarios1:     cfg.horarios_1,
    fechaPago2:    formatoFechaPago(cfg.fecha_pago_2_iso),
    horarios2:     cfg.horarios_2,
  };
}

// ─── Componente ───────────────────────────────────────────────────────────────

interface Props {
  recibo: ReciboConSocio | null;
  onClose: () => void;
}

export default function ReimprimirReciboModal({ recibo, onClose }: Props) {
  const [{ config, loadingConfig, error }, setConfigState] = useState<{
    config: ConfigPeriodo | null;
    loadingConfig: boolean;
    error: string | null;
  }>({ config: null, loadingConfig: false, error: null });
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!recibo) return;
    setConfigState({ config: null, loadingConfig: true, error: null });
    obtenerConfigPeriodo(recibo.periodo).then((cfg) => {
      setConfigState({ config: cfg, loadingConfig: false, error: null });
    });
  }, [recibo]);

  if (!recibo) return null;

  function getPeriodoLabel(periodo: string) {
    const d = new Date(periodo + "T00:00:00");
    return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
  }

  function handleGenerar() {
    if (!config) return;
    setConfigState((prev) => ({ ...prev, error: null }));
    startTransition(async () => {
      try {
        const datos = await obtenerDatosPDFPorId(recibo!.id);
        if (!datos) {
          setConfigState((prev) => ({ ...prev, error: "No se encontraron datos para este recibo." }));
          return;
        }
        await generarRecibosPDF([datos], configToPayload(config));
        onClose();
      } catch (e: unknown) {
        setConfigState((prev) => ({ ...prev, error: e instanceof Error ? e.message : "Error al generar el PDF." }));
      }
    });
  }

  return (
    <ModalBackdrop>
      <ModalPanel size="md">
        <ModalAccentBar variant="primary" />

        <ModalHeader
          icon="picture_as_pdf"
          title="Reimprimir Recibo"
          subtitle={`${recibo.socio_nombre} — ${getPeriodoLabel(recibo.periodo)}`}
          onClose={onClose}
          variant="primary"
        />

        <div className="px-6 py-5">
          {loadingConfig ? (
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
              Cargando configuración del período…
            </div>
          ) : config ? (
            <div className="space-y-3">
              {/* Resumen de las fechas guardadas */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">Ventana de pago</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {formatoPeriodo(config.periodo_inicio_iso)} → {formatoPeriodo(config.periodo_fin_iso)}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">1ª fecha cobro</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {formatoFechaPago(config.fecha_pago_1_iso)} · {config.horarios_1}
                  </span>
                </div>
                <div className="flex justify-between px-4 py-2.5">
                  <span className="text-slate-500 dark:text-slate-400">2ª fecha cobro</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {formatoFechaPago(config.fecha_pago_2_iso)} · {config.horarios_2}
                  </span>
                </div>
              </div>
              {error && (
                <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/20 px-4 py-3">
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400 mt-0.5">warning</span>
                <div>
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                    No hay configuración para {getPeriodoLabel(recibo.periodo)}
                  </p>
                  <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                    Genera primero los recibos del mes desde el botón «Generar PDFs». Las fechas de pago se guardarán automáticamente.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <ModalFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            onClick={handleGenerar}
            disabled={isPending || !config || loadingConfig}
          >
            {isPending ? (
              <>
                <span className="material-symbols-outlined text-[16px] mr-2 animate-spin">sync</span>
                Generando…
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px] mr-2">picture_as_pdf</span>
                Generar PDF
              </>
            )}
          </Button>
        </ModalFooter>
      </ModalPanel>
    </ModalBackdrop>
  );
}
