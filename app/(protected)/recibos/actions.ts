"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Recibo, DetalleRecibo, EstadoRecibo, MetodoPago, DatosPDFRecibo, DatosTicketPago } from "@/types/finance";
import { METODO_PAGO_LABELS } from "@/types/finance";

// ─── Tipos internos ───────────────────────────────────────────────────────────

interface ContratoRow   { id: string; citizen_id: string }
interface MedidorRow    { id: string; contrato_id: string; numero_serie: string }
interface LecturaRow    { id: string; medidor_id: string; lectura_anterior: string; lectura_actual: string; consumo: string; fecha_hora: string }
interface ConceptoRow   { id: string; clave: string; descripcion: string; tipo: string; precio: string }
interface ReciboRow     { id: string; contrato_id: string; lectura_id: string | null; estado: string }
interface CoopRow       { id: string; concepto_id: string; contrato_id: string; monto_total: string; monto_facturado: string; cuota_mensual: string; fecha_inicio: string; conceptos_cargo: { clave: string; descripcion: string; tipo: string; precio: string }[] }
interface CargoPendRow  { id: string; citizen_id: string; monto: string; concepto_clave: string; concepto_descripcion: string }

interface Linea {
  concepto_id:              string | null;
  concepto_clave:           string;
  concepto_descripcion:     string;
  tipo_concepto:            string;
  precio_unitario_aplicado: number;
  cantidad:                 number;
  subtotal:                 number;
  cargo_pendiente_id?:      string | null;
}

// ─── Tipos de retorno ─────────────────────────────────────────────────────────

export interface ReciboConSocio extends Recibo {
  socio_nombre: string;
  direccion_suministro: string;
  detalle_recibo: DetalleRecibo[];
  socio_curp?: string;
  numero_medidor?: string;
}

