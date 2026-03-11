import { pgTable, uuid, text, numeric, timestamp } from 'drizzle-orm/pg-core';

/**
 * Almacena multas por falta a asambleas u otros cargos pendientes.
 * Se incorporan como línea en el siguiente recibo de agua del ciudadano.
 * Cuando el recibo se paga, se actualiza estado → 'pagado'.
 *
 * Flujo:
 *   cerrarAsamblea() → INSERT cargos_pendientes (estado='pendiente')
 *   generarRecibosDelPeriodo() → lee pendientes y los añade a detalle_recibo
 *   marcarReciboPagado() → UPDATE cargos_pendientes SET estado='pagado'
 */
export const cargosPendientes = pgTable('cargos_pendientes', {
  id:                 uuid('id').defaultRandom().primaryKey(),
  citizenId:          uuid('citizen_id').notNull(),
  // Precio congelado al momento de generar la multa (HYD-19)
  monto:              numeric('monto', { precision: 10, scale: 2 }).notNull(),
  // Columnas de origen (congeladas desde conceptos_cargo)
  conceptoId:         uuid('concepto_id'),
  conceptoClave:      text('concepto_clave'),
  conceptoDescripcion: text('concepto_descripcion'),
  // Motivo legible y referencia a la asamblea
  motivo:             text('motivo'),
  descripcion:        text('descripcion'),   // campo legacy / notas adicionales
  asambleaId:         uuid('asamblea_id'),
  estado:             text('estado').notNull().default('pendiente'), // pendiente | pagado
  createdAt:          timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:          timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type CargoPendiente    = typeof cargosPendientes.$inferSelect;
export type NewCargoPendiente = typeof cargosPendientes.$inferInsert;
