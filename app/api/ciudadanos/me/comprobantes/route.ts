/**
 * POST /api/ciudadanos/me/comprobantes
 *
 * El ciudadano registra un comprobante de pago externo antes de que
 * el servidor confirme el pago (útil para flujos con webhook de Stripe, etc.).
 * Verifica que el recibo o cooperación pertenezca al ciudadano autenticado.
 *
 * Body JSON:
 *   recibo_id            — UUID del recibo (requerido si no se envía cooperacion_socio_id)
 *   cooperacion_socio_id — UUID de la cooperación (requerido si no se envía recibo_id)
 *   monto                — Monto del pago (requerido)
 *   metodo_pago          — "tarjeta" | "transferencia" | "externo"  (requerido)
 *   referencia_externa   — ID del procesador (payment_intent, charge_id, etc.) (requerido)
 *   datos_pago           — Payload completo del procesador (opcional)
 *   notas                — Notas adicionales (opcional)
 *
 * Response 201:
 *   { success: true, comprobante_id }
 *
 * GET /api/ciudadanos/me/comprobantes?recibo_id=&cooperacion_socio_id=
 *
 * Consulta los comprobantes de un recibo o cooperación del ciudadano.
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateCitizenToken,
  resolveCitizen,
  ciudadanoError,
  ciudadanoOk,
} from "../../_lib/auth";

const METODOS_VALIDOS = ["tarjeta", "transferencia", "externo"];

export async function POST(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  let body: any;
  try { body = await request.json(); } catch { return ciudadanoError("Body JSON inválido.", 400); }

  const {
    recibo_id,
    cooperacion_socio_id,
    monto: montoRaw,
    metodo_pago,
    referencia_externa,
    datos_pago,
    notas,
  } = body ?? {};

  if (!recibo_id && !cooperacion_socio_id) {
    return ciudadanoError("Se requiere recibo_id o cooperacion_socio_id.", 400);
  }
  if (!referencia_externa?.trim()) {
    return ciudadanoError("referencia_externa es requerida (ID del procesador de pagos).", 400);
  }
  const monto = Number(montoRaw);
  if (!monto || monto <= 0) return ciudadanoError("monto debe ser mayor a cero.", 400);
  if (!metodo_pago || !METODOS_VALIDOS.includes(metodo_pago)) {
    return ciudadanoError(`metodo_pago inválido. Valores: ${METODOS_VALIDOS.join(", ")}.`, 400);
  }

  try {
    const supabase = createAdminClient();

    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // Verificar ownership del recibo o cooperación
    if (recibo_id) {
      const { data: recibo } = await supabase
        .from("recibos")
        .select("contrato_id")
        .eq("id", recibo_id)
        .single();

      if (!recibo) return ciudadanoError("Recibo no encontrado.", 404);

      const { data: contrato } = await supabase
        .from("contratos")
        .select("citizen_id")
        .eq("id", recibo.contrato_id)
        .single();

      if (!contrato || contrato.citizen_id !== citizen.id) {
        return ciudadanoError("No tienes permiso para este recibo.", 403);
      }
    }

    if (cooperacion_socio_id) {
      const { data: cs } = await supabase
        .from("cooperacion_socios")
        .select("contrato_id")
        .eq("id", cooperacion_socio_id)
        .single();

      if (!cs) return ciudadanoError("Cooperación no encontrada.", 404);

      const { data: contrato } = await supabase
        .from("contratos")
        .select("citizen_id")
        .eq("id", cs.contrato_id)
        .single();

      if (!contrato || contrato.citizen_id !== citizen.id) {
        return ciudadanoError("No tienes permiso para esta cooperación.", 403);
      }
    }

    const { data: comp, error: insertError } = await supabase
      .from("comprobantes_pago")
      .insert({
        recibo_id:            recibo_id            ?? null,
        cooperacion_socio_id: cooperacion_socio_id ?? null,
        monto,
        metodo_pago,
        referencia_externa,
        datos_pago:           datos_pago ?? null,
        estado:               "pendiente",   // el webhook lo confirma después
        notas:                notas ?? null,
      })
      .select("id")
      .single();

    if (insertError) return ciudadanoError(insertError.message, 500);

    return ciudadanoOk({ comprobante_id: comp!.id }, 201);
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}

export async function GET(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const { searchParams }   = request.nextUrl;
  const recibo_id          = searchParams.get("recibo_id");
  const cooperacion_id     = searchParams.get("cooperacion_socio_id");

  if (!recibo_id && !cooperacion_id) {
    return ciudadanoError("Se requiere recibo_id o cooperacion_socio_id.", 400);
  }

  try {
    const supabase = createAdminClient();

    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    // Verificar ownership
    if (recibo_id) {
      const { data: recibo } = await supabase
        .from("recibos").select("contrato_id").eq("id", recibo_id).single();
      if (!recibo) return ciudadanoError("Recibo no encontrado.", 404);
      const { data: contrato } = await supabase
        .from("contratos").select("citizen_id").eq("id", recibo.contrato_id).single();
      if (!contrato || contrato.citizen_id !== citizen.id) {
        return ciudadanoError("No tienes permiso para este recibo.", 403);
      }
    }

    let query = supabase
      .from("comprobantes_pago")
      .select("id, monto, metodo_pago, referencia_externa, comprobante_url, estado, procesado_en, notas, created_at")
      .order("created_at", { ascending: false });

    if (recibo_id)    query = query.eq("recibo_id",            recibo_id);
    if (cooperacion_id) query = query.eq("cooperacion_socio_id", cooperacion_id);

    const { data, error: qError } = await query;
    if (qError) return ciudadanoError(qError.message, 500);

    return ciudadanoOk({ comprobantes: data ?? [] });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}
