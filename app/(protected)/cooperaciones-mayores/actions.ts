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
  es_pago_completo?: boolean;
}

export interface HistorialPago {
  id: string;
  recibo_id: string | null;
  monto: number;
  metodo_pago: MetodoPago;
  created_at: string;
  notas: string | null;
}

export interface RegistrarPagoInput {
  cooperacion_socio_id: string;
  monto: number;
  metodo_pago: MetodoPago;
  notas?: string;
  comprobante_url?: string;
}

export interface LineaDesglose {
  concepto_descripcion: string;
  tipo_concepto: string;
  subtotal: string;
}

export interface DesgloseCooperacion {
  recibo_id: string;
  total: string;
  fecha_vencimiento: string | null;
  lineas: LineaDesglose[];
}

// ─── Private row types (Supabase raw results) ─────────────────────────────────

interface ConceptoRow {
  id: string;
  clave: string;
  descripcion: string;
  precio: string;
  duracion_meses: number | null;
  fecha_inicio_cobro: string | null;
}

interface SocioResumenRow {
  concepto_id: string;
  estado: string;
  monto_total: string;
  monto_pagado: string;
}

interface ContratoRow {
  id: string;
  numero_contrato: string;
  direccion_suministro: string | null;
  citizen_id: string | null;
}

interface CitizenRow {
  id: string;
  nombre: string | null;
  apellidos: string | null;
}

interface ConceptoCargoJoined {
  clave: string;
  descripcion: string;
  tipo: string;
  precio: string;
}

interface PagoHistorialRow {
  id: string;
  recibo_id: string | null;
  monto: string;
  metodo_pago: string;
  created_at: string;
  notas: string | null;
}

interface PagoCooperacionRow {
  id: string;
  monto: string;
  metodo_pago: string;
  created_at: string;
  notas: string | null;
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

  const rows = conceptos as ConceptoRow[];
  const conceptoIds = rows.map((c) => c.id);

  const { data: sociosRows } = await supabase
    .from("cooperacion_socios")
    .select("concepto_id, estado, monto_total, monto_pagado")
    .in("concepto_id", conceptoIds)
    .limit(100000);

  const resumenMap: Record<string, {
    total_socios: number;
    socios_completados: number;
    monto_total_global: number;
    monto_pagado_global: number;
  }> = {};

