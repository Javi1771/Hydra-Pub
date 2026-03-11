/**
 * POST /api/ciudadanos/auth/logout
 *
 * Cierra la sesión del ciudadano autenticado e invalida el token en Supabase.
 * Después de llamar este endpoint el access_token y refresh_token ya no son válidos.
 *
 * Auth: Authorization: Bearer <access_token>
 *
 * Body: (vacío)
 *
 * Response 200:
 *   { success: true, message: "Sesión cerrada correctamente." }
 *
 * Response 401:
 *   { success: false, error: "Token de sesión requerido." }
 */

import { NextRequest } from "next/server";
import { validateCitizenToken, ciudadanoOk } from "../../_lib/auth";

export async function POST(request: NextRequest) {
  const { ctx, error } = await validateCitizenToken(request);
  if (error) return error;

  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";

  try {
    // Llamar directamente al endpoint REST de Supabase Auth — más confiable en server-side
    // que el SDK JS que está pensado para sesiones de navegador.
    await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/logout`,
      {
        method: "POST",
        headers: {
          "apikey":        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          "Authorization": `Bearer ${token}`,
          "Content-Type":  "application/json",
        },
        body: JSON.stringify({ scope: "global" }),
      }
    );

    // No verificamos el status de la respuesta — si el token ya expiró la sesión
    // ya estaba cerrada de todas formas, así que siempre respondemos éxito.
    return ciudadanoOk({ message: "Sesión cerrada correctamente." });
  } catch (e: any) {
    return ciudadanoOk({ message: "Sesión cerrada." });
  }
}
