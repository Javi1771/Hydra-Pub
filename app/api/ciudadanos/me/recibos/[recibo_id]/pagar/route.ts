/**
 * POST /api/ciudadanos/me/recibos/:recibo_id/pagar
 *
 * El ciudadano registra el pago de uno de sus recibos pendientes.
 * Verifica que el recibo pertenezca a un contrato del ciudadano autenticado.
 *
 * Body JSON:
 *   metodo_pago        — "tarjeta" | "transferencia" | "externo"  (requerido)
 *   referencia_externa — ID del procesador de pagos (payment_intent, etc.) (requerido para externo)
 *   comprobante_url    — URL pública del comprobante (opcional)
 *   datos_pago         — Payload completo del procesador (opcional, se persiste en comprobantes_pago)
 *   notas              — Notas adicionales para comprobante (opcional)
 *
 * Response 200:
 *   { success: true, recibo_id, metodo_pago, comprobante_url?, comprobante_id? }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateCitizenToken,
  resolveCitizen,
  ciudadanoError,
  ciudadanoOk,
} from "../../../../_lib/auth";

const METODOS_VALIDOS = ["tarjeta", "transferencia", "externo"] as const;

interface PagarBody {
  metodo_pago?:        string;
  referencia_externa?: string;
  comprobante_url?:    string;
  datos_pago?:         Record<string, unknown>;
  notas?:              string;
}

interface DetalleReciboRow {
  tipo_concepto:        string;
  concepto_id:          string | null;
  concepto_clave:       string;
  concepto_descripcion: string;
  subtotal:             string;
  cargo_pendiente_id:   string | null;
}

/** Genera una nota automática según los conceptos del recibo. */
function generarNotaDigital(lineas: DetalleReciboRow[]): string {
  const partes: string[] = [];

  const tieneConsumo     = lineas.some((l) => l.tipo_concepto === "consumo");
  const tieneAsamblea    = lineas.some((l) =>
    l.concepto_clave.toLowerCase().includes("asamblea") ||
    l.concepto_descripcion.toLowerCase().includes("asamblea")
  );
  const tieneCooperacion = lineas.some((l) => l.tipo_concepto === "cooperacion");
  const tieneOtros       = lineas.some((l) =>
    l.tipo_concepto !== "consumo" &&
    l.tipo_concepto !== "cooperacion" &&
    !l.concepto_clave.toLowerCase().includes("asamblea") &&
    !l.concepto_descripcion.toLowerCase().includes("asamblea")
  );

  if (tieneConsumo)     partes.push("cobro de agua");
  if (tieneAsamblea)    partes.push("adeudos de asamblea");
  if (tieneCooperacion) partes.push("cooperaciones");
  if (tieneOtros)       partes.push("otros conceptos");

  if (partes.length === 0) return "Pago digital";
  if (partes.length === 1) return `Pago digital, ${partes[0]}`;
  const last = partes.pop()!;
  return `Pago digital, ${partes.join(", ")} y ${last}`;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ recibo_id: string }> }
) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { recibo_id } = await params;
  if (!recibo_id) return ciudadanoError("recibo_id requerido.", 400);

  let body: PagarBody;
  try {
    body = (await request.json()) as PagarBody;
  } catch {
    return ciudadanoError("Body JSON inválido.", 400);
  }

  const { metodo_pago, comprobante_url, referencia_externa, datos_pago, notas } = body;

  if (!metodo_pago || !(METODOS_VALIDOS as readonly string[]).includes(metodo_pago)) {
    return ciudadanoError(`metodo_pago inválido. Valores permitidos: ${METODOS_VALIDOS.join(", ")}.`, 400);
  }

  try {
    const supabase = createAdminClient();

    // 1. Resolver ciudadano autenticado
    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // 2. Obtener el recibo con detalles
    const { data: recibo, error: fetchError } = await supabase
      .from("recibos")
      .select("*, detalle_recibo(*)")
      .eq("id", recibo_id)
      .single();

    if (fetchError || !recibo) return ciudadanoError("Recibo no encontrado.", 404);

    // 3. Verificar que el recibo pertenece a un contrato del ciudadano
    const { data: contrato } = await supabase
      .from("contratos")
      .select("id, citizen_id")
      .eq("id", recibo.contrato_id)
      .single();

    if (!contrato || contrato.citizen_id !== citizen.id) {
      return ciudadanoError("No tienes permiso para pagar este recibo.", 403);
    }

    if (recibo.estado === "pagado")    return ciudadanoError("El recibo ya está pagado.", 409);
    if (recibo.estado === "cancelado") return ciudadanoError("El recibo está cancelado.", 409);

    const ahora  = new Date().toISOString();
    const lineas = (recibo.detalle_recibo ?? []) as DetalleReciboRow[];

    // Auto-generar nota para pagos digitales
    const notasRecibo = generarNotaDigital(lineas);

    // 4. Marcar como pagado con nota auto-generada
    const { error: updateError } = await supabase
      .from("recibos")
      .update({
        estado:    "pagado",
        pagado_en: ahora,
        metodo_pago,
        notas:     notasRecibo,
        ...(comprobante_url ? { comprobante_url } : {}),
      })
      .eq("id", recibo_id);

    if (updateError) return ciudadanoError(updateError.message, 500);

    // 5. Actualizar cooperacion_socios para líneas de cooperación incluidas en el recibo
    const lineasCoop = lineas.filter(
      (d) => d.tipo_concepto === "cooperacion" && d.concepto_id
    );
    for (const linea of lineasCoop) {
      const { data: cs } = await supabase
        .from("cooperacion_socios")
        .select("id, monto_total, monto_pagado")
        .eq("concepto_id", linea.concepto_id)
        .eq("contrato_id", recibo.contrato_id)
        .maybeSingle();

      if (!cs) continue;
      const nuevoPagado = Math.round((Number(cs.monto_pagado) + Number(linea.subtotal)) * 100) / 100;
      const nuevoEstado = nuevoPagado >= Number(cs.monto_total) ? "completado" : "parcial";
      await supabase
        .from("cooperacion_socios")
        .update({ monto_pagado: nuevoPagado, estado: nuevoEstado })
        .eq("id", cs.id);
    }

    // 6. Marcar cargos_pendientes (multas por asamblea) incluidos en este recibo
    const cargoIds = lineas
      .map((d) => d.cargo_pendiente_id)
      .filter((id): id is string => id !== null);

    if (cargoIds.length > 0) {
      await supabase
        .from("cargos_pendientes")
        .update({ estado: "pagado" })
        .in("id", cargoIds);
    }

    // 7. Guardar comprobante si se envió referencia del procesador
    let comprobante_id: string | undefined;
    if (referencia_externa ?? datos_pago) {
      const { data: comp } = await supabase
        .from("comprobantes_pago")
        .insert({
          recibo_id,
          monto:              Number(recibo.total),
          metodo_pago,
          referencia_externa: referencia_externa ?? null,
          datos_pago:         datos_pago         ?? null,
          estado:             "confirmado",
          procesado_en:       ahora,
          notas:              notas              ?? null,
        })
        .select("id")
        .single();
      comprobante_id = comp?.id;
    }

    return ciudadanoOk({
      recibo_id,
      metodo_pago,
      comprobante_url:  comprobante_url  ?? null,
      comprobante_id:   comprobante_id   ?? null,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Error interno.";
    return ciudadanoError(msg, 500);
  }
}
