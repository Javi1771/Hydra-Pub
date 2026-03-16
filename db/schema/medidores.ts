import { pgTable, uuid, varchar, text, numeric, boolean, timestamp } from 'drizzle-orm/pg-core';

export const medidores = pgTable('medidores', {
  id:                  uuid('id').defaultRandom().primaryKey(),
  contratoId:          uuid('contrato_id'),
  numeroSerie:         varchar('numero_serie', { length: 50 }).notNull().unique(),
  lecturaInicial:      numeric('lectura_inicial', { precision: 12, scale: 2 }).notNull().default('0'),
  fotoMedidorUrl:      text('foto_medidor_url'),
  // Columnas agregadas por lecturas.sql (ALTER TABLE):
  ultimaLectura:       numeric('ultima_lectura', { precision: 12, scale: 2 }).notNull().default('0'),
  ultimaLecturaFecha:  timestamp('ultima_lectura_fecha', { withTimezone: true }),
  activo:              boolean('activo').notNull().default(true),
  createdAt:           timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt:           timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Medidor = typeof medidores.$inferSelect;
export type NewMedidor = typeof medidores.$inferInsert;
