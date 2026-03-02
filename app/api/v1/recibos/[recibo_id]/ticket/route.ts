/**
 * GET /api/v1/recibos/:recibo_id/ticket
 *
 * Devuelve los datos del ticket de pago para un recibo ya cobrado.
 *
 * Respuestas:
 *   200 — datos del ticket (recibo pagado)
 *   403 — recibo aún no pagado
 *   404 — recibo no existe
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../../_lib/auth";
import { METODO_PAGO_LABELS } from "@/types/finance";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ recibo_id: string }> }
) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { recibo_id } = await params;
  if (!recibo_id) return apiError("recibo_id requerido.");

  try {
    const supabase = createAdminClient();

    // 1. Recibo con detalle
    const { data: recibo, error } = await supabase
      .from("recibos")
      .select("*, detalle_recibo(*)")
      .eq("id", recibo_id)
      .single();

    if (error || !recibo) return apiError("Recibo no encontrado.", 404);

    if (recibo.estado !== "pagado") {
      return apiError("El recibo aún no ha sido pagado.", 403);
    }

    // 2. Contrato + ciudadano
    const { data: contrato } = await supabase
      .from("contratos")
      .select("id, direccion_suministro, numero_contrato, citizen_id")
      .eq("id", recibo.contrato_id)
      .single();

    let socio_nombre = "Sin titular";
    if (contrato?.citizen_id) {
      const { data: citizen } = await supabase
        .from("citizens")
        .select("nombre, apellidos, telefono, email")
        .eq("id", contrato.citizen_id)
        .single();
      if (citizen) socio_nombre = `${citizen.nombre} ${citizen.apellidos}`.trim();
    }

    // 3. Medidor (via lectura si aplica)
    let numero_medidor: string | null = null;
    if (recibo.lectura_id) {
      const { data: lectura } = await supabase
        .from("lecturas")
        .select("medidor_id")
        .eq("id", recibo.lectura_id)
        .single();

      if (lectura?.medidor_id) {
        const { data: medidor } = await supabase
          .from("medidores")
          .select("numero_serie")
          .eq("id", lectura.medidor_id)
          .single();
        numero_medidor = medidor?.numero_serie ?? null;
      }
    }

    // 4. Formatear datos
    const periodoLabel = new Date(recibo.periodo + "T00:00:00")
      .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
      .toUpperCase();

    const pagadoEnDate  = recibo.pagado_en ? new Date(recibo.pagado_en) : null;
    const pagadoEnLabel = pagadoEnDate
      ? pagadoEnDate.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" })
      : null;

    const folio = `REC-${recibo_id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

    const metodoLabel =
      recibo.metodo_pago in METODO_PAGO_LABELS
        ? METODO_PAGO_LABELS[recibo.metodo_pago as keyof typeof METODO_PAGO_LABELS]
        : (recibo.metodo_pago ?? null);

    const lineas = (recibo.detalle_recibo ?? []).map((d: any) => ({
      descripcion: d.concepto_descripcion,
      cantidad:    Number(d.cantidad),
      subtotal:    Number(d.subtotal),
    }));

    return apiOk({
      ticket: {
        recibo_id,
        folio,
        socio_nombre,
        numero_contrato:     contrato?.numero_contrato ?? null,
        direccion:           contrato?.direccion_suministro ?? null,
        numero_medidor,
        periodo:             periodoLabel,
        tipo:                recibo.tipo,
        lineas,
        total:               Number(recibo.total),
        metodo_pago:         metodoLabel,
        metodo_pago_codigo:  recibo.metodo_pago,
        pagado_en:           pagadoEnLabel,
        pagado_en_iso:       recibo.pagado_en,
        comprobante_url:     recibo.comprobante_url ?? null,
      },
    });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
