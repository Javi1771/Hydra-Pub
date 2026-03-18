"use server";

import { createClient } from "@/lib/supabase/server";

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface ResumenPagos {
  efectivo:      { count: number; total: number };
  transferencia: { count: number; total: number };
  tarjeta:       { count: number; total: number };
  externo:       { count: number; total: number };
  multas:        { count: number; total: number };
  total_banco:   number;
  total_general: number;
}

export interface CorteCajaGuardado {
  efectivo_caja: number | null;
  saldo_banco:   number | null;
  notas:         string | null;
  fecha_corte:   string | null;
}

// ─── obtenerPeriodosDisponibles ───────────────────────────────────────────────

/**
 * Devuelve los periodos seleccionables:
 *  - El mes actual (siempre incluido, para poder crear el corte)
 *  - Todos los periodos que ya tienen corte guardado en BD
 * Ordenados de más reciente a más antiguo, sin duplicados.
 */
export async function obtenerPeriodosDisponibles(): Promise<
  { value: string; label: string }[]
> {
  const now = new Date();
  const periodoActual = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const supabase = await createClient();

  const { data } = await supabase
    .from("cortes_caja")
    .select("periodo")
    .order("periodo", { ascending: false });

  const guardados: string[] = (data ?? []).map((r: any) => r.periodo as string);

  // Unir el actual (primero) con los guardados; eliminar duplicados
  const todos = Array.from(new Set([periodoActual, ...guardados]));

  return todos.map((value) => {
    const d = new Date(value + "T00:00:00");
    const label = d.toLocaleDateString("es-MX", { month: "long", year: "numeric" });
    return { value, label: label.charAt(0).toUpperCase() + label.slice(1) };
  });
}

// ─── obtenerResumenPagos ──────────────────────────────────────────────────────

/**
 * Agrupa todos los recibos pagados del periodo por método de pago.
 * `periodo` debe ser 'YYYY-MM-DD' (primer día del mes).
 */
export async function obtenerResumenPagos(
  periodo: string
): Promise<ResumenPagos> {
  const empty = { count: 0, total: 0 };
  const defaultResult: ResumenPagos = {
    efectivo:      { ...empty },
    transferencia: { ...empty },
    tarjeta:       { ...empty },
    externo:       { ...empty },
    multas:        { ...empty },
    total_banco:   0,
    total_general: 0,
  };

  if (!periodo) return defaultResult;

  const periodoDate = new Date(periodo + "T00:00:00");
  const inicioMes   = periodoDate.toISOString().slice(0, 10);
  const finMes      = new Date(
    periodoDate.getFullYear(),
    periodoDate.getMonth() + 1,
    1
  ).toISOString().slice(0, 10);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("recibos")
    .select("id, metodo_pago, total")
    .eq("estado", "pagado")
    .gte("pagado_en", inicioMes + "T00:00:00")
    .lt("pagado_en", finMes + "T00:00:00");

  if (error || !data) return defaultResult;

  const result: ResumenPagos = {
    efectivo:      { count: 0, total: 0 },
    transferencia: { count: 0, total: 0 },
    tarjeta:       { count: 0, total: 0 },
    externo:       { count: 0, total: 0 },
    multas:        { count: 0, total: 0 },
    total_banco:   0,
    total_general: 0,
  };

  for (const row of data as any[]) {
    const metodo = (row.metodo_pago ?? "efectivo") as string;
    const monto  = Number(row.total ?? 0);

    if (metodo === "efectivo") {
      result.efectivo.count++;
      result.efectivo.total += monto;
    } else if (metodo === "transferencia") {
      result.transferencia.count++;
      result.transferencia.total += monto;
    } else if (metodo === "tarjeta") {
      result.tarjeta.count++;
      result.tarjeta.total += monto;
    } else {
      // "externo" o cualquier otro método
      result.externo.count++;
      result.externo.total += monto;
    }
  }

  // Multas de asamblea cobradas en recibos del periodo
  const reciboIds = (data as any[]).map((r) => r.id) as string[];
  if (reciboIds.length > 0) {
    const { data: multasData } = await supabase
      .from("detalle_recibo")
      .select("subtotal")
      .in("recibo_id", reciboIds)
      .eq("tipo_concepto", "multa");

    if (multasData?.length) {
      result.multas.count = multasData.length;
      result.multas.total = multasData.reduce((sum, m: any) => sum + Number(m.subtotal ?? 0), 0);
    }
  }

  // Redondear totales
  result.efectivo.total      = Math.round(result.efectivo.total      * 100) / 100;
  result.transferencia.total = Math.round(result.transferencia.total * 100) / 100;
  result.tarjeta.total       = Math.round(result.tarjeta.total       * 100) / 100;
  result.externo.total       = Math.round(result.externo.total       * 100) / 100;
  result.multas.total        = Math.round(result.multas.total        * 100) / 100;

  result.total_banco   = Math.round(
    (result.transferencia.total + result.tarjeta.total + result.externo.total) * 100
  ) / 100;
  result.total_general = Math.round(
    (result.efectivo.total + result.total_banco) * 100
  ) / 100;

  return result;
}

