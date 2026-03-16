/**
 * GET /api/v1/socios/:contrato_id/cooperaciones
 *
 * Devuelve las cooperaciones asignadas a un socio.
 *
 * Query params:
 *   estado  (opcional) — pendiente | parcial | completado | vencido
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
  const { searchParams } = request.nextUrl;
  const estado = searchParams.get("estado");

  try {
    const supabase = createAdminClient();

    let query = supabase
      .from("cooperacion_socios")
      .select(`
        id, concepto_id,
        monto_total, monto_pagado, cuota_mensual,
        fecha_inicio, fecha_fin, estado,
        conceptos_cargo!inner ( clave, descripcion, precio )
      `)
      .eq("contrato_id", contrato_id)
      .order("fecha_fin");

    if (estado) query = query.eq("estado", estado);

    const { data, error } = await query;
    if (error) return apiError(error.message, 500);

    const cooperaciones = (data ?? []).map((cs: any) => {
      const concepto  = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
      return {
        cooperacion_socio_id: cs.id,
        concepto_id:          cs.concepto_id,
        concepto_clave:       concepto?.clave,
        concepto_descripcion: concepto?.descripcion,
        es_pago_unico:        Number(concepto?.precio ?? 0) >= 1000,
        monto_total:          Number(cs.monto_total),
        monto_pagado:         Number(cs.monto_pagado),
        monto_pendiente:      pendiente,
        cuota_mensual:        Number(cs.cuota_mensual),
        fecha_inicio:         cs.fecha_inicio,
        fecha_fin:            cs.fecha_fin,
        estado:               cs.estado,
      };
    });

    return apiOk({ contrato_id, cooperaciones, total: cooperaciones.length });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
