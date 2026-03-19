"use server";

import { createClient } from "@/lib/supabase/server";
import type { CooperacionSocio, MetodoPago } from "@/types/finance";

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface CooperacionMayor {
  id: string;
  clave: string;
  descripcion: string;
  precio: string;
  duracion_meses: number | null;
  fecha_inicio_cobro: string | null;
  total_socios: number;
  socios_completados: number;
  monto_total_global: string;
  monto_pagado_global: string;
}

export interface CooperacionSocioDetalle extends CooperacionSocio {
  socio_nombre: string;
  direccion_suministro: string;
  numero_contrato: string;
}

export interface PagoCooperacionResult {
  success: boolean;
  error?: string;
  recibo_id?: string;
}

export interface RegistrarPagoInput {
  cooperacion_socio_id: string;
  monto: number;
  metodo_pago: MetodoPago;
  notas?: string;
  comprobante_url?: string;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

/**
 * Devuelve todos los conceptos tipo 'cooperacion' con precio >= 1000,
 * incluyendo resumen de avance global.
 */
export async function obtenerCooperacionesMayores(): Promise<CooperacionMayor[]> {
  const supabase = await createClient();

  const { data: conceptos, error } = await supabase
    .from("conceptos_cargo")
    .select("id, clave, descripcion, precio, duracion_meses, fecha_inicio_cobro")
    .eq("tipo", "cooperacion")
    .eq("activo", true)
    .gte("precio", 1000)
    .order("created_at", { ascending: false });

  if (error || !conceptos?.length) return [];

  const conceptoIds = conceptos.map((c: any) => c.id as string);

  const { data: sociosRows } = await supabase
    .from("cooperacion_socios")
    .select("concepto_id, estado, monto_total, monto_pagado")
    .in("concepto_id", conceptoIds);

  const resumenMap: Record<string, {
    total_socios: number;
    socios_completados: number;
    monto_total_global: number;
    monto_pagado_global: number;
  }> = {};

  (sociosRows ?? []).forEach((row: any) => {
    if (!resumenMap[row.concepto_id]) {
      resumenMap[row.concepto_id] = {
        total_socios: 0,
        socios_completados: 0,
        monto_total_global: 0,
        monto_pagado_global: 0,
      };
    }
    const r = resumenMap[row.concepto_id];
    r.total_socios++;
    if (row.estado === "completado") r.socios_completados++;
    r.monto_total_global  += Number(row.monto_total);
    r.monto_pagado_global += Number(row.monto_pagado);
  });

  return conceptos.map((c: any) => {
    const r = resumenMap[c.id] ?? {
      total_socios: 0,
      socios_completados: 0,
      monto_total_global: 0,
      monto_pagado_global: 0,
    };
    return {
      id:                   c.id,
      clave:                c.clave,
      descripcion:          c.descripcion,
      precio:               c.precio,
      duracion_meses:       c.duracion_meses,
      fecha_inicio_cobro:   c.fecha_inicio_cobro,
      total_socios:         r.total_socios,
      socios_completados:   r.socios_completados,
      monto_total_global:   String(Math.round(r.monto_total_global  * 100) / 100),
      monto_pagado_global:  String(Math.round(r.monto_pagado_global * 100) / 100),
    };
  });
}

/**
 * Devuelve los socios asignados a una cooperación mayor con datos del contrato y ciudadano.
 */
export async function obtenerSociosPorCooperacion(
  concepto_id: string
): Promise<CooperacionSocioDetalle[]> {
  const supabase = await createClient();

  const { data: socios, error } = await supabase
    .from("cooperacion_socios")
    .select("*")
    .eq("concepto_id", concepto_id)
    .order("created_at", { ascending: true });

  if (error || !socios?.length) return [];

  const contratoIds = [...new Set(socios.map((s: any) => s.contrato_id as string))];

  const { data: contratosData } = await supabase
    .from("contratos")
    .select("id, numero_contrato, direccion_suministro, citizen_id")
    .in("id", contratoIds);

  const citizenIds = [
    ...new Set((contratosData ?? []).map((c: any) => c.citizen_id).filter(Boolean)),
  ] as string[];

  const { data: citizensData } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos")
    .in("id", citizenIds);

  const ciudadanosMap: Record<string, string> = {};
  (citizensData ?? []).forEach((c: any) => {
    ciudadanosMap[c.id] = `${c.nombre} ${c.apellidos}`.trim();
  });

  const contratosMap: Record<string, { direccion: string; citizen_id: string; numero: string }> = {};
  (contratosData ?? []).forEach((c: any) => {
    contratosMap[c.id] = {
      direccion:  c.direccion_suministro ?? "",
      citizen_id: c.citizen_id,
      numero:     c.numero_contrato ?? "",
    };
  });

  return socios.map((s: any) => {
    const contrato = contratosMap[s.contrato_id];
    return {
      ...s,
      socio_nombre:         contrato ? (ciudadanosMap[contrato.citizen_id] ?? "Sin titular") : "Sin titular",
      direccion_suministro: contrato?.direccion ?? "",
      numero_contrato:      contrato?.numero    ?? "",
    } as CooperacionSocioDetalle;
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

/**
 * Registra un pago manual para una cooperación mayor:
 * 1. Valida el monto
 * 2. Crea un recibo de tipo 'cooperacion'
 * 3. Crea el detalle_recibo con campos congelados (HYD-19)
 * 4. Actualiza cooperacion_socios (monto_pagado, estado)
 */
export async function registrarPagoCooperacion(
  input: RegistrarPagoInput
): Promise<PagoCooperacionResult> {
  if (!input.cooperacion_socio_id) {
    return { success: false, error: "ID de asignación requerido." };
  }
  if (!input.monto || input.monto <= 0) {
    return { success: false, error: "El monto debe ser mayor a cero." };
  }
  if (!input.metodo_pago) {
    return { success: false, error: "El método de pago es obligatorio." };
  }

  const supabase = await createClient();

  // Obtener el registro cooperacion_socios
  const { data: coopSocio, error: fetchError } = await supabase
    .from("cooperacion_socios")
    .select("*, conceptos_cargo!inner(clave, descripcion, tipo, precio)")
    .eq("id", input.cooperacion_socio_id)
    .single();

  if (fetchError || !coopSocio) {
    return { success: false, error: "Asignación no encontrada." };
  }

  const pendiente =
    Math.round((Number(coopSocio.monto_total) - Number(coopSocio.monto_pagado)) * 100) / 100;

  // Cooperaciones >= $1,000: pago en una sola exhibición
  const esMayor = Number(coopSocio.monto_total) >= 1000;
  if (esMayor && Math.abs(input.monto - pendiente) > 0.01) {
    return {
      success: false,
      error: `Esta cooperación debe pagarse en una sola exhibición. El monto debe ser exactamente ${new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(pendiente)}.`,
    };
  }

  if (input.monto > pendiente) {
    return {
      success: false,
      error: `El monto no puede superar el saldo pendiente ($${pendiente.toFixed(2)}).`,
    };
  }

  const concepto = coopSocio.conceptos_cargo as any;
  const ahora    = new Date().toISOString();
  const periodo  = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  // Buscar si ya existe un recibo pendiente para esta cooperación (creado al asignar)
  // Step 1: recibos pendientes de tipo cooperacion para este contrato
  const { data: recibosPendientes } = await supabase
    .from("recibos")
    .select("id")
    .eq("contrato_id", coopSocio.contrato_id)
    .eq("tipo", "cooperacion")
    .eq("estado", "pendiente");

  let reciboId: string | null = null;

  if (recibosPendientes?.length) {
    const pendientesIds = recibosPendientes.map((r: any) => r.id as string);
    // Step 2: filtrar por concepto_id en detalle_recibo
    const { data: detalleRow } = await supabase
      .from("detalle_recibo")
      .select("recibo_id")
      .eq("concepto_id", coopSocio.concepto_id)
      .in("recibo_id", pendientesIds)
      .maybeSingle();
    reciboId = detalleRow?.recibo_id ?? null;
  }

  if (reciboId) {
    // Marcar el recibo pendiente pre-existente como pagado
    const { error: updErr } = await supabase
      .from("recibos")
      .update({
        estado:      "pagado",
        pagado_en:   ahora,
        metodo_pago: input.metodo_pago,
        notas:       input.notas ?? null,
        ...(input.comprobante_url ? { comprobante_url: input.comprobante_url } : {}),
      })
      .eq("id", reciboId);

    if (updErr) return { success: false, error: `Error al actualizar recibo: ${updErr.message}` };
  } else {
    // No existe recibo pendiente: crear uno nuevo ya en estado pagado (flujo legado)
    const { data: recibo, error: reciboError } = await supabase
      .from("recibos")
      .insert({
        contrato_id:     coopSocio.contrato_id,
        periodo,
        tipo:            "cooperacion",
        total:           input.monto,
        estado:          "pagado",
        pagado_en:       ahora,
        metodo_pago:     input.metodo_pago,
        notas:           input.notas ?? null,
        ...(input.comprobante_url ? { comprobante_url: input.comprobante_url } : {}),
      })
      .select("id")
      .single();

    if (reciboError || !recibo) {
      return { success: false, error: `Error al crear recibo: ${reciboError?.message}` };
    }

    const { error: detalleError } = await supabase.from("detalle_recibo").insert({
      recibo_id:                recibo.id,
      concepto_id:              coopSocio.concepto_id,
      concepto_clave:           concepto.clave,
      concepto_descripcion:     concepto.descripcion,
      tipo_concepto:            concepto.tipo,
      precio_unitario_aplicado: input.monto,
      cantidad:                 1,
      subtotal:                 input.monto,
    });

    if (detalleError) {
      return { success: false, error: `Error al crear detalle: ${detalleError.message}` };
    }

    reciboId = recibo.id;
  }

  // Actualizar cooperacion_socios
  const nuevoPagado  = Math.round((Number(coopSocio.monto_pagado) + input.monto) * 100) / 100;
  const nuevoFacturado = Math.round((Number(coopSocio.monto_facturado) + input.monto) * 100) / 100;
  const nuevoEstado  = nuevoPagado >= Number(coopSocio.monto_total) ? "completado" : "parcial";

  const { error: updateError } = await supabase
    .from("cooperacion_socios")
    .update({
      monto_pagado:    nuevoPagado,
      monto_facturado: nuevoFacturado,
      estado:          nuevoEstado,
    })
    .eq("id", input.cooperacion_socio_id);

  if (updateError) {
    return { success: false, error: `Error al actualizar saldo: ${updateError.message}` };
  }

  return { success: true, recibo_id: reciboId ?? undefined };
}

/**
 * Busca el recibo pagado asociado a una cooperación mayor.
 * Recibe contrato_id y concepto_id directamente (ya disponibles en el cliente)
 * para evitar un roundtrip extra.
 *
 * Estrategia:
 *   1. Busca recibos pagados tipo 'cooperacion' para el contrato, ordenados por fecha desc.
 *   2. Intenta coincidencia exacta por concepto_id en detalle_recibo.
 *   3. Fallback: devuelve el más reciente si no hay coincidencia exacta
 *      (cubre casos donde detalle_recibo.concepto_id fue null al crear el recibo).
 */
export async function obtenerReciboIdCooperacion(
  contrato_id: string,
  concepto_id: string,
): Promise<string | null> {
  const supabase = await createClient();

  const { data: recibos } = await supabase
    .from("recibos")
    .select("id")
    .eq("contrato_id", contrato_id)
    .eq("tipo", "cooperacion")
    .eq("estado", "pagado")
    .order("pagado_en", { ascending: false });

  if (!recibos?.length) return null;

  const reciboIds = recibos.map((r: any) => r.id as string);

  // Coincidencia exacta por concepto_id en detalle_recibo
  const { data: detalle } = await supabase
    .from("detalle_recibo")
    .select("recibo_id")
    .eq("concepto_id", concepto_id)
    .in("recibo_id", reciboIds)
    .maybeSingle();

  if (detalle?.recibo_id) return detalle.recibo_id;

  // Fallback: recibo pagado más reciente de tipo cooperacion para este contrato
  return reciboIds[0] ?? null;
}
