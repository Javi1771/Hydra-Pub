/**
 * GET /api/ciudadanos/me/recibos
 *
 * Historial de recibos del ciudadano autenticado.
 * Solo devuelve recibos de contratos que le pertenecen.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Query params:
 *   contrato_id  — UUID (requerido si tiene >1 contrato activo)
 *   estado       — pendiente | pagado | vencido | cancelado (opcional)
 *   tipo         — agua | cooperacion (opcional, default: todos)
 *   limit        — número de registros (default: 12, max: 50)
 *
 * Response 200:
 *   {
 *     success: true,
 *     contrato_id, numero_contrato,
 *     total: number,
 *     recibos: [ { recibo_id, periodo, periodo_label, tipo, total, estado, pagado_en, lineas } ]
 *   }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCitizenToken, resolveCitizen, ciudadanoError, ciudadanoOk } from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { searchParams } = request.nextUrl;
  const contrato_id_param = searchParams.get("contrato_id");
  const estado            = searchParams.get("estado");
  const tipo              = searchParams.get("tipo");
  const limit             = Math.min(parseInt(searchParams.get("limit") ?? "12", 10), 50);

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
    let numeroContrato: string;

    if (contrato_id_param) {
      const match = contratos.find((c: any) => c.id === contrato_id_param);
      if (!match) return ciudadanoError("El contrato especificado no pertenece a tu cuenta.", 403);
      contratoId     = match.id;
      numeroContrato = match.numero_contrato;
    } else if (contratos.length === 1) {
      contratoId     = contratos[0].id;
      numeroContrato = contratos[0].numero_contrato;
    } else {
      return ciudadanoError(
        `Tienes ${contratos.length} contratos activos. Especifica el parámetro contrato_id.`,
        400
      );
    }

    // Construir query de recibos
    let query = supabase
      .from("recibos")
      .select("id, periodo, tipo, total, estado, fecha_emision, fecha_vencimiento, pagado_en, metodo_pago, detalle_recibo(*)")
      .eq("contrato_id", contratoId)
      .order("periodo", { ascending: false })
      .limit(limit);

    if (estado) query = query.eq("estado", estado);
    if (tipo)   query = query.eq("tipo", tipo);

    const { data: recibosRaw, count } = await query;

    const recibos = (recibosRaw ?? []).map((r: any) => ({
      recibo_id:         r.id,
      periodo:           r.periodo,
      periodo_label:     periodoLabel(r.periodo),
      tipo:              r.tipo,
      total:             Number(r.total),
      estado:            r.estado,
      fecha_emision:     r.fecha_emision,
      fecha_vencimiento: r.fecha_vencimiento ?? null,
      pagado_en:         r.pagado_en         ?? null,
      metodo_pago:       r.metodo_pago       ?? null,
      lineas: (r.detalle_recibo ?? []).map((d: any) => ({
        descripcion: d.concepto_descripcion,
        cantidad:    Number(d.cantidad),
        precio_unit: Number(d.precio_unitario_aplicado),
        subtotal:    Number(d.subtotal),
      })),
    }));

    return ciudadanoOk({
      contrato_id:     contratoId,
      numero_contrato: numeroContrato,
      total:           recibos.length,
      recibos,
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
