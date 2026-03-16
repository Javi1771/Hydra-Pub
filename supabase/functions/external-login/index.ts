/**
 * Edge Function: external-login
 * POST /external-login
 *
 * Autenticación para sistemas externos (ej. app móvil de ciudadanos).
 * No requiere JWT — es el endpoint público de login.
 *
 * Body: { "identifier": "CIU-001" | "correo@ejemplo.com", "password": "..." }
 *
 * Lógica de identificación:
 *   · Si identifier contiene "@" → es email real
 *   · Si no → es folio. Se convierte a email sintético:
 *     folio.toLowerCase().replace(/[^a-z0-9]/g, '') + '@bunker.local'
 *     Ejemplo: "CIU-001" → "ciu001@bunker.local"
 *
 * Respuesta 200:
 *   { access_token, refresh_token, expires_in, user: { id, email, roles, citizen } }
 *
 * Respuesta 401:
 *   { error: "Credenciales incorrectas" }
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

Deno.serve(async (req: Request) => {
  // ─── Preflight CORS ──────────────────────────────────────────────────────────
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ error: "Método no permitido." }, 405);
  }

  // ─── Parsear body ────────────────────────────────────────────────────────────
  let body: { identifier?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body JSON inválido." }, 400);
  }

  const { identifier, password } = body;

  if (!identifier?.trim()) {
    return json({ error: "El campo 'identifier' es requerido (email o folio)." }, 400);
  }
  if (!password?.trim()) {
    return json({ error: "El campo 'password' es requerido." }, 400);
  }

  // ─── Detectar tipo de identifier ─────────────────────────────────────────────
  const isEmail = identifier.includes("@");
  const loginEmail = isEmail
    ? identifier.trim().toLowerCase()
    : `${identifier.trim().toLowerCase().replace(/[^a-z0-9]/g, "")}@bunker.local`;

  // ─── Clientes Supabase ────────────────────────────────────────────────────────
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey     = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // Anon client: para validar credenciales (respeta rate-limiting de GoTrue)
  const anonClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false },
  });

  // Admin client: solo para consultar datos de citizen después de autenticar
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ─── Autenticar ───────────────────────────────────────────────────────────────
  const { data: session, error: authError } = await anonClient.auth.signInWithPassword({
    email: loginEmail,
    password: password.trim(),
  });

  if (authError || !session?.session) {
    // No revelar si el problema es contraseña incorrecta o cuenta inexistente
    return json({ error: "Credenciales incorrectas." }, 401);
  }

  const { user } = session;

  // ─── Datos del ciudadano (opcional, best-effort) ──────────────────────────────
  let citizen: Record<string, string | null> | null = null;

  try {
    // 1. Buscar por auth_user_id (rápido, índice directo)
    const { data: byId } = await adminClient
      .from("citizens")
      .select("id, nombre, apellidos, folio, email")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (byId) {
      citizen = byId;
    } else {
      // 2. Fallback: función PG que resuelve por email real o sintético
      const { data: rows } = await adminClient.rpc("resolve_citizen_by_auth_email", {
        p_email: user.email ?? loginEmail,
      });
      citizen = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;

      // Persistir auth_user_id para futuros requests (background, no bloquea)
      if (citizen && !byId) {
        adminClient
          .from("citizens")
          .update({ auth_user_id: user.id })
          .eq("id", citizen.id)
          .then(() => {});
      }
    }
  } catch {
    // No fallar el login por no poder resolver el citizen
    citizen = null;
  }

  // ─── Respuesta ────────────────────────────────────────────────────────────────
  return json({
    access_token:  session.session.access_token,
    refresh_token: session.session.refresh_token,
    expires_in:    session.session.expires_in,
    user: {
      id:    user.id,
      email: user.email,
      roles: (user.app_metadata?.roles as string[]) ?? ["ciudadano"],
      citizen: citizen
        ? {
            id:        citizen.id,
            nombre:    citizen.nombre,
            apellidos: citizen.apellidos ?? null,
            folio:     citizen.folio     ?? null,
          }
        : null,
    },
  }, 200);
});

// ─── Helper ───────────────────────────────────────────────────────────────────
function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}
