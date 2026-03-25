-- ============================================================
-- Migración: Vincular profiles con citizens
-- Ejecutar en el editor SQL de Supabase
-- ============================================================

-- 1. Agregar citizen_id a profiles
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS citizen_id UUID REFERENCES citizens(id);
CREATE INDEX IF NOT EXISTS idx_profiles_citizen_id
  ON profiles(citizen_id)
  WHERE citizen_id IS NOT NULL;

COMMENT ON COLUMN profiles.citizen_id IS
  'Referencia al ciudadano (citizens.id). Permite saber qué ciudadano corresponde a este usuario del portal.';

-- 2. Backfill: vincular profiles ya existentes con su citizen
--    Busca por email real o email sintético (folio sanitizado + @bunker.local)
UPDATE profiles p
SET citizen_id = c.id
FROM citizens c
WHERE p.citizen_id IS NULL
  AND (
    -- Email real del ciudadano
    (c.email IS NOT NULL AND p.email = c.email)
    OR
    -- Email sintético generado en importación Excel
    p.email = lower(regexp_replace(c.folio, '[^a-zA-Z0-9]', '', 'g')) || '@bunker.local'
  );

-- 3. Marcar password_temp = true en todos los profiles vinculados a ciudadanos
--    importados desde Excel (fuente = 'EXCEL') que aún no hayan cambiado contraseña
UPDATE profiles p
SET password_temp = true
FROM citizens c
WHERE p.citizen_id = c.id
  AND c.fuente = 'EXCEL'
  AND p.password_temp = false;
