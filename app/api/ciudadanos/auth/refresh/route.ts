/**
 * POST /api/ciudadanos/auth/refresh
 *
 * Renueva el access_token usando un refresh_token válido.
 * Llamar antes de que expire el access_token (típicamente cada ~55 minutos).
 *
 * Body JSON:
 *   { refresh_token: string }
 *
 * Response 200:
 *   {
 *     success: true,
 *     access_token,
 *     refresh_token,   ← nuevo refresh_token (rotar siempre)
 *     expires_in,
 *     token_type: "Bearer"
 *   }
 *
 * Response 401:
 *   { success: false, error: "Refresh token inválido o expirado." }
 */

import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ciudadanoError, ciudadanoOk } from "../../_lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return ciudadanoError("Body JSON requerido.", 400);

    const { refresh_token } = body as { refresh_token?: string };
    if (!refresh_token?.trim()) {
      return ciudadanoError("El campo refresh_token es requerido.", 400);
    }

    // Usar cliente anónimo — refreshSession valida el refresh_token contra auth.users
    const anonClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } }
    );

    const { data, error } = await anonClient.auth.refreshSession({
      refresh_token: refresh_token.trim(),
    });

    if (error || !data.session) {
      return ciudadanoError("Refresh token inválido o expirado. Inicia sesión nuevamente.", 401);
    }

    return ciudadanoOk({
      access_token:  data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in:    data.session.expires_in,
      token_type:    "Bearer",
    });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno del servidor.", 500);
  }
}
