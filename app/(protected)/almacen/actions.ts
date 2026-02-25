"use server";

import { createClient } from "@/lib/supabase/server";
import { materialSchema, salidaSchema, entradaSchema } from "./schema";
import type { Material, SalidaMaterial, EntradaMaterial, EstadisticasAlmacen, ProveedorEntrada } from "@/types/almacen";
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

/**
 * Todos los proveedores que hayan surtido el material alguna vez,
 * con su último precio registrado. Incluye proveedores con stock = 0.
 * Uso: modal de entrada (seleccionar proveedor existente o registrar nuevo).
 */
export async function obtenerProveedoresPrevios(material_id: string): Promise<ProveedorEntrada[]> {
  const supabase = await createClient();

  // Consultar en paralelo: entradas con proveedor + proveedor del propio material
  const [{ data: entradas }, { data: material }] = await Promise.all([
    supabase
      .from("entradas_material")
      .select("proveedor, costo_unitario, precio_venta, cantidad, cantidad_restante, created_at")
      .eq("material_id", material_id)
      .not("proveedor", "is", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("materiales")
      .select("proveedor")
      .eq("id", material_id)
      .single(),
  ]);

  const mapa = new Map<string, ProveedorEntrada>();

  // 1. Sembrar con el proveedor registrado en el material (si existe)
  //    Sirve aunque no haya entradas aún, o si el proveedor no aparece en ninguna entrada.
  if (material?.proveedor) {
    mapa.set(material.proveedor, {
      proveedor:         material.proveedor,
      costo_unitario:    null,
      precio_venta:      null,
      cantidad_total:    0,
      cantidad_restante: 0,
      ultima_entrada:    "",
    });
  }

  // 2. Sobreescribir / acumular con datos reales de entradas (más reciente = precio vigente)
  for (const row of (entradas ?? [])) {
    if (!row.proveedor) continue;
    if (!mapa.has(row.proveedor)) {
      mapa.set(row.proveedor, {
        proveedor:         row.proveedor,
        costo_unitario:    row.costo_unitario,
        precio_venta:      row.precio_venta,
        cantidad_total:    row.cantidad,
        cantidad_restante: row.cantidad_restante ?? row.cantidad,
        ultima_entrada:    row.created_at,
      });
    } else {
      const e = mapa.get(row.proveedor)!;
      // Si era solo del material (sin entradas), poblar con datos reales
      if (e.ultima_entrada === "") {
        e.costo_unitario = row.costo_unitario;
        e.precio_venta   = row.precio_venta;
        e.ultima_entrada = row.created_at;
      }
      e.cantidad_total    += row.cantidad;
      e.cantidad_restante += (row.cantidad_restante ?? row.cantidad);
    }
  }

  return Array.from(mapa.values());
}

export async function obtenerProveedoresMaterial(material_id: string): Promise<ProveedorEntrada[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("entradas_material")
    .select("proveedor, costo_unitario, precio_venta, cantidad, cantidad_restante, created_at")
    .eq("material_id", material_id)
    .not("proveedor", "is", null)
    .order("created_at", { ascending: false });

  if (!data || data.length === 0) return [];

  // Agrupar por proveedor. El primer registro (más reciente) define el precio vigente.
  const mapa = new Map<string, ProveedorEntrada>();
  for (const row of data) {
    if (!row.proveedor) continue;
    if (!mapa.has(row.proveedor)) {
      mapa.set(row.proveedor, {
        proveedor:          row.proveedor,
        costo_unitario:     row.costo_unitario,
        precio_venta:       row.precio_venta,
        cantidad_total:     row.cantidad,
        cantidad_restante:  row.cantidad_restante ?? row.cantidad,
        ultima_entrada:     row.created_at,
      });
    } else {
      const existing = mapa.get(row.proveedor)!;
      existing.cantidad_total     += row.cantidad;
      existing.cantidad_restante  += (row.cantidad_restante ?? row.cantidad);
    }
  }

  // Solo devolver proveedores con stock disponible
  return Array.from(mapa.values()).filter(p => p.cantidad_restante > 0);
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

  // Obtener el ID del material recién insertado para crear el lote inicial
  const { data: inserted, error } = await supabase
    .from("materiales")
    .insert({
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
    })
    .select("id")
    .single();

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

  // ── Crear lote inicial en entradas_material si hay existencias ──────────────
  // Esto garantiza que el stock inicial sea visible para FIFO y el control de
  // salidas por proveedor, exactamente igual que cualquier entrada posterior.
  if (parsed.data.existencias > 0 && inserted) {
    const costoTotal =
      parsed.data.costo_unitario != null
        ? parsed.data.costo_unitario * parsed.data.existencias
        : null;

    await supabase.from("entradas_material").insert({
      material_id:        inserted.id,
      codigo_material:    parsed.data.codigo,
      nombre_material:    parsed.data.nombre,
      unidad_medida:      parsed.data.unidad_medida,
      categoria:          parsed.data.categoria,
      cantidad:           parsed.data.existencias,
      cantidad_restante:  parsed.data.existencias,
      proveedor:          parsed.data.proveedor?.trim() || null,
      costo_unitario:     parsed.data.costo_unitario ?? null,
      costo_total:        costoTotal,
      precio_venta:       parsed.data.precio_venta ?? null,
      existencias_antes:  0,
      existencias_despues: parsed.data.existencias,
    });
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
  tipo_salida: string;
  proveedor_origen?: string | null;
  precio_venta_aplicado?: number | null;
  detalle_por_proveedor?: { proveedor: string; cantidad: number }[];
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
    material_id:            material.id,
    codigo_material:        material.codigo,
    nombre_material:        material.nombre,
    unidad_medida:          material.unidad_medida,
    categoria:              material.categoria,
    cantidad:               parsed.data.cantidad,
    motivo:                 parsed.data.motivo,
    solicitante:            parsed.data.solicitante,
    orden_trabajo:          parsed.data.orden_trabajo,
    observaciones:          parsed.data.observaciones ?? null,
    existencias_antes,
    existencias_despues,
    tipo_salida:             parsed.data.tipo_salida,
    proveedor_origen:        parsed.data.proveedor_origen ?? null,
    precio_venta_aplicado:   parsed.data.precio_venta_aplicado ?? null,
    detalle_por_proveedor:   parsed.data.detalle_por_proveedor?.length
                               ? parsed.data.detalle_por_proveedor
                               : null,
  });

  if (salidaErr) return { success: false, error: salidaErr.message };

  // ── FIFO: reducir cantidad_restante por proveedor ──────────────────────────
  const detalleProveedores = parsed.data.detalle_por_proveedor ?? [];

  for (const item of detalleProveedores) {
    let porDescontar = item.cantidad;

    // Obtener lotes de este proveedor en orden FIFO (más antiguos primero)
    const { data: lotes, error: lotesErr } = await supabase
      .from("entradas_material")
      .select("id, cantidad_restante")
      .eq("material_id", material.id)
      .eq("proveedor", item.proveedor)
      .gt("cantidad_restante", 0)
      .order("created_at", { ascending: true });

    if (lotesErr) return { success: false, error: lotesErr.message };

    for (const lote of lotes ?? []) {
      if (porDescontar <= 0) break;
      const aDescontar = Math.min(porDescontar, lote.cantidad_restante);
      const { error: loteErr } = await supabase
        .from("entradas_material")
        .update({ cantidad_restante: lote.cantidad_restante - aDescontar })
        .eq("id", lote.id);
      if (loteErr) return { success: false, error: loteErr.message };
      porDescontar -= aDescontar;
    }
  }

  // ── FIFO: reducir cantidad_restante de lotes sin proveedor ────────────────
  // Se aplica cuando parte (o toda) la cantidad se tomó fuera del desglose
  // por proveedor (stock legacy o sin proveedor asignado).
  const sumDesglose = detalleProveedores.reduce((s, d) => s + d.cantidad, 0);
  const sinProveedorCantidad = parsed.data.cantidad - sumDesglose;

  if (sinProveedorCantidad > 0) {
    let porDescontar = sinProveedorCantidad;

    const { data: lotesSinProv, error: lotesSinProvErr } = await supabase
      .from("entradas_material")
      .select("id, cantidad_restante")
      .eq("material_id", material.id)
      .is("proveedor", null)
      .gt("cantidad_restante", 0)
      .order("created_at", { ascending: true });

    if (lotesSinProvErr) return { success: false, error: lotesSinProvErr.message };

    for (const lote of lotesSinProv ?? []) {
      if (porDescontar <= 0) break;
      const aDescontar = Math.min(porDescontar, lote.cantidad_restante);
      const { error: loteErr } = await supabase
        .from("entradas_material")
        .update({ cantidad_restante: lote.cantidad_restante - aDescontar })
        .eq("id", lote.id);
      if (loteErr) return { success: false, error: loteErr.message };
      porDescontar -= aDescontar;
    }
  }

  // Actualizar existencias totales del material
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
  precio_venta?: number | null;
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
    material_id:    material.id,
    codigo_material: material.codigo,
    nombre_material: material.nombre,
    unidad_medida:  material.unidad_medida,
    categoria:      material.categoria,
    cantidad:           parsed.data.cantidad,
    cantidad_restante:  parsed.data.cantidad,   // Inicia igual a la cantidad ingresada
    proveedor:          parsed.data.proveedor?.trim() || null,
    costo_unitario:     parsed.data.costo_unitario ?? null,
    costo_total,
    precio_venta:       parsed.data.precio_venta ?? null,
    observaciones:      parsed.data.observaciones || null,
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
