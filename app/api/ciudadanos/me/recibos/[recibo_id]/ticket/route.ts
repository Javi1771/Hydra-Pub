/**
 * GET /api/ciudadanos/me/recibos/:recibo_id/ticket
 *
 * Devuelve el ticket de pago como PDF para un recibo ya cobrado.
 * Verifica que el recibo pertenezca a un contrato del ciudadano autenticado.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Response 200: PDF binario (application/pdf)
 * Response 403: recibo no pagado o no pertenece al ciudadano
 * Response 404: recibo no existe
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCitizenToken, resolveCitizen, ciudadanoError } from "../../../../_lib/auth";
import { METODO_PAGO_LABELS } from "@/types/finance";
import { generarTicketPagoBytes } from "@/lib/pdf/generar-ticket-pago";
import type { DatosTicketPago, MetodoPago, LineaTicket } from "@/types/finance";

interface DetalleRow {
  concepto_descripcion: string;
  cantidad:             string | number;
  subtotal:             string | number;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ recibo_id: string }> }
) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { recibo_id } = await params;
  if (!recibo_id) return ciudadanoError("recibo_id requerido.", 400);

  try {
    const supabase = createAdminClient();

    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // 1. Obtener recibo con detalle
    const { data: recibo, error: reciboErr } = await supabase
      .from("recibos")
      .select("*, detalle_recibo(*)")
      .eq("id", recibo_id)
      .single();

    if (reciboErr || !recibo) return ciudadanoError("Recibo no encontrado.", 404);

    if (recibo.estado !== "pagado") {
      return ciudadanoError("El recibo aún no ha sido pagado.", 403);
    }

    // 2. Verificar que el recibo pertenece a un contrato del ciudadano
    const { data: contrato } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, citizen_id")
      .eq("id", recibo.contrato_id)
      .single();

    if (!contrato || contrato.citizen_id !== citizen.id) {
      return ciudadanoError("No tienes permiso para ver este recibo.", 403);
    }

    // 3. Medidor (vía lectura)
    let numero_medidor: string | undefined;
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
        numero_medidor = medidor?.numero_serie ?? undefined;
      }
    }

    // 4. Formatear datos para el ticket
    const periodoLabel = new Date(recibo.periodo + "T00:00:00")
      .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
      .toUpperCase();

    const pagadoEnDate  = recibo.pagado_en ? new Date(recibo.pagado_en) : null;
    const pagadoEnLabel = pagadoEnDate
      ? pagadoEnDate.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" })
      : "—";

    const folio = `REC-${recibo_id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

    const metodoLabel =
      recibo.metodo_pago in METODO_PAGO_LABELS
        ? METODO_PAGO_LABELS[recibo.metodo_pago as MetodoPago]
        : (recibo.metodo_pago ?? "—");

    const lineas: LineaTicket[] = ((recibo.detalle_recibo ?? []) as DetalleRow[]).map((d) => ({
      descripcion: d.concepto_descripcion,
      cantidad:    Number(d.cantidad),
      subtotal:    Number(d.subtotal),
    }));

    const ticketData: DatosTicketPago = {
      recibo_id,
      folio,
      socio_nombre:       `${citizen.nombre} ${citizen.apellidos}`.trim(),
      direccion:          contrato.direccion_suministro ?? "—",
      numero_medidor,
      periodo:            periodoLabel,
      tipo:               recibo.tipo,
      lineas,
      total:              Number(recibo.total),
      metodo_pago:        metodoLabel,
      pagado_en:          pagadoEnLabel,
      comprobante_url:    recibo.comprobante_url ?? undefined,
      notas:              recibo.notas           ?? undefined,
    };

    // 5. Generar PDF y devolver como binario
    const pdfBytes = await generarTicketPagoBytes(ticketData);

    return new Response(pdfBytes as BodyInit, {
      headers: {
        "Content-Type":        "application/pdf",
        "Content-Disposition": `inline; filename="ticket-${folio}.pdf"`,
        "Cache-Control":       "no-store",
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno.";
    return ciudadanoError(msg, 500);
  }
}
