import { pgTable, uuid, text, timestamp, numeric, date } from 'drizzle-orm/pg-core';

export const recibos = pgTable('recibos', {
  id: uuid('id').defaultRandom().primaryKey(),
  contratoId: uuid('contrato_id').notNull(),
  lecturaId: uuid('lectura_id'),
  periodo: date('periodo').notNull(),
  tipo: text('tipo').notNull().default('agua'),
  fechaEmision: timestamp('fecha_emision', { withTimezone: true }).defaultNow().notNull(),
  fechaVencimiento: date('fecha_vencimiento'),
  total: numeric('total', { precision: 10, scale: 2 }).notNull().default('0'),
  estado: text('estado').notNull().default('pendiente'),
  pagadoEn: timestamp('pagado_en', { withTimezone: true }),
  notas: text('notas'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const detalleRecibo = pgTable('detalle_recibo', {
  id: uuid('id').defaultRandom().primaryKey(),
  reciboId: uuid('recibo_id').notNull().references(() => recibos.id, { onDelete: 'cascade' }),
  conceptoId: uuid('concepto_id'),
  conceptoClave: text('concepto_clave').notNull(),
  conceptoDescripcion: text('concepto_descripcion').notNull(),
  tipoConcepto: text('tipo_concepto').notNull(),
  precioUnitarioAplicado: numeric('precio_unitario_aplicado', { precision: 10, scale: 2 }).notNull(),
  cantidad: numeric('cantidad', { precision: 10, scale: 4 }).notNull().default('1'),
  subtotal: numeric('subtotal', { precision: 10, scale: 2 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Recibo = typeof recibos.$inferSelect;
export type NewRecibo = typeof recibos.$inferInsert;
export type DetalleRecibo = typeof detalleRecibo.$inferSelect;
export type NewDetalleRecibo = typeof detalleRecibo.$inferInsert;
