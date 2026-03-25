'use server';

import { createClient } from '@/lib/supabase/server';
import type {
  Medidor,
  LecturaLocal,
  EstadisticasLecturas,
} from '@/types/lecturas';

// ─── Private row types (shapes returned by Supabase select) ───────────────────
interface ContratoRow {
  id: string;
  direccion_suministro: string | null;
  latitud: number | null;
  longitud: number | null;
  citizen_id: string;
}
interface CitizenRow {
  id: string;
  nombre: string;
  apellidos: string;
}
interface MedidorRow extends Record<string, unknown> {
  id: string;
  numero_serie: string;
  contrato_id: string | null;
  latitud: number | null;
  longitud: number | null;
  ultima_lectura: string | number | null;
  ultima_lectura_fecha: string | null;
  activo: boolean;
}
interface LecturaRow extends Record<string, unknown> {
  medidores: { numero_serie: string; contrato_id: string | null } | null;
  consumo: string | number;
}

// ─── Tipos de retorno ─────────────────────────────────────────────────────────

export interface LecturaConMedidor {
  id: string;
  medidor_id: string;
  numero_serie: string;
  socio_nombre: string;
  lectura_anterior: string;
  lectura_actual: string;
  consumo: string;
  fecha_hora: string;
  estado: string;
  foto_url: string | null;
  observacion: string | null;
  metodo_captura: string;
  error_mensaje: string | null;
  created_at: string;
}

export type GuardarLecturaInput = {
  medidor_id: string;
  lectura_anterior: number;
  lectura_actual: number;
  consumo: number;
  fecha_hora: string;
  foto_url?: string | null;
  observacion?: string | null;
  metodo_captura: 'manual' | 'geolocalizacion';
};

export type GuardarLecturaResult = {
  success: boolean;
  id?: string;
  error?: string;
};

// ─── Helpers privados ─────────────────────────────────────────────────────────

/**
 * Dado un array de contrato_ids, devuelve dos mapas:
 *   contratos: { [id] → { direccion_suministro, latitud, longitud, citizen_id } }
 *   ciudadanos: { [citizen_id] → 'Nombre Apellidos' }
 */
async function fetchContratosCiudadanos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  contratoIds: string[]
) {
  const contratos: Record<
    string,
    { direccion_suministro: string; latitud: number | null; longitud: number | null; citizen_id: string }
  > = {};
  const ciudadanos: Record<string, string> = {};

  if (contratoIds.length === 0) return { contratos, ciudadanos };

  const { data: contratosData } = await supabase
    .from('contratos')
    .select('id, direccion_suministro, latitud, longitud, citizen_id')
    .in('id', contratoIds);

  if (!contratosData?.length) return { contratos, ciudadanos };

  const citizenIds = [...new Set((contratosData as ContratoRow[]).map((c) => c.citizen_id).filter(Boolean))];

  const { data: citizensData } = await supabase
    .from('citizens')
    .select('id, nombre, apellidos')
    .in('id', citizenIds);

  (citizensData as CitizenRow[] ?? []).forEach((c) => {
    ciudadanos[c.id] = `${c.nombre} ${c.apellidos}`.trim();
  });

  (contratosData as ContratoRow[]).forEach((c) => {
    contratos[c.id] = {
      direccion_suministro: c.direccion_suministro ?? '',
      latitud:  c.latitud  ? Number(c.latitud)  : null,
      longitud: c.longitud ? Number(c.longitud) : null,
      citizen_id: c.citizen_id,
    };
  });

  return { contratos, ciudadanos };
}

// ─── Medidores ────────────────────────────────────────────────────────────────

/** Busca un medidor activo por número de serie y lo enriquece con datos del contrato/socio. */
export async function buscarMedidor(numSerie: string): Promise<Medidor | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('medidores')
    .select('*')
    .eq('numero_serie', numSerie.trim().toUpperCase())
    .eq('activo', true)
    .single();

  if (error || !data) return null;

  let socio_nombre    = 'Sin titular';
  let ubicacion_texto = '';
  let latitud: number | null  = null;
  let longitud: number | null = null;

  if (data.contrato_id) {
    const { contratos, ciudadanos } = await fetchContratosCiudadanos(
      supabase,
      [data.contrato_id]
    );
    const contrato = contratos[data.contrato_id];
    if (contrato) {
      ubicacion_texto = contrato.direccion_suministro;
      latitud         = contrato.latitud;
      longitud        = contrato.longitud;
      socio_nombre    = ciudadanos[contrato.citizen_id] ?? 'Sin titular';
    }
  }

  return { ...data, socio_nombre, ubicacion_texto, latitud, longitud } as Medidor;
}

/**
 * Devuelve todos los medidores activos que aún no tienen lectura en el mes
 * actual, enriquecidos con datos del contrato (dirección, lat/lng) y del socio.
 */
