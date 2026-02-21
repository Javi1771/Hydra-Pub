"use server";

import { createClient } from "@/lib/supabase/server";
import { conceptoCargoSchema } from "./schema";
import type { ConceptoCargo } from "@/types/finance";

// ─── Types de respuesta (internos a este módulo) ──────────────────────────────

export interface ConceptoResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

export interface EstadisticasConceptos {
  total: number;
  activos: number;
  inactivos: number;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function obtenerConceptos(): Promise<ConceptoCargo[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("conceptos_cargo")
    .select("id, clave, descripcion, tipo, precio, activo, created_at, updated_at")
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return data as ConceptoCargo[];
}

export async function obtenerEstadisticasConceptos(): Promise<EstadisticasConceptos> {
  const supabase = await createClient();

  const { count: total } = await supabase
    .from("conceptos_cargo")
    .select("*", { count: "exact", head: true });

  const { count: activos } = await supabase
    .from("conceptos_cargo")
    .select("*", { count: "exact", head: true })
    .eq("activo", true);

  const { count: inactivos } = await supabase
    .from("conceptos_cargo")
    .select("*", { count: "exact", head: true })
    .eq("activo", false);

  return {
    total: total ?? 0,
    activos: activos ?? 0,
    inactivos: inactivos ?? 0,
  };
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function crearConcepto(
  formData: FormData
): Promise<ConceptoResult> {
  const raw = {
    clave: (formData.get("clave") as string | null)?.toUpperCase() ?? "",
    descripcion: formData.get("descripcion") as string,
    tipo: formData.get("tipo") as string,
    precio: formData.get("precio") as string,
  };

  const parsed = conceptoCargoSchema.safeParse(raw);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string;
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return {
      success: false,
      error: "Por favor corrige los errores en el formulario.",
      fieldErrors,
    };
  }

  const supabase = await createClient();

  const { error } = await supabase.from("conceptos_cargo").insert({
    clave: parsed.data.clave,
    descripcion: parsed.data.descripcion,
    tipo: parsed.data.tipo,
    precio: parsed.data.precio,
  });

  if (error) {
    if (error.message.includes("unique") || error.message.includes("duplicate")) {
      return {
        success: false,
        error: "La clave ya está en uso.",
        fieldErrors: { clave: ["Esta clave ya existe en el catálogo."] },
      };
    }
    return { success: false, error: `Error al crear concepto: ${error.message}` };
  }

  return { success: true };
}

export async function editarConcepto(
  id: string,
  formData: FormData
): Promise<ConceptoResult> {
  const raw = {
    clave: (formData.get("clave") as string | null)?.toUpperCase() ?? "",
    descripcion: formData.get("descripcion") as string,
    tipo: formData.get("tipo") as string,
    precio: formData.get("precio") as string,
  };

  const parsed = conceptoCargoSchema.safeParse(raw);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string;
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return {
      success: false,
      error: "Por favor corrige los errores en el formulario.",
      fieldErrors,
    };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("conceptos_cargo")
    .update({
      clave: parsed.data.clave,
      descripcion: parsed.data.descripcion,
      tipo: parsed.data.tipo,
      precio: parsed.data.precio,
    })
    .eq("id", id);

  if (error) {
    if (error.message.includes("unique") || error.message.includes("duplicate")) {
      return {
        success: false,
        error: "La clave ya está en uso.",
        fieldErrors: { clave: ["Esta clave ya existe en el catálogo."] },
      };
    }
    return { success: false, error: `Error al editar concepto: ${error.message}` };
  }

  return { success: true };
}

export async function desactivarConcepto(id: string): Promise<ConceptoResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("conceptos_cargo")
    .update({ activo: false })
    .eq("id", id);
  if (error) return { success: false, error: `Error al desactivar: ${error.message}` };
  return { success: true };
}

export async function activarConcepto(id: string): Promise<ConceptoResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("conceptos_cargo")
    .update({ activo: true })
    .eq("id", id);
  if (error) return { success: false, error: `Error al activar: ${error.message}` };
  return { success: true };
}