  (sociosRows as SocioResumenRow[] ?? []).forEach((row) => {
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

  return rows.map((c) => {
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

/** Divide un array en chunks de tamaño `size` para evitar URLs largas en PostgREST. */
function chunks<T>(arr: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) result.push(arr.slice(i, i + size));
  return result;
}

/**
 * Devuelve los socios asignados a una cooperación mayor con datos del contrato y ciudadano.
 * Usa 3 queries separadas con chunking (máx. 200 IDs por IN) para evitar el límite de URL
 * de PostgREST (~37 KB con 1000 UUIDs).
 */
export async function obtenerSociosPorCooperacion(
  concepto_id: string
): Promise<CooperacionSocioDetalle[]> {
  const supabase = await createClient();

  console.log(`[obtenerSociosPorCooperacion] concepto_id=${concepto_id}`);

  // 1. Obtener todos los socios de esta cooperación
  const { data: socios, error } = await supabase
    .from("cooperacion_socios")
    .select("*")
    .eq("concepto_id", concepto_id)
    .order("created_at", { ascending: true })
    .limit(10000);

  if (error) {
    console.error("[obtenerSociosPorCooperacion] Error socios:", error.message);
    return [];
  }

  console.log(`[obtenerSociosPorCooperacion] socios encontrados: ${socios?.length ?? 0}`);
  if (!socios?.length) return [];

  const socioRows = socios as import("@/types/finance").CooperacionSocio[];

  // 2. Obtener contratos en chunks de 200 (evita URL > 7.5 KB por chunk)
  const contratoIds = [...new Set(socioRows.map((s) => s.contrato_id))];
  console.log(`[obtenerSociosPorCooperacion] contratoIds únicos: ${contratoIds.length}`);

  const contratosData: ContratoRow[] = [];
  for (const chunk of chunks(contratoIds, 200)) {
    const { data, error: e } = await supabase
      .from("contratos")
      .select("id, numero_contrato, direccion_suministro, citizen_id")
      .in("id", chunk);
    if (e) console.error("[obtenerSociosPorCooperacion] Error contratos chunk:", e.message);
    if (data) contratosData.push(...(data as ContratoRow[]));
  }
  console.log(`[obtenerSociosPorCooperacion] contratos obtenidos: ${contratosData.length}`);

  // 3. Obtener ciudadanos en chunks de 200
  const citizenIds = [
    ...new Set(contratosData.map((c) => c.citizen_id).filter((id): id is string => !!id)),
  ];
  console.log(`[obtenerSociosPorCooperacion] citizenIds únicos: ${citizenIds.length}`);

  const citizensData: CitizenRow[] = [];
  for (const chunk of chunks(citizenIds, 200)) {
    const { data, error: e } = await supabase
      .from("citizens")
      .select("id, nombre, apellidos")
      .in("id", chunk);
    if (e) console.error("[obtenerSociosPorCooperacion] Error citizens chunk:", e.message);
    if (data) citizensData.push(...(data as CitizenRow[]));
  }
  console.log(`[obtenerSociosPorCooperacion] ciudadanos obtenidos: ${citizensData.length}`);

  // 4. Construir mapas para lookup O(1)
  const ciudadanosMap: Record<string, string> = {};
  citizensData.forEach((c) => {
    ciudadanosMap[c.id] = `${c.nombre ?? ""} ${c.apellidos ?? ""}`.trim() || "Sin nombre";
  });

  const contratosMap: Record<string, { direccion: string; citizen_id: string; numero: string }> = {};
  contratosData.forEach((c) => {
    contratosMap[c.id] = {
      direccion:  c.direccion_suministro ?? "",
      citizen_id: c.citizen_id ?? "",
      numero:     c.numero_contrato ?? "",
    };
  });

  // Log primeros 3 para depuración
  socioRows.slice(0, 3).forEach((s, i) => {
    const ctr = contratosMap[s.contrato_id];
    const nom = ctr ? (ciudadanosMap[ctr.citizen_id] ?? "NO ENCONTRADO") : "SIN CONTRATO";
    console.log(`[obtenerSociosPorCooperacion] [${i}] contrato_id=${s.contrato_id}  nombre="${nom}"`);
  });

  const sinTitular = socioRows.filter((s) => {
    const ctr = contratosMap[s.contrato_id];
    return !ctr || !ciudadanosMap[ctr.citizen_id];
  }).length;
  if (sinTitular > 0) {
    console.warn(`[obtenerSociosPorCooperacion] ${sinTitular} socios sin titular (citizen_id null o no encontrado)`);
  }

  return socioRows.map((s) => {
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

  if (input.monto > pendiente + 0.01) {
    return {
      success: false,
      error: `El monto no puede superar el saldo pendiente (${new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(pendiente)}).`,
    };
  }

  const concepto = coopSocio.conceptos_cargo as ConceptoCargoJoined;
  const ahora    = new Date().toISOString();
  const periodo  = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  // Calcular nuevo estado ANTES de crear el recibo
  const nuevoPagado    = Math.round((Number(coopSocio.monto_pagado) + input.monto) * 100) / 100;
  const nuevoFacturado = Math.round((Number(coopSocio.monto_facturado) + input.monto) * 100) / 100;
  const esCompleto     = nuevoPagado >= Number(coopSocio.monto_total);
  const nuevoEstado    = esCompleto ? "completado" : "parcial";

  // Crear un recibo PAGADO para este pago individual (sirve como ticket/comprobante)
  const { data: pagoRecibo, error: reciboError } = await supabase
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

  if (reciboError || !pagoRecibo) {
    return { success: false, error: `Error al crear recibo: ${reciboError?.message}` };
  }

  const { error: detalleError } = await supabase.from("detalle_recibo").insert({
    recibo_id:                pagoRecibo.id,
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

  // Registrar en pagos_cooperacion (historial de pagos parciales)
  await supabase.from("pagos_cooperacion").insert({
    cooperacion_socio_id: input.cooperacion_socio_id,
    recibo_id:            pagoRecibo.id,
    monto:                input.monto,
    metodo_pago:          input.metodo_pago,
    notas:                input.notas ?? null,
    comprobante_url:      input.comprobante_url ?? null,
  });

  // Actualizar cooperacion_socios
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

  // Si se completó la cooperación: cancelar el recibo pendiente original (si existe)
  // Ese recibo fue creado al asignar la cooperación a los socios y ya no aplica.
  if (esCompleto) {
    const { data: recibosPendientes } = await supabase
      .from("recibos")
      .select("id")
      .eq("contrato_id", coopSocio.contrato_id)
      .eq("tipo", "cooperacion")
      .eq("estado", "pendiente");

    if (recibosPendientes?.length) {
      const pendientesIds = (recibosPendientes as { id: string }[]).map((r) => r.id);
      const { data: detalleRow } = await supabase
        .from("detalle_recibo")
        .select("recibo_id")
        .eq("concepto_id", coopSocio.concepto_id)
        .in("recibo_id", pendientesIds)
        .maybeSingle();

      if (detalleRow?.recibo_id) {
        await supabase
          .from("recibos")
          .update({ estado: "cancelado" })
          .eq("id", detalleRow.recibo_id);
      }
    }
  }

  return { success: true, recibo_id: pagoRecibo.id, es_pago_completo: esCompleto };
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

  const reciboIds = (recibos as { id: string }[]).map((r) => r.id);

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

/**
 * Devuelve el historial de pagos individuales de una cooperación mayor.
 */
export async function obtenerHistorialPagos(
  cooperacion_socio_id: string
): Promise<HistorialPago[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pagos_cooperacion")
    .select("id, recibo_id, monto, metodo_pago, created_at, notas")
    .eq("cooperacion_socio_id", cooperacion_socio_id)
    .order("created_at", { ascending: true });
  return (data as PagoHistorialRow[] ?? []).map((r) => ({
    id:          r.id,
    recibo_id:   r.recibo_id ?? null,
    monto:       Number(r.monto),
    metodo_pago: r.metodo_pago as MetodoPago,
    created_at:  r.created_at,
    notas:       r.notas ?? null,
  }));
}

/**
 * Construye los datos necesarios para imprimir el ticket de un pago de cooperación.
 */
export async function obtenerDatosTicketCooperacion(
  cooperacion_socio_id: string,
  recibo_id: string,
): Promise<import("@/types/finance").DatosTicketCooperacion | null> {
  const supabase = await createClient();

  // Datos del pago
  const { data: rawPago } = await supabase
    .from("pagos_cooperacion")
    .select("id, monto, metodo_pago, created_at, notas")
    .eq("cooperacion_socio_id", cooperacion_socio_id)
    .eq("recibo_id", recibo_id)
    .maybeSingle();

  if (!rawPago) return null;
  const pago = rawPago as PagoCooperacionRow;

  // Datos de la cooperacion + concepto
  const { data: rawCoopSocio } = await supabase
    .from("cooperacion_socios")
    .select("*, conceptos_cargo!inner(descripcion)")
    .eq("id", cooperacion_socio_id)
    .single();

  type CoopSocioConDesc = import("@/types/finance").CooperacionSocio & { conceptos_cargo: { descripcion: string } };
  const coopSocio = rawCoopSocio as CoopSocioConDesc | null;

  if (!coopSocio) return null;

  // Contrato + ciudadano
  const { data: contrato } = await supabase
    .from("contratos")
    .select("numero_contrato, citizen_id")
    .eq("id", coopSocio.contrato_id)
    .single();

  let socioNombre = "Sin titular";
  if (contrato?.citizen_id) {
    const { data: citizen } = await supabase
      .from("citizens")
      .select("nombre, apellidos")
      .eq("id", contrato.citizen_id)
      .single();
    if (citizen) socioNombre = `${citizen.nombre} ${citizen.apellidos}`.trim();
  }

  // Historial de pagos para mostrar en el ticket
  const historialRaw = await obtenerHistorialPagos(cooperacion_socio_id);

  const montoPagado = Number(coopSocio.monto_pagado);
  const montoTotal  = Number(coopSocio.monto_total);

  const fecha = new Date(pago.created_at).toLocaleString("es-MX", {
    day:    "2-digit",
    month:  "2-digit",
    year:   "numeric",
    hour:   "2-digit",
    minute: "2-digit",
  });

  const folio = `PAG-${pago.id.slice(-6).toUpperCase()}`;

  return {
    pago_id:               pago.id,
    folio,
    socio_nombre:          socioNombre,
    numero_contrato:       contrato?.numero_contrato ?? "",
    concepto:              coopSocio.conceptos_cargo.descripcion,
    monto_este_pago:       Number(pago.monto),
    monto_total:           montoTotal,
    monto_pagado_acumulado: montoPagado,
    saldo_pendiente:       Math.max(0, montoTotal - montoPagado),
    es_pago_completo:      montoPagado >= montoTotal,
    metodo_pago:           pago.metodo_pago as MetodoPago,
    fecha_pago:            fecha,
    notas:                 pago.notas ?? undefined,
    historial:             historialRaw.map((h) => ({
      monto: h.monto,
      fecha: new Date(h.created_at).toLocaleDateString("es-MX", {
        day: "2-digit", month: "2-digit", year: "numeric",
      }),
    })),
  };
}

/**
 * Devuelve el desglose de líneas del recibo pendiente de cooperación
 * de un socio específico (cooperacion_socios). Útil para mostrar
 * cuánto corresponde a la cooperación y cuánto a multas por atraso.
 */
export async function obtenerDesglosePendiente(
  contrato_id: string,
  concepto_id: string,
): Promise<DesgloseCooperacion | null> {
  const supabase = await createClient();

  // 1. Buscar recibos cooperacion pendientes de este contrato
  const { data: recibos } = await supabase
    .from("recibos")
    .select("id, total, fecha_vencimiento")
    .eq("contrato_id", contrato_id)
    .eq("tipo", "cooperacion")
    .eq("estado", "pendiente")
    .order("created_at", { ascending: false });

  if (!recibos?.length) return null;

  const reciboIds = (recibos as { id: string; total: string; fecha_vencimiento: string | null }[])
    .map((r) => r.id);

  // 2. Encontrar cuál de esos recibos corresponde a este concepto
  const { data: match } = await supabase
    .from("detalle_recibo")
    .select("recibo_id")
    .eq("concepto_id", concepto_id)
    .in("recibo_id", reciboIds)
    .maybeSingle();

  const reciboId = (match as { recibo_id: string } | null)?.recibo_id ?? reciboIds[0];
  const recibo   = (recibos as { id: string; total: string; fecha_vencimiento: string | null }[])
    .find((r) => r.id === reciboId);

  if (!recibo) return null;

  // 3. Obtener todas las líneas de ese recibo
  const { data: lineas } = await supabase
    .from("detalle_recibo")
    .select("concepto_descripcion, tipo_concepto, subtotal")
    .eq("recibo_id", reciboId)
    .order("tipo_concepto");

  return {
    recibo_id:        reciboId,
    total:            recibo.total,
    fecha_vencimiento: recibo.fecha_vencimiento,
    lineas: (lineas ?? []).map((l) => ({
      concepto_descripcion: (l as { concepto_descripcion: string }).concepto_descripcion,
      tipo_concepto:        (l as { tipo_concepto: string }).tipo_concepto,
      subtotal:             (l as { subtotal: string }).subtotal,
    })),
  };
}
