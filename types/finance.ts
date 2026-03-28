/**
 * types/finance.ts
 *
 * Tipos canónicos del dominio financiero de Hydra.
 * REGLA: Cualquier interfaz o enum relacionado con cobros, recibos,
 * conceptos, tarifas o pagos debe definirse AQUÍ y ser importado desde aquí.
 * No redefinir estos tipos en schemas de Zod, actions ni componentes.
 *
 * Referencia: HYD-15 — Task 2: Definición de Interfaces y Tipos (TypeScript)
 */

// ─── Tipos predefinidos (sugerencias) ─────────────────────────────────────────

/**
 * Tipos predefinidos de concepto. Son sugerencias en el selector.
 * El campo `tipo` en la BD es TEXT y acepta cualquier valor libre.
 */
export const TIPOS_CONCEPTO_PREDEFINIDOS = [
  "consumo",
  "servicio",
  "multa",
  "cuota",
  "reconexion",
  "cooperacion",
] as const;

export type TipoConceptoPredefinido = (typeof TIPOS_CONCEPTO_PREDEFINIDOS)[number];

/** El tipo puede ser uno predefinido o cualquier string personalizado. */
export type TipoConcepto = TipoConceptoPredefinido | string;

/** Etiquetas legibles para los tipos predefinidos. */
export const TIPO_LABELS: Record<TipoConceptoPredefinido, string> = {
  consumo:     "Consumo",
  servicio:    "Servicio",
  multa:       "Multa",
  cuota:       "Cuota",
  reconexion:  "Reconexión",
  cooperacion: "Cooperación",
};

/** Colores Tailwind para los tipos predefinidos. */
export const TIPO_COLORS: Record<TipoConceptoPredefinido, string> = {
  consumo:     "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  servicio:    "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  multa:       "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  cuota:       "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  reconexion:  "bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
  cooperacion: "bg-teal-100 text-teal-700 dark:bg-teal-900 dark:text-teal-300",
};

/** Color por defecto para tipos personalizados. */
export const TIPO_COLOR_DEFAULT = "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300";

/**
 * Devuelve la etiqueta legible de un tipo. Si es personalizado, lo capitaliza.
 */
export function getTipoLabel(tipo: string): string {
  if (tipo in TIPO_LABELS) return TIPO_LABELS[tipo as TipoConceptoPredefinido];
  return tipo.charAt(0).toUpperCase() + tipo.slice(1);
}

/**
 * Devuelve el color Tailwind de un tipo. Si es personalizado, usa el default.
 */
export function getTipoColor(tipo: string): string {
  if (tipo in TIPO_COLORS) return TIPO_COLORS[tipo as TipoConceptoPredefinido];
  return TIPO_COLOR_DEFAULT;
}

// ─── Interfaces de Dominio ────────────────────────────────────────────────────

// ─── Tipos de multa por retraso ───────────────────────────────────────────────

/**
 * Comportamiento de la multa cuando una cooperación está vencida.
 *
 *   unica       → Se cobra el monto configurado una sola vez sin importar
 *                 cuántos meses lleve de retraso.
 *
 *   fija        → Cada mes de retraso acumula el mismo monto.
 *                 Total = precio_base × meses_retraso
 *
 *   incremental → Cada mes el cargo crece (mes 1: 1×base, mes 2: 2×base…).
 *                 Total = precio_base × (n × (n+1) / 2)
 */
export const TIPOS_MULTA = ["unica", "fija", "incremental"] as const;
export type TipoMulta = (typeof TIPOS_MULTA)[number];

export const MULTA_LABELS: Record<TipoMulta, string> = {
  unica:       "Única (monto fijo, se cobra una vez)",
  fija:        "Fija mensual (mismo cargo cada mes)",
  incremental: "Incremental (el cargo crece cada mes)",
};

export const MULTA_ICONS: Record<TipoMulta, string> = {
  unica:       "check_circle",
  fija:        "event_repeat",
  incremental: "trending_up",
};

/**
 * Calcula el monto total acumulado de multa dado el tipo, el precio base
 * del concepto y los meses de retraso.
 *
 * @param tipoMulta  - 'unica' | 'fija' | 'incremental'
 * @param base       - precio del concepto multa (número)
 * @param meses      - meses de retraso (entero ≥ 0)
 * @returns monto total de multa a cobrar
 *
 * Ejemplos con base=$200:
 *   unica,       3 meses → $200        (siempre igual)
 *   fija,        3 meses → $600        (200×3)
 *   incremental, 3 meses → $1,200      (200×1 + 200×2 + 200×3 = 200×6)
 */
