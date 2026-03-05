/**
 * GET /api/v1/recibos/pendientes
 *
 * Devuelve todos los recibos de agua con estado 'pendiente',
 * enriquecidos con nombre y contacto del socio.
 *
 * Query params:
 *   periodo  (opcional) — YYYY-MM-DD (primer día del mes). Default: mes actual.
 *   limit    (opcional) — max resultados. Default: 200.
 *   offset   (opcional) — para paginación. Default: 0.
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { searchParams } = request.nextUrl;
  const limit  = Math.min(Number(searchParams.get("limit")  ?? 200), 500);
  const offset = Number(searchParams.get("offset") ?? 0);

  const periodoParam = searchParams.get("periodo");
  const periodo = periodoParam
    ?? new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

  try {
    const supabase = createAdminClient();

    const { data: recibosData, error } = await supabase
      .from("recibos")
      .select("id, contrato_id, periodo, tipo, total, estado, fecha_emision, fecha_vencimiento")
      .eq("estado", "pendiente")
      .eq("periodo", periodo)
      .order("created_at")
      .range(offset, offset + limit - 1);

    if (error) return apiError(error.message, 500);
    if (!recibosData?.length) return apiOk({ recibos: [], total: 0 });

    const contratoIds = [...new Set(recibosData.map((r: any) => r.contrato_id))];

    // Enriquecer con contrato + ciudadano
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

    const recibos = recibosData.map((r: any) => {
      const contrato = contratoMap[r.contrato_id];
      const citizen  = contrato ? citizenMap[contrato.citizen_id] : null;
      return {
        recibo_id:            r.id,
        contrato_id:          r.contrato_id,
        numero_contrato:      contrato?.numero_contrato ?? null,
        socio_nombre:         citizen ? `${citizen.nombre} ${citizen.apellidos}`.trim() : "Sin titular",
        socio_telefono:       citizen?.telefono ?? null,
        socio_email:          citizen?.email    ?? null,
        direccion_suministro: contrato?.direccion_suministro ?? null,
        periodo:              r.periodo,
        tipo:                 r.tipo,
        total:                Number(r.total),
        estado:               r.estado,
        fecha_emision:        r.fecha_emision,
        fecha_vencimiento:    r.fecha_vencimiento ?? null,
      };
    });

    return apiOk({ recibos, total: recibos.length, periodo });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