export async function obtenerMedidoresParaGeo(): Promise<Medidor[]> {
  const supabase = await createClient();

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from('medidores')
    .select('*')
    .eq('activo', true)
    .or(
      `ultima_lectura_fecha.is.null,ultima_lectura_fecha.lt.${inicioMes.toISOString()}`
    )
    .order('numero_serie');

  if (error || !data) return [];

  const contratoIds = [...new Set((data as MedidorRow[]).map((m) => m.contrato_id).filter(Boolean))] as string[];
  const { contratos, ciudadanos } = await fetchContratosCiudadanos(supabase, contratoIds);

  return (data as MedidorRow[]).map((m) => {
    const contrato = m.contrato_id ? contratos[m.contrato_id] : null;
    return {
      ...m,
      socio_nombre:    contrato ? (ciudadanos[contrato.citizen_id] ?? 'Sin titular') : 'Sin titular',
      ubicacion_texto: contrato?.direccion_suministro ?? '',
      latitud:         contrato?.latitud  ?? null,
      longitud:        contrato?.longitud ?? null,
    } as Medidor;
  });
}

// ─── Lecturas ─────────────────────────────────────────────────────────────────

/** Guarda una lectura directamente en Supabase (flujo online). */
export async function guardarLectura(
  input: GuardarLecturaInput
): Promise<GuardarLecturaResult> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('lecturas')
    .insert({
      medidor_id:       input.medidor_id,
      lectura_anterior: input.lectura_anterior,
      lectura_actual:   input.lectura_actual,
      consumo:          input.consumo,
      fecha_hora:       input.fecha_hora,
      estado:           'sincronizado',
      foto_url:         input.foto_url    ?? null,
      observacion:      input.observacion ?? null,
      operador_id:      user?.id          ?? null,
      metodo_captura:   input.metodo_captura,
    })
    .select('id')
    .single();

  if (error) return { success: false, error: error.message };

  return { success: true, id: data.id };
}

/** Sincroniza una lectura desde IndexedDB a Supabase. */
export async function sincronizarLectura(
  lectura: Omit<LecturaLocal, 'foto_base64'> & { foto_url?: string | null }
): Promise<{ id: string; success: boolean; error?: string }> {
  const result = await guardarLectura({
    medidor_id:       lectura.medidor_id,
    lectura_anterior: lectura.lectura_anterior,
    lectura_actual:   lectura.lectura_actual,
    consumo:          lectura.consumo,
    fecha_hora:       lectura.fecha_hora,
    foto_url:         lectura.foto_url   ?? null,
    observacion:      lectura.observacion ?? null,
    metodo_captura:   lectura.metodo_captura,
  });
  return { id: lectura.id, ...result };
}

// ─── Dashboard / Tabla ────────────────────────────────────────────────────────

/** Devuelve las lecturas más recientes con número de serie y nombre del socio. */
export async function obtenerLecturasRecientes(
  limit = 50
): Promise<LecturaConMedidor[]> {
  const supabase = await createClient();

  // Join lecturas → medidores (solo numero_serie y contrato_id)
  const { data, error } = await supabase
    .from('lecturas')
    .select(`
      *,
      medidores!inner (
        numero_serie,
        contrato_id
      )
    `)
    .order('fecha_hora', { ascending: false })
    .limit(limit);

  if (error || !data) return [];

  // Enriquecer con contrato + ciudadano
  const contratoIds = [...new Set(
    (data as LecturaRow[]).map((row) => row.medidores?.contrato_id).filter(Boolean)
  )] as string[];

  const { contratos, ciudadanos } = await fetchContratosCiudadanos(supabase, contratoIds);

  return (data as LecturaRow[]).map((row) => {
    const medidor  = row.medidores;
    const contrato = medidor?.contrato_id ? contratos[medidor.contrato_id] : null;
    const socio_nombre = contrato ? (ciudadanos[contrato.citizen_id] ?? 'Sin titular') : 'Sin titular';

    return {
      ...row,
      numero_serie: medidor?.numero_serie ?? '',
      socio_nombre,
    } as unknown as LecturaConMedidor;
  });
}

/** Devuelve estadísticas del mes actual para el dashboard. */
export async function obtenerEstadisticasLecturas(): Promise<EstadisticasLecturas> {
  const supabase = await createClient();

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy);
  manana.setDate(hoy.getDate() + 1);

  const [{ data: mesData }, { count: lecturaHoy }, { count: totalMedidores }] =
    await Promise.all([
      supabase
        .from('lecturas')
        .select('consumo')
        .gte('fecha_hora', inicioMes.toISOString())
        .eq('estado', 'sincronizado'),

      supabase
        .from('lecturas')
        .select('*', { count: 'exact', head: true })
        .gte('fecha_hora', hoy.toISOString())
        .lt('fecha_hora', manana.toISOString())
        .eq('estado', 'sincronizado'),

      supabase
        .from('medidores')
        .select('*', { count: 'exact', head: true })
        .eq('activo', true),
    ]);

  const consumos        = (mesData ?? []).map((r: { consumo: string | number }) => Number(r.consumo));
  const consumo_total   = consumos.reduce((a, b) => a + b, 0);
  const consumo_promedio =
    consumos.length > 0 ? consumo_total / consumos.length : 0;

  return {
    consumo_promedio:        Math.round(consumo_promedio * 100) / 100,
    consumo_total:           Math.round(consumo_total    * 100) / 100,
    lecturas_hoy:            lecturaHoy     ?? 0,
    lecturas_mes:            consumos.length,
    total_medidores_activos: totalMedidores ?? 0,
  };
}
