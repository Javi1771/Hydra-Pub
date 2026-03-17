"use server";

import { createClient } from "@/lib/supabase/server";

// ─── Tipos de respuesta ────────────────────────────────────────────────────────

export interface PuntoRecaudacion {
  mes: string;         // "Ene 25"
  periodoISO: string;  // "2025-01-01"
  emitido: number;
  cobrado: number;
  tasaCobranza: number; // 0-100
}

export interface PuntoConsumo {
  mes: string;
  periodoISO: string;
  consumoM3: number;
  numLecturas: number;
}

export interface TopConsumidor {
  nombre: string;
  folio: string;
  consumoM3: number;
}

export interface DistribucionRecibos {
  estado: string;
  label: string;
  count: number;
  monto: number;
  color: string;
}

export interface IngresoConcepto {
  tipo: string;
  label: string;
  monto: number;
  color: string;
}

export interface AsistenciaAsamblea {
  titulo: string;
  fecha: string;
  presentes: number;
  ausentes: number;
  justificados: number;
  total: number;
  tasaAsistencia: number;
}

export interface StockCategoria {
  categoria: string;
  label: string;
  optimo: number;
  minimo: number;
  critico: number;
}

export interface CooperacionEstado {
  estado: string;
  label: string;
  count: number;
  montoTotal: number;
  color: string;
}

export interface CargosMes {
  mes: string;
  periodoISO: string;
  generados: number;
  cobrados: number;
  montoPendiente: number;
  montoCobrado: number;
}

export interface KpiGeneral {
  totalSocios: number;
  recaudacionMes: number;
  recibosPendientes: number;
  ingresosTotalesAnio: number;
  totalContratos: number;
  asambleasEsteAnio: number;
}

