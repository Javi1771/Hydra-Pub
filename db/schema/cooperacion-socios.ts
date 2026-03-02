import { pgTable, uuid, text, timestamp, numeric, date, unique } from 'drizzle-orm/pg-core';
import { conceptosCargo } from './conceptos-cargo';

export const cooperacionSocios = pgTable('cooperacion_socios', {
  id: uuid('id').defaultRandom().primaryKey(),
  conceptoId: uuid('concepto_id').notNull().references(() => conceptosCargo.id),
  contratoId: uuid('contrato_id').notNull(),
  montoTotal: numeric('monto_total', { precision: 10, scale: 2 }).notNull(),
  montoFacturado: numeric('monto_facturado', { precision: 10, scale: 2 }).notNull().default('0'),
  montoPagado: numeric('monto_pagado', { precision: 10, scale: 2 }).notNull().default('0'),
  cuotaMensual: numeric('cuota_mensual', { precision: 10, scale: 2 }).notNull(),
  fechaInicio: date('fecha_inicio').notNull(),
  fechaFin: date('fecha_fin').notNull(),
  estado: text('estado').notNull().default('pendiente'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  unique().on(t.conceptoId, t.contratoId),
]);

export type CooperacionSocio = typeof cooperacionSocios.$inferSelect;
export type NewCooperacionSocio = typeof cooperacionSocios.$inferInsert;
