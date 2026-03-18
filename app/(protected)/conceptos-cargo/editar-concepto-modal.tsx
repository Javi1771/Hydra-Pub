"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { editarConcepto } from "./actions";
import { notify } from "@/lib/notify";
import type { ConceptoCargo } from "@/types/finance";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";

const CUSTOM = "__personalizado__";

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
  const esCooperacion = tipoFinal === "cooperacion";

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
    <ModalBackdrop>
      <ModalPanel size="md">
        <ModalAccentBar variant="amber" />
        <ModalHeader
          icon="edit"
          title="Editar Concepto"
          subtitle={`Clave: ${concepto.clave} · ${concepto.descripcion}`}
          onClose={handleClose}
          disabled={isPending}
          variant="amber"
        />

        <form ref={formRef} onSubmit={handleSubmit} className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">

          {/* Aviso de impacto */}
          <Alert variant="warning">
            Los cambios aplican a recibos <strong>futuros</strong>. Los recibos ya emitidos conservan el precio y datos del momento en que fueron generados.
          </Alert>

          {/* Error general */}
          {error && !Object.keys(fieldErrors).length && (
            <Alert variant="error">{error}</Alert>
          )}

          {/* ── Sección: Identificación ─────────────────────────────────── */}
          <SectionDivider icon="sell" label="Identificación" />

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
          <SectionDivider icon="category" label="Clasificación" />

          {/* Tipo */}
          <div>
            <Label htmlFor="ec-tipo">Tipo de concepto</Label>
            <Select
              id="ec-tipo"
              value={tipoSelect}
              onChange={(e) => {
                setTipoSelect(e.target.value);
                if (e.target.value !== CUSTOM) setTipoCustom("");
              }}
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

          {/* ── Sección: Cooperación (solo si tipo = cooperacion) ─────── */}
          {esCooperacion && (
            <>
              <SectionDivider icon="handshake" label="Configuración de Cooperación" />

              <Alert variant="warning">
                Cambiar la duración o fecha de inicio <strong>no reasigna</strong> los socios existentes.
                Solo afecta el registro del concepto.
              </Alert>

              {/* Duración */}
              <div>
                <Label htmlFor="ec-duracion-meses">Duración (meses)</Label>
                <Input
                  id="ec-duracion-meses"
                  name="duracion_meses"
                  type="number"
                  min="1"
                  max="120"
                  defaultValue={concepto.duracion_meses ?? ""}
                  placeholder="Ej. 12"
                  className="mt-1"
                  disabled={isPending}
                />
                {fieldErrors.duracion_meses && (
                  <p className="mt-1 text-xs text-red-500">{fieldErrors.duracion_meses[0]}</p>
                )}
              </div>

              {/* Fecha de inicio */}
              <div>
                <Label htmlFor="ec-fecha-inicio">Fecha de inicio del cobro</Label>
                <DatePicker
                  id="ec-fecha-inicio"
                  name="fecha_inicio_cobro"
                  defaultValue={concepto.fecha_inicio_cobro ?? ""}
                  className="mt-1"
                  disabled={isPending}
                />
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

          <ModalFooter attached>
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              Cancelar
            </Button>
            <Button type="submit" isLoading={isPending}>
              Guardar cambios
            </Button>
          </ModalFooter>
        </form>
      </ModalPanel>
    </ModalBackdrop>
  );
}
