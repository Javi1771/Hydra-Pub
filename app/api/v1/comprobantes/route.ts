/**
 * POST /api/v1/comprobantes
 *
 * Guarda un comprobante de pago externo (prueba de pago del procesador).
 * Útil para registrar eventos del webhook de Stripe/otro antes de confirmar el pago.
 *
 * Body (JSON):
 *   recibo_id            — UUID del recibo (requerido si no se envía cooperacion_socio_id)
 *   cooperacion_socio_id — UUID de la cooperación (requerido si no se envía recibo_id)
 *   monto                — Monto del pago (requerido)
 *   metodo_pago          — "efectivo" | "tarjeta" | "transferencia" | "externo"
 *   referencia_externa   — ID del procesador (payment_intent, charge_id, etc.)
 *   datos_pago           — Objeto con el payload completo del procesador
 *   estado               — "pendiente" | "confirmado" | "rechazado" (default: pendiente)
 *   notas                — Notas adicionales
 *
 * Response:
 *   { success: true, comprobante_id }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../_lib/auth";

const METODOS_VALIDOS  = ["efectivo", "tarjeta", "transferencia", "externo"];
const ESTADOS_VALIDOS  = ["pendiente", "confirmado", "rechazado"];

export async function POST(request: NextRequest) {
  const authError = await validateApiKey(request, "write");
  if (authError) return authError;

  let body: any;
  try { body = await request.json(); } catch { return apiError("Body JSON inválido."); }

  const {
    recibo_id,
    cooperacion_socio_id,
    monto: montoRaw,
    metodo_pago,
    referencia_externa,
    datos_pago,
    estado = "pendiente",
    notas,
  } = body ?? {};

  if (!recibo_id && !cooperacion_socio_id) {
    return apiError("Se requiere recibo_id o cooperacion_socio_id.");
  }
  const monto = Number(montoRaw);
  if (!monto || monto <= 0) return apiError("monto debe ser mayor a cero.");
  if (!metodo_pago || !METODOS_VALIDOS.includes(metodo_pago)) {
    return apiError(`metodo_pago inválido. Valores: ${METODOS_VALIDOS.join(", ")}.`);
  }
  if (!ESTADOS_VALIDOS.includes(estado)) {
    return apiError(`estado inválido. Valores: ${ESTADOS_VALIDOS.join(", ")}.`);
  }

  try {
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from("comprobantes_pago")
      .insert({
        recibo_id:            recibo_id           ?? null,
        cooperacion_socio_id: cooperacion_socio_id ?? null,
        monto,
        metodo_pago,
        referencia_externa:   referencia_externa ?? null,
        datos_pago:           datos_pago         ?? null,
        estado,
        procesado_en:         estado === "confirmado" ? new Date().toISOString() : null,
        notas:                notas ?? null,
      })
      .select("id")
      .single();

    if (error) return apiError(error.message, 500);

    return apiOk({ comprobante_id: data.id }, 201);
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}

/** GET /api/v1/comprobantes?recibo_id=&cooperacion_socio_id= */
export async function GET(request: NextRequest) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { searchParams } = request.nextUrl;
  const recibo_id            = searchParams.get("recibo_id");
  const cooperacion_socio_id = searchParams.get("cooperacion_socio_id");

  if (!recibo_id && !cooperacion_socio_id) {
    return apiError("Se requiere recibo_id o cooperacion_socio_id.");
  }

  try {
    const supabase = createAdminClient();
    let query = supabase
      .from("comprobantes_pago")
      .select("id, monto, metodo_pago, referencia_externa, comprobante_url, estado, procesado_en, notas, created_at")
      .order("created_at", { ascending: false });

    if (recibo_id)            query = query.eq("recibo_id",            recibo_id);
    if (cooperacion_socio_id) query = query.eq("cooperacion_socio_id", cooperacion_socio_id);

    const { data, error } = await query;
    if (error) return apiError(error.message, 500);

    return apiOk({ comprobantes: data ?? [] });
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}
