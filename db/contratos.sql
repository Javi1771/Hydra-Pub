-- ============================================
-- Tabla: contratos
-- ============================================
CREATE TABLE IF NOT EXISTS contratos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_contrato text UNIQUE NOT NULL,
  citizen_id uuid NOT NULL REFERENCES citizens(id) ON DELETE RESTRICT,
  direccion_suministro text NOT NULL,
  latitud decimal,
  longitud decimal,
  estado text NOT NULL DEFAULT 'activo',
  firma_url text, -- Almacena firma digital en base64 (data:image/png;base64,...)
  contrato_pdf_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_contratos_citizen_id ON contratos(citizen_id);
CREATE INDEX IF NOT EXISTS idx_contratos_estado ON contratos(estado);
CREATE INDEX IF NOT EXISTS idx_contratos_numero ON contratos(numero_contrato);

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_contratos_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_contratos_updated_at
  BEFORE UPDATE ON contratos
  FOR EACH ROW
  EXECUTE FUNCTION update_contratos_updated_at();

-- RLS
ALTER TABLE contratos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select contratos"
  ON contratos FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert contratos"
  ON contratos FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update contratos"
  ON contratos FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete contratos"
  ON contratos FOR DELETE
  TO authenticated
  USING (true);

-- ============================================
-- Tabla: medidores
-- ============================================
CREATE TABLE IF NOT EXISTS medidores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contrato_id uuid NOT NULL REFERENCES contratos(id) ON DELETE CASCADE,
  numero_serie text UNIQUE NOT NULL,
  lectura_inicial decimal NOT NULL DEFAULT 0,
  foto_medidor_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_medidores_contrato_id ON medidores(contrato_id);
CREATE INDEX IF NOT EXISTS idx_medidores_numero_serie ON medidores(numero_serie);

-- RLS
ALTER TABLE medidores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can select medidores"
  ON medidores FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert medidores"
  ON medidores FOR INSERT
  TO authenticated
  WITH CHECK (true);

CREATE POLICY "Authenticated users can update medidores"
  ON medidores FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can delete medidores"
  ON medidores FOR DELETE
  TO authenticated
  USING (true);

-- ============================================
-- Storage bucket para contratos (firma + foto medidor)
-- Ejecutar desde el dashboard de Supabase o via API:
-- ============================================
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('contratos', 'contratos', true)
-- ON CONFLICT (id) DO NOTHING;