// ─── obtenerCorteCaja ─────────────────────────────────────────────────────────

/**
 * Devuelve el corte guardado para el periodo dado, o null si no existe.
 */
export async function obtenerCorteCaja(
  periodo: string
): Promise<CorteCajaGuardado | null> {
  if (!periodo) return null;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("cortes_caja")
    .select("efectivo_caja, saldo_banco, notas, fecha_corte")
    .eq("periodo", periodo)
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;

  return {
    efectivo_caja: data.efectivo_caja != null ? Number(data.efectivo_caja) : null,
    saldo_banco:   data.saldo_banco   != null ? Number(data.saldo_banco)   : null,
    notas:         data.notas         ?? null,
    fecha_corte:   data.fecha_corte   ?? null,
  };
}

// ─── guardarCorteCaja ─────────────────────────────────────────────────────────

export interface GuardarCorteInput {
  periodo:      string;
  efectivoCaja: string;
  saldoBanco:   string;
  notas:        string;
  hayDiferencia: boolean;
}

/**
 * Registra el corte de caja del periodo actual.
 * Reglas:
 *  - Solo se permite guardar el corte del mes en curso.
 *  - Si el periodo ya tiene un corte guardado, no se puede modificar.
 *  - Si `hayDiferencia` es true y `notas` está vacío → error de validación.
 */
export async function guardarCorteCaja(
  data: GuardarCorteInput
): Promise<{ success: boolean; error?: string }> {
  const { periodo, efectivoCaja, saldoBanco, notas, hayDiferencia } = data;

  if (!periodo) return { success: false, error: "Periodo requerido." };

  // Validar que el periodo sea el mes actual (servidor)
  const now = new Date();
  const periodoActual = new Date(now.getFullYear(), now.getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  if (periodo !== periodoActual) {
    return {
      success: false,
      error: "Solo puedes registrar el corte del periodo actual.",
    };
  }

  if (hayDiferencia && !notas.trim()) {
    return {
      success: false,
      error: "Escribe una nota explicando la diferencia antes de guardar.",
    };
  }

  const supabase = await createClient();

  // Verificar si ya existe un corte para este periodo
  const { data: existente } = await supabase
    .from("cortes_caja")
    .select("id")
    .eq("periodo", periodo)
    .maybeSingle();

  if (existente) {
    return {
      success: false,
      error: "Ya existe un corte guardado para este periodo. Los cortes no se pueden modificar.",
    };
  }

  const { error } = await supabase
    .from("cortes_caja")
    .insert({
      periodo,
      fecha_corte:   new Date().toISOString(),
      efectivo_caja: efectivoCaja ? Number(efectivoCaja) : null,
      saldo_banco:   saldoBanco   ? Number(saldoBanco)   : null,
      notas:         notas.trim() || null,
    });

  if (error) return { success: false, error: error.message };

  return { success: true };
}
