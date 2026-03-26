/**
 * GET /api/v1/socios/:contrato_id/cuenta
 *
 * Endpoint principal para el portal del socio.
 * Devuelve en UNA sola llamada:
 *   - Información del socio y su contrato
 *   - Recibos de agua pendientes (todos los periodos)
 *   - Cooperaciones pendientes o parciales
 *
 * Pensado para que el sistema externo muestre al usuario todo
 * lo que debe pagar en una sola pantalla.
 *
 * Response 200:
 * {
 *   contrato_id, numero_contrato, socio_nombre, socio_email, socio_telefono, direccion_suministro,
 *   resumen: { total_recibos_pendientes, total_coops_pendientes, monto_total_a_pagar },
 *   recibos_agua: [ { recibo_id, periodo, total, estado, fecha_vencimiento } ],
 *   cooperaciones: [ { cooperacion_socio_id, descripcion, monto_pendiente, es_pago_unico } ]
 * }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../../_lib/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ contrato_id: string }> }
) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { contrato_id } = await params;

  try {
    const supabase = createAdminClient();

    // 1. Contrato + ciudadano
    const { data: contrato, error: contratoErr } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, citizen_id, estado")
      .eq("id", contrato_id)
      .single();

    if (contratoErr || !contrato) return apiError("Contrato no encontrado.", 404);
    if (contrato.estado !== "activo") return apiError("El contrato no está activo.", 403);

    let socio_nombre   = "Sin titular";
    let socio_email:    string | null = null;
    let socio_telefono: string | null = null;

    if (contrato.citizen_id) {
      const { data: citizen } = await supabase
        .from("citizens")
        .select("nombre, apellidos, email, telefono")
        .eq("id", contrato.citizen_id)
        .single();
      if (citizen) {
        socio_nombre   = `${citizen.nombre} ${citizen.apellidos}`.trim();
        socio_email    = citizen.email    ?? null;
        socio_telefono = citizen.telefono ?? null;
      }
    }

    // 2. Recibos de agua pendientes (todos los periodos, más reciente primero)
    const { data: recibosRaw } = await supabase
      .from("recibos")
      .select("id, periodo, total, estado, fecha_emision, fecha_vencimiento, detalle_recibo(*)")
      .eq("contrato_id", contrato_id)
      .eq("tipo", "agua")
      .in("estado", ["pendiente", "vencido"])
      .order("periodo", { ascending: false });

    const recibos_agua = (recibosRaw ?? []).map((r: any) => ({
      recibo_id:        r.id,
      periodo:          r.periodo,
      periodo_label:    periodoLabel(r.periodo),
      total:            Number(r.total),
      estado:           r.estado,
      fecha_emision:    r.fecha_emision,
      fecha_vencimiento: r.fecha_vencimiento ?? null,
      lineas: (r.detalle_recibo ?? []).map((d: any) => ({
        descripcion: d.concepto_descripcion,
        cantidad:    Number(d.cantidad),
        precio_unit: Number(d.precio_unitario_aplicado),
        subtotal:    Number(d.subtotal),
      })),
    }));

    // 3. Cooperaciones pendientes o parciales
    const { data: coopsRaw } = await supabase
      .from("cooperacion_socios")
      .select(`
        id, concepto_id, monto_total, monto_pagado, cuota_mensual,
        fecha_inicio, fecha_fin, estado,
        conceptos_cargo!inner(clave, descripcion, precio)
      `)
      .eq("contrato_id", contrato_id)
      .in("estado", ["pendiente", "parcial", "vencido"])
      .order("fecha_fin");

    const cooperaciones = (coopsRaw ?? []).map((cs: any) => {
      const concepto  = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
      const esMayor   = Number(concepto?.precio ?? 0) >= 1000;
      return {
        cooperacion_socio_id: cs.id,
        concepto_id:          cs.concepto_id,
        concepto_clave:       concepto?.clave,
        descripcion:          concepto?.descripcion,
        es_pago_unico:        esMayor,
        monto_total:          Number(cs.monto_total),
        monto_pagado:         Number(cs.monto_pagado),
        monto_pendiente:      pendiente,
        // Para pago único: monto exacto; para cuota mensual: cuota o saldo restante
        monto_a_pagar:        esMayor
          ? pendiente
          : Math.round(Math.min(Number(cs.cuota_mensual), pendiente) * 100) / 100,
        cuota_mensual:        Number(cs.cuota_mensual),
        fecha_fin:            cs.fecha_fin,
        estado:               cs.estado,
      };
    });

    // 4. Resumen de totales
    const total_recibos = recibos_agua.reduce((acc, r) => acc + r.total, 0);
    const total_coops   = cooperaciones.reduce((acc, c) => acc + c.monto_a_pagar, 0);

    return apiOk({
      contrato_id,
      numero_contrato:      contrato.numero_contrato,
      socio_nombre,
      socio_email,
      socio_telefono,
      direccion_suministro: contrato.direccion_suministro ?? null,
      resumen: {
        recibos_agua_pendientes: recibos_agua.length,
        cooperaciones_pendientes: cooperaciones.length,
        monto_recibos:   Math.round(total_recibos * 100) / 100,
        monto_coops:     Math.round(total_coops   * 100) / 100,
        monto_total:     Math.round((total_recibos + total_coops) * 100) / 100,
      },
      recibos_agua,
      cooperaciones,
    });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}

function periodoLabel(periodo: string): string {
  return new Date(periodo + "T00:00:00")
    .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
    .toUpperCase();
}
