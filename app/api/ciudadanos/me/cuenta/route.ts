/**
 * GET /api/ciudadanos/me/cuenta
 *
 * Pantalla principal del portal ciudadano.
 * Devuelve en UNA sola llamada: datos del contrato, recibos de agua
 * pendientes y cooperaciones por pagar.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Query params:
 *   contrato_id  — UUID del contrato (requerido si el ciudadano tiene >1 contrato)
 *
 * Seguridad: verifica que el contrato_id pertenezca al ciudadano autenticado.
 *
 * Response 200:
 *   {
 *     success: true,
 *     contrato_id, numero_contrato, direccion_suministro,
 *     socio_nombre, socio_email, socio_telefono,
 *     resumen: { recibos_agua_pendientes, cooperaciones_pendientes, monto_recibos, monto_coops, monto_total },
 *     recibos_agua: [ { recibo_id, periodo, periodo_label, total, estado, fecha_vencimiento, lineas } ],
 *     cooperaciones: [ { cooperacion_socio_id, descripcion, es_pago_unico, monto_pendiente, monto_a_pagar, ... } ]
 *   }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCitizenToken, resolveCitizen, ciudadanoError, ciudadanoOk } from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const contrato_id_param = request.nextUrl.searchParams.get("contrato_id");

  try {
    const supabase = createAdminClient();

    // 1. Resolver ciudadano autenticado
    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // 2. Contratos activos del ciudadano
    const { data: contratos } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro")
      .eq("citizen_id", citizen.id)
      .eq("estado", "activo");

    if (!contratos?.length) {
      return ciudadanoError("No tienes contratos de servicio activos.", 404);
    }

    // 3. Resolver qué contrato usar
    let contratoActual: { id: string; numero_contrato: string; direccion_suministro: string | null };

    if (contrato_id_param) {
      const match = contratos.find((c: any) => c.id === contrato_id_param);
      if (!match) return ciudadanoError("El contrato especificado no pertenece a tu cuenta.", 403);
      contratoActual = match as any;
    } else if (contratos.length === 1) {
      contratoActual = contratos[0] as any;
    } else {
      return ciudadanoError(
        `Tienes ${contratos.length} contratos activos. Especifica el parámetro contrato_id.`,
        400
      );
    }

    const contrato_id = contratoActual.id;

    // 4. Recibos de agua pendientes + cooperaciones en paralelo
    const [{ data: recibosRaw }, { data: coopsRaw }] = await Promise.all([
      supabase
        .from("recibos")
        .select("id, periodo, total, estado, fecha_emision, fecha_vencimiento, detalle_recibo(*)")
        .eq("contrato_id", contrato_id)
        .eq("tipo", "agua")
        .in("estado", ["pendiente", "vencido"])
        .order("periodo", { ascending: false }),
      supabase
        .from("cooperacion_socios")
        .select(`
          id, concepto_id, monto_total, monto_pagado, cuota_mensual,
          fecha_inicio, fecha_fin, estado,
          conceptos_cargo!inner(clave, descripcion, precio)
        `)
        .eq("contrato_id", contrato_id)
        .in("estado", ["pendiente", "parcial", "vencido"])
        .order("fecha_fin"),
    ]);

    const recibos_agua = (recibosRaw ?? []).map((r: any) => ({
      recibo_id:         r.id,
      periodo:           r.periodo,
      periodo_label:     periodoLabel(r.periodo),
      total:             Number(r.total),
      estado:            r.estado,
      fecha_emision:     r.fecha_emision,
      fecha_vencimiento: r.fecha_vencimiento ?? null,
      lineas: (r.detalle_recibo ?? []).map((d: any) => ({
        descripcion: d.concepto_descripcion,
        cantidad:    Number(d.cantidad),
        precio_unit: Number(d.precio_unitario_aplicado),
        subtotal:    Number(d.subtotal),
      })),
    }));

    const cooperaciones = (coopsRaw ?? []).map((cs: any) => {
      const concepto  = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
      const esMayor   = Number(concepto?.precio ?? 0) >= 1000;
      return {
        cooperacion_socio_id: cs.id,
        concepto_clave:       concepto?.clave,
        descripcion:          concepto?.descripcion,
        es_pago_unico:        esMayor,
        monto_total:          Number(cs.monto_total),
        monto_pagado:         Number(cs.monto_pagado),
        monto_pendiente:      pendiente,
        monto_a_pagar:        esMayor
          ? pendiente
          : Math.round(Math.min(Number(cs.cuota_mensual), pendiente) * 100) / 100,
        cuota_mensual:        Number(cs.cuota_mensual),
        fecha_fin:            cs.fecha_fin,
        estado:               cs.estado,
      };
    });

    const monto_recibos = recibos_agua.reduce((acc, r) => acc + r.total, 0);
    const monto_coops   = cooperaciones.reduce((acc, c) => acc + c.monto_a_pagar, 0);

    return ciudadanoOk({
      contrato_id,
      numero_contrato:      contratoActual.numero_contrato,
      direccion_suministro: contratoActual.direccion_suministro ?? null,
      socio_nombre:         `${citizen.nombre} ${citizen.apellidos}`.trim(),
      socio_email:          citizen.email    ?? null,
      socio_telefono:       citizen.telefono ?? null,
      resumen: {
        recibos_agua_pendientes:  recibos_agua.length,
        cooperaciones_pendientes: cooperaciones.length,
        monto_recibos:  Math.round(monto_recibos * 100) / 100,
        monto_coops:    Math.round(monto_coops   * 100) / 100,
        monto_total:    Math.round((monto_recibos + monto_coops) * 100) / 100,
      },
      recibos_agua,
      cooperaciones,
    });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}

function periodoLabel(periodo: string): string {
  return new Date(periodo + "T00:00:00")
    .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
    .toUpperCase();
}