export interface FiltrosRecibos {
  periodo?: string;
  estado?: EstadoRecibo;
  /** Busca por nombre, CURP, número de medidor, o UUID del recibo (QR) */
  busqueda?: string;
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

export interface GenerarRecibosResult {
  success: boolean;
  creados: number;
  existentes: number;
  error?: string;
}

// ─── Queries ──────────────────────────────────────────────────────────────────

// UUID v4 pattern — used to detect QR scan input
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function obtenerRecibos(
  filtros?: FiltrosRecibos
): Promise<ReciboConSocio[]> {
  const supabase = await createClient();
  const busqueda = filtros?.busqueda?.trim() ?? "";
  const esUUID   = UUID_REGEX.test(busqueda);

  // Si la búsqueda es un UUID (QR escaneado) → traer ese recibo directo
  let query = supabase
    .from("recibos")
    .select(`*, detalle_recibo ( * )`)
    .eq("tipo", "agua")
    .order("created_at", { ascending: false })
    .limit(200);

  if (esUUID) {
    query = query.eq("id", busqueda);
  } else {
    if (filtros?.periodo) query = query.eq("periodo", filtros.periodo);
    if (filtros?.estado)  query = query.eq("estado",  filtros.estado);
  }

  const { data: recibosData, error } = await query;
  if (error || !recibosData) return [];

  const contratoIds = [
    ...new Set(recibosData.map((r) => (r as { contrato_id: string }).contrato_id).filter(Boolean)),
  ] as string[];

  if (!contratoIds.length) return [];

  // Contratos + medidores en paralelo
  const [{ data: contratosData }, { data: medidoresData }] = await Promise.all([
    supabase
      .from("contratos")
      .select("id, direccion_suministro, citizen_id")
      .in("id", contratoIds),
    supabase
      .from("medidores")
      .select("contrato_id, numero_serie")
      .eq("activo", true)
      .in("contrato_id", contratoIds),
  ]);

  const citizenIds = [
    ...new Set((contratosData ?? []).map((c: { citizen_id: string }) => c.citizen_id).filter(Boolean)),
  ] as string[];

  const { data: citizensData } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos, curp")
    .in("id", citizenIds);

  const ciudadanosMap: Record<string, { nombre: string; curp: string }> = {};
  (citizensData ?? []).forEach((c: { id: string; nombre: string; apellidos: string; curp: string }) => {
    ciudadanosMap[c.id] = {
      nombre: `${c.nombre} ${c.apellidos}`.trim(),
      curp:   c.curp ?? "",
    };
  });

  const contratosMap: Record<string, { direccion: string; citizen_id: string }> = {};
  (contratosData ?? []).forEach((c: { id: string; direccion_suministro: string | null; citizen_id: string }) => {
    contratosMap[c.id] = { direccion: c.direccion_suministro ?? "", citizen_id: c.citizen_id };
  });

  const medidorByContrato: Record<string, string> = {};
  (medidoresData ?? []).forEach((m: { contrato_id: string; numero_serie: string }) => {
    if (!medidorByContrato[m.contrato_id]) medidorByContrato[m.contrato_id] = m.numero_serie;
  });

  let result: ReciboConSocio[] = recibosData.map((r) => {
    const row      = r as { contrato_id: string; detalle_recibo: DetalleRecibo[] };
    const contrato = contratosMap[row.contrato_id];
    const socio    = contrato ? ciudadanosMap[contrato.citizen_id] : null;

    return {
      ...r,
      socio_nombre:         socio?.nombre ?? "Sin titular",
      socio_curp:           socio?.curp   ?? "",
      numero_medidor:       medidorByContrato[row.contrato_id] ?? "",
      direccion_suministro: contrato?.direccion ?? "",
      detalle_recibo:       row.detalle_recibo ?? [],
    } as ReciboConSocio;
  });

  // Filtro cliente: nombre, CURP o número de medidor (no aplicar si fue búsqueda UUID)
  if (busqueda && !esUUID) {
    const term = busqueda.toLowerCase();
    result = result.filter((r) =>
      r.socio_nombre.toLowerCase().includes(term)    ||
      (r.socio_curp    ?? "").toLowerCase().includes(term) ||
      (r.numero_medidor ?? "").toLowerCase().includes(term)
    );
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
    (acc: number, r: { total: string }) => acc + Number(r.total),
    0
  );

  return {
    pendientes: pendientes ?? 0,
    pagados:    pagados    ?? 0,
    total_mes:  String(Math.round(total_mes * 100) / 100),
  };
}

// ─── Generación masiva de recibos ─────────────────────────────────────────────

/**
 * Genera recibos de agua en BLOQUE para todos los contratos activos del periodo.
 *
 * Por cada contrato sin recibo en el periodo:
 *   1. Consumo de agua (si hay lectura del medidor en ese mes)
 *   2. Mora (si el recibo de agua del mes anterior está pendiente)
 *   3. Cooperaciones pequeñas (precio < 1000) vigentes: cuota o saldo pendiente
 *   4. Cargos fijos activos (tipo cuota / servicio)
 *   5. Multas por falta a asamblea (cargos_pendientes del ciudadano)
 */
export async function generarRecibosDelPeriodo(
  periodo: string,
  fechaInicioPago?: string,
  fechaLimitePago?: string,
): Promise<GenerarRecibosResult> {
  if (!periodo) return { success: false, creados: 0, existentes: 0, error: "Periodo requerido." };

  const supabase = await createClient();

  // Marcar como vencido cualquier recibo pendiente cuya fecha de vencimiento ya pasó
  await supabase.rpc("mark_recibos_vencidos");
  // También marcar cooperaciones vencidas
  await supabase.rpc("mark_cooperaciones_vencidas");

  const periodoDate     = new Date(periodo + "T00:00:00");
  const periodoFinDate  = new Date(periodoDate.getFullYear(), periodoDate.getMonth() + 1, 1);
  const periodoFin      = periodoFinDate.toISOString().slice(0, 10);
  const periodoAnterior = new Date(
    periodoDate.getFullYear(), periodoDate.getMonth() - 1, 1
  ).toISOString().slice(0, 10);
  const hoy = new Date().toISOString().slice(0, 10);

  // 1. Contratos activos + recibos ya existentes
  // .limit(10000) para superar el cap por defecto de 1000 filas de PostgREST
  const [{ data: contratos }, { data: recibosExistentes }] = await Promise.all([
    supabase.from("contratos").select("id, citizen_id").eq("estado", "activo").limit(10000),
    supabase.from("recibos")
      .select("id, contrato_id, lectura_id, estado")
      .eq("periodo", periodo)
      .eq("tipo", "agua")
      .limit(10000),
  ]);

  console.log(`[recibos] periodo=${periodo} periodoFin=${periodoFin}`);
  console.log(`[recibos] contratos activos: ${contratos?.length ?? 0}`);
  console.log(`[recibos] recibos existentes en BD para este periodo: ${recibosExistentes?.length ?? 0}`, JSON.stringify(recibosExistentes?.map(r => ({ id: (r as any).id?.slice(0,8), contrato_id: (r as any).contrato_id?.slice(0,8), lectura_id: (r as any).lectura_id ? (r as any).lectura_id.slice(0,8) : null, estado: (r as any).estado }))));

  if (!contratos?.length) return { success: true, creados: 0, existentes: 0 };

  const recibosData = (recibosExistentes ?? []) as ReciboRow[];

  // Contratos cuyo recibo ya tiene lectura vinculada → NO tocar
  const existentesConLectura = new Set(
    recibosData.filter((r) => r.lectura_id != null).map((r) => r.contrato_id)
  );
  // Recibos pendientes sin lectura → se eliminan y regeneran si ahora hay lectura
  const reciboSinLecturaById = new Map(
    recibosData
      .filter((r) => r.lectura_id == null && r.estado === "pendiente")
      .map((r) => [r.contrato_id, r.id])
  );

  console.log(`[recibos] existentesConLectura (ya tienen recibo+lectura): ${existentesConLectura.size}`);
  console.log(`[recibos] reciboSinLectura (pendientes sin lectura, candidatos a borrar): ${reciboSinLecturaById.size}`);

  // sinRecibo = sin recibo alguno + con recibo sin lectura (pendiente)
  const sinRecibo = (contratos as ContratoRow[]).filter(
    (c) => !existentesConLectura.has(c.id)
  );

  console.log(`[recibos] sinRecibo (contratos a evaluar para nuevo recibo): ${sinRecibo.length}`);

  if (!sinRecibo.length) return { success: true, creados: 0, existentes: existentesConLectura.size };

  const sinReciboIds = sinRecibo.map((c) => c.id);

  // ── Lazy sync: asegura que todos los contratos sin recibo tengan sus
  //    cooperacion_socios activas asignadas (por si fallaron asignaciones previas) ──
  {
    const { data: coopsActivas } = await supabase
      .from("conceptos_cargo")
      .select("id, clave, descripcion, precio, duracion_meses, fecha_inicio_cobro")
      .eq("tipo", "cooperacion")
      .eq("activo", true);

    const coopsVigentes = (coopsActivas ?? []).filter((cc: any) => {
      const duracion    = cc.duracion_meses ?? 1;
      const fechaInicio = cc.fecha_inicio_cobro ?? hoy;
      const fechaFin    = new Date(fechaInicio);
      fechaFin.setMonth(fechaFin.getMonth() + duracion);
      return fechaFin.toISOString().slice(0, 10) >= hoy;
    }) as any[];

    if (coopsVigentes.length > 0) {
      const coopIds = coopsVigentes.map((cc: any) => cc.id as string);

      const { data: existingAssignments } = await supabase
        .from("cooperacion_socios")
        .select("concepto_id, contrato_id")
        .in("concepto_id", coopIds)
        .in("contrato_id", sinReciboIds);

      const assignedSet = new Set(
        (existingAssignments ?? []).map((r: any) => `${r.concepto_id}:${r.contrato_id}`)
      );

      const newRows: any[] = [];
      for (const cc of coopsVigentes) {
        const precio      = Number(cc.precio);
        const duracion    = cc.duracion_meses ?? 1;
        const cuota       = Math.round((precio / duracion) * 100) / 100;
        const fechaInicio = cc.fecha_inicio_cobro ?? hoy;
        const fechaFin    = new Date(fechaInicio);
        fechaFin.setMonth(fechaFin.getMonth() + duracion);
        const fechaFinStr = fechaFin.toISOString().slice(0, 10);

        for (const cId of sinReciboIds) {
          if (!assignedSet.has(`${cc.id}:${cId}`)) {
            newRows.push({
              concepto_id:   cc.id,
              contrato_id:   cId,
              monto_total:   precio,
              cuota_mensual: cuota,
              fecha_inicio:  fechaInicio,
              fecha_fin:     fechaFinStr,
              estado:        "pendiente",
            });
          }
        }
      }

      if (newRows.length > 0) {
        await supabase.from("cooperacion_socios").upsert(newRows, {
          onConflict: "concepto_id,contrato_id",
          ignoreDuplicates: true,
        });

        // Para cooperaciones ≥$1,000: crear recibo pendiente si no existe ya
        const mayorRows = newRows.filter((r: any) => Number(r.monto_total) >= 1000);
        if (mayorRows.length > 0) {
          const mayorContratoIds = [...new Set(mayorRows.map((r: any) => r.contrato_id as string))];
          const mayorCoopIds     = [...new Set(mayorRows.map((r: any) => r.concepto_id as string))];

          const { data: recibosMayor } = await supabase
            .from("recibos")
            .select("id, contrato_id")
            .in("contrato_id", mayorContratoIds)
            .eq("tipo", "cooperacion");

          const reciboContratoMap: Record<string, string> = {};
          const reciboIds = (recibosMayor ?? []).map((r: any) => {
            reciboContratoMap[r.id] = r.contrato_id;
            return r.id as string;
          });

          const alreadyHasReciboSet = new Set<string>();
          if (reciboIds.length > 0) {
            const { data: detalles } = await supabase
              .from("detalle_recibo")
              .select("recibo_id, concepto_id")
              .in("recibo_id", reciboIds)
              .in("concepto_id", mayorCoopIds);

            (detalles ?? []).forEach((d: any) => {
              const cId = reciboContratoMap[d.recibo_id];
              if (cId) alreadyHasReciboSet.add(`${d.concepto_id}:${cId}`);
            });
          }

          // Filtrar los que realmente necesitan crearse
          const toCreate = mayorRows
            .filter((row: any) => !alreadyHasReciboSet.has(`${row.concepto_id}:${row.contrato_id}`))
            .map((row: any) => {
              const cc = coopsVigentes.find((c: any) => c.id === row.concepto_id);
              return cc ? { row, cc } : null;
            })
            .filter(Boolean) as { row: any; cc: any }[];

          if (toCreate.length > 0) {
            // Agrupar por concepto_id para poder hacer batch por concepto
            const byConcepto = new Map<string, { contrato_id: string; cc: any }[]>();
            toCreate.forEach(({ row, cc }: { row: any; cc: any }) => {
              if (!byConcepto.has(row.concepto_id)) byConcepto.set(row.concepto_id, []);
              byConcepto.get(row.concepto_id)!.push({ contrato_id: row.contrato_id, cc });
            });

            for (const [, items] of byConcepto) {
              const cc = items[0].cc;

              // Batch INSERT todos los recibos de este concepto de una sola vez
              const { data: insertedRecibos } = await supabase
                .from("recibos")
                .insert(items.map(({ contrato_id }) => ({
                  contrato_id,
                  periodo,
                  tipo:    "cooperacion",
                  total:   Number(cc.precio),
                  estado:  "pendiente",
                })))
                .select("id, contrato_id");

              if (!insertedRecibos?.length) continue;

              // Mapear contrato_id → recibo_id para armar los detalles
              const contratoToReciboId: Record<string, string> = {};
              (insertedRecibos as { id: string; contrato_id: string }[]).forEach((r) => {
                contratoToReciboId[r.contrato_id] = r.id;
              });

              const detalleRows = items
                .map(({ contrato_id }) => {
                  const recibo_id = contratoToReciboId[contrato_id];
                  if (!recibo_id) return null;
                  return {
                    recibo_id,
                    concepto_id:              cc.id,
                    concepto_clave:           cc.clave,
                    concepto_descripcion:     cc.descripcion,
                    tipo_concepto:            "cooperacion",
                    precio_unitario_aplicado: Number(cc.precio),
                    cantidad:                 1,
                    subtotal:                 Number(cc.precio),
                  };
                })
                .filter(Boolean);

              // Batch INSERT detalles en bloques de 500
              for (let i = 0; i < detalleRows.length; i += 500) {
                await supabase.from("detalle_recibo").insert(detalleRows.slice(i, i + 500));
              }
            }
          }
        }
      }
    }
  }

  // Mapa contrato → citizen_id (todos los contratos)
  const contratoCitizenMap: Record<string, string> = {};
  (contratos as ContratoRow[]).forEach((c) => {
    if (c.citizen_id) contratoCitizenMap[c.id] = c.citizen_id;
  });

  // 2. Lecturas del periodo — sin filtrar por medidor para evitar IN con miles de IDs.
  //    Flujo invertido: lecturas → medidores → contratos.
  const { data: todasLecturasData, error: lecturasError } = await supabase
    .from("lecturas")
    .select("id, medidor_id, lectura_anterior, lectura_actual, consumo, fecha_hora")
    .gte("fecha_hora", periodo + "T00:00:00")
    .lt("fecha_hora", periodoFin + "T00:00:00")
    .order("fecha_hora", { ascending: false })
    .limit(10000);

  console.log(`[recibos] lecturas en el periodo (${periodo} → ${periodoFin}): ${todasLecturasData?.length ?? 0}`, lecturasError ? `ERROR: ${lecturasError.message}` : "", JSON.stringify((todasLecturasData ?? []).map((l: any) => ({ id: l.id.slice(0,8), medidor_id: l.medidor_id.slice(0,8), fecha_hora: l.fecha_hora }))));

  const lecturaByMedidor: Record<string, LecturaRow> = {};
  (todasLecturasData as LecturaRow[] ?? []).forEach((l) => {
    if (!lecturaByMedidor[l.medidor_id]) lecturaByMedidor[l.medidor_id] = l;
  });

  const medidorIdsConLectura = Object.keys(lecturaByMedidor);
  if (!medidorIdsConLectura.length) {
    console.log(`[recibos] → RETORNA EARLY: no hay lecturas en el periodo`);
    return { success: true, creados: 0, existentes: existentesConLectura.size };
  }

  // 3. Medidores con lectura → sus contratos (pocos IDs, sin problema de URL)
  const { data: medidoresData } = await supabase
    .from("medidores")
    .select("id, contrato_id, numero_serie")
    .in("id", medidorIdsConLectura)
    .eq("activo", true);

  const medidorByContrato: Record<string, { id: string; numero_serie: string }> = {};
  (medidoresData as MedidorRow[] ?? []).forEach((m) => {
    if (!medidorByContrato[m.contrato_id]) {
      medidorByContrato[m.contrato_id] = { id: m.id, numero_serie: m.numero_serie };
    }
  });

  console.log(`[recibos] medidores con lectura: ${medidoresData?.length ?? 0}`, JSON.stringify((medidoresData ?? []).map((m: any) => ({ contrato_id: m.contrato_id.slice(0,8), serie: m.numero_serie }))));

  // Contratos con lectura que aún NO tienen recibo en este periodo.
  // Comparamos directamente contra existentesConLectura, SIN depender de la lista
  // de contratos activos (que tiene el límite de 1000 filas de PostgREST).
  const conLecturaIds = Object.keys(medidorByContrato).filter(
    (id) => !existentesConLectura.has(id)
  );

  console.log(`[recibos] conLectura (con lectura, sin recibo): ${conLecturaIds.length}`, JSON.stringify(conLecturaIds.map(id => id.slice(0,8))));

  if (!conLecturaIds.length) {
    console.log(`[recibos] → RETORNA EARLY: todos los contratos con lectura ya tienen recibo`);
    return { success: true, creados: 0, existentes: existentesConLectura.size };
  }

  // Obtener citizen_id de estos contratos específicos (pocos IDs → sin problema de límite)
  const { data: contratosConLecturaData } = await supabase
    .from("contratos")
    .select("id, citizen_id")
    .in("id", conLecturaIds)
    .eq("estado", "activo");

  const conLectura = (contratosConLecturaData ?? []) as ContratoRow[];

  // Añadir al mapa general para que el plan loop encuentre citizen_id
  conLectura.forEach((c) => {
    if (c.citizen_id) contratoCitizenMap[c.id] = c.citizen_id;
  });

  console.log(`[recibos] contratos activos con lectura confirmados: ${conLectura.length}`);

  if (!conLectura.length) {
    return { success: true, creados: 0, existentes: existentesConLectura.size };
  }

  // 4. Consultas complementarias solo para contratos con lectura (pocos IDs)
  const ciudadanosConLectura = [
    ...new Set(conLectura.map((c) => c.citizen_id).filter(Boolean)),
  ] as string[];

  const [
    { data: cargosFijos },
    { data: conceptoAguaArr },
    { data: conceptoMoraArr },
    { data: recibosAnteriores },
    { data: coopsRows },
    { data: cargosPendientesRows },
  ] = await Promise.all([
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
      .in("estado", ["pendiente", "vencido"])
      .in("contrato_id", conLecturaIds),

    supabase.from("cooperacion_socios")
      .select(`id, concepto_id, contrato_id, monto_total, monto_facturado, cuota_mensual, fecha_inicio,
               conceptos_cargo!inner(clave, descripcion, tipo, precio)`)
      .neq("estado", "completado")
      .gte("fecha_fin", hoy)
      .in("contrato_id", conLecturaIds),

    ciudadanosConLectura.length > 0
      ? supabase.from("cargos_pendientes")
          .select("id, citizen_id, monto, concepto_clave, concepto_descripcion")
          .eq("estado", "pendiente")
          .in("citizen_id", ciudadanosConLectura)
      : Promise.resolve({ data: [] as CargoPendRow[], error: null }),
  ]);

  const moraSet = new Set((recibosAnteriores as ReciboRow[] ?? []).map((r) => r.contrato_id));

  // Eliminar recibos-sin-lectura pendientes para los contratos que ahora SÍ tienen lectura
  // (permite regenerar el recibo con los datos de consumo correctos)
  const idsAEliminar = conLectura
    .map((c) => reciboSinLecturaById.get(c.id))
    .filter(Boolean) as string[];
  if (idsAEliminar.length > 0) {
    await supabase.from("detalle_recibo").delete().in("recibo_id", idsAEliminar);
    await supabase.from("recibos").delete().in("id", idsAEliminar);
  }

  // Multas por asamblea por citizen_id
  const cargosByCitizen: Record<string, CargoPendRow[]> = {};
  (cargosPendientesRows as CargoPendRow[] ?? []).forEach((cp) => {
    if (!cargosByCitizen[cp.citizen_id]) cargosByCitizen[cp.citizen_id] = [];
    cargosByCitizen[cp.citizen_id].push(cp);
  });

  // Cooperaciones pequeñas por contrato
  const coopsByContrato: Record<string, CoopRow[]> = {};
  (coopsRows as CoopRow[] ?? [])
    .filter((row) => {
      const cc     = Array.isArray(row.conceptos_cargo) ? row.conceptos_cargo[0] : row.conceptos_cargo;
      const precio = Number(cc?.precio ?? 0);
      return precio < 1000 && Number(row.monto_facturado) < Number(row.monto_total);
    })
    .forEach((row) => {
      if (!coopsByContrato[row.contrato_id]) coopsByContrato[row.contrato_id] = [];
      coopsByContrato[row.contrato_id].push(row);
    });

  const conceptoAgua = (conceptoAguaArr as ConceptoRow[] ?? [])[0] ?? null;
  const conceptoMora = (conceptoMoraArr as ConceptoRow[] ?? [])[0] ?? null;

  // 5. Calcular líneas y totales para cada contrato con lectura (sin writes todavía)
  type PlanContrato = {
    contratoId: string;
    lecturaId:  string | null;
    total:      number;
    lineas:     Linea[];
    coopsActualizadas: { id: string; nuevoFacturado: number; nuevoEstado: string }[];
    cargosIds:  string[];
  };

  const plan: PlanContrato[] = [];

  for (const contrato of conLectura) {
    const contratoId = contrato.id;
    const medidor    = medidorByContrato[contratoId];
    const lectura    = medidor ? lecturaByMedidor[medidor.id] : null;

    const lineas: Linea[] = [];
    let total = 0;

    // a) Consumo de agua
    if (lectura && conceptoAgua) {
      const consumo  = Number(lectura.consumo);
      const precio   = Number(conceptoAgua.precio);
      const subtotal = Math.round(precio * consumo * 100) / 100;
      lineas.push({ concepto_id: conceptoAgua.id, concepto_clave: conceptoAgua.clave, concepto_descripcion: conceptoAgua.descripcion, tipo_concepto: conceptoAgua.tipo, precio_unitario_aplicado: precio, cantidad: consumo, subtotal });
      total += subtotal;
    }

    // b) Mora
    if (moraSet.has(contratoId) && conceptoMora) {
      const precio = Number(conceptoMora.precio);
      lineas.push({ concepto_id: conceptoMora.id, concepto_clave: conceptoMora.clave, concepto_descripcion: conceptoMora.descripcion, tipo_concepto: conceptoMora.tipo, precio_unitario_aplicado: precio, cantidad: 1, subtotal: precio });
      total += precio;
    }

    // c) Cooperaciones pequeñas
    const coopsDelContrato = (coopsByContrato[contratoId] ?? [])
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio))
      .slice(0, 1);
    const coopsActualizadas: { id: string; nuevoFacturado: number; nuevoEstado: string }[] = [];

