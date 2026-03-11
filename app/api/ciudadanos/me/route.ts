/**
 * GET /api/ciudadanos/me
 *
 * Devuelve el perfil completo del ciudadano autenticado:
 * datos personales, contratos activos e indicador de contraseña temporal.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Response 200:
 *   {
 *     success: true,
 *     password_temp: boolean,
 *     citizen: { id, nombre, apellidos, email, telefono, curp, folio },
 *     contratos: [ { contrato_id, numero_contrato, direccion_suministro } ]
 *   }
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCitizenToken, resolveCitizen, ciudadanoError, ciudadanoOk } from "../_lib/auth";

export async function GET(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  try {
    const supabase = createAdminClient();

    const citizen = await resolveCitizen(supabase, ctx!.authUserId, ctx!.authEmail);
    if (!citizen) return ciudadanoError("Perfil ciudadano no encontrado.", 404);

    const [{ data: contratos }, { data: profile }] = await Promise.all([
      supabase
        .from("contratos")
        .select("id, numero_contrato, direccion_suministro")
        .eq("citizen_id", citizen.id)
        .eq("estado", "activo"),
      supabase
        .from("profiles")
        .select("password_temp")
        .eq("id", ctx!.authUserId)
        .maybeSingle(),
    ]);

    return ciudadanoOk({
      password_temp: profile?.password_temp ?? false,
      citizen: {
        id:        citizen.id,
        nombre:    citizen.nombre,
        apellidos: citizen.apellidos,
        email:     citizen.email    ?? null,
        telefono:  citizen.telefono ?? null,
        curp:      citizen.curp     ?? null,
        folio:     citizen.folio    ?? null,
      },
      contratos: (contratos ?? []).map((c: any) => ({
        contrato_id:          c.id,
        numero_contrato:      c.numero_contrato,
        direccion_suministro: c.direccion_suministro ?? null,
      })),
    });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno.", 500);
  }
}
