"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearConcepto } from "./actions";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";

const CUSTOM = "__personalizado__";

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
    // Overwrite the tipo field with the resolved value (select or custom)
    formData.set("tipo", tipoFinal);

    startTransition(async () => {
      const result = await crearConcepto(formData);
      if (result.success) {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 w-full max-w-md rounded-xl bg-white p-6 dark:bg-zinc-900">
        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Nuevo Concepto de Cargo
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isPending}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
          {/* Clave */}
          <div>
            <Label htmlFor="nc-clave">Clave</Label>
            <Input
              id="nc-clave"
              name="clave"
              placeholder="Ej. MC, CUOT, REC"
              className="mt-1 uppercase"
              style={{ textTransform: "uppercase" }}
              disabled={isPending}
            />
            <p className="mt-1 text-xs text-zinc-400">
              Identificador único corto (máx. 20 caracteres, solo mayúsculas, números, - y _)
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
            {fieldErrors.descripcion && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.descripcion[0]}</p>
            )}
          </div>

          {/* Tipo */}
          <div>
            <Label htmlFor="nc-tipo">Tipo</Label>
            <select
              id="nc-tipo"
              value={tipoSelect}
              onChange={(e) => {
                setTipoSelect(e.target.value);
                if (e.target.value !== CUSTOM) setTipoCustom("");
              }}
              disabled={isPending}
              className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-50"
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

            {fieldErrors.tipo && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.tipo[0]}</p>
            )}
          </div>

          {/* Precio */}
          <div>
            <Label htmlFor="nc-precio">Precio unitario (MXN)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">$</span>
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
            {fieldErrors.precio && (
              <p className="mt-1 text-xs text-red-500">{fieldErrors.precio[0]}</p>
            )}
          </div>

          {/* Error general */}
          {error && !Object.keys(fieldErrors).length && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-900/30 dark:text-red-400">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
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
