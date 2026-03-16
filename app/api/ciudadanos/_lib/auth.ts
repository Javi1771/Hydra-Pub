/**
 * app/api/ciudadanos/_lib/auth.ts
 *
 * Validación de token JWT para el portal ciudadano.
 * El ciudadano obtiene el token al hacer POST /api/ciudadanos/auth/login.
 *
 * Header esperado: Authorization: Bearer <supabase_access_token>
 *
 * Patrón de email sintético (para folio sin correo):
 *   folio.toLowerCase().replace(/[^a-z0-9]/g, '') + '@bunker.local'
 *   Ejemplo: "CIU-001" → "ciu001@bunker.local"
 */

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface CitizenAuthContext {
  authUserId: string;
  authEmail: string;
}

export async function validateCitizenToken(
  request: NextRequest
): Promise<{ ctx: CitizenAuthContext | null; error: NextResponse | null }> {
  const token = request.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return {
      ctx: null,
      error: NextResponse.json(
        { success: false, error: "Token de sesión requerido. Enviar en el header Authorization: Bearer <token>." },
        { status: 401 }
      ),
    };
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.auth.getUser(token);

    if (error || !data.user) {
      return {
        ctx: null,
        error: NextResponse.json(
          { success: false, error: "Token inválido o expirado. Inicia sesión nuevamente." },
          { status: 401 }
        ),
      };
    }

    return {
      ctx: { authUserId: data.user.id, authEmail: data.user.email ?? "" },
      error: null,
    };
  } catch {
    return {
      ctx: null,
      error: NextResponse.json(
        { success: false, error: "Servicio no disponible." },
        { status: 503 }
      ),
    };
  }
}

/**
 * Resuelve el registro `citizens` a partir del contexto de auth.
 *
 * Estrategias (en orden de prioridad):
 *  1. citizens.auth_user_id = authUserId  ← rápido, índice directo (requiere migración)
 *  2. citizens.email = authEmail          ← fallback para email real (sin migración)
 *  3. RPC resolve_citizen_by_auth_email   ← fallback para @bunker.local (requiere migración)
 *
 * Las estrategias 1 y 3 requieren haber ejecutado supabase/ciudadanos_auth.sql.
 * La estrategia 2 funciona siempre para ciudadanos con email real.
 */
export async function resolveCitizen(
  supabase: ReturnType<typeof createAdminClient>,
  authUserId: string,
  authEmail: string
) {
  // 1. Lookup rápido por auth_user_id (disponible después del primer login + migración)
  const { data: byUserId, error: e1 } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos, email, telefono, curp, folio, auth_user_id")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (!e1 && byUserId) return byUserId;

  // 2. Fallback directo por email real (funciona sin migración)
  //    Cubre el 99% de los casos en producción.
  if (authEmail && !authEmail.endsWith("@bunker.local")) {
    const { data: byEmail } = await supabase
      .from("citizens")
      .select("id, nombre, apellidos, email, telefono, curp, folio")
      .eq("email", authEmail)
      .maybeSingle();

    if (byEmail) {
      // Intentar persistir auth_user_id para acelerar futuros requests
      supabase
        .from("citizens")
        .update({ auth_user_id: authUserId })
        .eq("id", byEmail.id)
        .then(() => {});
      return byEmail;
    }
  }

  // 3. Fallback: RPC para folio con email sintético @bunker.local
  //    Requiere haber ejecutado supabase/ciudadanos_auth.sql
  const { data: rows } = await supabase.rpc("resolve_citizen_by_auth_email", {
    p_email: authEmail,
  });

  const citizen = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

  if (citizen && !citizen.auth_user_id) {
    supabase
      .from("citizens")
      .update({ auth_user_id: authUserId })
      .eq("id", citizen.id)
      .then(() => {});
  }

  return citizen ?? null;
}

export function ciudadanoError(message: string, status = 400): NextResponse {
  return NextResponse.json({ success: false, error: message }, { status });
}

export function ciudadanoOk<T extends object>(data: T, status = 200): NextResponse {
  return NextResponse.json({ success: true, ...data }, { status });
}