    for (const coop of coopsDelContrato) {
      const concepto = Array.isArray(coop.conceptos_cargo) ? coop.conceptos_cargo[0] : coop.conceptos_cargo;
      if (!concepto) continue;
      const pendiente = Number(coop.monto_total) - Number(coop.monto_facturado);
      const cuota     = Math.round(Math.min(Number(coop.cuota_mensual), pendiente) * 100) / 100;
      lineas.push({ concepto_id: coop.concepto_id, concepto_clave: concepto.clave, concepto_descripcion: concepto.descripcion, tipo_concepto: concepto.tipo, precio_unitario_aplicado: cuota, cantidad: 1, subtotal: cuota });
      total += cuota;
      const nuevoFacturado = Math.round((Number(coop.monto_facturado) + cuota) * 100) / 100;
      coopsActualizadas.push({ id: coop.id, nuevoFacturado, nuevoEstado: nuevoFacturado >= Number(coop.monto_total) ? "completado" : "parcial" });
    }

    // d) Cargos fijos
    for (const cf of (cargosFijos as ConceptoRow[] ?? [])) {
      lineas.push({ concepto_id: cf.id, concepto_clave: cf.clave, concepto_descripcion: cf.descripcion, tipo_concepto: cf.tipo, precio_unitario_aplicado: Number(cf.precio), cantidad: 1, subtotal: Number(cf.precio) });
      total += Number(cf.precio);
    }

