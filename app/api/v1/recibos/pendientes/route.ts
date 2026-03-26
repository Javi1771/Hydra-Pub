/**
 * GET /api/v1/recibos/pendientes
 *
 * Devuelve recibos de agua con estado 'pendiente' (endpoint administrativo).
 * Para el portal del socio usa GET /api/v1/socios/:contrato_id/cuenta.
 *
 * Query params:
 *   periodo  (opcional) — YYYY-MM-DD. Si se omite, devuelve TODOS los periodos pendientes.
 *   tipo     (opcional) — "agua" | "cooperacion". Default: "agua".
 *   limit    (opcional) — Default: 200, máx 500.
 *   offset   (opcional) — Default: 0.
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
  const periodoParam = searchParams.get("periodo") ?? null;
  const tipo        = searchParams.get("tipo") ?? "agua";

  try {
    const supabase = createAdminClient();

    let query = supabase
      .from("recibos")
      .select("id, contrato_id, periodo, tipo, total, estado, fecha_emision, fecha_vencimiento")
      .in("estado", ["pendiente", "vencido"])
      .eq("tipo", tipo)
      .order("periodo", { ascending: false })
      .range(offset, offset + limit - 1);

    // Filtrar por periodo solo si se especifica
    if (periodoParam) query = query.eq("periodo", periodoParam);

    const { data: recibosData, error } = await query;

    if (error) return apiError(error.message, 500);
    if (!recibosData?.length) {
      return apiOk({
        recibos: [],
        total: 0,
        ...(periodoParam ? { periodo: periodoParam } : { nota: "Sin periodo especificado — se muestran todos los periodos." }),
      });
    }

    const contratoIds = [...new Set(recibosData.map((r: any) => r.contrato_id))];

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
        periodo_label:        periodoLabel(r.periodo),
        tipo:                 r.tipo,
        total:                Number(r.total),
        estado:               r.estado,
        fecha_emision:        r.fecha_emision,
        fecha_vencimiento:    r.fecha_vencimiento ?? null,
      };
    });

    return apiOk({
      recibos,
      total: recibos.length,
      ...(periodoParam ? { periodo: periodoParam } : {}),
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
