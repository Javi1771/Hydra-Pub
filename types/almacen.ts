/**
 * types/almacen.ts
 *
 * Tipos canónicos del módulo de Almacén / Inventario de Materiales.
 * REGLA: Cualquier tipo, enum o helper relacionado con materiales, salidas
 * o inventario debe definirse AQUÍ. No redefinir en schemas, actions ni componentes.
 */

// ─── Categorías ───────────────────────────────────────────────────────────────

export const CATEGORIAS_MATERIAL = [
  "tuberia",
  "conexiones",
  "valvulas",
  "herramientas",
  "medidores",
  "accesorios",
] as const;

export type CategoriaMaterial = (typeof CATEGORIAS_MATERIAL)[number];

export const CATEGORIA_LABELS: Record<CategoriaMaterial, string> = {
  tuberia:      "Tubería",
  conexiones:   "Conexiones",
  valvulas:     "Válvulas",
  herramientas: "Herramientas",
  medidores:    "Medidores",
  accesorios:   "Accesorios",
};

export const CATEGORIA_COLORS: Record<CategoriaMaterial, string> = {
  tuberia:      "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20",
  conexiones:   "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400 border border-violet-200 dark:border-violet-500/20",
  valvulas:     "bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400 border border-orange-200 dark:border-orange-500/20",
  herramientas: "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
  medidores:    "bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-500/20",
  accesorios:   "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
};

export const CATEGORIA_ICONS: Record<CategoriaMaterial, string> = {
  tuberia:      "water_pump",
  conexiones:   "cable",
  valvulas:     "valve",
  herramientas: "hardware",
  medidores:    "speed",
  accesorios:   "settings",
};

// ─── Unidades de medida ───────────────────────────────────────────────────────

export const UNIDADES_MEDIDA = [
  "pieza",
  "metro",
  "kilogramo",
  "litro",
  "caja",
  "paquete",
] as const;

export type UnidadMedida = (typeof UNIDADES_MEDIDA)[number];

export const UNIDAD_LABELS: Record<UnidadMedida, string> = {
  pieza:     "Pieza",
  metro:     "Metro",
  kilogramo: "Kilogramo",
  litro:     "Litro",
  caja:      "Caja",
  paquete:   "Paquete",
};

export const UNIDAD_ABREV: Record<UnidadMedida, string> = {
  pieza:     "pza",
  metro:     "m",
  kilogramo: "kg",
  litro:     "L",
  caja:      "cja",
  paquete:   "pqt",
};

// ─── Motivos de salida ────────────────────────────────────────────────────────

export const MOTIVOS_SALIDA = [
  "reparacion_fuga",
  "mantenimiento",
  "instalacion_nueva",
  "reemplazo_equipo",
  "emergencia",
  "obra_proyecto",
] as const;

export type MotivoSalida = (typeof MOTIVOS_SALIDA)[number];

export const MOTIVO_LABELS: Record<MotivoSalida, string> = {
  reparacion_fuga:  "Reparación de fuga",
  mantenimiento:    "Mantenimiento",
  instalacion_nueva:"Instalación nueva",
  reemplazo_equipo: "Reemplazo de equipo",
  emergencia:       "Emergencia",
  obra_proyecto:    "Obra / Proyecto",
};

export const MOTIVO_COLORS: Record<MotivoSalida, string> = {
  reparacion_fuga:   "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20",
  mantenimiento:     "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
  instalacion_nueva: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
  reemplazo_equipo:  "bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20",
  emergencia:        "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20",
  obra_proyecto:     "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400 border border-violet-200 dark:border-violet-500/20",
};

// ─── Estado de stock ──────────────────────────────────────────────────────────

export type EstadoStock = "optimo" | "minimo" | "critico";

export const ESTADO_STOCK_LABELS: Record<EstadoStock, string> = {
  optimo:  "Óptimo",
  minimo:  "Mínimo",
  critico: "Crítico",
};

export const ESTADO_STOCK_COLORS: Record<EstadoStock, string> = {
  optimo:  "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20",
  minimo:  "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20",
  critico: "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400 border border-red-200 dark:border-red-500/20",
};

/**
 * Calcula el estado de stock de un material.
 * - critico: sin existencias
 * - minimo:  existencias <= stock_minimo
 * - optimo:  existencias > stock_minimo
 */
export function getEstadoStock(existencias: number, stockMinimo: number): EstadoStock {
  if (existencias <= 0) return "critico";
  if (existencias <= stockMinimo) return "minimo";
  return "optimo";
}

// ─── Interfaces de dominio ────────────────────────────────────────────────────

export interface Material {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  categoria: CategoriaMaterial;
  unidad_medida: UnidadMedida;
  ubicacion: string | null;
  proveedor: string | null;
  existencias: number;
  stock_minimo: number;
  stock_maximo: number;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface SalidaMaterial {
  id: string;
  material_id: string;
  codigo_material: string;
  nombre_material: string;
  unidad_medida: UnidadMedida;
  categoria: CategoriaMaterial;
  cantidad: number;
  motivo: MotivoSalida;
  solicitante: string;
  orden_trabajo: string;
  observaciones: string | null;
  existencias_antes: number;
  existencias_despues: number;
  created_at: string;
}

export interface EstadisticasAlmacen {
  total: number;
  optimo: number;
  minimo: number;
  critico: number;
}

export interface EntradaMaterial {
  id: string;
  material_id: string;
  /** Congelado al momento del registro (HYD-62) */
  codigo_material: string;
  nombre_material: string;
  unidad_medida: UnidadMedida;
  categoria: CategoriaMaterial;
  cantidad: number;
  proveedor: string | null;
  costo_unitario: number | null;
  costo_total: number | null;
  observaciones: string | null;
  existencias_antes: number;
  existencias_despues: number;
  created_at: string;
}

// ─── Kardex ───────────────────────────────────────────────────────────────────

export interface MovimientoKardex {
  id: string;
  tipo: "entrada" | "salida";
  material_id: string;
  codigo_material: string;
  nombre_material: string;
  unidad_medida: UnidadMedida;
  categoria: CategoriaMaterial;
  cantidad: number;
  existencias_antes: number;
  existencias_despues: number;
  created_at: string;
  // Entrada-specific
  proveedor?: string | null;
  costo_unitario?: number | null;
  costo_total?: number | null;
  // Salida-specific
  motivo?: string | null;
  solicitante?: string | null;
  orden_trabajo?: string | null;
  observaciones?: string | null;
}
