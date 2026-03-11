/**
 * POST /api/ciudadanos/me/cooperaciones/:cooperacion_socio_id/pagar
 *
 * El ciudadano paga una de sus cooperaciones grandes (>= $1,000).
 * Verifica ownership antes de procesar.
 * Crea un recibo de tipo "cooperacion" marcado como pagado y actualiza los saldos.
 *
 * Body JSON:
 *   metodo_pago        — "tarjeta" | "transferencia" | "externo"  (requerido)
 *   monto              — Monto a pagar (requerido). Debe ser exactamente el saldo pendiente.
 *   referencia_externa — ID del procesador de pagos (requerido para externo)
 *   comprobante_url    — URL pública del comprobante (opcional)
 *   datos_pago         — Payload completo del procesador (opcional)
 *   notas              — Notas adicionales (opcional)
 *
 * Response 200:
 *   { success: true, recibo_id, comprobante_url?, comprobante_id? }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateCitizenToken,
  resolveCitizen,
  ciudadanoError,
  ciudadanoOk,
} from "../../../../_lib/auth";

const METODOS_VALIDOS = ["tarjeta", "transferencia", "externo"];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ cooperacion_socio_id: string }> }
) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { cooperacion_socio_id } = await params;
  if (!cooperacion_socio_id) return ciudadanoError("cooperacion_socio_id requerido.", 400);

  let body: any;
  try { body = await request.json(); } catch { return ciudadanoError("Body JSON inválido.", 400); }

  const { metodo_pago, monto: montoRaw, comprobante_url, referencia_externa, datos_pago, notas } = body ?? {};

  if (!metodo_pago || !METODOS_VALIDOS.includes(metodo_pago)) {
    return ciudadanoError(`metodo_pago inválido. Valores permitidos: ${METODOS_VALIDOS.join(", ")}.`, 400);
  }
  const monto = Number(montoRaw);
  if (!monto || monto <= 0) return ciudadanoError("monto debe ser mayor a cero.", 400);

  try {
    const supabase = createAdminClient();

    // 1. Resolver ciudadano
    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // 2. Obtener cooperación con concepto
    const { data: cs, error: fetchError } = await supabase
      .from("cooperacion_socios")
      .select("*, conceptos_cargo!inner(clave, descripcion, tipo, precio)")
      .eq("id", cooperacion_socio_id)
      .single();

    if (fetchError || !cs) return ciudadanoError("Cooperación no encontrada.", 404);

    // 3. Verificar ownership: el contrato debe pertenecer al ciudadano
    const { data: contrato } = await supabase
      .from("contratos")
      .select("id, citizen_id")
      .eq("id", cs.contrato_id)
      .single();

    if (!contrato || contrato.citizen_id !== citizen.id) {
      return ciudadanoError("No tienes permiso para pagar esta cooperación.", 403);
    }

    if (cs.estado === "completado") return ciudadanoError("Esta cooperación ya está completada.", 409);

    const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;

    // Las cooperaciones grandes (>= $1,000) requieren pago completo en una sola exhibición
    if (Math.abs(monto - pendiente) > 0.01) {
      return ciudadanoError(
        `Esta cooperación requiere pago en una sola exhibición. Monto requerido: $${pendiente.toFixed(2)}.`,
        400
      );
    }

    const concepto = cs.conceptos_cargo as any;
    const ahora    = new Date().toISOString();
    const periodo  = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString().slice(0, 10);

    // 4. Crear recibo de cooperación (ya pagado)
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

    if (reciboError || !recibo) return ciudadanoError(reciboError?.message ?? "Error al crear recibo.", 500);

    // 5. Detalle del recibo (precio congelado — HYD-19)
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

    // 6. Actualizar saldos en cooperacion_socios
    const nuevoPagado    = Math.round((Number(cs.monto_pagado)    + monto) * 100) / 100;
    const nuevoFacturado = Math.round((Number(cs.monto_facturado ?? 0) + monto) * 100) / 100;
    const nuevoEstado    = nuevoPagado >= Number(cs.monto_total) ? "completado" : "parcial";

    await supabase
      .from("cooperacion_socios")
      .update({ monto_pagado: nuevoPagado, monto_facturado: nuevoFacturado, estado: nuevoEstado })
      .eq("id", cooperacion_socio_id);

    // 7. Guardar comprobante si se envió referencia del procesador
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

    return ciudadanoOk({
      recibo_id:       recibo.id,
      comprobante_url: comprobante_url ?? null,
      comprobante_id:  comprobante_id  ?? null,
    });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}
