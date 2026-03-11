import { pgTable, uuid, text, numeric, timestamp } from 'drizzle-orm/pg-core';

/**
 * Tabla creada por Carlos. Almacena multas por falta a asambleas.
 * Se incorporan como línea en el siguiente recibo de agua del ciudadano.
 * Cuando el recibo se paga, se actualiza estado → 'pagado'.
 */
export const cargosPendientes = pgTable('cargos_pendientes', {
  id:         uuid('id').defaultRandom().primaryKey(),
  citizenId:  uuid('citizen_id').notNull(),
  monto:      numeric('monto', { precision: 10, scale: 2 }).notNull(),
  descripcion: text('descripcion'),            // ej. "Falta a asamblea ordinaria"
  estado:     text('estado').notNull().default('pendiente'), // pendiente | pagado
  createdAt:  timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type CargoPendiente    = typeof cargosPendientes.$inferSelect;
export type NewCargoPendiente = typeof cargosPendientes.$inferInsert;
