/**
 * GET /api/v1/socios/buscar
 *
 * Identifica a un socio por CURP, número de contrato o teléfono.
 * Este es el punto de entrada para el sistema externo por usuario:
 * el socio ingresa su CURP o número de contrato y el sistema obtiene
 * su contrato_id para las demás consultas.
 *
 * Query params (al menos uno requerido):
 *   curp             — 18 caracteres (se normaliza a mayúsculas)
 *   numero_contrato  — ej. "HY-001"
 *   telefono         — número de teléfono registrado
 *
 * Response 200:
 *   {
 *     contrato_id, numero_contrato,
 *     socio_nombre, socio_telefono, socio_email,
 *     direccion_suministro,
 *     contratos: [ ... ]   ← si el ciudadano tiene >1 contrato activo
 *   }
 *
 * Response 404: socio no encontrado
 */

import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateApiKey, apiError, apiOk } from "../../_lib/auth";

export async function GET(request: NextRequest) {
  const authError = await validateApiKey(request, "read");
  if (authError) return authError;

  const { searchParams } = request.nextUrl;
  const curp            = searchParams.get("curp")?.toUpperCase().trim();
  const numero_contrato = searchParams.get("numero_contrato")?.trim();
  const telefono        = searchParams.get("telefono")?.trim();

  if (!curp && !numero_contrato && !telefono) {
    return apiError("Se requiere al menos uno: curp, numero_contrato o telefono.", 400);
  }

  try {
    const supabase = createAdminClient();

    // ── Buscar por número de contrato (más directo) ────────────────────────
    if (numero_contrato) {
      const { data: contrato, error } = await supabase
        .from("contratos")
        .select("id, numero_contrato, direccion_suministro, citizen_id, estado")
        .eq("numero_contrato", numero_contrato)
        .eq("estado", "activo")
        .single();

      if (error || !contrato) {
        return apiError("No se encontró un contrato activo con ese número.", 404);
      }

      const citizen = await fetchCitizen(supabase, contrato.citizen_id);
      return apiOk(buildResponse([{ ...contrato, citizen }]));
    }

    // ── Buscar por CURP o teléfono → citizens → contratos ─────────────────
    let citizenQuery = supabase
      .from("citizens")
      .select("id, nombre, apellidos, curp, telefono, email");

    if (curp)     citizenQuery = citizenQuery.eq("curp", curp);
    if (telefono) citizenQuery = citizenQuery.eq("telefono", telefono);

    const { data: citizens, error: citizenErr } = await citizenQuery.limit(5);

    if (citizenErr || !citizens?.length) {
      return apiError("No se encontró ningún socio con esos datos.", 404);
    }

    // Buscar contratos activos para esos ciudadanos
    const citizenIds = citizens.map((c: any) => c.id);
    const { data: contratos, error: contratoErr } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, citizen_id, estado")
      .in("citizen_id", citizenIds)
      .eq("estado", "activo");

    if (contratoErr || !contratos?.length) {
      return apiError("El socio no tiene contratos activos.", 404);
    }

    const citizenMap: Record<string, any> = {};
    citizens.forEach((c: any) => { citizenMap[c.id] = c; });

    const rows = contratos.map((c: any) => ({
      ...c,
      citizen: citizenMap[c.citizen_id] ?? null,
    }));

    return apiOk(buildResponse(rows));
  } catch (e: any) {
    return apiError(e.message ?? "Error interno", 500);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchCitizen(supabase: any, citizen_id: string) {
  const { data } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos, curp, telefono, email")
    .eq("id", citizen_id)
    .single();
  return data ?? null;
}

function buildResponse(rows: any[]) {
  const contratos = rows.map((r: any) => ({
    contrato_id:          r.id,
    numero_contrato:      r.numero_contrato,
    direccion_suministro: r.direccion_suministro ?? null,
    socio_nombre:         r.citizen ? `${r.citizen.nombre} ${r.citizen.apellidos}`.trim() : "Sin titular",
    socio_telefono:       r.citizen?.telefono ?? null,
    socio_email:          r.citizen?.email    ?? null,
    curp:                 r.citizen?.curp     ?? null,
  }));

  // Si solo hay un contrato, aplanar la respuesta para comodidad del cliente
  if (contratos.length === 1) {
    return { encontrado: true, ...contratos[0], contratos };
  }

  return {
    encontrado:    true,
    socio_nombre:  contratos[0].socio_nombre,
    socio_telefono: contratos[0].socio_telefono,
    socio_email:   contratos[0].socio_email,
    curp:          contratos[0].curp,
    contratos,
    nota: "El socio tiene más de un contrato activo. Usa contrato_id del listado.",
  };
}