export interface DatosAnalisis {
  kpis: KpiGeneral;
  recaudacion: PuntoRecaudacion[];
  consumo: PuntoConsumo[];
  topConsumidores: TopConsumidor[];
  distribucionRecibos: DistribucionRecibos[];
  ingresosPorConcepto: IngresoConcepto[];
  asistenciaAsambleas: AsistenciaAsamblea[];
  stockPorCategoria: StockCategoria[];
  cooperacionesPorEstado: CooperacionEstado[];
  cargosPorMes: CargosMes[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mesLabel(isoDate: string): string {
  const d = new Date(isoDate + "T00:00:00");
  return d.toLocaleDateString("es-MX", { month: "short", year: "2-digit" });
}

function twelveMonthsAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 11);
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

function sixMonthsAgo(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 5);
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

function startOfYear(): string {
  return `${new Date().getFullYear()}-01-01`;
}

// ─── Acción principal ─────────────────────────────────────────────────────────

export async function obtenerDatosAnalisis(): Promise<DatosAnalisis> {
  const supabase = await createClient();

  const [
    recibosRes,
    lecturasRes,
    lecturasTopRes,
    detalleRes,
    asambleasRes,
    asistenciaRes,
    materialesRes,
    cooperacionesRes,
    cargosRes,
    sociosRes,
    contratosRes,
  ] = await Promise.all([
    // 1. Recibos últimos 12 meses
    supabase
      .from("recibos")
      .select("periodo, total, estado")
      .gte("periodo", twelveMonthsAgo())
      .order("periodo"),

    // 2. Lecturas últimos 12 meses
    supabase
      .from("lecturas")
      .select("consumo, fecha_hora")
      .eq("estado", "sincronizado")
      .gte("fecha_hora", twelveMonthsAgo() + "T00:00:00"),

    // 3. Lecturas con datos de socio para top consumidores
    supabase
      .from("lecturas")
      .select(`
        consumo,
        medidores!inner(
          contratos!inner(
            citizen_id,
            citizens!inner(nombre, apellidos, folio)
          )
        )
      `)
      .eq("estado", "sincronizado"),

    // 4. Detalle recibos para ingresos por tipo (solo pagados)
    supabase
      .from("detalle_recibo")
      .select("tipo_concepto, subtotal, recibo_id, recibos!inner(estado)")
      .eq("recibos.estado", "pagado"),

    // 5. Asambleas cerradas
    supabase
      .from("asambleas")
      .select("id, titulo, fecha_hora")
      .eq("estado", "cerrada")
      .order("fecha_hora", { ascending: false })
      .limit(8),

    // 6. Asistencia a todas las asambleas cerradas
    supabase
      .from("asistencia_asamblea")
      .select("asamblea_id, estado"),

    // 7. Materiales con stock
    supabase
      .from("materiales")
      .select("categoria, existencias, stock_minimo, stock_maximo")
      .eq("activo", true),

    // 8. Cooperaciones por estado
    supabase
      .from("cooperacion_socios")
      .select("estado, monto_total"),

    // 9. Cargos pendientes últimos 6 meses
    supabase
      .from("cargos_pendientes")
      .select("estado, monto, created_at")
      .gte("created_at", sixMonthsAgo() + "T00:00:00"),

    // 10. Total socios
    supabase
      .from("citizens")
      .select("id", { count: "exact", head: true }),

    // 11. Total contratos activos
    supabase
      .from("contratos")
      .select("id", { count: "exact", head: true })
      .eq("estado", "activo"),
  ]);

  // ── KPIs ──────────────────────────────────────────────────────────────────

  const mesActual = new Date().toISOString().slice(0, 7); // "2025-03"
  const recibosData = recibosRes.data ?? [];

  const recaudacionMes = recibosData
    .filter((r) => r.periodo?.startsWith(mesActual) && r.estado === "pagado")
    .reduce((sum, r) => sum + Number(r.total), 0);

  const recibosPendientes = recibosData.filter(
    (r) => r.estado === "pendiente" || r.estado === "vencido"
  ).length;

  const ingresosTotalesAnio = recibosData
    .filter((r) => r.periodo >= startOfYear() && r.estado === "pagado")
    .reduce((sum, r) => sum + Number(r.total), 0);

  const asambleasEsteAnio = (asambleasRes.data ?? []).filter((a) =>
    a.fecha_hora?.startsWith(new Date().getFullYear().toString())
  ).length;

  const kpis: KpiGeneral = {
    totalSocios: sociosRes.count ?? 0,
    recaudacionMes,
    recibosPendientes,
    ingresosTotalesAnio,
    totalContratos: contratosRes.count ?? 0,
    asambleasEsteAnio,
  };

  // ── Gráfica 1 & 2: Recaudación mensual + Tasa de cobranza ────────────────

  const recaudacionMap = new Map<string, { emitido: number; cobrado: number; count: number; pagados: number }>();

  for (const r of recibosData) {
    const key = r.periodo?.slice(0, 7) ?? "";
    if (!key) continue;
    const existing = recaudacionMap.get(key) ?? { emitido: 0, cobrado: 0, count: 0, pagados: 0 };
    existing.emitido += Number(r.total);
    existing.count += 1;
    if (r.estado === "pagado") {
      existing.cobrado += Number(r.total);
      existing.pagados += 1;
    }
    recaudacionMap.set(key, existing);
  }

  const recaudacion: PuntoRecaudacion[] = Array.from(recaudacionMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, v]) => ({
      mes: mesLabel(mes + "-01"),
      periodoISO: mes + "-01",
      emitido: Math.round(v.emitido * 100) / 100,
      cobrado: Math.round(v.cobrado * 100) / 100,
      tasaCobranza: v.count > 0 ? Math.round((v.pagados / v.count) * 100) : 0,
    }));

  // ── Gráfica 3: Consumo de agua por mes ───────────────────────────────────

  const consumoMap = new Map<string, { total: number; count: number }>();
  for (const l of (lecturasRes.data ?? [])) {
    const key = (l.fecha_hora as string)?.slice(0, 7) ?? "";
    if (!key) continue;
    const existing = consumoMap.get(key) ?? { total: 0, count: 0 };
    existing.total += Number(l.consumo ?? 0);
    existing.count += 1;
    consumoMap.set(key, existing);
  }

  const consumo: PuntoConsumo[] = Array.from(consumoMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, v]) => ({
      mes: mesLabel(mes + "-01"),
      periodoISO: mes + "-01",
      consumoM3: Math.round(v.total * 100) / 100,
      numLecturas: v.count,
    }));

  // ── Gráfica 4: Top 10 consumidores ───────────────────────────────────────

  const consumoSocioMap = new Map<string, { nombre: string; folio: string; total: number }>();
  for (const l of (lecturasTopRes.data ?? []) as any[]) {
    const contrato = l.medidores?.contratos;
    const citizen = contrato?.citizens;
    if (!citizen) continue;
    const cid = contrato.citizen_id as string;
    const existing = consumoSocioMap.get(cid) ?? {
      nombre: `${citizen.nombre} ${citizen.apellidos}`,
      folio: citizen.folio ?? "—",
      total: 0,
    };
    existing.total += Number(l.consumo ?? 0);
    consumoSocioMap.set(cid, existing);
  }

  const topConsumidores: TopConsumidor[] = Array.from(consumoSocioMap.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 10)
    .map((v) => ({
      nombre: v.nombre,
      folio: v.folio,
      consumoM3: Math.round(v.total * 100) / 100,
    }));

  // ── Gráfica 5: Distribución de recibos por estado ────────────────────────

  const ESTADO_CONFIG: Record<string, { label: string; color: string }> = {
    pendiente: { label: "Pendiente", color: "#f59e0b" },
    pagado:    { label: "Pagado",    color: "#22d3ee" },
    vencido:   { label: "Vencido",   color: "#f87171" },
    cancelado: { label: "Cancelado", color: "#6b7280" },
  };

  const estadoMap = new Map<string, { count: number; monto: number }>();
  for (const r of recibosData) {
    const e = r.estado ?? "pendiente";
    const ex = estadoMap.get(e) ?? { count: 0, monto: 0 };
    ex.count += 1;
    ex.monto += Number(r.total);
    estadoMap.set(e, ex);
  }

  const distribucionRecibos: DistribucionRecibos[] = Object.entries(ESTADO_CONFIG).map(([estado, cfg]) => {
    const v = estadoMap.get(estado) ?? { count: 0, monto: 0 };
    return { estado, label: cfg.label, count: v.count, monto: Math.round(v.monto * 100) / 100, color: cfg.color };
  }).filter((d) => d.count > 0);

  // ── Gráfica 6: Ingresos por tipo de concepto ─────────────────────────────

  const TIPO_CONFIG: Record<string, { label: string; color: string }> = {
    consumo:     { label: "Consumo Agua",    color: "#22d3ee" },
    servicio:    { label: "Servicio",        color: "#818cf8" },
    multa:       { label: "Multas",          color: "#f87171" },
    cuota:       { label: "Cuotas",          color: "#34d399" },
    reconexion:  { label: "Reconexión",      color: "#fb923c" },
    cooperacion: { label: "Cooperación",     color: "#a78bfa" },
  };

  const tipoMap = new Map<string, number>();
  for (const d of (detalleRes.data ?? []) as any[]) {
    if (d.recibos?.estado !== "pagado") continue;
    const tipo = d.tipo_concepto ?? "servicio";
    tipoMap.set(tipo, (tipoMap.get(tipo) ?? 0) + Number(d.subtotal ?? 0));
  }

  const ingresosPorConcepto: IngresoConcepto[] = Array.from(tipoMap.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([tipo, monto]) => ({
      tipo,
      label: TIPO_CONFIG[tipo]?.label ?? tipo,
      monto: Math.round(monto * 100) / 100,
      color: TIPO_CONFIG[tipo]?.color ?? "#94a3b8",
    }));

  // ── Gráfica 7: Asistencia por asamblea ───────────────────────────────────

  const asistMap = new Map<string, { presentes: number; ausentes: number; justificados: number }>();
  for (const a of (asistenciaRes.data ?? [])) {
    const id = a.asamblea_id as string;
    const ex = asistMap.get(id) ?? { presentes: 0, ausentes: 0, justificados: 0 };
    if (a.estado === "presente")    ex.presentes += 1;
    else if (a.estado === "ausente") ex.ausentes += 1;
    else if (a.estado === "justificado") ex.justificados += 1;
    asistMap.set(id, ex);
  }

  const asistenciaAsambleas: AsistenciaAsamblea[] = (asambleasRes.data ?? [])
    .map((a) => {
      const v = asistMap.get(a.id) ?? { presentes: 0, ausentes: 0, justificados: 0 };
      const total = v.presentes + v.ausentes + v.justificados;
      return {
        titulo: a.titulo?.length > 20 ? a.titulo.slice(0, 20) + "…" : a.titulo,
        fecha: (a.fecha_hora as string)?.slice(0, 10) ?? "",
        presentes: v.presentes,
        ausentes: v.ausentes,
        justificados: v.justificados,
        total,
        tasaAsistencia: total > 0 ? Math.round((v.presentes / total) * 100) : 0,
      };
    })
    .reverse(); // cronológico

  // ── Gráfica 8: Stock por categoría ───────────────────────────────────────

  const CATEGORIA_LABELS: Record<string, string> = {
    tuberia:     "Tubería",
    conexiones:  "Conexiones",
    valvulas:    "Válvulas",
    herramientas:"Herramientas",
    medidores:   "Medidores",
    accesorios:  "Accesorios",
  };

  const stockMap = new Map<string, { optimo: number; minimo: number; critico: number }>();
  for (const m of (materialesRes.data ?? []) as any[]) {
    const cat = m.categoria ?? "accesorios";
    const ex = stockMap.get(cat) ?? { optimo: 0, minimo: 0, critico: 0 };
    const exist = Number(m.existencias ?? 0);
    const smin  = Number(m.stock_minimo ?? 0);
    const smax  = Number(m.stock_maximo ?? 0);
    if (exist <= 0 || exist < smin * 0.5)     ex.critico += 1;
    else if (exist < smin)                      ex.minimo  += 1;
    else if (exist >= smin && exist <= smax)    ex.optimo  += 1;
    else                                        ex.optimo  += 1;
    stockMap.set(cat, ex);
  }

  const stockPorCategoria: StockCategoria[] = Array.from(stockMap.entries()).map(([cat, v]) => ({
    categoria: cat,
    label: CATEGORIA_LABELS[cat] ?? cat,
    optimo: v.optimo,
    minimo: v.minimo,
    critico: v.critico,
  }));

  // ── Gráfica 9: Cooperaciones por estado ──────────────────────────────────

  const COOP_CONFIG: Record<string, { label: string; color: string }> = {
    pendiente:  { label: "Pendiente",   color: "#f59e0b" },
    parcial:    { label: "Parcial",     color: "#22d3ee" },
    completado: { label: "Completado",  color: "#34d399" },
    vencido:    { label: "Vencido",     color: "#f87171" },
  };

  const coopMap = new Map<string, { count: number; monto: number }>();
  for (const c of (cooperacionesRes.data ?? [])) {
    const est = c.estado ?? "pendiente";
    const ex = coopMap.get(est) ?? { count: 0, monto: 0 };
    ex.count += 1;
    ex.monto += Number(c.monto_total ?? 0);
    coopMap.set(est, ex);
  }

  const cooperacionesPorEstado: CooperacionEstado[] = Object.entries(COOP_CONFIG).map(([estado, cfg]) => {
    const v = coopMap.get(estado) ?? { count: 0, monto: 0 };
    return { estado, label: cfg.label, count: v.count, montoTotal: Math.round(v.monto * 100) / 100, color: cfg.color };
  }).filter((c) => c.count > 0);

  // ── Gráfica 10: Cargos pendientes vs cobrados por mes ────────────────────

  const cargosMonthMap = new Map<string, { generados: number; cobrados: number; montoPend: number; montoCob: number }>();
  for (const c of (cargosRes.data ?? [])) {
    const key = (c.created_at as string)?.slice(0, 7) ?? "";
    if (!key) continue;
    const ex = cargosMonthMap.get(key) ?? { generados: 0, cobrados: 0, montoPend: 0, montoCob: 0 };
    ex.generados += 1;
    if (c.estado === "pagado") { ex.cobrados += 1; ex.montoCob += Number(c.monto ?? 0); }
    else { ex.montoPend += Number(c.monto ?? 0); }
    cargosMonthMap.set(key, ex);
  }

  const cargosPorMes: CargosMes[] = Array.from(cargosMonthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mes, v]) => ({
      mes: mesLabel(mes + "-01"),
      periodoISO: mes + "-01",
      generados: v.generados,
      cobrados: v.cobrados,
      montoPendiente: Math.round(v.montoPend * 100) / 100,
      montoCobrado: Math.round(v.montoCob * 100) / 100,
    }));

  return {
    kpis,
    recaudacion,
    consumo,
    topConsumidores,
    distribucionRecibos,
    ingresosPorConcepto,
    asistenciaAsambleas,
    stockPorCategoria,
    cooperacionesPorEstado,
    cargosPorMes,
  };
}
