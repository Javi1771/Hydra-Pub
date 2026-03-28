"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearConcepto, crearMultaCooperacion } from "./actions";
import { notify } from "@/lib/notify";
import { TIPOS_CONCEPTO_PREDEFINIDOS, TIPO_LABELS } from "@/types/finance";
import {
  ModalBackdrop,
  ModalPanel,
  ModalAccentBar,
  ModalHeader,
  ModalFooter,
} from "@/components/ui/modal";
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

type Step = "form" | "multa";

interface ConceptoCreado {
  clave:       string;
  descripcion: string;
  precio:      number;
}

export default function NuevoConceptoModal({
  open,
  onClose,
  onSuccess,
}: NuevoConceptoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition]     = useTransition();
  const [error, setError]                = useState<string | null>(null);
  const [fieldErrors, setFieldErrors]    = useState<Record<string, string[]>>({});
  const [tipoSelect, setTipoSelect]      = useState("");
  const [tipoCustom, setTipoCustom]      = useState("");

  // Multa step
  const [step, setStep]                           = useState<Step>("form");
  const [conceptoCreado, setConceptoCreado]        = useState<ConceptoCreado | null>(null);
  const [multaRespuesta, setMultaRespuesta]        = useState<"si" | "no" | null>(null);
  const [multaMonto, setMultaMonto]                = useState("");
  const [multaTipo, setMultaTipo]                  = useState<"unica" | "fija" | "incremental">("unica");
  const [multaError, setMultaError]                = useState<string | null>(null);
  const [multaPending, startMultaTransition]       = useTransition();

  const tipoFinal      = tipoSelect === CUSTOM ? tipoCustom.trim() : tipoSelect;
  const esCooperacion  = tipoFinal === "cooperacion";

  if (!open) return null;

  function resetAll() {
    formRef.current?.reset();
    setTipoSelect("");
    setTipoCustom("");
    setError(null);
    setFieldErrors({});
    setStep("form");
    setConceptoCreado(null);
    setMultaRespuesta(null);
    setMultaMonto("");
    setMultaTipo("unica");
    setMultaError(null);
  }

  function handleClose() {
    if (isPending || multaPending) return;
    // Si ya se creó el concepto (step multa), notificar éxito al cerrar
    if (step === "multa") onSuccess();
    resetAll();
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
        const clave       = (formData.get("clave") as string)?.toUpperCase() ?? "";
        const descripcion = (formData.get("descripcion") as string) ?? "";
        const precio      = Number(formData.get("precio") as string);

        notify.created("Concepto de cargo");

        // Si es cooperación ≥ $1,000 → preguntar multa
        if (esCooperacion && precio >= 1000) {
          setConceptoCreado({ clave, descripcion, precio });
          setStep("multa");
        } else {
          resetAll();
          onSuccess();
          onClose();
        }
      } else {
        setError(result.error ?? "Error al crear el concepto.");
        setFieldErrors(result.fieldErrors ?? {});
      }
    });
  }

  function handleMultaNo() {
    notify.success("Concepto creado sin multa.");
    resetAll();
    onSuccess();
    onClose();
  }

  function handleMultaSubmit() {
    if (!conceptoCreado) return;
    const precio = Number(multaMonto);
    if (!precio || precio <= 0) {
      setMultaError("El monto de la multa debe ser mayor a cero.");
      return;
    }
    setMultaError(null);

    startMultaTransition(async () => {
      const result = await crearMultaCooperacion({
        clave_cooperacion:       conceptoCreado.clave,
        descripcion_cooperacion: conceptoCreado.descripcion,
        precio,
        tipo_multa: multaTipo,
      });
      if (result.success) {
        notify.created("Multa por retraso");
        resetAll();
        onSuccess();
        onClose();
      } else {
        setMultaError(result.error ?? "Error al crear la multa.");
      }
    });
  }

  // ── STEP: MULTA ────────────────────────────────────────────────────────────
  if (step === "multa" && conceptoCreado) {
    return (
      <ModalBackdrop>
        <ModalPanel size="md">
          <ModalAccentBar variant="amber" />
          <ModalHeader
            icon="gavel"
            title="¿Habrá multa por retraso?"
            subtitle={`Cooperación: ${conceptoCreado.descripcion}`}
            onClose={handleClose}
            disabled={multaPending}
            variant="amber"
          />

          <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">
            {/* Info card de la cooperación recién creada */}
            <div className="rounded-xl bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 p-4 flex items-start gap-3">
              <span className="material-symbols-outlined text-[22px] text-teal-600 dark:text-teal-400 mt-0.5">
                check_circle
              </span>
              <div>
                <p className="text-sm font-semibold text-teal-800 dark:text-teal-200">
                  Cooperación creada exitosamente
                </p>
                <p className="text-xs text-teal-600 dark:text-teal-400 mt-0.5">
                  <span className="font-mono">{conceptoCreado.clave}</span>
                  {" — "}
                  {new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(conceptoCreado.precio)}
                </p>
              </div>
            </div>

            {/* Pregunta */}
            <Alert variant="warning">
              Las cooperaciones grandes pueden tener una <strong>multa por retraso</strong> para
              incentivar el pago a tiempo. ¿Deseas definir una multa para esta cooperación?
            </Alert>

            {multaError && <Alert variant="error">{multaError}</Alert>}

            {/* Botones Sí / No */}
            {!multaRespuesta && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMultaRespuesta("si")}
                  className="rounded-xl border-2 border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 text-center hover:border-amber-400 dark:hover:border-amber-500 transition-all group"
                >
                  <span className="material-symbols-outlined text-[32px] text-amber-500 dark:text-amber-400 group-hover:scale-110 transition-transform block mx-auto">
                    gavel
                  </span>
                  <p className="mt-1 text-sm font-semibold text-amber-800 dark:text-amber-200">
                    Sí, crear multa
                  </p>
                  <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">
                    Define el monto y tipo
                  </p>
                </button>
                <button
                  type="button"
                  onClick={handleMultaNo}
                  className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 text-center hover:border-slate-300 dark:hover:border-slate-600 transition-all group"
                >
                  <span className="material-symbols-outlined text-[32px] text-slate-400 group-hover:scale-110 transition-transform block mx-auto">
                    close
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No, sin multa
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Finalizar sin agregar multa
                  </p>
                </button>
              </div>
            )}

            {/* Formulario multa */}
            {multaRespuesta === "si" && (
              <>
                <SectionDivider icon="gavel" label="Configurar multa" />

                {/* Tipo de multa */}
                <div>
                  <Label>Tipo de multa</Label>
                  <div className="grid grid-cols-3 gap-3 mt-2">
                    {/* Única */}
                    <button
                      type="button"
                      onClick={() => setMultaTipo("unica")}
                      className={`rounded-xl border-2 p-3 text-left transition-all ${
                        multaTipo === "unica"
                          ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20"
                          : "border-slate-200 dark:border-slate-700 hover:border-amber-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`material-symbols-outlined text-[18px] ${
                          multaTipo === "unica" ? "text-amber-600" : "text-slate-400"
                        }`}>
                          bolt
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Única
                        </span>
                        {multaTipo === "unica" && (
                          <span className="material-symbols-outlined text-[16px] text-amber-500 ml-auto">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Se cobra una sola vez sin importar los meses
                      </p>
                    </button>
                    {/* Fija */}
                    <button
                      type="button"
                      onClick={() => setMultaTipo("fija")}
                      className={`rounded-xl border-2 p-3 text-left transition-all ${
                        multaTipo === "fija"
                          ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20"
                          : "border-slate-200 dark:border-slate-700 hover:border-amber-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`material-symbols-outlined text-[18px] ${
                          multaTipo === "fija" ? "text-amber-600" : "text-slate-400"
                        }`}>
                          payments
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Fija
                        </span>
                        {multaTipo === "fija" && (
                          <span className="material-symbols-outlined text-[16px] text-amber-500 ml-auto">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Mismo monto por cada mes de retraso
                      </p>
                    </button>
                    {/* Incremental */}
                    <button
                      type="button"
                      onClick={() => setMultaTipo("incremental")}
                      className={`rounded-xl border-2 p-3 text-left transition-all ${
                        multaTipo === "incremental"
                          ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20"
                          : "border-slate-200 dark:border-slate-700 hover:border-amber-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`material-symbols-outlined text-[18px] ${
                          multaTipo === "incremental" ? "text-amber-600" : "text-slate-400"
                        }`}>
                          trending_up
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Incremental
                        </span>
                        {multaTipo === "incremental" && (
                          <span className="material-symbols-outlined text-[16px] text-amber-500 ml-auto">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Crece acumulativamente mes a mes
                      </p>
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {multaTipo === "unica"
                      ? "Total = monto base (sin importar cuántos meses pasen)."
                      : multaTipo === "fija"
                      ? "Total = monto base × meses de retraso."
                      : "Total = monto base × n×(n+1)/2 — crece más rápido con el tiempo."}
                  </p>
                </div>

                {/* Monto de la multa */}
                <div>
                  <Label htmlFor="multa-precio">
                    Monto de la multa (MXN)
                  </Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                      $
                    </span>
                    <Input
                      id="multa-precio"
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="0.00"
                      className="pl-7"
                      value={multaMonto}
                      onChange={(e) => setMultaMonto(e.target.value)}
                      disabled={multaPending}
                      autoFocus
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Se creará como:{" "}
                    <span className="font-mono text-amber-600 dark:text-amber-400">
                      MULTA-{conceptoCreado.clave}
                    </span>
                  </p>
                </div>

                <ModalFooter attached>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setMultaRespuesta(null)}
                    disabled={multaPending}
                  >
                    Atrás
                  </Button>
                  <Button
                    type="button"
                    className="bg-amber-600 hover:bg-amber-700"
                    onClick={handleMultaSubmit}
                    isLoading={multaPending}
                  >
                    <span className="material-symbols-outlined text-[16px] mr-1">
                      gavel
                    </span>
                    Crear multa
                  </Button>
                </ModalFooter>
              </>
            )}
          </div>
        </ModalPanel>
      </ModalBackdrop>
    );
  }

  // ── STEP: FORM ─────────────────────────────────────────────────────────────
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
                Al guardar, esta cooperación se asignará automáticamente a{" "}
                <strong>todos los contratos activos</strong>. Las cuotas se incluirán en los
                recibos de agua mensuales (si el precio es menor a $1,000). Para cooperaciones
                ≥ $1,000 podrás definir una multa por retraso en el siguiente paso.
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
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                $
              </span>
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
              {esCooperacion && (
                <span className="ml-1 text-amber-600 dark:text-amber-400 font-medium">
                  Si es ≥ $1,000, se te preguntará si deseas añadir una multa por retraso.
                </span>
              )}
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
              {esCooperacion ? (
                <>
                  Crear cooperación
                  <span className="material-symbols-outlined text-[14px] ml-1">arrow_forward</span>
                </>
              ) : (
                "Crear concepto"
              )}
            </Button>
          </ModalFooter>
        </form>
      </ModalPanel>
    </ModalBackdrop>
  );
}
