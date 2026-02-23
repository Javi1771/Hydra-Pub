"use server";

import { createClient } from "@/lib/supabase/server";
import { materialSchema, salidaSchema, entradaSchema } from "./schema";
import type { Material, SalidaMaterial, EntradaMaterial, EstadisticasAlmacen } from "@/types/almacen";
import { getEstadoStock } from "@/types/almacen";

// ─── Tipos de respuesta (internos al módulo) ──────────────────────────────────

export interface ActionResult {
  success: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function obtenerEstadisticasAlmacen(): Promise<EstadisticasAlmacen> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("materiales")
    .select("existencias, stock_minimo")
    .eq("activo", true);

  if (!data) return { total: 0, optimo: 0, minimo: 0, critico: 0 };

  let optimo = 0, minimo = 0, critico = 0;
  for (const m of data) {
    const estado = getEstadoStock(m.existencias, m.stock_minimo);
    if (estado === "optimo")  optimo++;
    else if (estado === "minimo") minimo++;
    else critico++;
  }

  return { total: data.length, optimo, minimo, critico };
}

export async function obtenerMateriales(): Promise<Material[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("materiales")
    .select("*")
    .eq("activo", true)
    .order("nombre", { ascending: true });

  return (data as Material[]) ?? [];
}

export async function obtenerSalidas(): Promise<SalidaMaterial[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("salidas_material")
    .select("*")
    .order("created_at", { ascending: false });

  return (data as SalidaMaterial[]) ?? [];
}

export async function obtenerEntradas(): Promise<EntradaMaterial[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("entradas_material")
    .select("*")
    .order("created_at", { ascending: false });

  return (data as EntradaMaterial[]) ?? [];
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function registrarMaterial(
  payload: unknown
): Promise<ActionResult> {
  const parsed = materialSchema.safeParse(payload);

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

  const { error } = await supabase.from("materiales").insert({
    codigo:        parsed.data.codigo,
    nombre:        parsed.data.nombre,
    descripcion:   parsed.data.descripcion ?? null,
    categoria:     parsed.data.categoria,
    unidad_medida: parsed.data.unidad_medida,
    ubicacion:     parsed.data.ubicacion ?? null,
    proveedor:     parsed.data.proveedor ?? null,
    existencias:   parsed.data.existencias,
    stock_minimo:  parsed.data.stock_minimo,
    stock_maximo:  parsed.data.stock_maximo,
  });

  if (error) {
    if (error.message.includes("unique") || error.message.includes("duplicate")) {
      return {
        success: false,
        error: "El código ya está registrado.",
        fieldErrors: { codigo: ["Este código ya existe en el sistema."] },
      };
    }
    return { success: false, error: `Error al registrar material: ${error.message}` };
  }

  return { success: true };
}

export async function registrarSalida(payload: {
  material_id: string;
  cantidad: number;
  motivo: string;
  solicitante: string;
  orden_trabajo: string;
  observaciones?: string;
}): Promise<ActionResult> {
  const parsed = salidaSchema.safeParse(payload);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string;
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return {
      success: false,
      error: "Por favor corrige los errores.",
      fieldErrors,
    };
  }

  const supabase = await createClient();

  // Leer material actual (con bloqueo implícito en Postgres)
  const { data: material, error: matError } = await supabase
    .from("materiales")
    .select("id, codigo, nombre, unidad_medida, categoria, existencias")
    .eq("id", parsed.data.material_id)
    .eq("activo", true)
    .single();

  if (matError || !material) {
    return { success: false, error: "Material no encontrado o inactivo." };
  }

  if (parsed.data.cantidad > material.existencias) {
    return {
      success: false,
      error: "La cantidad solicitada supera las existencias disponibles.",
      fieldErrors: {
        cantidad: [
          `Solo hay ${material.existencias} unidades disponibles.`,
        ],
      },
    };
  }

  const existencias_antes   = material.existencias;
  const existencias_despues = material.existencias - parsed.data.cantidad;

  // Registrar la salida (campos congelados — HYD-62)
  const { error: salidaErr } = await supabase.from("salidas_material").insert({
    material_id:          material.id,
    codigo_material:      material.codigo,
    nombre_material:      material.nombre,
    unidad_medida:        material.unidad_medida,
    categoria:            material.categoria,
    cantidad:             parsed.data.cantidad,
    motivo:               parsed.data.motivo,
    solicitante:          parsed.data.solicitante,
    orden_trabajo:        parsed.data.orden_trabajo,
    observaciones:        parsed.data.observaciones ?? null,
    existencias_antes,
    existencias_despues,
  });

  if (salidaErr) return { success: false, error: salidaErr.message };

  // Actualizar existencias del material
  const { error: updateErr } = await supabase
    .from("materiales")
    .update({ existencias: existencias_despues })
    .eq("id", material.id);

  if (updateErr) return { success: false, error: updateErr.message };

  return { success: true };
}

export async function registrarEntrada(payload: {
  material_id: string;
  cantidad: number;
  proveedor?: string;
  costo_unitario?: number | null;
  observaciones?: string;
}): Promise<ActionResult> {
  const parsed = entradaSchema.safeParse(payload);

  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string;
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return {
      success: false,
      error: "Por favor corrige los errores.",
      fieldErrors,
    };
  }

  const supabase = await createClient();

  const { data: material, error: matError } = await supabase
    .from("materiales")
    .select("id, codigo, nombre, unidad_medida, categoria, existencias")
    .eq("id", parsed.data.material_id)
    .eq("activo", true)
    .single();

  if (matError || !material) {
    return { success: false, error: "Material no encontrado o inactivo." };
  }

  const existencias_antes   = material.existencias;
  const existencias_despues = material.existencias + parsed.data.cantidad;

  const costo_total =
    parsed.data.costo_unitario != null
      ? parsed.data.costo_unitario * parsed.data.cantidad
      : null;

  // Registrar la entrada (campos congelados — HYD-62)
  const { error: entradaErr } = await supabase.from("entradas_material").insert({
    material_id:          material.id,
    codigo_material:      material.codigo,
    nombre_material:      material.nombre,
    unidad_medida:        material.unidad_medida,
    categoria:            material.categoria,
    cantidad:             parsed.data.cantidad,
    proveedor:            parsed.data.proveedor?.trim() || null,
    costo_unitario:       parsed.data.costo_unitario ?? null,
    costo_total,
    observaciones:        parsed.data.observaciones || null,
    existencias_antes,
    existencias_despues,
  });

  if (entradaErr) return { success: false, error: entradaErr.message };

  const { error: updateErr } = await supabase
    .from("materiales")
    .update({ existencias: existencias_despues })
    .eq("id", material.id);

  if (updateErr) return { success: false, error: updateErr.message };

  return { success: true };
}
