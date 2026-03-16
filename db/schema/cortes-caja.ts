import { pgTable, uuid, text, timestamp, numeric } from 'drizzle-orm/pg-core';

export const cortesCaja = pgTable('cortes_caja', {
  id:           uuid('id').defaultRandom().primaryKey(),
  periodo:      text('periodo').notNull().unique(),   // 'YYYY-MM-DD'
  fechaCorte:   timestamp('fecha_corte', { withTimezone: true }).defaultNow(),
  efectivoCaja: numeric('efectivo_caja', { precision: 10, scale: 2 }),
  saldoBanco:   numeric('saldo_banco',   { precision: 10, scale: 2 }),
  notas:        text('notas'),
  createdAt:    timestamp('created_at',  { withTimezone: true }).defaultNow().notNull(),
  updatedAt:    timestamp('updated_at',  { withTimezone: true }).defaultNow().notNull(),
});

export type CorteCaja    = typeof cortesCaja.$inferSelect;
export type NewCorteCaja = typeof cortesCaja.$inferInsert;
