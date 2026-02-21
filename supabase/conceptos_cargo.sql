-- ============================================================
-- HYD-13 | HU-03: Catálogo de Conceptos y Tarifas
-- Ejecutar directamente en el editor SQL de Supabase
-- ============================================================

-- 1. Enum de tipo de concepto
CREATE TYPE tipo_concepto AS ENUM (
  'consumo',
  'servicio',
  'multa',
  'cuota',
  'reconexion',
  'otro'
);

-- 2. Tabla principal
CREATE TABLE IF NOT EXISTS conceptos_cargo (
  id          UUID         DEFAULT gen_random_uuid() PRIMARY KEY,
  clave       VARCHAR(20)  NOT NULL UNIQUE,
  descripcion TEXT         NOT NULL,
  tipo        tipo_concepto NOT NULL,
  precio      NUMERIC(10, 2) NOT NULL DEFAULT 0,
  activo      BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ  DEFAULT NOW() NOT NULL,
  updated_at  TIMESTAMPTZ  DEFAULT NOW() NOT NULL
);

-- 3. Función y trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_conceptos_cargo_updated_at
  BEFORE UPDATE ON conceptos_cargo
  FOR EACH ROW
  EXECUTE PROCEDURE update_updated_at_column();

-- 4. Habilitar Row Level Security
ALTER TABLE conceptos_cargo ENABLE ROW LEVEL SECURITY;

-- 5. Políticas RLS
-- Los usuarios autenticados pueden ver todos los conceptos
CREATE POLICY "Authenticated users can view conceptos_cargo"
  ON conceptos_cargo FOR SELECT
  TO authenticated
  USING (true);

-- Los usuarios autenticados pueden insertar conceptos
CREATE POLICY "Authenticated users can insert conceptos_cargo"
  ON conceptos_cargo FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- Los usuarios autenticados pueden actualizar conceptos
CREATE POLICY "Authenticated users can update conceptos_cargo"
  ON conceptos_cargo FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Nota: No se permite DELETE; los conceptos se desactivan (activo = false)

