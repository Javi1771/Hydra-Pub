/**
 * GET /api/ciudadanos/me/cooperaciones
 *
 * Cooperaciones del ciudadano autenticado para un contrato.
 * Devuelve solo cooperaciones de monto >= $1,000 (las pequeñas van
 * incluidas en los recibos de agua).
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Query params:
 *   contrato_id — UUID del contrato (requerido si tiene >1 contrato activo)
 *   estado      — pendiente | parcial | completado | vencido (opcional, default: pendiente+parcial)
 *
 * Response 200:
 *   {
 *     success: true,
 *     contrato_id,
 *     total: number,
 *     cooperaciones: [{
 *       cooperacion_socio_id, concepto_clave, descripcion,
 *       monto_total, monto_pagado, monto_pendiente,
 *       fecha_inicio, fecha_fin, estado
 *     }]
 *   }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateCitizenToken,
  resolveCitizen,
  ciudadanoError,
  ciudadanoOk,
} from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { searchParams } = request.nextUrl;
  const contrato_id_param = searchParams.get("contrato_id");
  const estado_param      = searchParams.get("estado");

  try {
    const supabase = createAdminClient();

    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // Resolver contrato
    const { data: contratos } = await supabase
      .from("contratos")
      .select("id, numero_contrato")
      .eq("citizen_id", citizen.id)
      .eq("estado", "activo");

    if (!contratos?.length) return ciudadanoError("No tienes contratos activos.", 404);

    let contratoId: string;
    if (contrato_id_param) {
      const match = contratos.find((c: any) => c.id === contrato_id_param);
      if (!match) return ciudadanoError("El contrato especificado no pertenece a tu cuenta.", 403);
      contratoId = match.id;
    } else if (contratos.length === 1) {
      contratoId = contratos[0].id;
    } else {
      return ciudadanoError(
        `Tienes ${contratos.length} contratos activos. Especifica el parámetro contrato_id.`,
        400
      );
    }

    // Construir query de cooperaciones
    // Solo mostramos las grandes (>= $1,000) — las pequeñas van en recibos de agua
    let query = supabase
      .from("cooperacion_socios")
      .select(`
        id, concepto_id, monto_total, monto_pagado,
        fecha_inicio, fecha_fin, estado,
        conceptos_cargo!inner(clave, descripcion, precio)
      `)
      .eq("contrato_id", contratoId)
      .gte("monto_total", 1000)
      .order("fecha_fin", { ascending: true });

    if (estado_param) {
      query = query.eq("estado", estado_param);
    } else {
      // Por defecto: solo las activas (pendiente o parcialmente pagadas)
      query = query.in("estado", ["pendiente", "parcial"]);
    }

    const { data: coopsRaw, error: coopsError } = await query;
    if (coopsError) return ciudadanoError(coopsError.message, 500);

    const cooperaciones = (coopsRaw ?? []).map((cs: any) => {
      const concepto  = cs.conceptos_cargo;
      const pendiente = Math.round((Number(cs.monto_total) - Number(cs.monto_pagado)) * 100) / 100;
      return {
        cooperacion_socio_id: cs.id,
        concepto_clave:       concepto?.clave        ?? null,
        descripcion:          concepto?.descripcion  ?? null,
        monto_total:          Number(cs.monto_total),
        monto_pagado:         Number(cs.monto_pagado),
        monto_pendiente:      pendiente,
        fecha_inicio:         cs.fecha_inicio ?? null,
        fecha_fin:            cs.fecha_fin    ?? null,
        estado:               cs.estado,
      };
    });

    return ciudadanoOk({
      contrato_id: contratoId,
      total:       cooperaciones.length,
      cooperaciones,
    });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}