export function calcularMontoMulta(
  tipoMulta: string,
  base: number,
  meses: number,
): number {
  const n = Math.max(0, Math.floor(meses));
  if (n === 0) return 0;
  switch (tipoMulta as TipoMulta) {
    case "unica":
      return base;
    case "fija":
      return base * n;
    case "incremental":
      return base * ((n * (n + 1)) / 2);
    default:
      return base;
  }
}

/**
 * Refleja la fila de la tabla `conceptos_cargo` en Supabase.
 * `precio` viene como string desde Postgres (tipo NUMERIC).
 * `tipo` es TEXT libre — puede ser predefinido o personalizado.
 * `tipo_multa` solo es relevante cuando `tipo = 'multa'`.
 */
export interface ConceptoCargo {
  id: string;
  clave: string;
  descripcion: string;
  tipo: string;
  precio: string;
  activo: boolean;
  duracion_meses: number | null;
  fecha_inicio_cobro: string | null;
  tipo_multa: TipoMulta;
  created_at: string;
  updated_at: string;
}

/**
 * HYD-19 — Precio congelado en recibos.
 *
 * REGLA CRÍTICA: Al generar cualquier línea de un recibo, NUNCA guardar solo
 * el `concepto_id`. Siempre copiar `clave`, `descripcion` y `precio` vigentes
 * en ese momento dentro de `DetalleRecibo`. Esto garantiza que un cambio de
 * tarifa futuro NO afecte recibos ya emitidos.
 */
export interface DetalleRecibo {
  id: string;
  recibo_id: string;
  concepto_id: string | null;
  concepto_clave: string;
  concepto_descripcion: string;
  tipo_concepto: string;
  precio_unitario_aplicado: string;
  cantidad: number;
  subtotal: string;
}

export type MetodoPago = "efectivo" | "tarjeta" | "transferencia" | "externo";

export const METODO_PAGO_LABELS: Record<MetodoPago, string> = {
  efectivo:      "Efectivo",
  tarjeta:       "Tarjeta",
  transferencia: "Transferencia",
  externo:       "Pago externo",
};

export const METODO_PAGO_ICONS: Record<MetodoPago, string> = {
  efectivo:      "payments",
  tarjeta:       "credit_card",
  transferencia: "account_balance",
  externo:       "public",
};

export type EstadoRecibo = "pendiente" | "pagado" | "vencido" | "cancelado";

export interface Recibo {
  id: string;
  contrato_id: string;
  lectura_id: string | null;
  periodo: string;
  tipo: "agua" | "cooperacion";
  fecha_emision: string;
  fecha_vencimiento: string | null;
  total: string;
  estado: EstadoRecibo;
  pagado_en: string | null;
  notas: string | null;
  created_at: string;
  updated_at: string;
  detalles?: DetalleRecibo[];
}

export type EstadoCooperacion = "pendiente" | "parcial" | "completado" | "vencido";

export interface CooperacionSocio {
  id: string;
  concepto_id: string;
  contrato_id: string;
  monto_total: string;
  monto_facturado: string;
  monto_pagado: string;
  cuota_mensual: string;
  fecha_inicio: string;
  fecha_fin: string;
  estado: EstadoCooperacion;
  created_at: string;
  updated_at: string;
}

export const COOPERACION_ESTADO_COLORS: Record<EstadoCooperacion, string> = {
  pendiente:  "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  parcial:    "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  completado: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  vencido:    "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
};

// ─── Ticket de pago ───────────────────────────────────────────────────────────

export interface LineaTicket {
  descripcion: string;
  cantidad: number;
  subtotal: number;
}

/**
 * Datos necesarios para imprimir el ticket de comprobante de pago.
 * Generado por obtenerDatosTicket(recibo_id) en recibos/actions.ts.
 */
export interface DatosTicketPago {
  recibo_id:       string;
  folio:           string;          // Identificador corto, e.g. "REC-A1B2C3D4"
  socio_nombre:    string;
  direccion:       string;
  numero_medidor?: string;
  periodo:         string;          // Formateado, e.g. "MARZO 2026"
  tipo:            string;          // "agua" | "cooperacion"
  lineas:          LineaTicket[];
  total:           number;
  metodo_pago:     string;          // Etiqueta legible, e.g. "Efectivo"
  pagado_en:       string;          // Fecha formateada, e.g. "15/03/2026"
  comprobante_url?: string;
  notas?:           string;
}

