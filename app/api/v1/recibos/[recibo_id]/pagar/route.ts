/**
 * POST /api/v1/recibos/:recibo_id/pagar
 *
 * Marca un recibo de agua como pagado y registra el método de pago.
 * También actualiza cooperacion_socios.monto_pagado si el recibo
 * contiene líneas de cooperación.
 *
 * Body (JSON):
 *   metodo_pago        — "efectivo" | "tarjeta" | "transferencia" | "externo"  (requerido)
 *   comprobante_url    — URL pública del comprobante de pago (opcional, ej. recibo Stripe o imagen)
 *   referencia_externa — ID del procesador de pagos (Stripe payment_intent, etc.) (opcional)
 *   datos_pago         — Payload completo del procesador (opcional, se guarda en comprobantes_pago)
 *   notas              — Notas adicionales (opcional)
 *
 * Response:
 *   { success: true, recibo_id, metodo_pago, comprobante_url?, comprobante_id? }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../../_lib/auth";

const METODOS_VALIDOS = ["efectivo", "tarjeta", "transferencia", "externo"];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ recibo_id: string }> }
) {
  const authError = await validateApiKey(request, "write");
  if (authError) return authError;

  const { recibo_id } = await params;
  if (!recibo_id) return apiError("recibo_id requerido.");

  let body: any;
  try { body = await request.json(); } catch { return apiError("Body JSON inválido."); }

  const { metodo_pago, comprobante_url, referencia_externa, datos_pago, notas } = body ?? {};

  if (!metodo_pago || !METODOS_VALIDOS.includes(metodo_pago)) {
    return apiError(`metodo_pago inválido. Valores: ${METODOS_VALIDOS.join(", ")}.`);
  }

  try {
    const supabase = createAdminClient();

    // Obtener el recibo (sin join anidado)
    const { data: recibo, error: fetchError } = await supabase
      .from("recibos")
      .select("id, contrato_id, estado, total, tipo")
      .eq("id", recibo_id)
      .single();

    if (fetchError || !recibo) return apiError("Recibo no encontrado.", 404);
    if (recibo.estado === "pagado")    return apiError("El recibo ya está pagado.");
    if (recibo.estado === "cancelado") return apiError("El recibo está cancelado.");

    // Obtener líneas de detalle en query independiente
    const { data: lineas } = await supabase
      .from("detalle_recibo")
      .select("concepto_id, tipo_concepto, subtotal, cargo_pendiente_id")
      .eq("recibo_id", recibo_id);

    const lineasData = lineas ?? [];

    const ahora = new Date().toISOString();

    // Marcar recibo como pagado
    const { error: updateError } = await supabase
      .from("recibos")
      .update({
        estado:      "pagado",
        pagado_en:   ahora,
        metodo_pago,
        ...(comprobante_url ? { comprobante_url } : {}),
      })
      .eq("id", recibo_id);

    if (updateError) return apiError(updateError.message, 500);

    // Actualizar monto_pagado en cooperacion_socios para líneas de cooperación
    for (const linea of lineasData.filter(
      (d) => d.tipo_concepto === "cooperacion" && d.concepto_id
    ) as { concepto_id: string; subtotal: string }[]) {
      const { data: cs } = await supabase
        .from("cooperacion_socios")
        .select("id, monto_total, monto_pagado")
        .eq("concepto_id", linea.concepto_id)
        .eq("contrato_id", recibo.contrato_id)
        .maybeSingle();

      if (!cs) continue;
      const nuevoPagado = Math.round((Number(cs.monto_pagado) + Number(linea.subtotal)) * 100) / 100;
      const nuevoEstado = nuevoPagado >= Number(cs.monto_total) ? "completado" : "parcial";
      await supabase
        .from("cooperacion_socios")
        .update({ monto_pagado: nuevoPagado, estado: nuevoEstado })
        .eq("id", cs.id);
    }

    // Marcar cargos_pendientes (multas por asamblea) como pagados
    // updated_at se actualiza automáticamente por el trigger set_updated_at_cargos
    const cargoIds = lineasData
      .map((d) => d.cargo_pendiente_id)
      .filter(Boolean) as string[];

    if (cargoIds.length > 0) {
      await supabase
        .from("cargos_pendientes")
        .update({ estado: "pagado" })
        .in("id", cargoIds);
    }

    // Guardar comprobante si se envió referencia o datos del procesador
    let comprobante_id: string | undefined;
    if (referencia_externa || datos_pago) {
      const { data: comp } = await supabase
        .from("comprobantes_pago")
        .insert({
          recibo_id,
          monto:               Number(recibo.total),
          metodo_pago,
          referencia_externa:  referencia_externa ?? null,
          datos_pago:          datos_pago ?? null,
          estado:              "confirmado",
          procesado_en:        ahora,
          notas:               notas ?? null,
        })
        .select("id")
        .single();
      comprobante_id = comp?.id;
    }

    return apiOk({ recibo_id, metodo_pago, comprobante_url: comprobante_url ?? null, comprobante_id });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
