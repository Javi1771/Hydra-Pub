/**
 * GET /api/v1/socios/:contrato_id/cooperaciones
 *
 * Devuelve las cooperaciones asignadas a un socio.
 *
 * Query params:
 *   estado  (opcional) — pendiente | parcial | completado | vencido
 *
 * Response incluye multa_info cuando existe un concepto MULTA-{clave} asociado:
 *   multa_tipo          — 'unica' | 'fija' | 'incremental'
 *   multa_base          — precio base del concepto multa
 *   multa_meses_retraso — meses transcurridos desde fecha_fin
 *   multa_total         — monto calculado según tipo
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../../_lib/auth";
import { calcularMontoMulta } from "@/types/finance";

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

    // Buscar conceptos de multa asociados por convención MULTA-{clave}
    const claves = (data ?? []).map((cs: any) => `MULTA-${cs.conceptos_cargo?.clave}`);
    const { data: multas } = claves.length
      ? await supabase
          .from("conceptos_cargo")
          .select("clave, precio, tipo_multa")
          .in("clave", claves)
          .eq("tipo", "multa")
          .eq("activo", true)
      : { data: [] };

    const multaMap: Record<string, { precio: string; tipo_multa: string }> = {};
    for (const m of (multas ?? [])) {
      multaMap[(m as any).clave] = { precio: (m as any).precio, tipo_multa: (m as any).tipo_multa };
    }

    const hoy = new Date();

    const cooperaciones = (data ?? []).map((cs: any) => {
      const concepto  = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
      const multaKey  = `MULTA-${concepto?.clave}`;
      const multa     = multaMap[multaKey];

      let multa_info: Record<string, unknown> | null = null;
      if (multa && cs.fecha_fin) {
        const fechaFin     = new Date(cs.fecha_fin);
        const mesesRetraso = Math.max(0, Math.floor(
          (hoy.getFullYear() - fechaFin.getFullYear()) * 12 +
          (hoy.getMonth() - fechaFin.getMonth())
        ));
        const montoMulta = calcularMontoMulta(multa.tipo_multa, Number(multa.precio), mesesRetraso);
        multa_info = {
          tipo:           multa.tipo_multa,
          monto_base:     Number(multa.precio),
          meses_retraso:  mesesRetraso,
          monto_calculado: montoMulta,
        };
      }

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
        ...(multa_info ? { multa_info } : {}),
      };
    });

    return apiOk({ contrato_id, cooperaciones, total: cooperaciones.length });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