    // e) Multas por falta a asamblea
    const citizenId = contratoCitizenMap[contratoId];
    for (const cargo of (citizenId ? (cargosByCitizen[citizenId] ?? []) : [])) {
      const monto = Number(cargo.monto);
      lineas.push({ concepto_id: null, concepto_clave: cargo.concepto_clave, concepto_descripcion: cargo.concepto_descripcion, tipo_concepto: "multa", precio_unitario_aplicado: monto, cantidad: 1, subtotal: monto, cargo_pendiente_id: cargo.id });
      total += monto;
    }

    plan.push({
      contratoId,
      lecturaId:         lectura?.id ?? null,
      total:             Math.round(total * 100) / 100,
      lineas,
      coopsActualizadas,
      cargosIds:         lineas.map((l) => l.cargo_pendiente_id).filter(Boolean) as string[],
    });
  }

  if (!plan.length) return { success: true, creados: 0, existentes: existentesConLectura.size };

  // 6. Batch insert: todos los recibos en un solo INSERT
  const { data: recibosInsertados, error: recibosErr } = await supabase
    .from("recibos")
    .insert(
      plan.map((p) => ({
        contrato_id:       p.contratoId,
        lectura_id:        p.lecturaId,
        periodo,
        tipo:              "agua",
        total:             p.total,
        estado:            "pendiente",
        fecha_vencimiento: fechaLimitePago ?? null,
      }))
    )
    .select("id, contrato_id");

  console.log(`[recibos] intentando INSERT de ${plan.length} recibos...`);

  if (recibosErr || !recibosInsertados?.length) {
    console.log(`[recibos] ERROR en INSERT recibos:`, recibosErr?.message, recibosErr?.details, recibosErr?.hint);
    return { success: false, creados: 0, existentes: existentesConLectura.size, error: recibosErr?.message ?? "Error al insertar recibos." };
  }

  console.log(`[recibos] recibos insertados exitosamente: ${recibosInsertados.length}`);

  // Mapa contrato_id → recibo_id
  const reciboIdByContrato: Record<string, string> = {};
  recibosInsertados.forEach((r: { id: string; contrato_id: string }) => {
    reciboIdByContrato[r.contrato_id] = r.id;
  });

  // 7. Batch insert: todos los detalles en bloques de 500
  const allDetalles = plan.flatMap((p) => {
    const reciboId = reciboIdByContrato[p.contratoId];
    if (!reciboId || !p.lineas.length) return [];
    return p.lineas.map((l) => ({
      recibo_id:                reciboId,
      concepto_id:              l.concepto_id,
      concepto_clave:           l.concepto_clave,
      concepto_descripcion:     l.concepto_descripcion,
      tipo_concepto:            l.tipo_concepto,
      precio_unitario_aplicado: l.precio_unitario_aplicado,
      cantidad:                 l.cantidad,
      subtotal:                 l.subtotal,
      cargo_pendiente_id:       l.cargo_pendiente_id ?? null,
    }));
  });

  const CHUNK = 500;
  for (let i = 0; i < allDetalles.length; i += CHUNK) {
    await supabase.from("detalle_recibo").insert(allDetalles.slice(i, i + CHUNK));
  }

  // 8. Batch update cooperacion_socios (paralelo por grupos de 50)
  const allCoopsUpd = plan.flatMap((p) => p.coopsActualizadas);
  for (let i = 0; i < allCoopsUpd.length; i += 50) {
    await Promise.all(
      allCoopsUpd.slice(i, i + 50).map((upd) =>
        supabase.from("cooperacion_socios")
          .update({ monto_facturado: upd.nuevoFacturado, estado: upd.nuevoEstado })
          .eq("id", upd.id)
      )
    );
  }

  // 9. Batch update cargos_pendientes → 'aplicado'
  const allCargosIds = plan.flatMap((p) => p.cargosIds);
  if (allCargosIds.length > 0) {
    await supabase.from("cargos_pendientes").update({ estado: "aplicado" }).in("id", allCargosIds);
  }

  return { success: true, creados: recibosInsertados.length, existentes: existentesConLectura.size };
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export async function marcarReciboPagado(
  id: string,
  metodo_pago: MetodoPago,
  comprobante_url?: string,
  notas?: string
): Promise<ReciboResult> {
  const supabase = await createClient();

  // Obtener recibo (sin join — se hace query separado para detalle)
  const { data: recibo, error: fetchError } = await supabase
    .from("recibos")
    .select("id, contrato_id, estado, total")
    .eq("id", id)
    .single();

  if (fetchError || !recibo) {
    return { success: false, error: "Recibo no encontrado." };
  }

  if (recibo.estado === "pagado") {
    return { success: false, error: "El recibo ya está marcado como pagado." };
  }

  // Obtener líneas de detalle en query independiente (más confiable que join anidado)
  const { data: lineas } = await supabase
    .from("detalle_recibo")
    .select("concepto_id, tipo_concepto, subtotal, cargo_pendiente_id")
    .eq("recibo_id", id);

  const lineasData = lineas ?? [];

  // Marcar recibo como pagado
  const { error } = await supabase
    .from("recibos")
    .update({
      estado:    "pagado",
      pagado_en: new Date().toISOString(),
      metodo_pago,
      ...(comprobante_url ? { comprobante_url } : {}),
      ...(notas           ? { notas }           : {}),
    })
    .eq("id", id);

  if (error) return { success: false, error: error.message };

  // Actualizar cooperacion_socios para líneas de cooperación
  for (const linea of lineasData.filter(
    (d) => d.tipo_concepto === "cooperacion" && d.concepto_id
  ) as { concepto_id: string; subtotal: string }[]) {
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

  // Marcar cargos_pendientes (multas de asamblea) como pagados
  // updated_at se actualiza automáticamente por el trigger set_updated_at_cargos
  const cargoIds = lineasData
    .map((d) => d.cargo_pendiente_id)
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

export async function obtenerDatosParaPDF(
  periodo: string
): Promise<DatosPDFRecibo[]> {
  const supabase = await createClient();

  const { data: recibosData, error } = await supabase
    .from("recibos")
    .select("*, detalle_recibo(*)")
    .eq("periodo", periodo)
    .eq("tipo", "agua")
    .order("created_at", { ascending: true });

  if (error || !recibosData?.length) return [];

  const lecturaIds = recibosData
    .map((r: { lectura_id: string | null }) => r.lectura_id)
    .filter(Boolean) as string[];

  const { data: lecturasData } = lecturaIds.length
    ? await supabase
        .from("lecturas")
        .select("id, lectura_anterior, lectura_actual, consumo, medidor_id")
        .in("id", lecturaIds)
    : { data: [] as LecturaRow[] };

  const lecturaMap: Record<string, LecturaRow> = {};
  (lecturasData as LecturaRow[] ?? []).forEach((l) => { lecturaMap[l.id] = l; });

  const medidorIds = [...new Set(
    (lecturasData as LecturaRow[] ?? []).map((l) => l.medidor_id).filter(Boolean)
  )] as string[];

  const { data: medidoresData } = medidorIds.length
    ? await supabase
        .from("medidores")
        .select("id, numero_serie")
        .in("id", medidorIds)
    : { data: [] as { id: string; numero_serie: string }[] };

  const medidorMap: Record<string, string> = {};
  (medidoresData as { id: string; numero_serie: string }[] ?? []).forEach((m) => {
    medidorMap[m.id] = m.numero_serie;
  });

  const contratoIds = [
    ...new Set(recibosData.map((r: { contrato_id: string }) => r.contrato_id).filter(Boolean)),
  ] as string[];

  const { data: contratosData } = await supabase
    .from("contratos")
    .select("id, direccion_suministro, citizen_id")
    .in("id", contratoIds);

  const citizenIds = [
    ...new Set((contratosData ?? []).map((c: { citizen_id: string }) => c.citizen_id).filter(Boolean)),
  ] as string[];

  const { data: citizensData, error: citizensError } = await supabase
    .from("citizens")
    .select("id, nombre, apellidos, folio, fuente")
    .in("id", citizenIds);

  console.log(`[pdf] citizenIds a consultar: ${citizenIds.length}`, citizenIds.map(id => id.slice(0,8)));
  console.log(`[pdf] citizensData: ${citizensData?.length ?? 0}`, citizensError ? `ERROR: ${citizensError.message}` : "ok",
    JSON.stringify((citizensData ?? []).map((c: any) => ({ id: c.id?.slice(0,8), folio: c.folio, fuente: c.fuente }))));

  // Obtener password_temp usando adminClient (bypass RLS — profiles son privados por defecto)
  const passwordTempSet = new Set<string>();
  const citizensWithProfile = new Set<string>(); // todos los que YA tienen perfil (password_temp true o false)
  if (citizenIds.length > 0) {
    const adminClient = createAdminClient();
    // Traer TODOS los perfiles para saber quién tiene perfil (sin filtrar por password_temp)
    const { data: allProfiles } = await adminClient
      .from("profiles")
      .select("citizen_id, password_temp")
      .in("citizen_id", citizenIds);
    (allProfiles ?? []).forEach((p: { citizen_id: string | null; password_temp: boolean | null }) => {
      if (!p.citizen_id) return;
      citizensWithProfile.add(p.citizen_id);
      if (p.password_temp === true) passwordTempSet.add(p.citizen_id);
    });
  }
  // Fallback: ciudadanos EXCEL que no tienen perfil vinculado todavía → tratar como password_temp
  (citizensData ?? []).forEach((c: { id: string; fuente?: string; folio?: string }) => {
    if (c.fuente === "EXCEL" && !citizensWithProfile.has(c.id)) {
      passwordTempSet.add(c.id);
    }
  });

  const contratoMap: Record<string, { direccion_suministro: string | null; citizen_id: string }> = {};
  (contratosData ?? []).forEach((c: { id: string; direccion_suministro: string | null; citizen_id: string }) => {
    contratoMap[c.id] = c;
  });

  const citizenMap: Record<string, { nombre: string; apellidos: string; folio: string }> = {};
  (citizensData ?? []).forEach((c: { id: string; nombre: string; apellidos: string; folio: string; fuente?: string; auth_user_id?: string | null }) => {
    citizenMap[c.id] = c;
  });

  const bunkerUrl = process.env.BUNKER_URL ?? "";
  const pagosUrl  = process.env.PAGOS_URL  ?? "";

  function periodoALabel(p: string): string {
    const d = new Date(p + "T00:00:00");
    return d.toLocaleDateString("es-MX", { month: "long", year: "numeric" }).toUpperCase();
  }

  return recibosData.map((r: {
    id: string; lectura_id: string | null; contrato_id: string;
    periodo: string; total: string; notas: string | null;
    detalle_recibo: { concepto_clave: string; concepto_descripcion: string; tipo_concepto: string; subtotal: string }[];
  }): DatosPDFRecibo => {
    const lectura  = r.lectura_id ? lecturaMap[r.lectura_id] : null;
    const medidor  = lectura ? medidorMap[lectura.medidor_id] : null;
    const contrato = contratoMap[r.contrato_id];
    const citizen  = contrato ? citizenMap[contrato.citizen_id] : null;
    const lineas   = r.detalle_recibo ?? [];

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

    const citizenId = contrato?.citizen_id;
    const pwTemp = contrato ? passwordTempSet.has(contrato.citizen_id) : false;
    console.log(`[pdf] recibo ${r.id.slice(0,8)}: citizen_id=${citizenId?.slice(0,8) ?? "null"}, folio=${citizen?.folio ?? "null"}, password_temp=${pwTemp}`);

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
      folio_ciudadano: citizen?.folio,
      password_temp:   pwTemp,
      bunker_url:      bunkerUrl || undefined,
      pagos_url:       pagosUrl  || undefined,
    };
  });
}

/**
 * Devuelve datos PDF para todos los recibos de agua VENCIDOS de períodos anteriores
 * a `periodoActual`, marcados con `es_atrasado: true` para mostrar sello rojo en PDF.
 * Usado en generar-pdf-modal para incluir vencidos junto con el mes corriente.
 */
export async function obtenerDatosVencidosParaPDF(
  periodoActual: string
): Promise<DatosPDFRecibo[]> {
  const supabase = await createClient();

  // 1. IDs de recibos vencidos de agua de períodos anteriores
  const { data: vencidosData } = await supabase
    .from("recibos")
    .select("id, periodo")
    .eq("tipo", "agua")
    .eq("estado", "vencido")
    .lt("periodo", periodoActual);

  if (!vencidosData?.length) return [];

  const vencidoIdSet = new Set(vencidosData.map((r: { id: string }) => r.id));
  const periodos = [...new Set(vencidosData.map((r: { periodo: string }) => r.periodo))] as string[];

  // 2. Para cada período con vencidos, obtener datos PDF y filtrar solo los vencidos
  const resultados: DatosPDFRecibo[] = [];
  for (const periodo of periodos) {
    const datos = await obtenerDatosParaPDF(periodo);
    const soloVencidos = datos
      .filter((d) => vencidoIdSet.has(d.recibo_id))
      .map((d) => ({ ...d, es_atrasado: true }));
    resultados.push(...soloVencidos);
  }

  return resultados;
}

/** Igual que obtenerDatosParaPDF pero para un solo recibo (reimpresión individual). */
export async function obtenerDatosPDFPorId(
  recibo_id: string
): Promise<DatosPDFRecibo | null> {
  const supabase = await createClient();

  const { data: r, error } = await supabase
    .from("recibos")
    .select("*, detalle_recibo(*)")
    .eq("id", recibo_id)
    .maybeSingle();

  if (error || !r) return null;

  // Reutilizar la lógica de obtenerDatosParaPDF con un array de un elemento
  const todos = await obtenerDatosParaPDF(r.periodo);
  return todos.find((d) => d.recibo_id === recibo_id) ?? null;
}

// ─── Config de período (fechas de pago guardadas) ─────────────────────────────

export interface ConfigPeriodo {
  periodo_inicio_iso: string;
  periodo_fin_iso:    string;
  fecha_pago_1_iso:   string;
  horarios_1:         string;
  fecha_pago_2_iso:   string;
  horarios_2:         string;
}

export async function guardarConfigPeriodo(
  periodo: string,
  config: ConfigPeriodo
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("periodos_config")
    .upsert({ periodo, ...config }, { onConflict: "periodo" });
  if (error) return { success: false, error: error.message };
  return { success: true };
}

export async function obtenerConfigPeriodo(
  periodo: string
): Promise<ConfigPeriodo | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("periodos_config")
    .select("periodo_inicio_iso, periodo_fin_iso, fecha_pago_1_iso, horarios_1, fecha_pago_2_iso, horarios_2")
    .eq("periodo", periodo)
    .maybeSingle();
  if (!data) return null;
  return data as ConfigPeriodo;
}

// ─── Ticket de pago ────────────────────────────────────────────────────────────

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

  const periodoLabel = new Date(recibo.periodo + "T00:00:00")
    .toLocaleDateString("es-MX", { month: "long", year: "numeric" })
    .toUpperCase();

  const pagadoEnDate  = recibo.pagado_en ? new Date(recibo.pagado_en) : new Date();
  const pagadoEnLabel = pagadoEnDate.toLocaleDateString("es-MX", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });

  const folio = `REC-${recibo_id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  const lineas = (recibo.detalle_recibo ?? []).map((d: { concepto_descripcion: string; cantidad: number; subtotal: number }) => ({
    descripcion: d.concepto_descripcion,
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
    direccion:       contrato?.direccion_suministro ?? "—",
    numero_medidor,
    periodo:         periodoLabel,
    tipo:            recibo.tipo,
    lineas,
    total:           Number(recibo.total),
    metodo_pago:     metodoLabel,
    pagado_en:       pagadoEnLabel,
    comprobante_url: recibo.comprobante_url ?? undefined,
  };
}
