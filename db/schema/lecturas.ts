import { pgTable, uuid, numeric, text, timestamp } from 'drizzle-orm/pg-core';

export const lecturas = pgTable('lecturas', {
  id:              uuid('id').defaultRandom().primaryKey(),
  medidorId:       uuid('medidor_id').notNull(),
  lecturaAnterior: numeric('lectura_anterior', { precision: 12, scale: 2 }).notNull(),
  lecturaActual:   numeric('lectura_actual',   { precision: 12, scale: 2 }).notNull(),
  consumo:         numeric('consumo',          { precision: 12, scale: 2 }).notNull(),
  fechaHora:       timestamp('fecha_hora', { withTimezone: true }).defaultNow().notNull(),
  estado:          text('estado').notNull().default('sincronizado'),
  fotoUrl:         text('foto_url'),
  observacion:     text('observacion'),
  operadorId:      uuid('operador_id'),
  metodoCaptura:   text('metodo_captura').notNull().default('manual'),
  errorMensaje:    text('error_mensaje'),
  createdAt:       timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Lectura = typeof lecturas.$inferSelect;
export type NewLectura = typeof lecturas.$inferInsert;
