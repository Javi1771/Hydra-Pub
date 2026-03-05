/**
 * GET /api/v1/cooperaciones/pendientes
 *
 * Devuelve todas las cooperaciones (cooperacion_socios) con estado
 * pendiente o parcial, enriquecidas con datos del socio.
 *
 * Query params:
 *   concepto_id (opcional) — filtrar por un concepto específico
 *   since       (opcional) — ISO date: solo cooperaciones creadas desde esa fecha
 *   limit       (opcional) — Default: 200
 *   offset      (opcional) — Default: 0
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { searchParams } = request.nextUrl;
  const limit       = Math.min(Number(searchParams.get("limit")  ?? 200), 500);
  const offset      = Number(searchParams.get("offset") ?? 0);
  const concepto_id = searchParams.get("concepto_id");
  const since       = searchParams.get("since");   // ISO date, e.g. "2026-03-01"

  try {
    const supabase = createAdminClient();

    let query = supabase
      .from("cooperacion_socios")
      .select(`
        id, concepto_id, contrato_id,
        monto_total, monto_facturado, monto_pagado, cuota_mensual,
        fecha_inicio, fecha_fin, estado,
        conceptos_cargo!inner ( clave, descripcion, precio )
      `)
      .in("estado", ["pendiente", "parcial"])
      .order("fecha_fin")
      .range(offset, offset + limit - 1);

    if (concepto_id) query = query.eq("concepto_id", concepto_id);
    if (since)       query = query.gte("created_at", since);

    const { data: coopsData, error } = await query;
    if (error) return apiError(error.message, 500);
    if (!coopsData?.length) return apiOk({ cooperaciones: [], total: 0 });

    const contratoIds = [...new Set(coopsData.map((c: any) => c.contrato_id))];

    const { data: contratos } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, citizen_id")
      .in("id", contratoIds);

    const citizenIds = [...new Set((contratos ?? []).map((c: any) => c.citizen_id).filter(Boolean))];

    const { data: citizens } = await supabase
      .from("citizens")
      .select("id, nombre, apellidos, telefono, email")
      .in("id", citizenIds);

    const citizenMap: Record<string, any> = {};
    (citizens ?? []).forEach((c: any) => { citizenMap[c.id] = c; });

    const contratoMap: Record<string, any> = {};
    (contratos ?? []).forEach((c: any) => { contratoMap[c.id] = c; });

    const cooperaciones = coopsData.map((cs: any) => {
      const contrato = contratoMap[cs.contrato_id];
      const citizen  = contrato ? citizenMap[contrato.citizen_id] : null;
      const concepto = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;

      return {
        cooperacion_socio_id: cs.id,
        concepto_id:          cs.concepto_id,
        concepto_clave:       concepto?.clave,
        concepto_descripcion: concepto?.descripcion,
        es_pago_unico:        Number(concepto?.precio ?? 0) >= 1000,
        contrato_id:          cs.contrato_id,
        numero_contrato:      contrato?.numero_contrato ?? null,
        socio_nombre:         citizen ? `${citizen.nombre} ${citizen.apellidos}`.trim() : "Sin titular",
        socio_telefono:       citizen?.telefono ?? null,
        socio_email:          citizen?.email    ?? null,
        monto_total:          Number(cs.monto_total),
        monto_pagado:         Number(cs.monto_pagado),
        monto_pendiente:      pendiente,
        cuota_mensual:        Number(cs.cuota_mensual),
        fecha_fin:            cs.fecha_fin,
        estado:               cs.estado,
      };
    });

    return apiOk({ cooperaciones, total: cooperaciones.length });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
