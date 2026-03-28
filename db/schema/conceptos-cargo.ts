import { pgTable, uuid, text, timestamp, numeric, boolean, varchar, integer, date } from 'drizzle-orm/pg-core';

export const conceptosCargo = pgTable('conceptos_cargo', {
  id: uuid('id').defaultRandom().primaryKey(),
  clave: varchar('clave', { length: 20 }).notNull().unique(),
  descripcion: text('descripcion').notNull(),
  tipo: text('tipo').notNull(),
  precio: numeric('precio', { precision: 10, scale: 2 }).notNull().default('0'),
  activo: boolean('activo').notNull().default(true),
  duracionMeses: integer('duracion_meses'),
  fechaInicioCobro: date('fecha_inicio_cobro'),
  tipoMulta: text('tipo_multa').notNull().default('unica'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type ConceptoCargo = typeof conceptosCargo.$inferSelect;
export type NewConceptoCargo = typeof conceptosCargo.$inferInsert;
