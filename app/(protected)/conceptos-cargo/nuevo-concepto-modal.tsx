"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearConcepto } from "./actions";
import { notify } from "@/lib/notify";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";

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
  const esCooperacion = tipoFinal === "cooperacion";

  if (!open) return null;

  function resetTipo() {
    setTipoSelect("");
    setTipoCustom("");
  }

  function handleTipoChange(value: string) {
    setTipoSelect(value);
    if (value !== CUSTOM) setTipoCustom("");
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
    <ModalBackdrop>
      <ModalPanel size="md">
        <ModalAccentBar />
        <ModalHeader
          icon="receipt_long"
          title="Nuevo Concepto de Cargo"
          subtitle="Define los items facturables del recibo"
          onClose={handleClose}
          disabled={isPending}
        />

        <form ref={formRef} onSubmit={handleSubmit} className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">

          {/* Info contextual */}
          <Alert variant="info">
            Los conceptos de cargo son los items que aparecen en el recibo mensual de cada socio —
            como consumo de agua, cuotas de mantenimiento o servicios adicionales.
          </Alert>

          {/* Error general */}
          {error && !Object.keys(fieldErrors).length && (
            <Alert variant="error">{error}</Alert>
          )}

          {/* ── Sección: Identificación ─────────────────────────────────── */}
          <SectionDivider icon="sell" label="Identificación" />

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
          <SectionDivider icon="category" label="Clasificación" />

          {/* Tipo */}
          <div>
            <Label htmlFor="nc-tipo">Tipo de concepto</Label>
            <Select
              id="nc-tipo"
              value={tipoSelect}
              onChange={(e) => handleTipoChange(e.target.value)}
              disabled={isPending}
              className="mt-1"
            >
              <option value="">Selecciona un tipo...</option>
              {TIPOS_CONCEPTO_PREDEFINIDOS.map((t) => (
                <option key={t} value={t}>
                  {TIPO_LABELS[t]}
                </option>
              ))}
              <option value={CUSTOM}>Escribir otro...</option>
            </Select>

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

          {/* ── Sección: Cooperación (solo si tipo = cooperacion) ─────── */}
          {esCooperacion && (
            <>
              <SectionDivider icon="handshake" label="Configuración de Cooperación" />

              <Alert variant="info">
                Al guardar, esta cooperación se asignará automáticamente a <strong>todos los contratos activos</strong>.
                Las cuotas se incluirán en los recibos de agua mensuales (si el precio es menor a $1,000).
              </Alert>

              {/* Duración */}
              <div>
                <Label htmlFor="nc-duracion-meses">Duración (meses)</Label>
                <Input
                  id="nc-duracion-meses"
                  name="duracion_meses"
                  type="number"
                  min="1"
                  max="120"
                  placeholder="Ej. 12"
                  className="mt-1"
                  disabled={isPending}
                />
                <p className="mt-1 text-xs text-slate-400">
                  Número de meses durante los que se cobrará la cuota mensual.
                </p>
                {fieldErrors.duracion_meses && (
                  <p className="mt-1 text-xs text-red-500">{fieldErrors.duracion_meses[0]}</p>
                )}
              </div>

              {/* Fecha de inicio */}
              <div>
                <Label htmlFor="nc-fecha-inicio">Fecha de inicio del cobro</Label>
                <DatePicker
                  id="nc-fecha-inicio"
                  name="fecha_inicio_cobro"
                  className="mt-1"
                  disabled={isPending}
                />
                <p className="mt-1 text-xs text-slate-400">
                  Primer mes en que la cuota aparecerá en los recibos de agua.
                </p>
                {fieldErrors.fecha_inicio_cobro && (
                  <p className="mt-1 text-xs text-red-500">{fieldErrors.fecha_inicio_cobro[0]}</p>
                )}
              </div>
            </>
          )}

          {/* ── Sección: Tarifa ─────────────────────────────────────────── */}
          <SectionDivider icon="payments" label="Tarifa" />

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

          <ModalFooter attached>
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending}>
              Crear concepto
            </Button>
          </ModalFooter>
        </form>
      </ModalPanel>
    </ModalBackdrop>
  );
}
