"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearConcepto } from "./actions";
import { notify } from "@/lib/notify";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";

const CUSTOM = "__personalizado__";

const selectCls =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

interface NuevoConceptoModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function NuevoConceptoModal({
  open,
  onClose,
  onSuccess,
}: NuevoConceptoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [tipoSelect, setTipoSelect] = useState("");
  const [tipoCustom, setTipoCustom] = useState("");

  const tipoFinal = tipoSelect === CUSTOM ? tipoCustom.trim() : tipoSelect;

  if (!open) return null;

  function resetTipo() {
    setTipoSelect("");
    setTipoCustom("");
  }

  function handleClose() {
    if (isPending) return;
    formRef.current?.reset();
    resetTipo();
    setError(null);
    setFieldErrors({});
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const formData = new FormData(e.currentTarget);
    formData.set("tipo", tipoFinal);

    startTransition(async () => {
      const result = await crearConcepto(formData);
      if (result.success) {
        notify.created("Concepto de cargo");
        formRef.current?.reset();
        resetTipo();
        onSuccess();
        onClose();
      } else {
        setError(result.error ?? "Error al crear el concepto.");
        setFieldErrors(result.fieldErrors ?? {});
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm px-4 py-8">
      <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#131c2e] border border-slate-200 dark:border-white/[0.06] shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10">
              <span className="material-symbols-outlined text-[18px] text-[var(--color-primary)] dark:text-[var(--color-neon-cyan)]">
                receipt_long
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Nuevo Concepto de Cargo
              </h2>
              <p className="text-xs text-slate-400">Define los items facturables del recibo</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/8 dark:hover:text-white transition-colors"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="px-6 py-5 space-y-5">

          {/* Info contextual */}
          <div className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 px-4 py-3">
            <span className="material-symbols-outlined text-[18px] text-slate-400 mt-0.5 shrink-0">info</span>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Los conceptos de cargo son los items que aparecen en el recibo mensual de cada socio —
              como consumo de agua, cuotas de mantenimiento o servicios adicionales.
            </p>
          </div>

          {/* Error general */}
          {error && !Object.keys(fieldErrors).length && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40 px-3 py-2 text-sm text-red-600 dark:text-red-400">
              <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
              {error}
            </div>
          )}

          {/* ── Sección: Identificación ─────────────────────────────────── */}
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-slate-400">sell</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Identificación</span>
            <div className="flex-1 h-px bg-slate-100 dark:bg-white/[0.06]" />
          </div>

          {/* Clave */}
          <div>
            <Label htmlFor="nc-clave">Clave</Label>
            <Input
              id="nc-clave"
              name="clave"
              placeholder="Ej. MC, CUOT, REC"
              className="mt-1 uppercase font-mono"
              style={{ textTransform: "uppercase" }}
              disabled={isPending}
            />
            <p className="mt-1 text-xs text-slate-400">
              Identificador único corto — se mostrará en el recibo junto al nombre del concepto.
            </p>
            {fieldErrors.clave && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.clave[0]}</p>
            )}
          </div>

          {/* Descripción */}
          <div>
            <Label htmlFor="nc-descripcion">Descripción</Label>
            <Input
              id="nc-descripcion"
              name="descripcion"
              placeholder="Ej. Metros cúbicos de agua consumidos"
              className="mt-1"
              disabled={isPending}
            />
            <p className="mt-1 text-xs text-slate-400">
              Nombre legible que verá el socio en su recibo.
            </p>
            {fieldErrors.descripcion && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.descripcion[0]}</p>
            )}
          </div>

          {/* ── Sección: Clasificación ──────────────────────────────────── */}
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-slate-400">category</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Clasificación</span>
            <div className="flex-1 h-px bg-slate-100 dark:bg-white/[0.06]" />
          </div>

          {/* Tipo */}
          <div>
            <Label htmlFor="nc-tipo">Tipo de concepto</Label>
            <select
              id="nc-tipo"
              value={tipoSelect}
              onChange={(e) => {
                setTipoSelect(e.target.value);
                if (e.target.value !== CUSTOM) setTipoCustom("");
              }}
              disabled={isPending}
              className={selectCls}
            >
              <option value="">Selecciona un tipo...</option>
              {TIPOS_CONCEPTO_PREDEFINIDOS.map((t) => (
                <option key={t} value={t}>
                  {TIPO_LABELS[t]}
                </option>
              ))}
              <option value={CUSTOM}>Escribir otro...</option>
            </select>

            {tipoSelect === CUSTOM && (
              <Input
                id="nc-tipo-custom"
                value={tipoCustom}
                onChange={(e) => setTipoCustom(e.target.value)}
                placeholder="Escribe el tipo personalizado"
                className="mt-2"
                disabled={isPending}
                autoFocus
              />
            )}
            <p className="mt-1 text-xs text-slate-400">
              Agrupa conceptos similares para facilitar los reportes.
            </p>
            {fieldErrors.tipo && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.tipo[0]}</p>
            )}
          </div>

          {/* ── Sección: Tarifa ─────────────────────────────────────────── */}
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-slate-400">payments</span>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Tarifa</span>
            <div className="flex-1 h-px bg-slate-100 dark:bg-white/[0.06]" />
          </div>

          {/* Precio */}
          <div>
            <Label htmlFor="nc-precio">Precio unitario (MXN)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">$</span>
              <Input
                id="nc-precio"
                name="precio"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                className="pl-7"
                disabled={isPending}
              />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Este precio se congela en cada recibo para conservar el historial de tarifas.
            </p>
            {fieldErrors.precio && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.precio[0]}</p>
            )}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending}>
              Crear concepto
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
