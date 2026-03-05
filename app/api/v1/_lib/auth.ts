/**
 * app/api/v1/_lib/auth.ts
 *
 * Valida la API key enviada por el sistema externo.
 * Header esperado: X-Api-Key: <key>
 * Alternativa:     Authorization: Bearer <key>
 */

import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function validateApiKey(
  request: NextRequest,
  requiredPermission: "read" | "write" = "read"
): Promise<NextResponse | null> {
  const apiKey =
    request.headers.get("x-api-key") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!apiKey) {
    return NextResponse.json(
      { error: "API key requerida. Enviar en el header X-Api-Key." },
      { status: 401 }
    );
  }

  try {
    const keyHash = createHash("sha256").update(apiKey).digest("hex");
    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from("api_keys")
      .select("id, permisos")
      .eq("key_hash", keyHash)
      .eq("activo", true)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "API key inválida o revocada." },
        { status: 403 }
      );
    }

    if (!data.permisos.includes(requiredPermission)) {
      return NextResponse.json(
        { error: `Sin permiso '${requiredPermission}'.` },
        { status: 403 }
      );
    }

    // Actualizar último uso de forma asíncrona (no bloquea la respuesta)
    supabase
      .from("api_keys")
      .update({ ultimo_uso: new Date().toISOString() })
      .eq("id", data.id)
      .then(() => {});

    return null; // autenticado OK
  } catch {
    return NextResponse.json(
      { error: "Servicio no disponible — SUPABASE_SERVICE_ROLE_KEY no configurada." },
      { status: 503 }
    );
  }
}

export function apiError(message: string, status = 400): NextResponse {
  return NextResponse.json({ success: false, error: message }, { status });
}

export function apiOk<T extends object>(data: T, status = 200): NextResponse {
  return NextResponse.json({ success: true, ...data }, { status });
}
