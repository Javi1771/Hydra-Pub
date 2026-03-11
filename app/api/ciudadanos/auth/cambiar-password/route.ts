/**
 * POST /api/ciudadanos/auth/cambiar-password
 *
 * Permite al ciudadano cambiar su contraseña.
 * Es OBLIGATORIO llamar este endpoint cuando el login devuelve password_temp: true.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Body JSON:
 *   { password_actual: string, password_nueva: string }
 *
 * Reglas de la contraseña nueva:
 *   - Mínimo 8 caracteres
 *   - Distinta a la contraseña actual
 *
 * Response 200:
 *   { success: true, message: "Contraseña actualizada correctamente." }
 *
 * Response 400:
 *   { success: false, error: "..." }  ← validación fallida
 *
 * Response 401:
 *   { success: false, error: "..." }  ← token inválido o contraseña actual incorrecta
 */

import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateCitizenToken, ciudadanoError, ciudadanoOk } from "../../_lib/auth";

export async function POST(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  try {
    const body = await request.json().catch(() => null);
    if (!body) return ciudadanoError("Body JSON requerido.", 400);

    const { password_actual, password_nueva } = body as {
      password_actual?: string;
      password_nueva?: string;
    };

    if (!password_actual?.trim()) {
      return ciudadanoError("El campo password_actual es requerido.", 400);
    }
    if (!password_nueva?.trim()) {
      return ciudadanoError("El campo password_nueva es requerido.", 400);
    }
    if (password_nueva.trim().length < 8) {
      return ciudadanoError("La contraseña nueva debe tener al menos 8 caracteres.", 400);
    }
    if (password_actual.trim() === password_nueva.trim()) {
      return ciudadanoError("La contraseña nueva debe ser diferente a la actual.", 400);
    }

    // ─── Verificar que la contraseña actual es correcta ───────────────────────
    // Re-autenticar con el email del token para confirmar la contraseña actual
    const anonClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } }
    );

    const { error: reAuthError } = await anonClient.auth.signInWithPassword({
      email: ctx!.authEmail,
      password: password_actual.trim(),
    });

    if (reAuthError) {
      return ciudadanoError("La contraseña actual es incorrecta.", 401);
    }

    // ─── Actualizar contraseña con admin client ────────────────────────────────
    const supabase = createAdminClient();

    const { error: updateError } = await supabase.auth.admin.updateUserById(
      ctx!.authUserId,
      { password: password_nueva.trim() }
    );

    if (updateError) {
      return ciudadanoError("No se pudo actualizar la contraseña. Intenta de nuevo.", 500);
    }

    // ─── Limpiar flag password_temp en profiles ────────────────────────────────
    await supabase
      .from("profiles")
      .update({ password_temp: false })
      .eq("id", ctx!.authUserId);

    return ciudadanoOk({ message: "Contraseña actualizada correctamente." });
  } catch (e: any) {
    return ciudadanoError(e.message ?? "Error interno del servidor.", 500);
  }
}
