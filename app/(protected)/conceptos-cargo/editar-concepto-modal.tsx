"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editarConcepto } from "./actions";
import { notify } from "@/lib/notify";
import type { ConceptoCargo } from "@/types/finance";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";

const CUSTOM = "__personalizado__";

const selectCls =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 " +
  "focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400/30 " +
  "dark:border-white/10 dark:bg-[var(--panel-bg)] dark:text-slate-200 " +
  "transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

interface EditarConceptoModalProps {
  concepto: ConceptoCargo | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditarConceptoModal({
  concepto,
  onClose,
  onSuccess,
}: EditarConceptoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [tipoSelect, setTipoSelect] = useState("");
  const [tipoCustom, setTipoCustom] = useState("");

  const tipoFinal = tipoSelect === CUSTOM ? tipoCustom.trim() : tipoSelect;

  useEffect(() => {
    if (concepto) {
      setError(null);
      setFieldErrors({});
      const esPredefinido = (TIPOS_CONCEPTO_PREDEFINIDOS as readonly string[]).includes(concepto.tipo);
      if (esPredefinido) {
        setTipoSelect(concepto.tipo);
        setTipoCustom("");
      } else {
        setTipoSelect(CUSTOM);
        setTipoCustom(concepto.tipo);
      }
    }
  }, [concepto]);

  if (!concepto) return null;

  function handleClose() {
    if (isPending) return;
    setError(null);
    setFieldErrors({});
    onClose();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!concepto) return;
    setError(null);
    setFieldErrors({});

    const formData = new FormData(e.currentTarget);
    formData.set("tipo", tipoFinal);

    startTransition(async () => {
      const result = await editarConcepto(concepto.id, formData);
      if (result.success) {
        notify.success("Concepto actualizado correctamente");
        onSuccess();
        onClose();
      } else {
        setError(result.error ?? "Error al editar el concepto.");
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
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
              <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400">
                edit
              </span>
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Editar Concepto
              </h2>
              <p className="text-xs text-slate-400">
                Clave: <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">{concepto.clave}</span>
                {" · "}{concepto.descripcion}
              </p>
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

          {/* Aviso de impacto */}
          <div className="flex items-start gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/30 px-4 py-3">
            <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-400 mt-0.5 shrink-0">info</span>
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Los cambios aplican a recibos <strong>futuros</strong>. Los recibos ya emitidos conservan el precio y datos del momento en que fueron generados.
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
            <Label htmlFor="ec-clave">Clave</Label>
            <Input
              id="ec-clave"
              name="clave"
              defaultValue={concepto.clave}
              placeholder="Ej. MC, CUOT, REC"
              className="mt-1 uppercase font-mono"
              style={{ textTransform: "uppercase" }}
              disabled={isPending}
            />
            <p className="mt-1 text-xs text-slate-400">
              Identificador único corto (máx. 20 caracteres, solo mayúsculas, números, - y _)
            </p>
            {fieldErrors.clave && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.clave[0]}</p>
            )}
          </div>

          {/* Descripción */}
          <div>
            <Label htmlFor="ec-descripcion">Descripción</Label>
            <Input
              id="ec-descripcion"
              name="descripcion"
              defaultValue={concepto.descripcion}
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
            <Label htmlFor="ec-tipo">Tipo de concepto</Label>
            <select
              id="ec-tipo"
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
                id="ec-tipo-custom"
                value={tipoCustom}
                onChange={(e) => setTipoCustom(e.target.value)}
                placeholder="Escribe el tipo personalizado"
                className="mt-2"
                disabled={isPending}
              />
            )}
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
            <Label htmlFor="ec-precio">Precio unitario (MXN)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">$</span>
              <Input
                id="ec-precio"
                name="precio"
                type="number"
                step="0.01"
                min="0"
                defaultValue={concepto.precio}
                placeholder="0.00"
                className="pl-7"
                disabled={isPending}
              />
            </div>
            <p className="mt-1 text-xs text-slate-400">
              El nuevo precio solo aplica a recibos generados a partir de este momento.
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
              Guardar cambios
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
