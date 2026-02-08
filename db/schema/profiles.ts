import { pgTable, uuid, text, timestamp, pgEnum } from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['administrador', 'jornalero']);

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  nombre: text('nombre').notNull(),
  apellidos: text('apellidos').notNull(),
  username: text('username').notNull().unique(),
  avatarUrl: text('avatar_url'),
  email: text('email').notNull().unique(),
  role: userRoleEnum('role').notNull().default('jornalero'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Profile = typeof profiles.$inferSelect;
export type NewProfile = typeof profiles.$inferInsert;
