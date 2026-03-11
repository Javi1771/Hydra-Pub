"use server";

import { createClient } from "@/lib/supabase/server";
import type { Recibo, DetalleRecibo, EstadoRecibo, MetodoPago, DatosPDFRecibo, DatosTicketPago } from "@/types/finance";
import { METODO_PAGO_LABELS } from "@/types/finance";

// ─── Tipos de retorno ─────────────────────────────────────────────────────────

export interface ReciboConSocio extends Recibo {
  socio_nombre: string;
  direccion_suministro: string;
  detalle_recibo: DetalleRecibo[];
}

export interface FiltrosRecibos {
  periodo?: string;       // 'YYYY-MM-DD' (primer día del mes)
  estado?: EstadoRecibo;
  busqueda?: string;      // nombre del socio
}

export interface EstadisticasRecibos {
  pendientes: number;
  pagados: number;
  total_mes: string;
}

export interface ReciboResult {
  success: boolean;
  error?: string;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

export async function obtenerRecibos(
  filtros?: FiltrosRecibos
): Promise<ReciboConSocio[]> {
  const supabase = await createClient();

  let query = supabase
    .from("recibos")
    .select(`
      *,
      detalle_recibo ( * )
    `)
    .eq("tipo", "agua")
    .order("created_at", { ascending: false })
    .limit(200);

  if (filtros?.periodo) {
    query = query.eq("periodo", filtros.periodo);
  }
  if (filtros?.estado) {
    query = query.eq("estado", filtros.estado);
  }

  const { data: recibosData, error } = await query;
  if (error || !recibosData) return [];

  // Enriquecer con datos de contrato y socio
  const contratoIds = [
    ...new Set(recibosData.map((r: any) => r.contrato_id).filter(Boolean)),
  ] as string[];

  if (!contratoIds.length) return [];

  const [{ data: contratosData }, ] = await Promise.all([
    supabase
      .from("contratos")
      .select("id, direccion_suministro, citizen_id")
      .in("id", contratoIds),
  ]);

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

  const contratosMap: Record<string, { direccion: string; citizen_id: string }> = {};
  (contratosData ?? []).forEach((c: any) => {
    contratosMap[c.id] = { direccion: c.direccion_suministro ?? "", citizen_id: c.citizen_id };
  });

  let result: ReciboConSocio[] = recibosData.map((r: any) => {
    const contrato = contratosMap[r.contrato_id];
    const socio_nombre = contrato
      ? (ciudadanosMap[contrato.citizen_id] ?? "Sin titular")
      : "Sin titular";

    return {
      ...r,
      socio_nombre,
      direccion_suministro: contrato?.direccion ?? "",
      detalle_recibo:       r.detalle_recibo ?? [],
    } as ReciboConSocio;
  });

  // Filtro por nombre de socio (client-side sobre el resultado ya enriquecido)
  if (filtros?.busqueda?.trim()) {
    const term = filtros.busqueda.trim().toLowerCase();
    result = result.filter((r) => r.socio_nombre.toLowerCase().includes(term));
  }

  return result;
}

export async function obtenerEstadisticasRecibos(
  periodo?: string
): Promise<EstadisticasRecibos> {
  const supabase = await createClient();

  const periodoFiltro =
    periodo ??
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10);

  const [{ count: pendientes }, { count: pagados }, { data: totalesData }] =
    await Promise.all([
      supabase
        .from("recibos")
        .select("*", { count: "exact", head: true })
        .eq("periodo", periodoFiltro)
        .eq("tipo", "agua")
        .eq("estado", "pendiente"),

      supabase
        .from("recibos")
        .select("*", { count: "exact", head: true })
        .eq("periodo", periodoFiltro)
        .eq("tipo", "agua")
        .eq("estado", "pagado"),

      supabase
        .from("recibos")
        .select("total")
        .eq("periodo", periodoFiltro)
        .eq("tipo", "agua"),
    ]);

  const total_mes = (totalesData ?? []).reduce(
    (acc: number, r: any) => acc + Number(r.total),
    0
  );

  return {
    pendientes: pendientes ?? 0,
    pagados:    pagados    ?? 0,
    total_mes:  String(Math.round(total_mes * 100) / 100),
  };
}

// ─── Mutations ────────────────────────────────────────────────────────────────

// ─── Generación masiva de recibos ─────────────────────────────────────────────

