-- ── roles_socio_excel.sql ───────────────────────────────────────────────────
-- 1. Rol 6: Usuario del Pozo (solo lectura básica, sin documentos completos)
INSERT INTO roles (id, codigo, nombre, descripcion)
VALUES (6, 'USUARIO', 'Usuario del Pozo', 'Usuario del Pozo de Agua')
ON CONFLICT (id) DO NOTHING;

-- 2. Columnas adicionales en hydra_socio_data
ALTER TABLE hydra_socio_data ADD COLUMN IF NOT EXISTS latitud    DOUBLE PRECISION;
ALTER TABLE hydra_socio_data ADD COLUMN IF NOT EXISTS longitud   DOUBLE PRECISION;
ALTER TABLE hydra_socio_data ADD COLUMN IF NOT EXISTS ocupacion  TEXT;
ALTER TABLE hydra_socio_data ADD COLUMN IF NOT EXISTS estado_civil TEXT;
ALTER TABLE hydra_socio_data ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

-- 3. Trigger updated_at para hydra_socio_data
CREATE OR REPLACE FUNCTION update_hydra_socio_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_hydra_socio_updated_at ON hydra_socio_data;
CREATE TRIGGER set_hydra_socio_updated_at
BEFORE UPDATE ON hydra_socio_data
FOR EACH ROW EXECUTE FUNCTION update_hydra_socio_updated_at();

-- 4. Bucket documentos-socios: crear si no existe y hacerlo público
--    (getPublicUrl requiere que el bucket sea público)
INSERT INTO storage.buckets (id, name, public)
VALUES ('documentos-socios', 'documentos-socios', true)
ON CONFLICT (id) DO UPDATE SET public = true;
