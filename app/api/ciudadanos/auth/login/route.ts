/**
 * POST /api/ciudadanos/auth/login
 *
 * Login para ciudadanos del portal de Cazadero.
 * NO requiere API Key — es el endpoint de autenticación pública.
 *
 * Soporta dos modos de acceso:
 *   · email + password  — ciudadanos que tienen correo registrado
 *   · folio + password  — ciudadanos sin correo (el sistema usa email
 *                         sintético: folio.toLowerCase().replace(/[^a-z0-9]/g,'') + '@bunker.local'
 *                         Ejemplo: "CIU-001" → "ciu001@bunker.local")
 *
 * Body JSON:
 *   { identifier: string, password: string }   ← NUEVO (email o folio en un solo campo)
 *   { email?: string, folio?: string, password: string }  ← legacy (sigue funcionando)
 *
 * Response 200:
 *   {
 *     success: true,
 *     access_token,   ← JWT para usar en Authorization: Bearer
 *     refresh_token,
 *     expires_in,
 *     token_type: "Bearer",
 *     password_temp: boolean,
 *     citizen: { id, nombre, apellidos, email, telefono, curp, folio },
 *     contratos: [ { contrato_id, numero_contrato, direccion_suministro } ]
 *   }
 */

import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { ciudadanoError, ciudadanoOk } from "../../_lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) return ciudadanoError("Body JSON requerido.", 400);

    const { email, folio, identifier, password } = body as {
      email?: string;
      folio?: string;
      identifier?: string;  // campo unificado: email o folio
      password?: string;
    };

    if (!password?.trim()) {
      return ciudadanoError("El campo password es requerido.", 400);
    }

    // Normalizar: identifier tiene prioridad sobre email/folio separados
    const rawIdentifier = identifier?.trim() || email?.trim() || folio?.trim();
    if (!rawIdentifier) {
      return ciudadanoError("Se requiere email, folio o identifier para iniciar sesión.", 400);
    }

    const supabase = createAdminClient();

    // ─── Resolver email para Supabase Auth ────────────────────────────────────
    // Si el identifier contiene '@' es email; si no, es folio
    const isEmail = rawIdentifier.includes("@");
    let loginEmail: string;
    let citizen: Record<string, any>;

    if (isEmail) {
      const { data: found } = await supabase
        .from("citizens")
        .select("id, nombre, apellidos, email, telefono, curp, folio")
        .eq("email", rawIdentifier.toLowerCase())
        .maybeSingle();

      if (!found) {
        return ciudadanoError("No se encontró ningún ciudadano con ese correo.", 404);
      }
      loginEmail = found.email;
      citizen = found;
    } else {
      // Es folio — normalizar a mayúsculas
      const { data: found } = await supabase
        .from("citizens")
        .select("id, nombre, apellidos, email, telefono, curp, folio")
        .eq("folio", rawIdentifier.toUpperCase())
        .maybeSingle();

      if (!found) {
        return ciudadanoError("No se encontró ningún ciudadano con ese folio.", 404);
      }
      citizen = found;
      // Si tiene email real → usarlo. Si no → email sintético.
      // Patrón: folio.toLowerCase().replace(/[^a-z0-9]/g, '') + '@bunker.local'
      // Ejemplo: "CIU-001" → "ciu001@bunker.local"
      loginEmail = found.email ?? `${found.folio.toLowerCase().replace(/[^a-z0-9]/g, "")}@bunker.local`;
    }

    // ─── Verificar que el ciudadano es socio de agua (rol_id = 3) ────────────
    const { data: citizenRole } = await supabase
      .from("citizen_roles")
      .select("rol_id, roles(id, codigo, nombre, descripcion)")
      .eq("citizen_id", citizen.id)
      .eq("rol_id", 3)
      .maybeSingle();

    if (!citizenRole) {
      return ciudadanoError("Acceso restringido. Solo los socios de agua pueden iniciar sesión.", 403);
    }

    // ─── Autenticar con Supabase Auth ─────────────────────────────────────────
    // signInWithPassword se llama con el cliente anónimo (no admin) para que
    // Supabase valide correctamente la contraseña de auth.users.
    const anonClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } }
    );

    const { data: session, error: authError } = await anonClient.auth.signInWithPassword({
      email: loginEmail,
      password: password.trim(),
    });

    if (authError || !session.session) {
      // No exponer si el problema es la contraseña o el usuario inexistente en auth
      return ciudadanoError("Credenciales incorrectas o cuenta no activada.", 401);
    }

    // ─── Persistir auth_user_id en citizens (inmediato, no lazy) ─────────────
    // Esto permite que todos los endpoints protegidos resuelvan al ciudadano
    // de forma rápida por índice en lugar de tener que usar la función PG.
    if (!citizen.auth_user_id) {
      supabase
        .from("citizens")
        .update({ auth_user_id: session.user.id })
        .eq("id", citizen.id)
        .then(() => {});
    }

    // ─── Obtener password_temp desde profiles ─────────────────────────────────
    const { data: profile } = await supabase
      .from("profiles")
      .select("password_temp")
      .eq("id", session.user.id)
      .maybeSingle();

    // ─── Contratos activos del ciudadano ──────────────────────────────────────
    const { data: contratos } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro")
      .eq("citizen_id", citizen.id)
      .eq("estado", "activo");

    return ciudadanoOk({
      access_token:  session.session.access_token,
      refresh_token: session.session.refresh_token,
      expires_in:    session.session.expires_in,
      token_type:    "Bearer",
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
    return ciudadanoError(e.message ?? "Error interno del servidor.", 500);
  }
}
