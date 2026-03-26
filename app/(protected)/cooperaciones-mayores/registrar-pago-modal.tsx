"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import {
  ModalBackdrop,
  ModalPanel,
  ModalAccentBar,
  ModalHeader,
  ModalFooter,
} from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import {
  registrarPagoCooperacion,
  obtenerHistorialPagos,
} from "./actions";
import { formatMXN, METODO_PAGO_LABELS } from "@/types/finance";
import type { MetodoPago } from "@/types/finance";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/client";
import type { CooperacionSocioDetalle, HistorialPago } from "./actions";
import { obtenerDatosTicketCooperacion } from "./actions";
import { generarTicketCooperacion } from "@/lib/pdf/generar-ticket-cooperacion";

// Solo efectivo y transferencia para el admin (tarjeta = sistema externo)
const METODOS_ADMIN: MetodoPago[] = ["efectivo", "transferencia"];

interface RegistrarPagoModalProps {
  socio: CooperacionSocioDetalle | null;
  concepto_descripcion: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function RegistrarPagoModal({
  socio,
  concepto_descripcion,
  onClose,
  onSuccess,
}: RegistrarPagoModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [isPending, startTransition]     = useTransition();
  const [error, setError]                = useState<string | null>(null);
  const [metodoPago, setMetodoPago]      = useState<MetodoPago | "">("");
  const [archivo, setArchivo]            = useState<File | null>(null);
  const [ultimoPago, setUltimoPago]      = useState<{
    recibo_id: string;
    es_completo: boolean;
  } | null>(null);
  const [printLoading, setPrintLoading]  = useState(false);
  // ID del pago del historial que está imprimiendo (para loading individual)
  const [reprintingId, setReprintingId]  = useState<string | null>(null);
  const [historial, setHistorial]        = useState<HistorialPago[]>([]);
  const [historialOpen, setHistorialOpen] = useState(false);

  // Cargar historial cuando se abre el modal
  useEffect(() => {
    if (socio?.id) {
      obtenerHistorialPagos(socio.id).then((data) => {
        setHistorial(data);
        // Abrir acordeón automáticamente si ya está completado (para reimprimir)
        if (socio.estado === "completado") setHistorialOpen(true);
      });
    }
  }, [socio?.id, socio?.estado]);

  if (!socio) return null;

  const pendiente =
    Math.round((Number(socio.monto_total) - Number(socio.monto_pagado)) * 100) / 100;
  const progreso  = Math.min(100, Math.round((Number(socio.monto_pagado) / Number(socio.monto_total)) * 100));

  function handleClose() {
    if (isPending) return;
    const wasPaid = !!ultimoPago;
    formRef.current?.reset();
    setError(null);
    setMetodoPago("");
    setArchivo(null);
    setUltimoPago(null);
    if (fileRef.current) fileRef.current.value = "";
    if (wasPaid) onSuccess();
    onClose();
  }

  async function handleImprimirTicket() {
    if (!ultimoPago || !socio) return;
    setPrintLoading(true);
    try {
      const datos = await obtenerDatosTicketCooperacion(socio.id, ultimoPago.recibo_id);
      if (datos) await generarTicketCooperacion(datos);
    } finally {
      setPrintLoading(false);
    }
  }

  async function handleReimprimir(pago: HistorialPago) {
    if (!pago.recibo_id || !socio) return;
    setReprintingId(pago.id);
    try {
      const datos = await obtenerDatosTicketCooperacion(socio.id, pago.recibo_id);
      if (datos) await generarTicketCooperacion(datos);
    } finally {
      setReprintingId(null);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!socio) return;
    setError(null);

    const formData = new FormData(e.currentTarget);
    const notas    = (formData.get("notas") as string)?.trim() || undefined;
    const monto    = Number(formData.get("monto") as string);

    if (!metodoPago) {
      setError("Selecciona el método de pago.");
      return;
    }
    if (!monto || monto <= 0) {
      setError("El monto debe ser mayor a cero.");
      return;
    }
    if (monto > pendiente + 0.01) {
      setError(`El monto no puede superar el saldo pendiente (${formatMXN(pendiente)}).`);
      return;
    }
    if (metodoPago === "transferencia" && !archivo) {
      setError("Adjunta el comprobante de transferencia.");
      return;
    }

    startTransition(async () => {
      try {
        let comprobante_url: string | undefined;

        if (metodoPago === "transferencia" && archivo) {
          const supabase = createClient();
          const ext  = archivo.name.split(".").pop() ?? "jpg";
          const path = `cooperaciones/${socio.id}/${Date.now()}.${ext}`;
          const { data: up, error: upErr } = await supabase.storage
            .from("comprobantes")
            .upload(path, archivo, { upsert: true });

          if (upErr) {
            const msg = upErr.message.includes("Bucket not found")
              ? "El bucket de almacenamiento 'comprobantes' no existe en Supabase. Ejecuta supabase/comprobantes-storage.sql."
              : `Error al subir el comprobante: ${upErr.message}`;
            throw new Error(msg);
          }

          comprobante_url = supabase.storage
            .from("comprobantes")
            .getPublicUrl(up.path).data.publicUrl;
        }

        const result = await registrarPagoCooperacion({
          cooperacion_socio_id: socio.id,
          monto,
          metodo_pago: metodoPago,
          notas,
          comprobante_url,
        });

        if (result.success && result.recibo_id) {
          notify.success(
            result.es_pago_completo
              ? "¡Cooperación completada! Pago registrado."
              : "Pago parcial registrado."
          );
          // Recargar historial
          const nuevoHistorial = await obtenerHistorialPagos(socio.id);
          setHistorial(nuevoHistorial);
          formRef.current?.reset();
          setMetodoPago("");
          setArchivo(null);
          setUltimoPago({
            recibo_id:   result.recibo_id,
            es_completo: result.es_pago_completo ?? false,
          });
        } else {
          setError(result.error ?? "Error al registrar el pago.");
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error inesperado.");
      }
    });
  }

  // ── Estados calculados ─────────────────────────────────────────────────────
  const yaCompletado  = socio.estado === "completado";
  const tieneHistorial = historial.length > 0;

  return (
    <ModalBackdrop>
      <ModalPanel size="md">
        <ModalAccentBar variant="primary" />
        <ModalHeader
          icon="payments"
          title="Registrar Pago"
          subtitle={concepto_descripcion}
          onClose={handleClose}
          disabled={isPending}
        />

        <div className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">

          {/* ── Banner: cooperación completada ── */}
          {yaCompletado && !ultimoPago && (
            <div className="rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 p-4 flex items-center gap-3">
              <span className="material-symbols-outlined text-[28px] text-green-600 dark:text-green-400">
                check_circle
              </span>
              <div>
                <p className="text-sm font-semibold text-green-800 dark:text-green-200">
                  Cooperación completada
                </p>
                <p className="text-xs text-green-600 dark:text-green-400 mt-0.5">
                  Esta cooperación ya fue liquidada en su totalidad.
                </p>
              </div>
            </div>
          )}

          {/* ── Banner: pago recién registrado ── */}
          {ultimoPago && (
            <div className={`rounded-xl border p-4 flex items-start gap-3 ${
              ultimoPago.es_completo
                ? "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800"
                : "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800"
            }`}>
              <span className={`material-symbols-outlined text-[26px] mt-0.5 ${
                ultimoPago.es_completo
                  ? "text-green-600 dark:text-green-400"
                  : "text-blue-600 dark:text-blue-400"
              }`}>
                {ultimoPago.es_completo ? "check_circle" : "payments"}
              </span>
              <div className="flex-1">
                <p className={`text-sm font-semibold ${
                  ultimoPago.es_completo
                    ? "text-green-800 dark:text-green-200"
                    : "text-blue-800 dark:text-blue-200"
                }`}>
                  {ultimoPago.es_completo
                    ? "¡Cooperación completada!"
                    : "Pago parcial registrado"}
                </p>
                <p className={`text-xs mt-0.5 ${
                  ultimoPago.es_completo
                    ? "text-green-600 dark:text-green-400"
                    : "text-blue-600 dark:text-blue-400"
                }`}>
                  {ultimoPago.es_completo
                    ? "Saldo liquidado en su totalidad."
                    : "Puedes imprimir el comprobante o registrar otro abono."}
                </p>
                <Button
                  type="button"
                  className={`mt-2 h-8 px-3 text-xs ${
                    ultimoPago.es_completo
                      ? "bg-green-600 hover:bg-green-700"
                      : "bg-blue-600 hover:bg-blue-700"
                  }`}
                  onClick={handleImprimirTicket}
                  isLoading={printLoading}
                >
                  <span className="material-symbols-outlined text-[14px] mr-1">print</span>
                  Imprimir comprobante
                </Button>
              </div>
            </div>
          )}

          {/* ── Tarjeta resumen del socio + progreso ── */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="px-4 py-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Socio</span>
                <span className="font-semibold text-slate-900 dark:text-white truncate ml-2 max-w-[160px]">
                  {socio.socio_nombre}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total cooperación</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {formatMXN(socio.monto_total)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pagado</span>
                <span className="font-mono text-green-600 dark:text-green-400 font-medium">
                  {formatMXN(socio.monto_pagado)}
                </span>
              </div>
              {!yaCompletado && !ultimoPago && (
                <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Saldo pendiente
                  </span>
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {formatMXN(pendiente)}
                  </span>
                </div>
              )}
            </div>

            {/* Barra de progreso */}
            <div className="px-4 pb-3">
              <div className="flex justify-between text-xs text-slate-500 mb-1">
                <span>Progreso</span>
                <span className="font-medium">{progreso}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all duration-500 ${
                    yaCompletado || ultimoPago?.es_completo
                      ? "bg-green-500"
                      : "bg-blue-500"
                  }`}
                  style={{ width: `${progreso}%` }}
                />
              </div>
            </div>
          </div>

          {/* ── Historial de pagos (acordeón) ── */}
          {tieneHistorial && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                onClick={() => setHistorialOpen((o) => !o)}
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-slate-500">
                    history
                  </span>
                  <span>Historial de pagos</span>
                  <span className="ml-1 inline-flex items-center justify-center h-5 w-5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-xs font-bold">
                    {historial.length}
                  </span>
                </div>
                <span className={`material-symbols-outlined text-[18px] text-slate-400 transition-transform duration-200 ${historialOpen ? "rotate-180" : ""}`}>
                  expand_more
                </span>
              </button>
              {historialOpen && (
                <div className="border-t border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700/50">
                  {historial.map((h, i) => (
                    <div key={h.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                      {/* Número */}
                      <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 text-xs font-medium shrink-0">
                        {i + 1}
                      </span>

                      {/* Fecha + método */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-slate-500">
                          {new Date(h.created_at).toLocaleDateString("es-MX", {
                            day: "2-digit", month: "short", year: "numeric",
                          })}
                        </p>
                        <p className="text-xs text-slate-400">
                          {METODO_PAGO_LABELS[h.metodo_pago] ?? h.metodo_pago}
                        </p>
                      </div>

                      {/* Monto */}
                      <span className="font-mono font-semibold text-green-600 dark:text-green-400 shrink-0">
                        {formatMXN(h.monto)}
                      </span>

                      {/* Reimprimir */}
                      {h.recibo_id && (
                        <button
                          type="button"
                          title="Reimprimir ticket"
                          disabled={reprintingId === h.id}
                          onClick={() => handleReimprimir(h)}
                          className="shrink-0 ml-1 p-1 rounded-md text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-wait"
                        >
                          {reprintingId === h.id ? (
                            <span className="material-symbols-outlined text-[16px] animate-spin">
                              progress_activity
                            </span>
                          ) : (
                            <span className="material-symbols-outlined text-[16px]">
                              print
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Formulario de pago (oculto si ya completado sin pago reciente) ── */}
          {!yaCompletado && (
            <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
              {error && <Alert variant="error">{error}</Alert>}

              <SectionDivider icon="payments" label="Registrar abono" />

              {/* Monto */}
              <div>
                <Label htmlFor="rp-monto">
                  Monto a registrar (MXN)
                </Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                    $
                  </span>
                  <Input
                    id="rp-monto"
                    name="monto"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={pendiente}
                    placeholder={pendiente.toFixed(2)}
                    className="pl-7"
                    disabled={isPending}
                    autoFocus={!ultimoPago}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Puedes pagar cualquier cantidad — saldo pendiente:{" "}
                  <strong>{formatMXN(pendiente)}</strong>
                </p>
              </div>

              {/* Método de pago */}
              <div>
                <Label htmlFor="rp-metodo">Método de pago</Label>
                <Select
                  id="rp-metodo"
                  value={metodoPago}
                  onChange={(e) => {
                    setMetodoPago(e.target.value as MetodoPago);
                    setArchivo(null);
                  }}
                  disabled={isPending}
                  className="mt-1"
                >
                  <option value="">Selecciona un método...</option>
                  {METODOS_ADMIN.map((m) => (
                    <option key={m} value={m}>
                      {METODO_PAGO_LABELS[m]}
                    </option>
                  ))}
                </Select>
                <p className="mt-1 text-xs text-slate-400">
                  Los pagos con tarjeta se registran automáticamente desde el sistema externo.
                </p>
              </div>

              {/* Comprobante — solo para transferencia */}
              {metodoPago === "transferencia" && (
                <div>
                  <Label htmlFor="rp-comprobante">
                    Comprobante de transferencia{" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <div
                    className="mt-1 border-2 border-dashed border-slate-200 dark:border-white/10 rounded-lg p-4 text-center cursor-pointer hover:border-cyan-400 dark:hover:border-cyan-500 transition-colors"
                    onClick={() => fileRef.current?.click()}
                  >
                    {archivo ? (
                      <div className="flex items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                        <span className="material-symbols-outlined text-[20px] text-green-500">
                          check_circle
                        </span>
                        <span className="truncate max-w-[220px]">{archivo.name}</span>
                        <button
                          type="button"
                          className="ml-2 text-slate-400 hover:text-red-500"
                          onClick={(e) => {
                            e.stopPropagation();
                            setArchivo(null);
                            if (fileRef.current) fileRef.current.value = "";
                          }}
                        >
                          <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-3xl text-slate-300 dark:text-slate-600">
                          upload_file
                        </span>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          Haz clic para adjuntar el comprobante
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          PNG, JPG o PDF — máx. 5 MB
                        </p>
                      </>
                    )}
                  </div>
                  <input
                    ref={fileRef}
                    id="rp-comprobante"
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
                  />
                </div>
              )}

              {/* Notas */}
              <div>
                <Label htmlFor="rp-notas">Referencia / Notas (opcional)</Label>
                <Textarea
                  id="rp-notas"
                  name="notas"
                  placeholder="Folio de transferencia, referencia bancaria, etc."
                  rows={2}
                  className="mt-1"
                  disabled={isPending}
                />
              </div>

              <ModalFooter attached>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  disabled={isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" isLoading={isPending}>
                  <span className="material-symbols-outlined text-[16px] mr-1">
                    check_circle
                  </span>
                  Registrar abono
                </Button>
              </ModalFooter>
            </form>
          )}

          {/* Footer cuando ya está completado */}
          {yaCompletado && !ultimoPago && (
            <ModalFooter attached>
              <Button type="button" onClick={handleClose}>
                Cerrar
              </Button>
            </ModalFooter>
          )}
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