// ─── PDF de Recibos ────────────────────────────────────────────────────────────

/** Datos de un recibo enriquecidos para generar el PDF. */
export interface DatosPDFRecibo {
  recibo_id:      string;
  mesFacturacion: string;   // e.g. "JUNIO 2025"
  numeroMedidor:  string;   // medidores.numero_serie
  nombre:         string;   // citizen nombre + apellidos
  direccion:      string;   // contratos.direccion_suministro
  lecturaAnterior: number;
  lecturaActual:   number;
  consumo:         number;
  consumoActual:   number;  // subtotal del cargo de consumo
  adeudoAnterior:  number;  // cargo por mora (si aplica)
  recargos:        number;  // otros recargos (si aplica)
  extras:          number;  // suma de cargos servicio/cuota no específicos
  faltaAsamblea:   number;  // concepto con clave ILIKE '%asamblea%'
  drenaje:         number;  // concepto con clave ILIKE '%drenaje%'
  total:           number;
  nota:            string;
  cooperaciones:   { nombre: string; monto: number }[];
  // Acceso portal ciudadano (solo si password_temp = true en profiles)
  folio_ciudadano?: string;    // citizen.folio para login
  password_temp?:   boolean;   // si true, mostrar sección de primer acceso en PDF
  bunker_url?:      string;    // process.env.BUNKER_URL
  pagos_url?:       string;    // process.env.PAGOS_URL
  // Marcador de recibo vencido para PDF masivo
  es_atrasado?:     boolean;   // si true, mostrar sello VENCIDO en el PDF
}

/** Configuración de fechas de pago para el PDF (ingresada por el admin). */
export interface ConfigPagoPDF {
  periodoInicio: string;   // texto libre, e.g. "31-may-2025"
  periodoFin:    string;   // texto libre, e.g. "27-jun-2025"
  fechaPago1:    string;   // e.g. "SÁBADO 26/JULIO/2025"
  horarios1:     string;   // e.g. "10:30-13:00 HRS Y 15:00-18:00 HRS"
  fechaPago2:    string;   // e.g. "MIÉRCOLES 30/JULIO/2025"
  horarios2:     string;   // e.g. "16:00 A 18:00 HRS"
}

// ─── Ticket de Cooperación ────────────────────────────────────────────────────

/**
 * Datos para imprimir el ticket de un pago (parcial o completo) de cooperación.
 * Generado por obtenerDatosTicketCooperacion() en cooperaciones-mayores/actions.ts.
 */
export interface DatosTicketCooperacion {
  pago_id:               string;
  folio:                 string;          // Short display ID
  socio_nombre:          string;
  numero_contrato:       string;
  concepto:              string;          // descripcion del concepto cooperacion
  monto_este_pago:       number;
  monto_total:           number;          // monto_total de la cooperacion
  monto_pagado_acumulado: number;         // monto_pagado AFTER this payment
  saldo_pendiente:       number;
  es_pago_completo:      boolean;
  metodo_pago:           MetodoPago;
  fecha_pago:            string;          // formatted "DD/MM/YYYY HH:MM"
  notas?:                string;
  historial?:            { monto: number; fecha: string }[];
}

// ─── Aviso de Vencimiento de Cooperación ─────────────────────────────────────

/**
 * Datos para imprimir el aviso en rojo de una cooperación vencida/pendiente.
 * Generado en el cliente desde cooperaciones-mayores/page.tsx usando datos
 * ya cargados (CooperacionSocioDetalle + DesgloseCooperacion).
 */
export interface DatosAvisoVencimiento {
  socio_nombre:      string;
  numero_contrato:   string;
  concepto:          string;         // descripcion del concepto
  estado:            EstadoCooperacion;
  monto_total:       number;
  monto_pagado:      number;
  saldo_pendiente:   number;
  fecha_vencimiento: string;         // formatted "DD/MM/YYYY"
  fecha_aviso:       string;         // formatted "DD/MM/YYYY"
  lineas_desglose?:  { descripcion: string; tipo: string; subtotal: number }[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Formatea un valor numérico o string como moneda MXN. */
export function formatMXN(value: string | number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(Number(value));
}

/** Formatea una fecha ISO como fecha corta en español. */
export function formatFecha(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Formatea una fecha ISO como fecha + hora corta en español. */
export function formatFechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
