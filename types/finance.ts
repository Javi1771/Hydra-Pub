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
] as const;

export type TipoConceptoPredefinido = (typeof TIPOS_CONCEPTO_PREDEFINIDOS)[number];

/** El tipo puede ser uno predefinido o cualquier string personalizado. */
export type TipoConcepto = TipoConceptoPredefinido | string;

/** Etiquetas legibles para los tipos predefinidos. */
export const TIPO_LABELS: Record<TipoConceptoPredefinido, string> = {
  consumo:   "Consumo",
  servicio:  "Servicio",
  multa:     "Multa",
  cuota:     "Cuota",
  reconexion:"Reconexión",
};

/** Colores Tailwind para los tipos predefinidos. */
export const TIPO_COLORS: Record<TipoConceptoPredefinido, string> = {
  consumo:   "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  servicio:  "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  multa:     "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
  cuota:     "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  reconexion:"bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300",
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

/**
 * Refleja la fila de la tabla `conceptos_cargo` en Supabase.
 * `precio` viene como string desde Postgres (tipo NUMERIC).
 * `tipo` es TEXT libre — puede ser predefinido o personalizado.
 */
export interface ConceptoCargo {
  id: string;
  clave: string;
  descripcion: string;
  tipo: string;
  precio: string;
  activo: boolean;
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
  concepto_id: string;
  concepto_clave: string;
  concepto_descripcion: string;
  precio_unitario_aplicado: string;
  cantidad: number;
  subtotal: string;
}

export interface Recibo {
  id: string;
  contrato_id: string;
  periodo: string;
  fecha_emision: string;
  fecha_vencimiento: string;
  total: string;
  estado: "pendiente" | "pagado" | "vencido" | "cancelado";
  detalles: DetalleRecibo[];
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
