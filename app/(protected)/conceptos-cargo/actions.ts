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
    .select("id, clave, descripcion, tipo, precio, activo, duracion_meses, fecha_inicio_cobro, created_at, updated_at")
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
    clave:              (formData.get("clave") as string | null)?.toUpperCase() ?? "",
    descripcion:        formData.get("descripcion") as string,
    tipo:               formData.get("tipo") as string,
    precio:             formData.get("precio") as string,
    duracion_meses:     formData.get("duracion_meses") as string | null,
    fecha_inicio_cobro: formData.get("fecha_inicio_cobro") as string | null,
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

  // Validar conflicto de mes para cooperaciones pequeñas antes de insertar
  if (parsed.data.tipo === "cooperacion" && Number(parsed.data.precio) < 1000 && parsed.data.fecha_inicio_cobro) {
    const mesInicio = parsed.data.fecha_inicio_cobro.slice(0, 7);
    const { data: coopMismoMes } = await supabase
      .from("cooperacion_socios")
      .select("id")
      .neq("estado", "completado")
      .gte("fecha_inicio", mesInicio + "-01")
      .lte("fecha_inicio", mesInicio + "-31")
      .limit(1);

    if (coopMismoMes && coopMismoMes.length > 0) {
      return {
        success: false,
        error: `Ya existe una cooperación pequeña con cobro en ${mesInicio}. Las cooperaciones menores a $1,000 deben iniciar en meses distintos.`,
        fieldErrors: { fecha_inicio_cobro: ["Ya hay una cooperación pequeña activa en este mes."] },
      };
    }
  }

  const { data: concepto, error } = await supabase
    .from("conceptos_cargo")
    .insert({
      clave:              parsed.data.clave,
      descripcion:        parsed.data.descripcion,
      tipo:               parsed.data.tipo,
      precio:             parsed.data.precio,
      duracion_meses:     parsed.data.duracion_meses ?? null,
      fecha_inicio_cobro: parsed.data.fecha_inicio_cobro ?? null,
    })
    .select("id, clave, descripcion, precio, duracion_meses, fecha_inicio_cobro, tipo")
    .single();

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

  // Si es cooperación, asignar automáticamente a todos los contratos activos
  if (parsed.data.tipo === "cooperacion" && concepto) {
    const assignError = await asignarCooperacionAContratos(supabase, concepto);
    if (assignError) {
      return { success: false, error: `Concepto creado, pero error al asignar socios: ${assignError}` };
    }
  }

  return { success: true };
}

async function asignarCooperacionAContratos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  concepto: {
    id:                 string;
    clave:              string;
    descripcion:        string;
    precio:             string;
    duracion_meses:     number | null;
    fecha_inicio_cobro: string | null;
  }
): Promise<string | null> {
  const { data: contratos, error: contratoError } = await supabase
    .from("contratos")
    .select("id")
    .eq("estado", "activo");

  if (contratoError) return contratoError.message;
  if (!contratos?.length) return null;

  const duracion    = concepto.duracion_meses ?? 1;
  const precio      = Number(concepto.precio);
  const cuota       = Math.round((precio / duracion) * 100) / 100;
  const fechaInicio = concepto.fecha_inicio_cobro ?? new Date().toISOString().slice(0, 10);

  const periodo     = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const fechaFin = new Date(fechaInicio);
  fechaFin.setMonth(fechaFin.getMonth() + duracion);
  const fechaFinStr = fechaFin.toISOString().slice(0, 10);

  const rows = contratos.map((c: { id: string }) => ({
    concepto_id:   concepto.id,
    contrato_id:   c.id,
    monto_total:   precio,
    cuota_mensual: cuota,
    fecha_inicio:  fechaInicio,
    fecha_fin:     fechaFinStr,
    estado:        "pendiente",
  }));

  const { error } = await supabase.from("cooperacion_socios").upsert(rows, {
    onConflict: "concepto_id,contrato_id",
    ignoreDuplicates: true,
  });
  if (error) return error.message;

  // Para cooperaciones grandes (precio >= 1000): crear recibo pendiente por contrato
  // para que aparezca en Caja y pueda cobrarse directamente.
  if (precio >= 1000) {
    for (const c of contratos) {
      const { data: recibo, error: reciboErr } = await supabase
        .from("recibos")
        .insert({
          contrato_id: c.id,
          periodo,
          tipo:        "cooperacion",
          total:       precio,
          estado:      "pendiente",
        })
        .select("id")
        .single();

      if (reciboErr || !recibo) continue;

      await supabase.from("detalle_recibo").insert({
        recibo_id:                recibo.id,
        concepto_id:              concepto.id,
        concepto_clave:           concepto.clave,        // congelado — HYD-19
        concepto_descripcion:     concepto.descripcion,  // congelado
        tipo_concepto:            "cooperacion",
        precio_unitario_aplicado: precio,
        cantidad:                 1,
        subtotal:                 precio,
      });
    }
  }

  return null;
}

export async function editarConcepto(
  id: string,
  formData: FormData
): Promise<ConceptoResult> {
  const raw = {
    clave:              (formData.get("clave") as string | null)?.toUpperCase() ?? "",
    descripcion:        formData.get("descripcion") as string,
    tipo:               formData.get("tipo") as string,
    precio:             formData.get("precio") as string,
    duracion_meses:     formData.get("duracion_meses") as string | null,
    fecha_inicio_cobro: formData.get("fecha_inicio_cobro") as string | null,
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
      clave:              parsed.data.clave,
      descripcion:        parsed.data.descripcion,
      tipo:               parsed.data.tipo,
      precio:             parsed.data.precio,
      duracion_meses:     parsed.data.duracion_meses ?? null,
      fecha_inicio_cobro: parsed.data.fecha_inicio_cobro ?? null,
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
