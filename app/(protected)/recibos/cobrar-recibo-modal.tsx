"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Select } from "@/components/ui/select";
import { ModalBackdrop, ModalPanel, ModalAccentBar, ModalHeader, ModalFooter } from "@/components/ui/modal";
import { marcarReciboPagado, obtenerDatosTicket } from "./actions";
import { formatMXN, METODO_PAGO_LABELS } from "@/types/finance";
import type { MetodoPago } from "@/types/finance";
import { notify } from "@/lib/notify";
import { createClient } from "@/lib/supabase/client";
import type { ReciboConSocio } from "./actions";
import { generarTicketPago } from "@/lib/pdf/generar-ticket-pago";

// Solo efectivo y transferencia para el admin (tarjeta = sistema externo)
const METODOS_ADMIN: MetodoPago[] = ["efectivo", "transferencia"];

interface CobrarReciboModalProps {
  recibo: ReciboConSocio | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function CobrarReciboModal({
  recibo,
  onClose,
  onSuccess,
}: CobrarReciboModalProps) {
  const [isPending, startTransition]        = useTransition();
  const [error, setError]                   = useState<string | null>(null);
  const [metodoPago, setMetodoPago]         = useState<MetodoPago | "">("");
  const [archivo, setArchivo]               = useState<File | null>(null);
  const [notas, setNotas]                   = useState("");
  const [reciboIdPagado, setReciboIdPagado] = useState<string | null>(null);
  const [printLoading, setPrintLoading]     = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!recibo) return null;

  function handleClose() {
    if (isPending) return;
    setError(null);
    setMetodoPago("");
    setArchivo(null);
    setNotas("");
    setReciboIdPagado(null);
    if (fileRef.current) fileRef.current.value = "";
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

  function handleConfirm() {
    if (!metodoPago) {
      setError("Selecciona el método de pago.");
      return;
    }
    if (metodoPago === "transferencia" && !archivo) {
      setError("Adjunta el comprobante de transferencia.");
      return;
    }
    setError(null);

    const currentRecibo = recibo!;
    startTransition(async () => {
      try {
        let comprobante_url: string | undefined;

        // Subir comprobante si es transferencia
        if (metodoPago === "transferencia" && archivo) {
          const supabase = createClient();
          const ext = archivo.name.split(".").pop() ?? "jpg";
          const path = `recibos/${currentRecibo.id}/comprobante.${ext}`;
          const { data: up, error: upErr } = await supabase.storage
            .from("comprobantes")
            .upload(path, archivo, { upsert: true });

          if (upErr) throw new Error("Error al subir el comprobante: " + upErr.message);

          comprobante_url = supabase.storage
            .from("comprobantes")
            .getPublicUrl(up.path).data.publicUrl;
        }

        const result = await marcarReciboPagado(
          currentRecibo.id,
          metodoPago,
          comprobante_url,
          notas.trim() || undefined,
        );
        if (result.success) {
          notify.success("Recibo cobrado correctamente");
          setMetodoPago("");
          setArchivo(null);
          setNotas("");
          setReciboIdPagado(currentRecibo.id);
          onSuccess();
        } else {
          setError(result.error ?? "Error al marcar como pagado.");
        }
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : "Error inesperado.");
      }
    });
  }

  return (
    <ModalBackdrop>
      <ModalPanel size="md">
        <ModalAccentBar variant="primary" />
        <ModalHeader
          icon="payments"
          title="Cobrar recibo"
          subtitle={`${recibo.socio_nombre} — ${new Date(recibo.periodo + "T00:00:00").toLocaleDateString("es-MX", { month: "long", year: "numeric" })}`}
          onClose={handleClose}
          disabled={isPending}
        />

        <div className="px-6 py-5 space-y-5">
          {/* Resumen */}
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Socio</span>
              <span className="font-medium text-slate-900 dark:text-white">{recibo.socio_nombre}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Dirección</span>
              <span className="text-slate-600 dark:text-slate-300 text-right max-w-[200px] truncate">
                {recibo.direccion_suministro || "—"}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-2">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Total a cobrar</span>
              <span className="font-mono font-bold text-lg text-slate-900 dark:text-white">
                {formatMXN(recibo.total)}
              </span>
            </div>
          </div>

          {error && <Alert variant="error">{error}</Alert>}

          {/* Método de pago */}
          <div>
            <Label htmlFor="cr-metodo">Método de pago</Label>
            <Select
              id="cr-metodo"
              value={metodoPago}
              onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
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

          {/* Notas opcionales del cobro */}
          <div>
            <Label htmlFor="cr-notas">
              Notas del cobro <span className="text-slate-400 font-normal">(opcional)</span>
            </Label>
            <textarea
              id="cr-notas"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              disabled={isPending || !!reciboIdPagado}
              placeholder="Ej. Pago recibido en efectivo por el socio en la oficina."
              rows={2}
              className="mt-1 w-full rounded-lg border border-slate-200 dark:border-white/[0.08]
                bg-white dark:bg-white/[0.03] px-3 py-2 text-sm
                text-slate-900 dark:text-white resize-none
                focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40
                placeholder:text-slate-400 dark:placeholder:text-slate-500
                disabled:opacity-60"
            />
            <p className="mt-1 text-xs text-slate-400">
              Si se escribe una nota, aparecerá en el ticket de pago.
            </p>
          </div>

          {/* Comprobante — solo para transferencia */}
          {metodoPago === "transferencia" && (
            <div>
              <Label htmlFor="cr-comprobante">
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
                id="cr-comprobante"
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
              />
            </div>
          )}

          <ModalFooter attached>
            <Button type="button" variant="outline" onClick={handleClose} disabled={isPending}>
              {reciboIdPagado ? "Cerrar" : "Cancelar"}
            </Button>
            {reciboIdPagado ? (
              <Button onClick={handleImprimirTicket} isLoading={printLoading}>
                <span className="material-symbols-outlined text-[16px] mr-1">print</span>
                Imprimir ticket
              </Button>
            ) : (
              <Button onClick={handleConfirm} isLoading={isPending}>
                <span className="material-symbols-outlined text-[16px] mr-1">check_circle</span>
                Confirmar cobro
              </Button>
            )}
          </ModalFooter>
        </div>
      </ModalPanel>
    </ModalBackdrop>
  );
}
