-- ============================================================
-- Migración: Cambiar tipo de ENUM a TEXT
-- Permite tipos personalizados además de los predefinidos
-- Ejecutar en el editor SQL de Supabase
-- ============================================================

-- 1. Cambiar columna tipo de tipo_concepto (ENUM) a TEXT
ALTER TABLE conceptos_cargo
  ALTER COLUMN tipo TYPE TEXT USING tipo::TEXT;

-- 2. Eliminar el enum ya que ya no lo necesitamos
DROP TYPE IF EXISTS tipo_concepto;
