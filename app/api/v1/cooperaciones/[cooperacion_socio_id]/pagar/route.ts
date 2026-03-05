/**
 * POST /api/v1/cooperaciones/:cooperacion_socio_id/pagar
 *
 * Registra el pago de una cooperación.
 * — Cooperaciones con monto_total >= $1,000: pago en una sola exhibición.
 *   El campo `monto` debe ser exactamente el saldo pendiente.
 * — Cooperaciones con monto_total < $1,000: pago parcial permitido.
 *
 * Body (JSON):
 *   metodo_pago        — "efectivo" | "tarjeta" | "transferencia" | "externo"  (requerido)
 *   monto              — Monto a pagar (requerido). Para coops >= $1,000 debe = pendiente.
 *   comprobante_url    — URL pública del comprobante de pago (opcional)
 *   referencia_externa — ID del procesador (opcional)
 *   datos_pago         — Payload del procesador (opcional)
 *   notas              — Notas (opcional)
 *
 * Response:
 *   { success: true, recibo_id, comprobante_url?, comprobante_id? }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../../_lib/auth";

const METODOS_VALIDOS = ["efectivo", "tarjeta", "transferencia", "externo"];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ cooperacion_socio_id: string }> }
) {
  const authError = await validateApiKey(request, "write");
  if (authError) return authError;

  const { cooperacion_socio_id } = await params;
  if (!cooperacion_socio_id) return apiError("cooperacion_socio_id requerido.");

  let body: any;
  try { body = await request.json(); } catch { return apiError("Body JSON inválido."); }

  const { metodo_pago, monto: montoRaw, comprobante_url, referencia_externa, datos_pago, notas } = body ?? {};

  if (!metodo_pago || !METODOS_VALIDOS.includes(metodo_pago)) {
    return apiError(`metodo_pago inválido. Valores: ${METODOS_VALIDOS.join(", ")}.`);
  }
  const monto = Number(montoRaw);
  if (!monto || monto <= 0) return apiError("monto debe ser mayor a cero.");

  try {
    const supabase = createAdminClient();

    const { data: cs, error: fetchError } = await supabase
      .from("cooperacion_socios")
      .select("*, conceptos_cargo!inner(clave, descripcion, tipo, precio)")
      .eq("id", cooperacion_socio_id)
      .single();

    if (fetchError || !cs) return apiError("Cooperación no encontrada.", 404);
    if (cs.estado === "completado") return apiError("Esta cooperación ya está completada.");

    const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
    const esMayor   = Number(cs.monto_total) >= 1000;

    // Validar pago único para cooperaciones >= $1,000
    if (esMayor && Math.abs(monto - pendiente) > 0.01) {
      return apiError(
        `Esta cooperación requiere pago en una sola exhibición. Monto requerido: ${pendiente.toFixed(2)}.`
      );
    }
    if (monto > pendiente + 0.01) {
      return apiError(`El monto supera el saldo pendiente (${pendiente.toFixed(2)}).`);
    }

    const concepto = cs.conceptos_cargo as any;
    const ahora    = new Date().toISOString();
    const periodo  = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString().slice(0, 10);

    // Crear recibo de cooperación
    const { data: recibo, error: reciboError } = await supabase
      .from("recibos")
      .insert({
        contrato_id: cs.contrato_id,
        periodo,
        tipo:        "cooperacion",
        total:       monto,
        estado:      "pagado",
        pagado_en:   ahora,
        metodo_pago,
        notas:       notas ?? null,
        ...(comprobante_url ? { comprobante_url } : {}),
      })
      .select("id")
      .single();

    if (reciboError || !recibo) return apiError(reciboError?.message ?? "Error al crear recibo.", 500);

    // Detalle del recibo (campos congelados — HYD-19)
    await supabase.from("detalle_recibo").insert({
      recibo_id:                recibo.id,
      concepto_id:              cs.concepto_id,
      concepto_clave:           concepto.clave,
      concepto_descripcion:     concepto.descripcion,
      tipo_concepto:            concepto.tipo,
      precio_unitario_aplicado: monto,
      cantidad:                 1,
      subtotal:                 monto,
    });

    // Actualizar saldos en cooperacion_socios
    const nuevoPagado    = Math.round((Number(cs.monto_pagado)    + monto) * 100) / 100;
    const nuevoFacturado = Math.round((Number(cs.monto_facturado) + monto) * 100) / 100;
    const nuevoEstado    = nuevoPagado >= Number(cs.monto_total) ? "completado" : "parcial";

    await supabase
      .from("cooperacion_socios")
      .update({ monto_pagado: nuevoPagado, monto_facturado: nuevoFacturado, estado: nuevoEstado })
      .eq("id", cooperacion_socio_id);

    // Guardar comprobante
    let comprobante_id: string | undefined;
    if (referencia_externa || datos_pago) {
      const { data: comp } = await supabase
        .from("comprobantes_pago")
        .insert({
          recibo_id:            recibo.id,
          cooperacion_socio_id,
          monto,
          metodo_pago,
          referencia_externa:   referencia_externa ?? null,
          datos_pago:           datos_pago         ?? null,
          estado:               "confirmado",
          procesado_en:         ahora,
          notas:                notas ?? null,
        })
        .select("id")
        .single();
      comprobante_id = comp?.id;
    }

    return apiOk({ recibo_id: recibo.id, comprobante_url: comprobante_url ?? null, comprobante_id });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
