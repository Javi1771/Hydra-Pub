"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { SectionDivider } from "@/components/ui/section-divider";
import { registrarPagoCooperacion } from "./actions";
import { formatMXN, METODO_PAGO_LABELS } from "@/types/finance";
import type { MetodoPago } from "@/types/finance";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/client";
import type { CooperacionSocioDetalle } from "./actions";
import { obtenerDatosTicket } from "@/app/(protected)/recibos/actions";
import { generarTicketPago } from "@/lib/pdf/generar-ticket-pago";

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
  const formRef  = useRef<HTMLFormElement>(null);
  const fileRef  = useRef<HTMLInputElement>(null);
  const [isPending, startTransition]       = useTransition();
  const [error, setError]                  = useState<string | null>(null);
  const [metodoPago, setMetodoPago]        = useState<MetodoPago | "">("");
  const [archivo, setArchivo]              = useState<File | null>(null);
  const [reciboIdPagado, setReciboIdPagado] = useState<string | null>(null);
  const [printLoading, setPrintLoading]    = useState(false);

  if (!socio) return null;

  const pendiente =
    Math.round((Number(socio.monto_total) - Number(socio.monto_pagado)) * 100) / 100;
  // Cooperaciones ≥ $1,000 se pagan en una sola exhibición
  const esPagoUnico = Number(socio.monto_total) >= 1000;

  function handleClose() {
    if (isPending) return;
    const wasPaid = !!reciboIdPagado;
    formRef.current?.reset();
    setError(null);
    setMetodoPago("");
    setArchivo(null);
    setReciboIdPagado(null);
    if (fileRef.current) fileRef.current.value = "";
    if (wasPaid) onSuccess();
    onClose();
  }

  async function handleImprimirTicket() {
    if (!reciboIdPagado) return;
    setPrintLoading(true);
    try {
      const datos = await obtenerDatosTicket(reciboIdPagado);
      if (datos) await generarTicketPago(datos);
    } finally {
      setPrintLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!socio) return;
    setError(null);

    const formData = new FormData(e.currentTarget);
    const notas = (formData.get("notas") as string)?.trim() || undefined;
    const monto = esPagoUnico ? pendiente : Number(formData.get("monto") as string);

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

        // Subir comprobante si es transferencia
        if (metodoPago === "transferencia" && archivo) {
          const supabase = createClient();
          const ext  = archivo.name.split(".").pop() ?? "jpg";
          const path = `cooperaciones/${socio.id}/${Date.now()}.${ext}`;
          const { data: up, error: upErr } = await supabase.storage
            .from("comprobantes")
            .upload(path, archivo, { upsert: true });

          if (upErr) throw new Error("Error al subir el comprobante: " + upErr.message);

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

        if (result.success) {
          notify.success("Pago registrado correctamente");
          formRef.current?.reset();
          setMetodoPago("");
          setArchivo(null);
          if (result.recibo_id) {
            setReciboIdPagado(result.recibo_id);
          } else {
            onSuccess();
            onClose();
          }
        } else {
          setError(result.error ?? "Error al registrar el pago.");
        }
      } catch (err: any) {
        setError(err?.message ?? "Error inesperado.");
      }
    });
  }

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

        <form ref={formRef} onSubmit={handleSubmit} className="px-4 sm:px-6 py-4 sm:py-5 space-y-5">

          {/* Aviso exhibición única */}
          {esPagoUnico && (
            <Alert variant="warning">
              Esta cooperación es de <strong>pago único</strong> — no se admiten pagos parciales.
              El monto total ({formatMXN(pendiente)}) se liquidará de una sola vez.
            </Alert>
          )}

          {/* Resumen del socio */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Socio</span>
              <span className="font-medium text-slate-900 dark:text-white">{socio.socio_nombre}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Total cooperación</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{formatMXN(socio.monto_total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Ya pagado</span>
              <span className="font-mono text-green-600 dark:text-green-400">{formatMXN(socio.monto_pagado)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {esPagoUnico ? "Monto a pagar" : "Saldo pendiente"}
              </span>
              <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{formatMXN(pendiente)}</span>
            </div>
          </div>

          {error && <Alert variant="error">{error}</Alert>}

          <SectionDivider icon="payments" label="Datos del pago" />

          {/* Método de pago */}
          <div>
            <Label htmlFor="rp-metodo">Método de pago</Label>
            <Select
              id="rp-metodo"
              value={metodoPago}
              onChange={(e) => { setMetodoPago(e.target.value as MetodoPago); setArchivo(null); }}
              disabled={isPending}
              className="mt-1"
            >
              <option value="">Selecciona un método...</option>
              {METODOS_ADMIN.map((m) => (
                <option key={m} value={m}>{METODO_PAGO_LABELS[m]}</option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-slate-400">
              Los pagos con tarjeta se registran automáticamente desde el sistema externo.
            </p>
          </div>

          {/* Monto — fijo si es pago único, editable si no */}
          {esPagoUnico ? (
            <div className="rounded-lg bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 p-3 flex justify-between items-center">
              <span className="text-sm text-teal-700 dark:text-teal-300 font-medium">Monto fijo</span>
              <span className="font-mono font-bold text-teal-700 dark:text-teal-300 text-lg">{formatMXN(pendiente)}</span>
            </div>
          ) : (
            <div>
              <Label htmlFor="rp-monto">Monto a registrar (MXN)</Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">$</span>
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
                  autoFocus
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Máximo: {formatMXN(pendiente)}. Puedes registrar pagos parciales.
              </p>
            </div>
          )}

          {/* Comprobante — solo para transferencia */}
          {metodoPago === "transferencia" && (
            <div>
              <Label htmlFor="rp-comprobante">
                Comprobante de transferencia <span className="text-red-500">*</span>
              </Label>
              <div
                className="mt-1 border-2 border-dashed border-slate-200 dark:border-white/10 rounded-lg p-4 text-center cursor-pointer hover:border-cyan-400 dark:hover:border-cyan-500 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                {archivo ? (
                  <div className="flex items-center justify-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <span className="material-symbols-outlined text-[20px] text-green-500">check_circle</span>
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
                    <p className="text-xs text-slate-400 mt-0.5">PNG, JPG o PDF — máx. 5 MB</p>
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
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              {reciboIdPagado ? "Cerrar" : "Cancelar"}
            </Button>
            {reciboIdPagado ? (
              <Button type="button" onClick={handleImprimirTicket} isLoading={printLoading}>
                <span className="material-symbols-outlined text-[16px] mr-1">print</span>
                Imprimir ticket
              </Button>
            ) : (
              <Button type="submit" isLoading={isPending}>
                <span className="material-symbols-outlined text-[16px] mr-1">check_circle</span>
                Registrar pago
              </Button>
            )}
          </ModalFooter>
        </form>
      </ModalPanel>
    </ModalBackdrop>
  );
}
