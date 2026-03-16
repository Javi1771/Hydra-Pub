/**
 * GET /api/v1/socios/:contrato_id/recibos
 *
 * Devuelve los recibos de un socio específico.
 *
 * Query params:
 *   estado  (opcional) — pendiente | pagado | vencido | cancelado
 *   limit   (opcional) — Default: 12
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
  const limit  = Math.min(Number(searchParams.get("limit") ?? 12), 100);

  try {
    const supabase = createAdminClient();

    let query = supabase
      .from("recibos")
      .select("id, periodo, tipo, total, estado, metodo_pago, fecha_emision, fecha_vencimiento, pagado_en, comprobante_url")
      .eq("contrato_id", contrato_id)
      .order("periodo", { ascending: false })
      .limit(limit);

    if (estado) query = query.eq("estado", estado);

    const { data, error } = await query;
    if (error) return apiError(error.message, 500);

    const recibos = (data ?? []).map((r: any) => ({
      recibo_id:         r.id,
      periodo:           r.periodo,
      tipo:              r.tipo,
      total:             Number(r.total),
      estado:            r.estado,
      metodo_pago:       r.metodo_pago ?? null,
      fecha_emision:     r.fecha_emision,
      fecha_vencimiento: r.fecha_vencimiento ?? null,
      pagado_en:         r.pagado_en ?? null,
      comprobante_url:   r.comprobante_url ?? null,
    }));

    return apiOk({ contrato_id, recibos, total: recibos.length });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
