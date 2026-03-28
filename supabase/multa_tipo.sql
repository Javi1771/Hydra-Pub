-- ============================================================
-- MIGRACIÓN: tipo_multa en conceptos_cargo
-- Ejecutar en el editor SQL de Supabase
-- ============================================================
--
-- Agrega la columna tipo_multa a conceptos_cargo para distinguir
-- tres comportamientos de multa por retraso en cooperaciones:
--
--   unica       → Se cobra UNA sola vez el monto configurado, sin importar
--                 cuántos meses lleve de retraso. El admin escribe lo que sea.
--
--   fija        → Cada mes de retraso acumula el mismo monto fijo.
--                 Total = precio_base × meses_retraso
--                 Ej: base $100, 4 meses → $400
--
--   incremental → Cada mes el incremento crece (mes 1: 1×base, mes 2: 2×base…)
--                 Total = precio_base × (n × (n+1) / 2)
--                 Ej: base $100, 4 meses → $100+$200+$300+$400 = $1,000
--
-- ============================================================

-- 1. Agregar columna con valor por defecto
ALTER TABLE conceptos_cargo
  ADD COLUMN IF NOT EXISTS tipo_multa TEXT NOT NULL DEFAULT 'unica';

-- 2. Restricción de valores válidos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'conceptos_cargo_tipo_multa_check'
      AND table_name = 'conceptos_cargo'
  ) THEN
    ALTER TABLE conceptos_cargo
      ADD CONSTRAINT conceptos_cargo_tipo_multa_check
      CHECK (tipo_multa IN ('unica', 'fija', 'incremental'));
  END IF;
END $$;

-- 3. Migrar datos existentes de multas
--    Antes: duracion_meses IS NULL = fija-única / duracion_meses=1 = mensual-acumulable
--    Ahora: mapeamos a los nuevos valores explícitos
UPDATE conceptos_cargo
  SET tipo_multa = 'fija'
  WHERE tipo = 'multa'
    AND duracion_meses IS NOT NULL
    AND duracion_meses >= 1;

-- Los que tenían duracion_meses NULL ya quedan con 'unica' por el DEFAULT

-- 4. Índice parcial para búsquedas de multas por tipo
CREATE INDEX IF NOT EXISTS idx_conceptos_cargo_tipo_multa
  ON conceptos_cargo (tipo_multa)
  WHERE tipo = 'multa';

-- 5. Verificación
SELECT
  tipo_multa,
  COUNT(*) AS total,
  ROUND(AVG(precio::NUMERIC), 2) AS precio_promedio
FROM conceptos_cargo
WHERE tipo = 'multa'
GROUP BY tipo_multa
ORDER BY tipo_multa;
