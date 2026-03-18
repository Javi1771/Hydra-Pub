/**
 * types/lecturas.ts
 *
 * Tipos canónicos del dominio de lecturas de medidor (HYD-31 — Épica 3).
 * REGLA: Importar desde aquí, no redefinir en actions ni components.
 */

export type EstadoLectura   = 'pendiente' | 'sincronizado' | 'error';
export type MetodoCaptura    = 'manual' | 'geolocalizacion';

// ─── Medidor ──────────────────────────────────────────────────────────────────

/**
 * Refleja la fila de `medidores` enriquecida con datos de la relación
 * medidores → contratos → citizens (socio_nombre, ubicacion_texto, lat/lng).
 * Las actions siempre devuelven este tipo con todos los campos populados.
 */
export interface Medidor {
  id: string;
  contrato_id?: string | null;
  numero_serie: string;
  /** NUMERIC: llega como string desde Postgres. Convertir con Number(). */
  lectura_inicial: string;
  foto_medidor_url?: string | null;
  /** Actualizada por trigger tras cada INSERT en lecturas. */
  ultima_lectura: string;
  ultima_lectura_fecha?: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
  // ── Campos enriquecidos por join (no columnas directas de medidores) ──
  socio_nombre: string;       // citizens.nombre + ' ' + citizens.apellidos
  ubicacion_texto: string;    // contratos.direccion_suministro
  latitud?: number | null;    // contratos.latitud
  longitud?: number | null;   // contratos.longitud
}

/** Medidor enriquecido con distancia calculada (geolocalización). */
export interface MedidorCercano extends Medidor {
  distancia_m: number; // metros
}

// ─── Lectura (Supabase) ───────────────────────────────────────────────────────

/** Refleja la fila de la tabla `lecturas` en Supabase. */
export interface Lectura {
  id: string;
  medidor_id: string;
  /** NUMERIC: llega como string desde Postgres. */
  lectura_anterior: string;
  lectura_actual: string;
  consumo: string;
  fecha_hora: string;
  estado: EstadoLectura;
  foto_url?: string | null;
  observacion?: string | null;
  operador_id?: string | null;
  metodo_captura: MetodoCaptura;
  error_mensaje?: string | null;
  created_at: string;
}

// ─── Lectura local (IndexedDB — offline) ──────────────────────────────────────

/**
 * Lectura guardada localmente en IndexedDB cuando no hay conexión.
 * Los valores numéricos son number (no string) porque los generamos en JS.
 */
export interface LecturaLocal {
  id: string;             // UUID temporal generado en cliente
  medidor_id: string;
  numero_serie: string;   // denormalizado para mostrar en tabla sin join
  socio_nombre: string;
  ubicacion_texto: string;
  lectura_anterior: number;
  lectura_actual: number;
  consumo: number;
  fecha_hora: string;     // ISO string
  estado: 'pendiente' | 'error';
  foto_base64?: string | null;  // data URL (base64) para subir al sincronizar
  observacion?: string | null;
  metodo_captura: MetodoCaptura;
  error_mensaje?: string | null;
}

// ─── Estadísticas ─────────────────────────────────────────────────────────────

export interface EstadisticasLecturas {
  consumo_promedio: number;        // m³ promedio del mes (registros sincronizados)
  consumo_total: number;           // m³ total del mes (sincronizados)
  lecturas_hoy: number;            // registros sincronizados hoy
  lecturas_mes: number;            // registros sincronizados este mes
  total_medidores_activos: number; // proxy de total de socios
}

// ─── Fila unificada para la tabla en el dashboard ────────────────────────────

/** Vista plana para renderizar en la tabla (mezcla Supabase + IndexedDB). */
export interface LecturaTabla {
  id: string;
  numero_serie: string;
  socio_nombre: string;
  lectura_anterior: number;
  lectura_actual: number;
  consumo: number;
  fecha_hora: string;
  estado: EstadoLectura;
  foto_url?: string | null;
  isLocal: boolean; // true si viene de IndexedDB
}