export interface GenerarRecibosResult {
  success: boolean;
  creados: number;
  existentes: number;
  error?: string;
}

/**
 * Genera recibos de agua en BLOQUE para todos los contratos activos del periodo.
 *
 * Por cada contrato sin recibo en el periodo:
 *   1. Consumo de agua (si hay lectura del medidor en ese mes)
 *   2. Mora (si el recibo de agua del mes anterior está pendiente)
 *   3. Cooperaciones pequeñas (precio < 1000) vigentes: cuota o saldo pendiente
 *   4. Cargos fijos activos (tipo cuota / servicio)
 *
 * Todas las consultas a la BD se hacen en bloque (no por contrato) para eficiencia.
 */
export async function generarRecibosDelPeriodo(
  periodo: string,
  fechaInicioPago?: string,
  fechaLimitePago?: string,
): Promise<GenerarRecibosResult> {
  if (!periodo) return { success: false, creados: 0, existentes: 0, error: "Periodo requerido." };

  const supabase = await createClient();

  // Calcular inicio/fin del periodo y periodo anterior
  const periodoDate    = new Date(periodo + "T00:00:00");
  const periodoFinDate = new Date(periodoDate.getFullYear(), periodoDate.getMonth() + 1, 1);
  const periodoFin     = periodoFinDate.toISOString().slice(0, 10);
  const periodoAnterior = new Date(
    periodoDate.getFullYear(), periodoDate.getMonth() - 1, 1
  ).toISOString().slice(0, 10);
  const hoy = new Date().toISOString().slice(0, 10);

  // 1. Contratos activos + recibos ya existentes para este periodo
  const [{ data: contratos }, { data: recibosExistentes }] = await Promise.all([
    supabase.from("contratos").select("id, citizen_id").eq("estado", "activo"),
    supabase.from("recibos").select("contrato_id").eq("periodo", periodo).eq("tipo", "agua"),
  ]);

  if (!contratos?.length) return { success: true, creados: 0, existentes: 0 };

  const existentesSet = new Set((recibosExistentes ?? []).map((r: any) => r.contrato_id));
  const sinRecibo     = contratos.filter((c: any) => !existentesSet.has(c.id));

  if (!sinRecibo.length) return { success: true, creados: 0, existentes: existentesSet.size };

  const sinReciboIds = sinRecibo.map((c: any) => c.id as string);

  // Mapa contrato → citizen_id (necesario para cargos_pendientes)
  const contratoCitizenMap: Record<string, string> = {};
  (contratos ?? []).forEach((c: any) => {
    if (c.citizen_id) contratoCitizenMap[c.id] = c.citizen_id;
  });
  const ciudadanosConSinRecibo = [
    ...new Set(sinReciboIds.map(id => contratoCitizenMap[id]).filter(Boolean)),
  ] as string[];
  // Mapa contrato_id → citizen_id (para buscar cargos pendientes)
  const ciudadanoByContrato: Record<string, string> = {};
  (contratos ?? []).forEach((c: any) => {
    if (c.citizen_id) ciudadanoByContrato[c.id] = c.citizen_id;
  });
  const ciudadanoIdsSinRecibo = sinRecibo
    .map((c: any) => ciudadanoByContrato[c.id])
    .filter(Boolean) as string[];

  // 2. Consultas en bloque
  const [
    { data: medidoresData },
    { data: cargosFijos },
    { data: conceptoAguaArr },
    { data: conceptoMoraArr },
    { data: recibosAnteriores },
    { data: coopsRows },
    { data: cargosPendientesRows },
  ] = await Promise.all([
    supabase.from("medidores")
      .select("id, contrato_id, numero_serie")
      .eq("activo", true)
      .in("contrato_id", sinReciboIds),

    supabase.from("conceptos_cargo")
      .select("id, clave, descripcion, tipo, precio")
      .in("tipo", ["cuota", "servicio"])
      .eq("activo", true),

    supabase.from("conceptos_cargo")
      .select("id, clave, descripcion, tipo, precio")
      .eq("activo", true)
      .ilike("descripcion", "%metros c%")
      .limit(1),

    supabase.from("conceptos_cargo")
      .select("id, clave, descripcion, tipo, precio")
      .eq("activo", true)
      .ilike("descripcion", "%mora%")
      .limit(1),

    supabase.from("recibos")
      .select("contrato_id")
      .eq("periodo", periodoAnterior)
      .eq("tipo", "agua")
      .eq("estado", "pendiente")
      .in("contrato_id", sinReciboIds),

    supabase.from("cooperacion_socios")
      .select(`id, concepto_id, contrato_id, monto_total, monto_facturado, cuota_mensual,
               conceptos_cargo!inner(clave, descripcion, tipo, precio)`)
      .neq("estado", "completado")
      .gte("fecha_fin", hoy)
      .in("contrato_id", sinReciboIds),

    // Multas por falta a asamblea pendientes de cobro
    ciudadanosConSinRecibo.length > 0
      ? supabase.from("cargos_pendientes")
          .select("id, citizen_id, monto, descripcion")
          .eq("estado", "pendiente")
          .in("citizen_id", ciudadanosConSinRecibo)
    ciudadanoIdsSinRecibo.length > 0
      ? supabase.from("cargos_pendientes")
          .select("id, citizen_id, concepto_id, concepto_clave, concepto_descripcion, monto")
          .eq("estado", "pendiente")
          .in("citizen_id", ciudadanoIdsSinRecibo)
      : Promise.resolve({ data: [] }),
  ]);

  // 3. Construir mapas auxiliares
  const medidorByContrato: Record<string, { id: string; numero_serie: string }> = {};
  (medidoresData ?? []).forEach((m: any) => {
    if (!medidorByContrato[m.contrato_id]) {
      medidorByContrato[m.contrato_id] = { id: m.id, numero_serie: m.numero_serie };
    }
  });

  const allMedidorIds = (medidoresData ?? []).map((m: any) => m.id as string);

  // 4. Lecturas del periodo (query separada porque depende de medidorIds)
  let lecturaByMedidor: Record<string, any> = {};
  if (allMedidorIds.length > 0) {
    const { data: lecturasData } = await supabase
      .from("lecturas")
      .select("id, medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora")
      .in("medidor_id", allMedidorIds)
      .gte("fecha_hora", periodo + "T00:00:00")
      .lt("fecha_hora", periodoFin + "T00:00:00")
      .order("fecha_hora", { ascending: false });

    (lecturasData ?? []).forEach((l: any) => {
      if (!lecturaByMedidor[l.medidor_id]) lecturaByMedidor[l.medidor_id] = l;
    });
  }

  const moraSet = new Set((recibosAnteriores ?? []).map((r: any) => r.contrato_id as string));

  // Solo generar recibos para contratos que tienen lectura registrada en el periodo
  const conLectura = sinRecibo.filter((c: any) => {
    const medidor = medidorByContrato[c.id];
    return medidor != null && lecturaByMedidor[medidor.id] != null;
  });

  if (!conLectura.length) return { success: true, creados: 0, existentes: existentesSet.size };

  // Cargos pendientes (multas por asamblea) por citizen_id
  const cargosByCitizen: Record<string, any[]> = {};
  (cargosPendientesRows ?? []).forEach((cp: any) => {
    if (!cargosByCitizen[cp.citizen_id]) cargosByCitizen[cp.citizen_id] = [];
    cargosByCitizen[cp.citizen_id].push(cp);
  });

  // Cooperaciones pequeñas (precio < 1000) con saldo pendiente, por contrato
  const coopsByContrato: Record<string, any[]> = {};
  (coopsRows ?? [])
    .filter((row: any) => {
      const precio = Number(row.conceptos_cargo?.precio ?? 0);
      return precio < 1000 && Number(row.monto_facturado) < Number(row.monto_total);
    })
    .forEach((row: any) => {
      if (!coopsByContrato[row.contrato_id]) coopsByContrato[row.contrato_id] = [];
      coopsByContrato[row.contrato_id].push(row);
    });

  const conceptoAgua = (conceptoAguaArr ?? [])[0] ?? null;
  const conceptoMora = (conceptoMoraArr ?? [])[0] ?? null;

  // Mapa citizen_id → cargos_pendientes[]
  const cargosByCitizenId: Record<string, any[]> = {};
  (cargosPendientesRows ?? []).forEach((cp: any) => {
    if (!cargosByCitizenId[cp.citizen_id]) cargosByCitizenId[cp.citizen_id] = [];
    cargosByCitizenId[cp.citizen_id].push(cp);
  });

  type Linea = {
    concepto_id: string | null;
    concepto_clave: string;
    concepto_descripcion: string;
    tipo_concepto: string;
    precio_unitario_aplicado: number;
    cantidad: number;
    subtotal: number;
    cargo_pendiente_id?: string | null;
  };

  // 5. Procesar cada contrato que tiene lectura en el periodo
  let creados = 0;

  for (const contrato of conLectura) {
    const contratoId = contrato.id as string;
    const medidor    = medidorByContrato[contratoId];
    const lectura    = medidor ? lecturaByMedidor[medidor.id] : null;

    const lineas: Linea[] = [];
    let total = 0;

    // a) Consumo de agua (solo si hay lectura)
    if (lectura && conceptoAgua) {
      const consumo  = Number(lectura.consumo);
      const precio   = Number(conceptoAgua.precio);
      const subtotal = Math.round(precio * consumo * 100) / 100;
      lineas.push({
        concepto_id:              conceptoAgua.id,
        concepto_clave:           conceptoAgua.clave,
        concepto_descripcion:     conceptoAgua.descripcion,
        tipo_concepto:            conceptoAgua.tipo,
        precio_unitario_aplicado: precio,
        cantidad:                 consumo,
        subtotal,
      });
      total += subtotal;
    }

    // b) Mora (si el mes anterior está pendiente)
    if (moraSet.has(contratoId) && conceptoMora) {
      const precio = Number(conceptoMora.precio);
      lineas.push({
        concepto_id:              conceptoMora.id,
        concepto_clave:           conceptoMora.clave,
        concepto_descripcion:     conceptoMora.descripcion,
        tipo_concepto:            conceptoMora.tipo,
        precio_unitario_aplicado: precio,
        cantidad:                 1,
        subtotal:                 precio,
      });
      total += precio;
    }

    // c) Cooperaciones pequeñas
    const coopsDelContrato = coopsByContrato[contratoId] ?? [];
    const coopsActualizadas: { id: string; nuevoFacturado: number; nuevoEstado: string }[] = [];

    for (const coop of coopsDelContrato) {
      const concepto  = coop.conceptos_cargo as any;
      const pendiente = Number(coop.monto_total) - Number(coop.monto_facturado);
      const cuota     = Math.round(Math.min(Number(coop.cuota_mensual), pendiente) * 100) / 100;

      lineas.push({
        concepto_id:              coop.concepto_id,
        concepto_clave:           concepto.clave,
        concepto_descripcion:     concepto.descripcion,
        tipo_concepto:            concepto.tipo,
        precio_unitario_aplicado: cuota,
        cantidad:                 1,
        subtotal:                 cuota,
      });
      total += cuota;

      const nuevoFacturado = Math.round((Number(coop.monto_facturado) + cuota) * 100) / 100;
      coopsActualizadas.push({
        id:             coop.id,
        nuevoFacturado,
        nuevoEstado: nuevoFacturado >= Number(coop.monto_total) ? "completado" : "parcial",
      });
    }

    // d) Cargos fijos
    for (const cf of (cargosFijos ?? [])) {
      lineas.push({
        concepto_id:              cf.id,
        concepto_clave:           cf.clave,
        concepto_descripcion:     cf.descripcion,
        tipo_concepto:            cf.tipo,
        precio_unitario_aplicado: Number(cf.precio),
        cantidad:                 1,
        subtotal:                 Number(cf.precio),
      });
      total += Number(cf.precio);
    }

    // e) Multas por falta a asamblea (cargos_pendientes del ciudadano)
    const citizenId = contratoCitizenMap[contratoId];
    for (const cargo of cargosDelCiudadano) {
      const monto = Number(cargo.monto);
      lineas.push({
        concepto_id:              null,
        concepto_clave:           "CARGO-ASAMBLEA",
        concepto_descripcion:     cargo.descripcion ?? "Multa por falta a asamblea",
    // e) Multas de asamblea pendientes del ciudadano
    const ciudadanoId = ciudadanoByContrato[contratoId];
    const multasAplicar: string[] = [];

    for (const multa of multasPendientes) {
      const monto = Number(multa.monto);
      lineas.push({
        concepto_id:              multa.concepto_id,
        concepto_clave:           multa.concepto_clave,
        concepto_descripcion:     multa.concepto_descripcion,
        tipo_concepto:            "multa",
        precio_unitario_aplicado: monto,
        subtotal:                 monto,
        cargo_pendiente_id:       cargo.id,
      });
      });
      total += monto;
    }

    const { data: recibo, error: reciboErr } = await supabase
      .from("recibos")
      .insert({
        contrato_id:       contratoId,
        lectura_id:        lectura?.id ?? null,
        periodo,
        tipo:              "agua",
        total:             Math.round(total * 100) / 100,
        estado:            "pendiente",
        fecha_inicio_pago: fechaInicioPago ?? null,
        fecha_vencimiento: fechaLimitePago ?? null,
      })
      .select("id")
      .single();

    if (reciboErr || !recibo) continue;

    // g) Insertar detalle (precios congelados — HYD-19)
    //    cargo_pendiente_id vincula la multa para marcarla pagada al cobrar
    if (lineas.length > 0) {
      await supabase.from("detalle_recibo").insert(
        lineas.map((l) => ({
          recibo_id:                recibo.id,
          concepto_id:              l.concepto_id,
          concepto_clave:           l.concepto_clave,
          concepto_descripcion:     l.concepto_descripcion,
          tipo_concepto:            l.tipo_concepto,
          precio_unitario_aplicado: l.precio_unitario_aplicado,
          cantidad:                 l.cantidad,
          subtotal:                 l.subtotal,
          cargo_pendiente_id:       l.cargo_pendiente_id ?? null,
        }))
      );
    }

    // h) Actualizar monto_facturado en cooperacion_socios
    // h) Marcar multas como aplicadas
    if (multasAplicar.length > 0) {
      await supabase
        .from("cargos_pendientes")
        .update({ estado: "aplicado" })
        .in("id", multasAplicar);

    for (const upd of coopsActualizadas) {
      await supabase
        .from("cooperacion_socios")
        .update({ monto_facturado: upd.nuevoFacturado, estado: upd.nuevoEstado })
        .eq("id", upd.id);
    }

    creados++;

  return { success: true, creados, existentes: existentesSet.size };
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function marcarReciboPagado(
  id: string,
  metodo_pago: MetodoPago,
  comprobante_url?: string
): Promise<ReciboResult> {
  const supabase = await createClient();

  // Obtener el recibo y sus detalles para actualizar cooperacion_socios
  const { data: recibo, error: fetchError } = await supabase
    .from("recibos")
    .select("*, detalle_recibo(*)")
    .eq("id", id)
    .single();

  if (fetchError || !recibo) {
    return { success: false, error: "Recibo no encontrado." };
  }

  if (recibo.estado === "pagado") {
    return { success: false, error: "El recibo ya está marcado como pagado." };
  }

  // Marcar el recibo como pagado
  const { error } = await supabase
    .from("recibos")
    .update({
      estado:         "pagado",
      pagado_en:      new Date().toISOString(),
      metodo_pago,
      ...(comprobante_url ? { comprobante_url } : {}),
    })
    .eq("id", id);

  if (error) return { success: false, error: error.message };

  // Actualizar monto_pagado en cooperacion_socios para líneas de cooperación
  const lineasCoop = (recibo.detalle_recibo ?? []).filter(
    (d: any) => d.tipo_concepto === "cooperacion" && d.concepto_id
  );

  for (const linea of lineasCoop) {
    const { data: coopSocio } = await supabase
      .from("cooperacion_socios")
      .select("id, monto_total, monto_pagado")
      .eq("concepto_id", linea.concepto_id)
      .eq("contrato_id", recibo.contrato_id)
      .maybeSingle();

    if (!coopSocio) continue;

    const nuevoPagado =
      Math.round((Number(coopSocio.monto_pagado) + Number(linea.subtotal)) * 100) / 100;
    const nuevoEstado =
      nuevoPagado >= Number(coopSocio.monto_total) ? "completado" : "parcial";

    await supabase
      .from("cooperacion_socios")
      .update({ monto_pagado: nuevoPagado, estado: nuevoEstado })
      .eq("id", coopSocio.id);
  }

  // Marcar cargos_pendientes (multas por asamblea) incluidos en este recibo
  const cargoIds = (recibo.detalle_recibo ?? [])
    .map((d: any) => d.cargo_pendiente_id)
    .filter(Boolean) as string[];

  if (cargoIds.length > 0) {
    await supabase
      .from("cargos_pendientes")
      .update({ estado: "pagado" })
      .in("id", cargoIds);
  }

  return { success: true };
}

// ─── PDF ──────────────────────────────────────────────────────────────────────

/**
 * Obtiene todos los datos necesarios para generar los PDFs de recibos de agua
 * de un periodo dado. Une recibos → detalle_recibo → lecturas → medidores
 * → contratos → citizens.
 */
export async function obtenerDatosParaPDF(
  periodo: string
): Promise<DatosPDFRecibo[]> {
  const supabase = await createClient();

  // 1. Recibos de agua del periodo con sus líneas de detalle
  const { data: recibosData, error } = await supabase
    .from("recibos")
    .select("*, detalle_recibo(*)")
    .eq("periodo", periodo)
    .eq("tipo", "agua")
    .order("created_at", { ascending: true });

  if (error || !recibosData?.length) return [];

  // 2. Lecturas (para lectura_anterior, lectura_actual, consumo)
  const lecturaIds = recibosData
    .map((r: any) => r.lectura_id)
    .filter(Boolean) as string[];

  const { data: lecturasData } = lecturaIds.length
    ? await supabase
        .from("lecturas")
        .select("id, lectura_anterior, lectura_actual, consumo, medidor_id")
        .in("id", lecturaIds)
    : { data: [] };

  const lecturaMap: Record<string, any> = {};
  (lecturasData ?? []).forEach((l: any) => { lecturaMap[l.id] = l; });

  // 3. Medidores (para numero_serie)
  const medidorIds = [...new Set(
    (lecturasData ?? []).map((l: any) => l.medidor_id).filter(Boolean)
  )] as string[];

  const { data: medidoresData } = medidorIds.length
    ? await supabase
        .from("medidores")
        .select("id, numero_serie")
        .in("id", medidorIds)
    : { data: [] };

  const medidorMap: Record<string, string> = {};
  (medidoresData ?? []).forEach((m: any) => { medidorMap[m.id] = m.numero_serie; });

  // 4. Contratos y ciudadanos
  const contratoIds = [
    ...new Set(recibosData.map((r: any) => r.contrato_id).filter(Boolean)),
  ] as string[];

  const { data: contratosData } = await supabase
    .from("contratos")
    .select("id, direccion_suministro, citizen_id")
    .in("id", contratoIds);

  const citizenIds = [
    ...new Set((contratosData ?? []).map((c: any) => c.citizen_id).filter(Boolean)),
  ] as string[];

  const { data: citizensData } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos")
    .in("id", citizenIds);

  const contratoMap: Record<string, any> = {};
  (contratosData ?? []).forEach((c: any) => { contratoMap[c.id] = c; });

  const citizenMap: Record<string, any> = {};
  (citizensData ?? []).forEach((c: any) => { citizenMap[c.id] = c; });

  // 5. Armar mes de facturación desde periodo (YYYY-MM-DD)
  function periodoALabel(p: string): string {
    const d = new Date(p + "T00:00:00");
    return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" }).toUpperCase();
  }

  // 6. Mapear cada recibo a DatosPDFRecibo
  return recibosData.map((r: any): DatosPDFRecibo => {
    const lectura  = r.lectura_id ? lecturaMap[r.lectura_id] : null;
    const medidor  = lectura ? medidorMap[lectura.medidor_id] : null;
    const contrato = contratoMap[r.contrato_id];
    const citizen  = contrato ? citizenMap[contrato.citizen_id] : null;
    const lineas   = (r.detalle_recibo ?? []) as any[];

    // Clasificar líneas por tipo / clave
    let consumoActual  = 0;
    let adeudoAnterior = 0;
    let recargos       = 0;
    let faltaAsamblea  = 0;
    let drenaje        = 0;
    let extras         = 0;
    const cooperaciones: { nombre: string; monto: number }[] = [];

    for (const l of lineas) {
      const clave = (l.concepto_clave ?? "").toLowerCase();
      const desc  = (l.concepto_descripcion ?? "").toLowerCase();
      const monto = Number(l.subtotal);

      if (l.tipo_concepto === "consumo") {
        consumoActual = monto;
      } else if (l.tipo_concepto === "cooperacion") {
        cooperaciones.push({ nombre: l.concepto_descripcion, monto });
      } else if (clave.includes("mora") || desc.includes("mora")) {
        adeudoAnterior += monto;
      } else if (clave.includes("drenaje") || desc.includes("drenaje")) {
        drenaje += monto;
      } else if (clave.includes("asamblea") || desc.includes("asamblea")) {
        faltaAsamblea += monto;
      } else if (l.tipo_concepto === "multa") {
        recargos += monto;
      } else {
        extras += monto;
      }
    }

    const nombre = citizen
      ? `${citizen.nombre} ${citizen.apellidos}`.trim()
      : "Sin titular";

    return {
      recibo_id:       r.id,
      mesFacturacion:  periodoALabel(r.periodo),
      numeroMedidor:   medidor ?? "—",
      nombre,
      direccion:       contrato?.direccion_suministro ?? "—",
      lecturaAnterior: lectura ? Number(lectura.lectura_anterior) : 0,
      lecturaActual:   lectura ? Number(lectura.lectura_actual)   : 0,
      consumo:         lectura ? Number(lectura.consumo)          : 0,
      consumoActual:   Math.round(consumoActual  * 100) / 100,
      adeudoAnterior:  Math.round(adeudoAnterior * 100) / 100,
      recargos:        Math.round(recargos       * 100) / 100,
      extras:          Math.round(extras         * 100) / 100,
      faltaAsamblea:   Math.round(faltaAsamblea  * 100) / 100,
      drenaje:         Math.round(drenaje        * 100) / 100,
      total:           Number(r.total),
      nota:            r.notas ?? "",
      cooperaciones,
    };
  });
}

// ─── Ticket de pago ────────────────────────────────────────────────────────────

/**
 * Obtiene todos los datos necesarios para generar el ticket de pago de un recibo.
 * El recibo debe estar en estado 'pagado'.
 */
export async function obtenerDatosTicket(
  recibo_id: string
): Promise<DatosTicketPago | null> {
  const supabase = await createClient();

  const { data: recibo, error } = await supabase
    .from("recibos")
    .select("*, detalle_recibo(*)")
    .eq("id", recibo_id)
    .single();

  if (error || !recibo) return null;

  // Contrato y ciudadano
  const { data: contrato } = await supabase
    .from("contratos")
    .select("id, direccion_suministro, citizen_id")
    .eq("id", recibo.contrato_id)
    .single();

  let socio_nombre = "Sin titular";
  if (contrato?.citizen_id) {
    const { data: citizen } = await supabase
      .from("citizens")
      .select("nombre, apellidos")
      .eq("id", contrato.citizen_id)
      .single();
    if (citizen) socio_nombre = `${citizen.nombre} ${citizen.apellidos}`.trim();
  }

  // Medidor (via lectura si existe)
  let numero_medidor: string | undefined;
  if (recibo.lectura_id) {
    const { data: lectura } = await supabase
      .from("lecturas")
      .select("medidor_id")
      .eq("id", recibo.lectura_id)
      .single();

    if (lectura?.medidor_id) {
      const { data: medidor } = await supabase
        .from("medidores")
        .select("numero_serie")
        .eq("id", lectura.medidor_id)
        .single();
      numero_medidor = medidor?.numero_serie ?? undefined;
    }
  }

  // Periodo formateado
  const periodoLabel = new Date(recibo.periodo + "T00:00:00")
    .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
    .toUpperCase();

  // Fecha de pago formateada
  const pagadoEnDate = recibo.pagado_en ? new Date(recibo.pagado_en) : new Date();
  const pagadoEnLabel = pagadoEnDate.toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  // Folio corto
  const folio = `REC-${recibo_id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  // Líneas del ticket
  const lineas = (recibo.detalle_recibo ?? []).map((d: any) => ({
    descripcion: d.concepto_descripcion as string,
    cantidad:    Number(d.cantidad),
    subtotal:    Number(d.subtotal),
  }));

  const metodoLabel =
    recibo.metodo_pago in METODO_PAGO_LABELS
      ? METODO_PAGO_LABELS[recibo.metodo_pago as keyof typeof METODO_PAGO_LABELS]
      : (recibo.metodo_pago ?? "—");

  return {
    recibo_id,
    folio,
    socio_nombre,
    direccion:      contrato?.direccion_suministro ?? "—",
    numero_medidor,
    periodo:        periodoLabel,
    tipo:           recibo.tipo,
    lineas,
    total:          Number(recibo.total),
    metodo_pago:    metodoLabel,
    pagado_en:      pagadoEnLabel,
    comprobante_url: recibo.comprobante_url ?? undefined,
  };
}
